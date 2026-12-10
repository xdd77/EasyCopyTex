"""Command-line interface for EasyCopyTex.

Subcommands:
    easycopytex serve       Start the Web UI + REST API server
    easycopytex download    Download TexTeller ONNX weights (supports --mirror)
    easycopytex quantize    Generate dynamic INT8 ONNX weights
    easycopytex recognize   Recognise one or more formula images from the terminal
    easycopytex watch       Watch the OS clipboard for screenshots and auto-recognise
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from . import __version__
from .config import ROOT, Settings


def _default_model_dir() -> Path:
    return Settings().model_dir


def _has_model(model_dir: Path) -> bool:
    has_enc = (model_dir / "encoder_model.onnx").is_file() or (model_dir / "encoder_model.int8.onnx").is_file()
    has_dec = (model_dir / "decoder_model_merged.onnx").is_file() or (model_dir / "decoder_model_merged.int8.onnx").is_file()
    return has_enc and has_dec and (model_dir / "tokenizer.json").is_file() and (model_dir / "config.json").is_file()


def _copy_to_clipboard(text: str) -> bool:
    """Copy Unicode text to the system clipboard without external dependencies."""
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


def _format_output(latex: str, fmt: str) -> str:
    if fmt == "inline":
        return f"${latex}$"
    if fmt == "display":
        return f"$$\n{latex}\n$$"
    return latex


def cmd_download(args: argparse.Namespace) -> int:
    from .download import download

    download(args.model_dir, mirror=args.mirror, connections=args.connections)
    return 0


def cmd_quantize(args: argparse.Namespace) -> int:
    from .quantize import quantize_models

    quantize_models(args.model_dir, force=args.force)
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    import uvicorn

    model_dir = Path(args.model_dir)
    if not _has_model(model_dir):
        if args.auto_download:
            from .download import download

            download(model_dir, mirror=args.mirror)
        else:
            print(
                f"Model files not found in {model_dir}.\n"
                f"Run one of:\n"
                f"  python -m easycopytex download            (global)\n"
                f"  python -m easycopytex download --mirror   (mainland China / hf-mirror.com)\n",
                file=sys.stderr,
            )
            return 1

    os.environ["ECT_MODEL_DIR"] = str(model_dir)
    os.environ["ECT_HOST"] = args.host
    os.environ["ECT_PORT"] = str(args.port)
    os.environ["ECT_NUM_BEAMS"] = str(args.beams)
    os.environ["ECT_THREADS"] = str(args.threads)
    os.environ["ECT_PRECISION"] = args.precision

    print(f"Starting EasyCopyTex v{__version__} at http://{args.host}:{args.port} (model: {model_dir})")
    uvicorn.run(
        "easycopytex.server.app:create_app",
        factory=True,
        host=args.host,
        port=args.port,
        reload=args.reload,
        log_level=args.log_level,
    )
    return 0


def cmd_recognize(args: argparse.Namespace) -> int:
    from .engine import TexTellerOnnx

    model_dir = Path(args.model_dir)
    if not _has_model(model_dir):
        print(f"Model files not found in {model_dir}. Run `python -m easycopytex download` first.", file=sys.stderr)
        return 1

    os.environ["ECT_PRECISION"] = args.precision
    model = TexTellerOnnx(model_dir, threads=args.threads)

    payloads = []
    paths = []
    for p in args.images:
        fp = Path(p)
        if not fp.is_file():
            print(f"File not found: {fp}", file=sys.stderr)
            return 1
        paths.append(str(fp))
        payloads.append(fp.read_bytes())

    preds = model.predict(payloads, num_beams=args.beams, keep_style=args.keep_style)

    if args.json:
        out = [
            {
                "file": path,
                "latex": pred.latex,
                "confidence": pred.confidence,
                "tokens": pred.tokens,
                "elapsed_ms": pred.elapsed_ms,
            }
            for path, pred in zip(paths, preds)
        ]
        print(json.dumps(out if len(out) > 1 else out[0], ensure_ascii=False, indent=2))
    else:
        for path, pred in zip(paths, preds):
            if len(preds) > 1:
                print(f"=== {path} (conf={pred.confidence:.2%}, {pred.elapsed_ms:.0f} ms) ===")
            print(_format_output(pred.latex, args.format))

    if args.copy and preds:
        joined = "\n\n".join(_format_output(p.latex, args.format) for p in preds)
        if _copy_to_clipboard(joined):
            print("[Copied to clipboard]", file=sys.stderr)
        else:
            print("[Warning: failed to copy to clipboard]", file=sys.stderr)
    return 0


def cmd_watch(args: argparse.Namespace) -> int:
    from PIL import Image, ImageGrab

    from .engine import TexTellerOnnx

    model_dir = Path(args.model_dir)
    if not _has_model(model_dir):
        print(f"Model files not found in {model_dir}. Run `python -m easycopytex download` first.", file=sys.stderr)
        return 1

    os.environ["ECT_PRECISION"] = args.precision
    model = TexTellerOnnx(model_dir, threads=args.threads)
    print(
        f"Clipboard watcher active (beams={args.beams}, format={args.format}).\n"
        f"Take a screenshot (e.g. Win+Shift+S / Cmd+Ctrl+Shift+4) to recognise automatically. Ctrl+C to stop."
    )

    last_hash: str | None = None
    try:
        while True:
            try:
                clip = ImageGrab.grabclipboard()
            except Exception:  # noqa: BLE001
                clip = None

            img: Image.Image | None = None
            if isinstance(clip, Image.Image):
                img = clip
            elif isinstance(clip, list) and clip:
                first = Path(clip[0])
                if first.is_file() and first.suffix.lower() in {".png", ".jpg", ".jpeg", ".bmp", ".webp"}:
                    try:
                        img = Image.open(first)
                        img.load()
                    except Exception:  # noqa: BLE001
                        img = None

            if img is not None:
                buf = io.BytesIO()
                img.convert("RGB").save(buf, format="PNG")
                raw = buf.getvalue()
                digest = hashlib.sha256(raw).hexdigest()
                if digest != last_hash:
                    last_hash = digest
                    pred = model.predict([raw], num_beams=args.beams, keep_style=args.keep_style)[0]
                    formatted = _format_output(pred.latex, args.format)
                    copied = _copy_to_clipboard(formatted)
                    status = "copied" if copied else "ready"
                    print(f"\n[{status} | conf={pred.confidence:.1%} | {pred.elapsed_ms:.0f} ms]\n{formatted}")

            time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nStopped.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="easycopytex", description="Open-source formula recognition → LaTeX / Word")
    ap.add_argument("--version", action="version", version=f"easycopytex {__version__}")
    sub = ap.add_subparsers(dest="command", required=True)

    s_serve = sub.add_parser("serve", help="Run the web UI and REST API server")
    s_serve.add_argument("--host", default=os.environ.get("ECT_HOST", "0.0.0.0"))
    s_serve.add_argument("--port", type=int, default=int(os.environ.get("ECT_PORT", "8000")))
    s_serve.add_argument("--model-dir", default=str(_default_model_dir()))
    s_serve.add_argument("--beams", type=int, default=int(os.environ.get("ECT_NUM_BEAMS", "1")))
    s_serve.add_argument("--threads", type=int, default=int(os.environ.get("ECT_THREADS", "0")))
    s_serve.add_argument("--precision", default=os.environ.get("ECT_PRECISION", "auto"), choices=["auto", "fp32", "int8"])
    s_serve.add_argument("--reload", action="store_true")
    s_serve.add_argument("--auto-download", action="store_true")
    s_serve.add_argument("--mirror", action="store_true", help="Use hf-mirror.com when auto-downloading")
    s_serve.add_argument("--log-level", default="info")
    s_serve.set_defaults(func=cmd_serve)

    s_dl = sub.add_parser("download", help="Download TexTeller ONNX weights from Hugging Face")
    s_dl.add_argument("--model-dir", default=str(_default_model_dir()))
    s_dl.add_argument("--mirror", action="store_true", help="Download from https://hf-mirror.com")
    s_dl.add_argument("--connections", type=int, default=16)
    s_dl.set_defaults(func=cmd_download)

    s_q = sub.add_parser("quantize", help="Quantize ONNX models to dynamic INT8")
    s_q.add_argument("--model-dir", default=str(_default_model_dir()))
    s_q.add_argument("--force", action="store_true")
    s_q.set_defaults(func=cmd_quantize)

    s_rec = sub.add_parser("recognize", help="Recognise formula image(s) from the CLI")
    s_rec.add_argument("images", nargs="+")
    s_rec.add_argument("--model-dir", default=str(_default_model_dir()))
    s_rec.add_argument("--beams", type=int, default=1)
    s_rec.add_argument("--threads", type=int, default=0)
    s_rec.add_argument("--precision", default="auto", choices=["auto", "fp32", "int8"])
    s_rec.add_argument("--keep-style", action="store_true")
    s_rec.add_argument("--format", default="latex", choices=["latex", "inline", "display"])
    s_rec.add_argument("--json", action="store_true")
    s_rec.add_argument("--copy", action="store_true", help="Copy output to clipboard")
    s_rec.set_defaults(func=cmd_recognize)

    s_watch = sub.add_parser("watch", help="Watch clipboard for formula screenshots")
    s_watch.add_argument("--model-dir", default=str(_default_model_dir()))
    s_watch.add_argument("--beams", type=int, default=1)
    s_watch.add_argument("--threads", type=int, default=0)
    s_watch.add_argument("--precision", default="auto", choices=["auto", "fp32", "int8"])
    s_watch.add_argument("--keep-style", action="store_true")
    s_watch.add_argument("--format", default="latex", choices=["latex", "inline", "display"])
    s_watch.add_argument("--interval", type=float, default=0.6)
    s_watch.set_defaults(func=cmd_watch)

    return ap


def main(argv: list[str] | None = None) -> int:
    # Ensure ROOT is importable if launched directly
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    ap = build_parser()
    args = ap.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
