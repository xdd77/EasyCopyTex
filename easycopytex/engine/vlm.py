"""Optional OpenAI-compatible Vision LLM engine (Ollama, DashScope, SiliconFlow, OpenRouter, etc.)."""

from __future__ import annotations

import base64
import io
import json
import re
import time
import urllib.error
import urllib.request

from .base import Prediction
from .postprocess import check_latex_syntax, postprocess
from .preprocess import load_image

_PROMPT = (
    "Transcribe the mathematical formula(s) in this image into pure LaTeX. "
    "Output ONLY the LaTeX expression itself — no surrounding $ or $$ delimiters, "
    "no markdown code fences, and no explanations. Use \\text{...} for any Chinese or English words."
)


class VlmError(RuntimeError):
    """Raised when an external VLM API call fails."""


def _clean_vlm_output(text: str) -> str:
    s = (text or "").strip()
    # Remove markdown ```latex ... ``` fences
    s = re.sub(r"^```(?:latex|tex|math)?\s*", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s*```$", "", s)
    s = s.strip()
    if s.startswith(r"\[") and s.endswith(r"\]"):
        s = s[2:-2].strip()
    elif s.startswith("$$") and s.endswith("$$") and len(s) > 4:
        s = s[2:-2].strip()
    elif s.startswith("$") and s.endswith("$") and len(s) > 2 and "$" not in s[1:-1]:
        s = s[1:-1].strip()
    return s


def predict_vlm(
    images: list,
    *,
    base_url: str,
    api_key: str,
    model: str,
    keep_style: bool = False,
    timeout: int = 60,
) -> list[Prediction]:
    if not images:
        return []
    base = (base_url or "").strip().rstrip("/")
    if not base:
        raise VlmError("VLM Base URL is required")
    if not model:
        raise VlmError("VLM model name is required")
    endpoint = base if base.endswith("/chat/completions") else f"{base}/chat/completions"

    preds: list[Prediction] = []
    for im in images:
        t0 = time.perf_counter()
        pil = load_image(im)
        buf = io.BytesIO()
        pil.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")

        payload = {
            "model": model,
            "temperature": 0.0,
            "max_tokens": 1024,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": _PROMPT},
                        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}},
                    ],
                }
            ],
        }
        headers = {"Content-Type": "application/json", "User-Agent": "EasyCopyTex/2.0"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"

        req = urllib.request.Request(endpoint, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="replace")[:300]
            raise VlmError(f"VLM HTTP {e.code}: {detail}") from e
        except Exception as e:  # noqa: BLE001
            raise VlmError(f"VLM request failed: {e}") from e

        try:
            raw = data["choices"][0]["message"]["content"]
            if isinstance(raw, list):
                raw = "".join(part.get("text", "") for part in raw if isinstance(part, dict))
        except (KeyError, IndexError, TypeError) as e:
            raise VlmError(f"Unexpected VLM response shape: {data}") from e

        cleaned = _clean_vlm_output(raw)
        latex = postprocess(cleaned, keep_style=keep_style)
        toks = int(data.get("usage", {}).get("completion_tokens") or len(cleaned.split()))
        preds.append(
            Prediction(
                latex=latex,
                raw=raw,
                confidence=None,
                tokens=toks,
                elapsed_ms=round((time.perf_counter() - t0) * 1000, 1),
                engine=f"vlm:{model}",
                warnings=check_latex_syntax(latex),
            )
        )
    return preds
