"""Pure ONNX Runtime inference for PP-FormulaNet_plus-L (768x768 Vary ViT + 8-layer decoder).

Zero PyTorch / transformers / PaddlePaddle dependency: runs directly on ONNX Runtime
with KV-cache and supports both in-graph argmax decoders (e.g. ningpp/PP-FormulaNet_plus-L-ONNX)
and standard logits decoders.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from .base import Prediction, first_not_none, log_softmax, repetition_cut
from .postprocess import check_latex_syntax, postprocess
from .preprocess import load_image, preprocess_pp_formulanet

log = logging.getLogger(__name__)


class PPFormulaNetOnnx:
    """Thread-safe PP-FormulaNet_plus-L recogniser on ONNX Runtime."""

    engine_id = "pp_formulanet"

    def __init__(
        self,
        model_dir: str | os.PathLike,
        *,
        threads: int = 0,
        providers: list[str] | None = None,
    ) -> None:
        model_dir = Path(model_dir)
        self.model_dir = model_dir
        encoder_path = self._pick(model_dir, ("encoder.int8.onnx", "encoder.onnx", "encoder_model.onnx"))
        decoder_path = self._pick(model_dir, ("decoder_model_merged.int8.onnx", "decoder_model_merged.onnx", "decoder.onnx"))

        cfg = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))
        gen_path = model_dir / "generation_config.json"
        gen_cfg = json.loads(gen_path.read_text(encoding="utf-8")) if gen_path.is_file() else {}
        text_cfg = cfg.get("text_config", {})

        self.num_layers = int(first_not_none(text_cfg.get("decoder_layers"), text_cfg.get("num_hidden_layers"), default=8))
        self.num_heads = int(first_not_none(text_cfg.get("decoder_attention_heads"), text_cfg.get("num_attention_heads"), default=16))
        d_model = int(first_not_none(text_cfg.get("d_model"), text_cfg.get("hidden_size"), default=512))
        self.head_dim = int(first_not_none(text_cfg.get("head_dim"), default=d_model // self.num_heads))
        self.start_id = first_not_none(
            gen_cfg.get("decoder_start_token_id"),
            text_cfg.get("decoder_start_token_id"),
            gen_cfg.get("bos_token_id"),
            text_cfg.get("bos_token_id"),
            default=2,
        )
        self.eos_id = first_not_none(gen_cfg.get("eos_token_id"), text_cfg.get("eos_token_id"), default=2)
        self.pad_id = first_not_none(gen_cfg.get("pad_token_id"), text_cfg.get("pad_token_id"), default=1)
        self.model_max_length = int(first_not_none(gen_cfg.get("max_length"), text_cfg.get("max_position_embeddings"), default=1536))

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
        self.encoder_file = encoder_path.name
        self.decoder_file = decoder_path.name
        self.providers = self.decoder.get_providers()
        log.info(
            "Loaded PP-FormulaNet (%s + %s) on %s in %.1fs",
            self.encoder_file, self.decoder_file, self.providers[0], time.perf_counter() - t0,
        )

        self.tokenizer = Tokenizer.from_file(str(model_dir / "tokenizer.json"))

        self._enc_input = self.encoder.get_inputs()[0].name
        dec_ins = self.decoder.get_inputs()
        dec_in_map = {i.name: i for i in dec_ins}
        self._ids_name = "ids" if "ids" in dec_in_map else "input_ids"
        self._enc_hid_name = "enc" if "enc" in dec_in_map else "encoder_hidden_states"
        self._past_names = [i.name for i in dec_ins if i.name.startswith("past")]
        self._has_cache_branch = "use_cache_branch" in dec_in_map

        dec_outs = self.decoder.get_outputs()
        self._out_names = [o.name for o in dec_outs]
        self._outputs_token_ids = "int" in dec_outs[0].type
        self._enc_dtype = np.float16 if "float16" in dec_in_map[self._enc_hid_name].type else np.float32
        self._kv_dtype = np.float16 if (self._past_names and "float16" in dec_in_map[self._past_names[0]].type) else np.float32
        self._lock = threading.Semaphore(int(os.environ.get("ECT_MAX_PARALLEL", "2")))

    @staticmethod
    def _pick(model_dir: Path, candidates: tuple[str, ...]) -> Path:
        prec = os.environ.get("ECT_PRECISION", "auto").lower()
        if prec == "fp32":
            ordered = [c for c in candidates if ".int8." not in c]
        elif prec == "int8":
            ordered = [c for c in candidates if ".int8." in c] + [c for c in candidates if ".int8." not in c]
        else:
            # Default to FP32 when both exist so accuracy stays at SOTA; fall back to INT8 if only INT8 is present.
            ordered = [c for c in candidates if ".int8." not in c] + [c for c in candidates if ".int8." in c]
        for name in ordered:
            p = model_dir / name
            if p.is_file():
                return p
        raise FileNotFoundError(f"Missing PP-FormulaNet ONNX file ({candidates}) in {model_dir}")

    def _empty_past(self, batch: int) -> list[np.ndarray]:
        return [np.zeros((batch, self.num_heads, 0, self.head_dim), dtype=self._kv_dtype) for _ in self._past_names]

    def _decode_one(self, enc_single: np.ndarray, max_tokens: int) -> tuple[list[int], float | None]:
        past = self._empty_past(1)
        tok = self.start_id
        generated: list[int] = []
        logp_sum = 0.0
        steps = min(max_tokens, self.model_max_length - 1)

        for step in range(steps):
            feeds: dict[str, np.ndarray] = {
                self._ids_name: np.array([[tok]], dtype=np.int64),
                self._enc_hid_name: enc_single,
            }
            for name, arr in zip(self._past_names, past):
                feeds[name] = arr
            if self._has_cache_branch:
                feeds["use_cache_branch"] = np.array([step > 0], dtype=bool)

            outs = self.decoder.run(None, feeds)
            if self._outputs_token_ids:
                nxt = int(outs[0].reshape(-1)[0])
            else:
                logits = outs[0][:, -1, :]
                lp = log_softmax(logits)[0]
                nxt = int(lp.argmax())
                logp_sum += float(lp[nxt])

            if step > 0 and nxt == self.eos_id:
                break
            generated.append(nxt)
            tok = nxt

            # Only reuse self-KV slots if decoder outputs fewer tensors or matches _past_names
            new_past = list(outs[1:])
            if len(new_past) == len(self._past_names):
                past = new_past
            else:
                # Filter to self-KV if merged outputs include encoder cross-KV
                past = new_past[: len(self._past_names)]

            if len(generated) % 25 == 0:
                cut = repetition_cut(generated)
                if cut is not None:
                    generated = generated[:cut]
                    break

        conf = None if self._outputs_token_ids else round(float(np.exp(logp_sum / max(len(generated) + 1, 1))), 4)
        return generated, conf

    def predict(
        self,
        images: list,
        *,
        num_beams: int = 1,  # noqa: ARG002  (greedy KV-cache; argmax ONNX decoder)
        max_tokens: int = 1024,
        keep_style: bool = False,
        enhance: bool = False,
    ) -> list[Prediction]:
        if not images:
            return []
        t0 = time.perf_counter()
        pils = [load_image(im) for im in images]
        preds: list[Prediction] = []
        with self._lock:
            for pil in pils:
                pv = preprocess_pp_formulanet(pil, enhance=enhance)[None, ...]
                enc_out = self.encoder.run(None, {self._enc_input: pv})[0].astype(self._enc_dtype, copy=False)
                toks, conf = self._decode_one(enc_out, max_tokens=max_tokens)
                raw = self.tokenizer.decode(toks, skip_special_tokens=True)
                latex = postprocess(raw, keep_style=keep_style)
                elapsed = (time.perf_counter() - t0) * 1000 / len(pils)
                preds.append(
                    Prediction(
                        latex=latex,
                        raw=raw,
                        confidence=conf,
                        tokens=len(toks),
                        elapsed_ms=round(elapsed, 1),
                        engine=self.engine_id,
                        warnings=check_latex_syntax(latex),
                    )
                )
        return preds
