"""Runtime configuration (environment variables, optionally loaded from a .env file)."""

from __future__ import annotations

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


def _has_model_files(path: Path) -> bool:
    has_enc = (path / "encoder_model.onnx").is_file() or (path / "encoder_model.int8.onnx").is_file()
    has_dec = (path / "decoder_model_merged.onnx").is_file() or (path / "decoder_model_merged.int8.onnx").is_file()
    return has_enc and has_dec and (path / "config.json").is_file() and (path / "tokenizer.json").is_file()


def default_model_dir() -> Path:
    """Resolve model directory with priority:
    1. ECT_MODEL_DIR env var
    2. Portable `<exe_dir>/models/texteller` (when frozen and already populated)
    3. Development `<repo>/models/texteller` (when running from source)
    4. OS user data dir (`%LOCALAPPDATA%\\EasyCopyTex\\models\\texteller`, etc.)
    """
    env = os.environ.get("ECT_MODEL_DIR")
    if env:
        return Path(env)
    if is_frozen():
        portable = Path(sys.executable).resolve().parent / "models" / "texteller"
        if _has_model_files(portable):
            return portable
        return user_data_dir() / "models" / "texteller"
    return ROOT / "models" / "texteller"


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
    model_dir: Path = field(default_factory=default_model_dir)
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
