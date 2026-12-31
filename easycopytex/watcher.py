"""OS clipboard helper and background screenshot watcher ("截图即进 Word")."""

from __future__ import annotations

import base64
import hashlib
import io
import logging
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Callable

from .mathml import latex_to_word_mathml

log = logging.getLogger(__name__)


def clipboard_supported() -> bool:
    if sys.platform in ("win32", "darwin"):
        return True
    return any(shutil.which(cmd) for cmd in ("wl-copy", "xclip", "xsel"))


def capture_supported() -> bool:
    """Return True when launching a native interactive OS screenshot region capture is supported."""
    if sys.platform in ("win32", "darwin"):
        return True
    return any(shutil.which(cmd) for cmd in ("flameshot", "gnome-screenshot", "spectacle", "xfce4-screenshooter"))


def trigger_system_screenshot() -> bool:
    """Launch the OS interactive screenshot snip tool so the user's snip lands on the clipboard."""
    try:
        if sys.platform == "win32":
            os.startfile("ms-screenclip:")  # noqa: S606
            return True
        if sys.platform == "darwin":
            subprocess.Popen(["screencapture", "-i", "-c"])
            return True
        for cmd in (
            ["flameshot", "gui"],
            ["gnome-screenshot", "-a", "-c"],
            ["spectacle", "-r", "-b", "-c"],
            ["xfce4-screenshooter", "-r", "-c"],
        ):
            if shutil.which(cmd[0]):
                subprocess.Popen(cmd)
                return True
    except Exception:  # noqa: BLE001
        log.exception("Failed to launch interactive OS screenshot tool")
    return False


def copy_to_clipboard(text: str) -> bool:
    """Copy Unicode text to the OS clipboard without external dependencies."""
    if sys.platform == "win32":
        import ctypes

        CF_UNICODETEXT = 13
        GMEM_MOVEABLE = 0x0002
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        kernel32.GlobalAlloc.argtypes = [ctypes.c_uint, ctypes.c_size_t]
        kernel32.GlobalAlloc.restype = ctypes.c_void_p
        kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
        kernel32.GlobalLock.restype = ctypes.c_void_p
        kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
        kernel32.GlobalFree.argtypes = [ctypes.c_void_p]
        user32.SetClipboardData.argtypes = [ctypes.c_uint, ctypes.c_void_p]
        user32.SetClipboardData.restype = ctypes.c_void_p

        data = text.encode("utf-16-le") + b"\x00\x00"
        if not user32.OpenClipboard(None):
            return False
        try:
            user32.EmptyClipboard()
            hmem = kernel32.GlobalAlloc(GMEM_MOVEABLE, len(data))
            if not hmem:
                return False
            ptr = kernel32.GlobalLock(hmem)
            if not ptr:
                kernel32.GlobalFree(hmem)
                return False
            ctypes.memmove(ptr, data, len(data))
            kernel32.GlobalUnlock(hmem)
            if not user32.SetClipboardData(CF_UNICODETEXT, hmem):
                kernel32.GlobalFree(hmem)
                return False
            return True
        finally:
            user32.CloseClipboard()

    if sys.platform == "darwin":
        subprocess.run(["pbcopy"], input=text.encode("utf-8"), check=True)
        return True

    for cmd in (["wl-copy"], ["xclip", "-selection", "clipboard"], ["xsel", "--clipboard", "--input"]):
        if shutil.which(cmd[0]):
            subprocess.run(cmd, input=text.encode("utf-8"), check=True)
            return True
    return False


def format_for_clipboard(latex: str, fmt: str) -> str:
    if fmt == "word":
        return latex_to_word_mathml(latex, display=True)
    if fmt == "inline":
        return f"${latex}$"
    if fmt == "display":
        return f"$$\n{latex}\n$$"
    return latex


def _grab_clipboard_png() -> tuple[bytes, str] | None:
    from PIL import Image, ImageGrab

    clip = ImageGrab.grabclipboard()
    img: Image.Image | None = None
    if isinstance(clip, Image.Image):
        img = clip
    elif isinstance(clip, list) and clip:
        first = Path(clip[0])
        if first.is_file() and first.suffix.lower() in {".png", ".jpg", ".jpeg", ".bmp", ".webp"}:
            img = Image.open(first)
            img.load()
    if img is None:
        return None
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="PNG")
    raw = buf.getvalue()
    return raw, hashlib.sha256(raw).hexdigest()


