"""Runtime configuration (environment variables, optionally loaded from a .env file)."""

from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def is_frozen() -> bool:
    """Return True when running from a PyInstaller bundle."""
    return bool(getattr(sys, "frozen", False))


def resource_root() -> Path:
    """Base directory containing bundled static assets (`web/`, `assets/`)."""
    if is_frozen():
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            return Path(meipass)
        return Path(sys.executable).resolve().parent
    return ROOT


def user_data_dir() -> Path:
    """OS-appropriate persistent user data directory for models and logs."""
    env = os.environ.get("ECT_DATA_DIR")
    if env:
        return Path(env)
    if sys.platform == "win32":
        base = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
        return base / "EasyCopyTex"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "EasyCopyTex"
    base = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local" / "share"))
    return base / "easycopytex"


def detect_model_kind(path: Path) -> str | None:
    """Inspect a directory and return `'pp_formulanet'`, `'texteller'`, or None if incomplete."""
    cfg_path = path / "config.json"
    tok_path = path / "tokenizer.json"
    if not (cfg_path.is_file() and tok_path.is_file()):
        return None
    try:
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return None
    mtype = cfg.get("model_type")
    if mtype == "pp_formulanet":
        has_enc = any((path / f).is_file() for f in ("encoder.int8.onnx", "encoder.onnx", "encoder_model.onnx"))
        has_dec = any((path / f).is_file() for f in ("decoder_model_merged.int8.onnx", "decoder_model_merged.onnx", "decoder.onnx"))
        return "pp_formulanet" if (has_enc and has_dec) else None

    has_enc = (path / "encoder_model.onnx").is_file() or (path / "encoder_model.int8.onnx").is_file()
    has_dec = (path / "decoder_model_merged.onnx").is_file() or (path / "decoder_model_merged.int8.onnx").is_file()
    return "texteller" if (has_enc and has_dec) else None


def _has_model_files(path: Path) -> bool:
    return detect_model_kind(path) is not None


def default_models_root() -> Path:
    """Base `models/` folder containing `pp_formulanet/` and/or `texteller/`."""
    env_root = os.environ.get("ECT_MODELS_ROOT")
    if env_root:
        return Path(env_root)
    env_dir = os.environ.get("ECT_MODEL_DIR")
    if env_dir:
        p = Path(env_dir)
        if p.name in ("pp_formulanet", "texteller"):
            return p.parent
        return p
    if is_frozen():
        exe_models = Path(sys.executable).resolve().parent / "models"
        if any(detect_model_kind(exe_models / sub) is not None for sub in ("pp_formulanet", "texteller")):
            return exe_models
        return user_data_dir() / "models"
    return ROOT / "models"


def default_model_dir() -> Path:
    """Resolve the legacy single-model directory (supports `ECT_MODEL_DIR` override)."""
    env = os.environ.get("ECT_MODEL_DIR")
    if env:
        return Path(env)
    root = default_models_root()
    for sub in ("pp_formulanet", "texteller"):
        cand = root / sub
        if detect_model_kind(cand) is not None:
            return cand
    return root / "pp_formulanet"


def _load_dotenv() -> None:
    candidates = [Path(os.environ["ECT_ENV_FILE"])] if "ECT_ENV_FILE" in os.environ else [
        (Path(sys.executable).resolve().parent / ".env") if is_frozen() else (ROOT / ".env"),
        user_data_dir() / ".env",
    ]
    for env in candidates:
        if not env.is_file():
            continue
        for line in env.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
        break


_load_dotenv()


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def _list(name: str) -> list[str]:
    return [x.strip() for x in os.environ.get(name, "").split(",") if x.strip()]


@dataclass
class Settings:
    models_root: Path = field(default_factory=default_models_root)
    model_dir: Path = field(default_factory=default_model_dir)
    default_engine: str = field(default_factory=lambda: os.environ.get("ECT_DEFAULT_ENGINE", "auto"))
    web_dir: Path = field(default_factory=lambda: Path(os.environ.get("ECT_WEB_DIR", resource_root() / "web")))
    host: str = field(default_factory=lambda: os.environ.get("ECT_HOST", "0.0.0.0"))
    port: int = field(default_factory=lambda: _int("ECT_PORT", 8000))
    threads: int = field(default_factory=lambda: _int("ECT_THREADS", 0))
    default_beams: int = field(default_factory=lambda: _int("ECT_NUM_BEAMS", 1))
    max_beams: int = field(default_factory=lambda: _int("ECT_MAX_BEAMS", 5))
    max_tokens: int = field(default_factory=lambda: _int("ECT_MAX_TOKENS", 1024))
    max_upload_mb: int = field(default_factory=lambda: _int("ECT_MAX_UPLOAD_MB", 10))
    max_batch: int = field(default_factory=lambda: _int("ECT_MAX_BATCH", 16))
    rate_limit_per_min: int = field(default_factory=lambda: _int("ECT_RATE_LIMIT", 60))
    api_keys: list[str] = field(default_factory=lambda: _list("ECT_API_KEYS"))
    cors_origins: list[str] = field(default_factory=lambda: _list("ECT_CORS_ORIGINS"))
    trust_proxy: bool = field(default_factory=lambda: os.environ.get("ECT_TRUST_PROXY", "0") in ("1", "true", "yes"))
    lazy_load: bool = field(default_factory=lambda: os.environ.get("ECT_LAZY_LOAD", "0") in ("1", "true", "yes"))
    vlm_base_url: str = field(default_factory=lambda: os.environ.get("ECT_VLM_BASE_URL", ""))
    vlm_api_key: str = field(default_factory=lambda: os.environ.get("ECT_VLM_API_KEY", ""))
    vlm_model: str = field(default_factory=lambda: os.environ.get("ECT_VLM_MODEL", ""))
