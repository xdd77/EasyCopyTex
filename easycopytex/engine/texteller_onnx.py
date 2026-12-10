"""Pure ONNX Runtime inference for TexTeller (ViT encoder + TrOCR decoder).

No PyTorch / transformers dependency: the whole runtime is onnxruntime + numpy + tokenizers,
which keeps the Docker image small and the cold start fast. Supports greedy decoding (batched)
and beam search with KV-cache.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from .postprocess import postprocess
from .preprocess import load_image, preprocess_texteller

log = logging.getLogger(__name__)


@dataclass
class Prediction:
    latex: str
    raw: str
    confidence: float
    tokens: int
    elapsed_ms: float


def _log_softmax(x: np.ndarray) -> np.ndarray:
    x = x.astype(np.float32, copy=False)
    m = x.max(axis=-1, keepdims=True)
    y = x - m
    return y - np.log(np.exp(y).sum(axis=-1, keepdims=True))


def _clean_up_tokenization(s: str) -> str:
    # mirrors transformers' `clean_up_tokenization_spaces=True` (used when TexTeller was trained)
    return (
        s.replace(" .", ".").replace(" ?", "?").replace(" !", "!").replace(" ,", ",")
        .replace(" ' ", "'").replace(" n't", "n't").replace(" 'm", "'m").replace(" 's", "'s")
        .replace(" 've", "'ve").replace(" 're", "'re")
    )


def _first_not_none(*vals, default: int) -> int:
    for v in vals:
        if v is not None:
            return int(v)
    return default


def _repetition_cut(tokens: list[int]) -> int | None:
    """Detect a degenerate loop at the end of ``tokens``; return the cut position or None."""
    n = len(tokens)
    if n < 80:
        return None
    for p in range(1, 33):
        reps = max(12, 160 // p) if p <= 16 else max(8, 200 // p)
        win = p * reps
        if win > n:
            continue
        tail = tokens[n - win :]
        unit = tail[:p]
        if all(tail[i] == unit[i % p] for i in range(win)):
            # keep one occurrence of the repeated unit
            return n - win + p
    return None


class TexTellerOnnx:
    """Thread-safe TexTeller recogniser on ONNX Runtime."""

    def __init__(
        self,
        model_dir: str | os.PathLike,
        *,
        encoder_file: str | None = None,
        decoder_file: str | None = None,
        threads: int = 0,
        providers: list[str] | None = None,
    ) -> None:
        model_dir = Path(model_dir)
        self.model_dir = model_dir
        encoder_path = model_dir / (encoder_file or self._pick(model_dir, "encoder"))
        decoder_path = model_dir / (decoder_file or self._pick(model_dir, "decoder"))

        cfg = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))
        gen_path = model_dir / "generation_config.json"
        gen_cfg = json.loads(gen_path.read_text(encoding="utf-8")) if gen_path.is_file() else {}
        dec_cfg = cfg.get("decoder", {})
        self.num_heads = int(dec_cfg.get("decoder_attention_heads", 16))
        self.head_dim = int(dec_cfg.get("d_model", 1024)) // self.num_heads
        self.start_id = _first_not_none(
            gen_cfg.get("decoder_start_token_id"),
            gen_cfg.get("bos_token_id"),
            cfg.get("decoder_start_token_id"),
            cfg.get("bos_token_id"),
            dec_cfg.get("bos_token_id"),
            default=0,
        )
        self.eos_id = _first_not_none(
            gen_cfg.get("eos_token_id"),
            cfg.get("eos_token_id"),
            dec_cfg.get("eos_token_id"),
            default=2,
        )
        self.pad_id = _first_not_none(
            gen_cfg.get("pad_token_id"),
            cfg.get("pad_token_id"),
            dec_cfg.get("pad_token_id"),
            default=1,
        )
        # learned position table holds `max_position_embeddings` positions (TrOCR offset already included)
        self.max_positions = int(dec_cfg.get("max_position_embeddings", 1024))

        so = ort.SessionOptions()
        so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        if threads and threads > 0:
            so.intra_op_num_threads = threads
        so.log_severity_level = 3
        avail = ort.get_available_providers()
        if providers:
            providers = [p for p in providers if p in avail] or ["CPUExecutionProvider"]
        else:
            providers = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in avail]

        t0 = time.perf_counter()
        self.encoder = ort.InferenceSession(str(encoder_path), so, providers=providers)
        self.decoder = ort.InferenceSession(str(decoder_path), so, providers=providers)
        log.info(
            "Loaded %s + %s on %s in %.1fs",
            encoder_path.name, decoder_path.name, self.decoder.get_providers()[0], time.perf_counter() - t0,
        )
        self.encoder_file = encoder_path.name
        self.decoder_file = decoder_path.name
        self.providers = self.decoder.get_providers()

        self.tokenizer = Tokenizer.from_file(str(model_dir / "tokenizer.json"))

        self._enc_input = self.encoder.get_inputs()[0].name
        dec_inputs = {i.name: i for i in self.decoder.get_inputs()}
        self._past_names = [n for n in dec_inputs if n.startswith("past_key_values.")]
        self._has_cache_branch = "use_cache_branch" in dec_inputs
        self._out_names = [o.name for o in self.decoder.get_outputs()]
        self._present_index = {
            n: self._out_names.index(n.replace("past_key_values.", "present.")) for n in self._past_names
        }
        self._dtype = np.float16 if "float16" in dec_inputs["encoder_hidden_states"].type else np.float32
        self._lock = threading.Semaphore(int(os.environ.get("ECT_MAX_PARALLEL", "2")))

    @staticmethod
    def _pick(model_dir: Path, kind: str) -> str:
        if kind == "encoder":
            fp32, int8 = "encoder_model.onnx", "encoder_model.int8.onnx"
        else:
            fp32, int8 = "decoder_model_merged.onnx", "decoder_model_merged.int8.onnx"
        pref = os.environ.get("ECT_PRECISION", "auto").lower()
        cands = [int8, fp32] if pref == "int8" else [fp32, int8]
        if pref == "fp32":
            cands = [fp32]
        for c in cands:
            if (model_dir / c).exists():
                return c
        raise FileNotFoundError(
            f"No {kind} ONNX model found in {model_dir}. Run `python -m easycopytex download` first."
        )

    # ------------------------------------------------------------------ decoding helpers
    def _empty_past(self, batch: int, enc_len: int) -> dict[str, np.ndarray]:
        past = {}
        for n in self._past_names:
            seq = 0
            past[n] = np.zeros((batch, self.num_heads, seq, self.head_dim), dtype=self._dtype)
        return past

    def _step(self, input_ids: np.ndarray, enc: np.ndarray, past: dict[str, np.ndarray], use_cache: bool):
        feeds = {"input_ids": input_ids.astype(np.int64), "encoder_hidden_states": enc}
        feeds.update(past)
        if self._has_cache_branch:
            feeds["use_cache_branch"] = np.array([use_cache], dtype=bool)
        outs = self.decoder.run(None, feeds)
        logits = outs[0][:, -1, :]
        new_past = {}
        for n in self._past_names:
            v = outs[self._present_index[n]]
            if use_cache and ".encoder." in n:
                v = past[n]  # cross-attention cache is constant
            new_past[n] = v
        return logits, new_past

    def _encode(self, pixel_values: np.ndarray) -> np.ndarray:
        enc = self.encoder.run(None, {self._enc_input: pixel_values.astype(np.float32)})[0]
        return enc.astype(self._dtype, copy=False)

    def _greedy(self, enc: np.ndarray, max_tokens: int) -> list[tuple[list[int], float]]:
        b = enc.shape[0]
        ids = np.full((b, 1), self.start_id, dtype=np.int64)
        past = self._empty_past(b, enc.shape[1])
        logits, past = self._step(ids, enc, past, use_cache=False)
        seqs: list[list[int]] = [[] for _ in range(b)]
        logp_sum = np.zeros(b, dtype=np.float64)
        done = np.zeros(b, dtype=bool)
        for _ in range(max_tokens):
            lp = _log_softmax(logits)
            nxt = lp.argmax(axis=-1)
            for i in range(b):
                if done[i]:
                    continue
                tok = int(nxt[i])
                logp_sum[i] += float(lp[i, tok])
                if tok == self.eos_id:
                    done[i] = True
                    continue
                seqs[i].append(tok)
                cut = _repetition_cut(seqs[i]) if len(seqs[i]) % 25 == 0 else None
                if cut is not None:
                    seqs[i] = seqs[i][:cut]
                    done[i] = True
            if done.all():
                break
            step_ids = np.where(done, self.pad_id, nxt).reshape(b, 1)
            logits, past = self._step(step_ids, enc, past, use_cache=True)
        res = []
        for i in range(b):
            n = max(len(seqs[i]) + 1, 1)
            res.append((seqs[i], float(np.exp(logp_sum[i] / n))))
        return res

    def _beam(self, enc: np.ndarray, k: int, max_tokens: int, length_penalty: float = 1.0):
        """Beam search for a single image (enc: [1, S, D])."""
        past = self._empty_past(1, enc.shape[1])
        logits, past = self._step(np.array([[self.start_id]]), enc, past, use_cache=False)
        lp = _log_softmax(logits)[0]
        top = np.argsort(-lp)[: 2 * k]
        finished: list[tuple[float, list[int], float]] = []  # (norm score, tokens, sum logp)
        beams: list[tuple[list[int], float]] = []
        for t in top:
            t = int(t)
            if t == self.eos_id:
                finished.append((float(lp[t]), [], float(lp[t])))
            elif len(beams) < k:
                beams.append(([t], float(lp[t])))
        if not beams:
            return [], float(np.exp(finished[0][2])) if finished else 0.0

        past = {n: np.repeat(v, len(beams), axis=0) for n, v in past.items()}
        enc_k = np.repeat(enc, len(beams), axis=0)

        for step in range(1, max_tokens):
            ids = np.array([[b[0][-1]] for b in beams], dtype=np.int64)
            if enc_k.shape[0] != len(beams):
                enc_k = np.repeat(enc, len(beams), axis=0)
            logits, past = self._step(ids, enc_k, past, use_cache=True)
            lp = _log_softmax(logits)  # [nb, V]
            scores = lp + np.array([b[1] for b in beams], dtype=np.float32)[:, None]
            flat = scores.reshape(-1)
            cand = np.argpartition(-flat, 2 * k)[: 2 * k]
            cand = cand[np.argsort(-flat[cand])]
            vocab = lp.shape[1]
            new_beams: list[tuple[list[int], float]] = []
            src: list[int] = []
            for c in cand:
                bi, tok = divmod(int(c), vocab)
                total = float(flat[c])
                toks = beams[bi][0]
                if tok == self.eos_id:
                    norm = total / ((len(toks) + 1) ** length_penalty)
                    finished.append((norm, toks, total))
                else:
                    new_toks = toks + [tok]
                    if len(new_toks) % 25 == 0:
                        cut = _repetition_cut(new_toks)
                        if cut is not None:
                            finished.append((total / (cut ** length_penalty) - 1.0, new_toks[:cut], total))
                            continue
                    new_beams.append((new_toks, total))
                    src.append(bi)
                if len(new_beams) == k:
                    break
            finished.sort(key=lambda x: -x[0])
            finished = finished[:k]
            if not new_beams:
                break
            if len(finished) >= k:
                best_running = max(b[1] for b in new_beams) / ((step + 1) ** length_penalty)
                if best_running <= finished[-1][0]:
                    break
            sel = np.array(src, dtype=np.int64)
            past = {n: v[sel] for n, v in past.items()}
            beams = new_beams
        if not finished:
            best = max(beams, key=lambda b: b[1])
            return best[0], float(np.exp(best[1] / max(len(best[0]), 1)))
        norm, toks, total = finished[0]
        return toks, float(np.exp(total / (len(toks) + 1)))

    # ------------------------------------------------------------------ public API
    def decode_tokens(self, toks: list[int]) -> str:
        return _clean_up_tokenization(self.tokenizer.decode(toks, skip_special_tokens=True))

    def predict(
        self,
        images: list,
        *,
        num_beams: int = 1,
        max_tokens: int = 1024,
        keep_style: bool = False,
    ) -> list[Prediction]:
        if not images:
            return []
        max_tokens = max(1, min(int(max_tokens), self.max_positions - 2))
        t0 = time.perf_counter()
        pils = [load_image(im) for im in images]
        pixel = np.stack([preprocess_texteller(p) for p in pils]).astype(np.float32)
        with self._lock:
            enc = self._encode(pixel)
            if num_beams <= 1:
                outs = self._greedy(enc, max_tokens)
            else:
                outs = [self._beam(enc[i : i + 1], num_beams, max_tokens) for i in range(enc.shape[0])]
        elapsed = (time.perf_counter() - t0) * 1000 / len(images)
        preds = []
        for toks, conf in outs:
            raw = self.decode_tokens(toks)
            preds.append(
                Prediction(
                    latex=postprocess(raw, keep_style=keep_style),
                    raw=raw,
                    confidence=round(conf, 4),
                    tokens=len(toks),
                    elapsed_ms=round(elapsed, 1),
                )
            )
        return preds