class ClipboardWatcher:
    """Polls OS clipboard for screenshots, recognises them, and writes Word MathML/LaTeX back."""

    def __init__(self, recognize_fn: Callable[[bytes], object], interval: float = 0.5) -> None:
        self._recognize_fn = recognize_fn
        self._interval = interval
        self._lock = threading.Lock()
        self._enabled = False
        self._format = "word"
        self._stop_evt = threading.Event()
        self._thread: threading.Thread | None = None
        self._last_hash: str | None = None
        self._seq = 0
        self._latest: dict | None = None
        self._on_change: Callable[[], None] | None = None
        self._on_result: Callable[[dict], None] | None = None

    def set_on_change(self, cb: Callable[[], None] | None) -> None:
        self._on_change = cb

    def set_on_result(self, cb: Callable[[dict], None] | None) -> None:
        """Register a callback invoked with a snapshot dict after every recognition attempt."""
        self._on_result = cb

    @property
    def enabled(self) -> bool:
        with self._lock:
            return self._enabled

    @property
    def fmt(self) -> str:
        with self._lock:
            return self._format

    def start(self, fmt: str | None = None) -> None:
        with self._lock:
            if fmt in ("word", "latex", "inline", "display"):
                self._format = fmt
            if self._enabled:
                return
            # Baseline current clipboard image so enabling doesn't re-trigger an old screenshot
            try:
                cur = _grab_clipboard_png()
                self._last_hash = cur[1] if cur else None
            except Exception:  # noqa: BLE001
                self._last_hash = None
            self._enabled = True
            self._stop_evt.clear()
            self._thread = threading.Thread(target=self._loop, daemon=True)
            self._thread.start()
        if self._on_change:
            self._on_change()

    def stop(self) -> None:
        with self._lock:
            self._enabled = False
            self._stop_evt.set()
            t = self._thread
            self._thread = None
        if t and t.is_alive() and t is not threading.current_thread():
            t.join(timeout=1.5)
        if self._on_change:
            self._on_change()

    def set_format(self, fmt: str) -> None:
        if fmt not in ("word", "latex", "inline", "display"):
            raise ValueError(f"Invalid format: {fmt}")
        with self._lock:
            self._format = fmt

    def status(self) -> dict:
        with self._lock:
            return {
                "supported": clipboard_supported(),
                "enabled": self._enabled,
                "format": self._format,
                "latest": self._latest,
            }

    def _loop(self) -> None:
        while not self._stop_evt.is_set():
            try:
                cur = _grab_clipboard_png()
                if cur is not None:
                    raw, digest = cur
                    if digest != self._last_hash:
                        self._last_hash = digest
                        self._handle_image(raw)
            except Exception:  # noqa: BLE001
                log.exception("clipboard watcher error")
            self._stop_evt.wait(self._interval)

    def _handle_image(self, raw: bytes) -> None:
        fmt = self.fmt
        snap: dict | None = None
        try:
            pred = self._recognize_fn(raw)
            payload = format_for_clipboard(pred.latex, fmt)  # type: ignore[attr-defined]
            copied = copy_to_clipboard(payload)
            thumb_b64 = base64.b64encode(raw).decode("ascii")
            with self._lock:
                self._seq += 1
                self._latest = {
                    "seq": self._seq,
                    "latex": pred.latex,  # type: ignore[attr-defined]
                    "engine": getattr(pred, "engine", ""),
                    "confidence": getattr(pred, "confidence", None),
                    "elapsed_ms": getattr(pred, "elapsed_ms", 0.0),
                    "warnings": getattr(pred, "warnings", []),
                    "format": fmt,
                    "copied": copied,
                    "image_b64": f"data:image/png;base64,{thumb_b64}",
                    "ts": int(time.time() * 1000),
                    "error": None,
                }
                snap = dict(self._latest)
        except Exception as e:  # noqa: BLE001
            log.exception("watcher recognition failed")
            with self._lock:
                self._seq += 1
                self._latest = {
                    "seq": self._seq,
                    "ts": int(time.time() * 1000),
                    "error": str(e),
                }
                snap = dict(self._latest)
        if snap is not None and self._on_result is not None:
            try:
                self._on_result(snap)
            except Exception:  # noqa: BLE001
                log.exception("watcher result callback failed")
