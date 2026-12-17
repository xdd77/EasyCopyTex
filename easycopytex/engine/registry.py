"""Multi-engine registry, lazy switching, and syntax-aware smart auto-retry."""

from __future__ import annotations

import inspect
import logging
import os
import threading
from pathlib import Path

from ..config import Settings, detect_model_kind
from ..download import DEFAULT_MODEL_ID, MODEL_CATALOG
from .base import FormulaEngine, Prediction
from .postprocess import check_latex_syntax
from .pp_formulanet import PPFormulaNetOnnx
from .texteller_onnx import TexTellerOnnx
from .vlm import predict_vlm

log = logging.getLogger(__name__)


def load_engine_from_dir(model_dir: Path, *, threads: int = 0) -> FormulaEngine:
    """Instantiate the appropriate ONNX engine (`PPFormulaNetOnnx` or `TexTellerOnnx`) for `model_dir`."""
    kind = detect_model_kind(model_dir)
    if kind == "pp_formulanet":
        return PPFormulaNetOnnx(model_dir, threads=threads)
    if kind == "texteller":
        return TexTellerOnnx(model_dir, threads=threads)
    raise FileNotFoundError(f"No complete ONNX formula model found in {model_dir}")


class EngineManager:
    """Manages local ONNX models (`pp_formulanet`, `texteller`), switching, and smart auto-retry."""

    def __init__(self, settings: Settings, preloaded: FormulaEngine | None = None) -> None:
        self.settings = settings
        self._lock = threading.Lock()
        self._engines: dict[str, FormulaEngine] = {}
        self._active_id: str | None = None
        if preloaded is not None:
            eid = getattr(preloaded, "engine_id", "texteller")
            self._engines[eid] = preloaded
            self._active_id = eid

    def default_target_id(self) -> str:
        if self.settings.default_engine in MODEL_CATALOG:
            return self.settings.default_engine
        return DEFAULT_MODEL_ID

    def model_dir_for(self, model_id: str | None = None) -> Path:
        mid = model_id or self.default_target_id()
        # Support explicit legacy ECT_MODEL_DIR pointing straight at a model directory
        if detect_model_kind(self.settings.model_dir) == mid:
            return self.settings.model_dir
        sub = MODEL_CATALOG.get(mid, {}).get("dir_name", mid)
        return self.settings.models_root / sub

    def is_ready(self, model_id: str | None) -> bool:
        if not model_id:
            return False
        return model_id in self._engines or detect_model_kind(self.model_dir_for(model_id)) == model_id

    def available_models(self) -> list[str]:
        return [mid for mid in MODEL_CATALOG if self.is_ready(mid)]

    def active_id(self) -> str:
        if self._active_id and (self._active_id in self._engines or self.is_ready(self._active_id)):
            return self._active_id
        if os.environ.get("ECT_MODEL_DIR") and self.settings.default_engine == "auto":
            explicit = detect_model_kind(self.settings.model_dir)
            if explicit:
                return explicit
        pref = self.settings.default_engine
        if pref in MODEL_CATALOG and self.is_ready(pref):
            return pref
        for mid in (DEFAULT_MODEL_ID, "texteller"):
            if self.is_ready(mid):
                return mid
        if self._engines:
            return next(iter(self._engines))
        return self.default_target_id()

    def active_engine(self) -> FormulaEngine | None:
        aid = self.active_id()
        return self._engines.get(aid) if aid else None

    def catalog(self) -> list[dict]:
        active = self.active_id()
        items: list[dict] = []
        for mid, meta in MODEL_CATALOG.items():
            items.append(
                {
                    "id": mid,
                    "name": meta.get("name", mid),
                    "label_zh": meta.get("label_zh", meta.get("name", mid)),
                    "label_en": meta.get("label_en", meta.get("name", mid)),
                    "description": meta.get("description", ""),
                    "license": meta.get("license", "Apache-2.0"),
                    "size_mb": meta.get("size_mb", 0),
                    "dir": str(self.model_dir_for(mid)),
                    "ready": self.is_ready(mid),
                    "loaded": mid in self._engines,
                    "active": mid == active,
                }
            )
        return items

    def select(self, model_id: str) -> FormulaEngine:
        if model_id not in MODEL_CATALOG:
            raise ValueError(f"Unknown model: {model_id}")
        if not self.is_ready(model_id) and model_id not in self._engines:
            raise FileNotFoundError(f"Model {model_id} is not downloaded in {self.model_dir_for(model_id)}")
        with self._lock:
            self._active_id = model_id
            return self._get_or_load_locked(model_id)

    def get_engine(self, engine_id: str | None = None) -> FormulaEngine:
        target = engine_id if (engine_id and engine_id != "auto") else self.active_id()
        if not target:
            raise FileNotFoundError(f"No formula model downloaded yet under {self.settings.models_root}")
        with self._lock:
            self._active_id = target
            return self._get_or_load_locked(target)

    def _get_or_load_locked(self, model_id: str) -> FormulaEngine:
        if model_id in self._engines:
            return self._engines[model_id]
        # Keep at most 1 heavy ONNX session loaded in memory at a time
        self._engines.clear()
        mdir = self.model_dir_for(model_id)
        eng = load_engine_from_dir(mdir, threads=self.settings.threads)
        self._engines[model_id] = eng
        return eng

    def warmup(self, model_id: str | None = None) -> None:
        from PIL import Image

        eng = self.get_engine(model_id)
        img = Image.new("RGB", (64, 32), "white")
        eng.predict([img], max_tokens=4)

    def predict(
        self,
        images: list,
        *,
        engine: str = "auto",
        num_beams: int = 1,
        max_tokens: int = 1024,
        keep_style: bool = False,
        enhance: bool = False,
        auto_retry: bool = True,
        vlm_base_url: str = "",
        vlm_api_key: str = "",
        vlm_model: str = "",
    ) -> list[Prediction]:
        if engine == "vlm":
            return predict_vlm(
                images,
                base_url=vlm_base_url or self.settings.vlm_base_url,
                api_key=vlm_api_key or self.settings.vlm_api_key,
                model=vlm_model or self.settings.vlm_model,
                keep_style=keep_style,
            )

        eng = self.get_engine(None if engine == "auto" else engine)
        sig = inspect.signature(eng.predict)
        accepts_enhance = "enhance" in sig.parameters or any(
            p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()
        )
        call_kwargs: dict = {
            "num_beams": num_beams,
            "max_tokens": max_tokens,
            "keep_style": keep_style,
        }
        if accepts_enhance:
            call_kwargs["enhance"] = enhance
        preds = eng.predict(images, **call_kwargs)
        if not auto_retry:
            return preds

        out: list[Prediction] = []
        for raw_img, p in zip(images, preds):
            warnings = p.warnings or check_latex_syntax(p.latex)
            needs_retry = bool(warnings) or (p.confidence is not None and p.confidence < 0.72)
            if not needs_retry:
                out.append(p)
                continue

            retry_kwargs = dict(call_kwargs)
            if getattr(eng, "engine_id", "") == "texteller":
                retry_kwargs["num_beams"] = max(num_beams, 3)
            if accepts_enhance:
                retry_kwargs["enhance"] = True
            retry = eng.predict([raw_img], **retry_kwargs)[0]
            retry_warn = retry.warnings or check_latex_syntax(retry.latex)
            # Prefer fewer syntax warnings; break ties with higher confidence
            better = len(retry_warn) < len(warnings) or (
                len(retry_warn) == len(warnings)
                and (retry.confidence or 0.0) > (p.confidence or 0.0) + 0.03
            )
            chosen = retry if better else p
            chosen.elapsed_ms = round(p.elapsed_ms + retry.elapsed_ms, 1)
            out.append(chosen)
        return out
