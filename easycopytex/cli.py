"""Command-line interface for EasyCopyTex.

Subcommands:
    easycopytex serve       Start the Web UI + REST API server
    easycopytex download    Download formula ONNX weights (supports --mirror)
    easycopytex quantize    Generate dynamic INT8 ONNX weights
    easycopytex recognize   Recognise one or more formula images from the terminal
    easycopytex watch       Watch the OS clipboard for screenshots and copy directly to Word/LaTeX
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

from . import __version__
from .config import ROOT, Settings, _has_model_files
from .watcher import ClipboardWatcher, copy_to_clipboard as _copy_to_clipboard, format_for_clipboard as _format_output


def _default_model_dir() -> Path:
    return Settings().model_dir


def _has_model(model_dir: Path) -> bool:
    return _has_model_files(model_dir)


def _apply_env(args: argparse.Namespace) -> Settings:
    if getattr(args, "model_dir", ""):
        os.environ["ECT_MODEL_DIR"] = str(Path(args.model_dir))
    if getattr(args, "engine", "") and args.engine not in ("auto", "vlm"):
        os.environ["ECT_DEFAULT_ENGINE"] = args.engine
    if getattr(args, "threads", 0):
        os.environ["ECT_THREADS"] = str(args.threads)
    if getattr(args, "precision", ""):
        os.environ["ECT_PRECISION"] = args.precision
    return Settings()


def cmd_download(args: argparse.Namespace) -> int:
    from .download import MODEL_CATALOG, download

    settings = Settings()
    targets = list(MODEL_CATALOG.keys()) if args.model == "all" else [args.model]
    for model_id in targets:
        if args.model_dir and len(targets) == 1:
            dest = Path(args.model_dir)
        else:
            dest = settings.models_root / model_id
        download(dest, mirror=args.mirror, connections=args.connections, model_id=model_id)
    return 0


def cmd_quantize(args: argparse.Namespace) -> int:
    from .quantize import quantize_models

    quantize_models(args.model_dir, force=args.force)
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    import uvicorn
    from .engine import EngineManager

    os.environ["ECT_HOST"] = args.host
    os.environ["ECT_PORT"] = str(args.port)
    os.environ["ECT_NUM_BEAMS"] = str(args.beams)
    settings = _apply_env(args)
    manager = EngineManager(settings)
    target_id = manager.active_id()
    model_dir = manager.model_dir_for(target_id)

    if not manager.is_ready(target_id):
        if args.auto_download:
            from .download import download

            download(model_dir, mirror=args.mirror, model_id=target_id)
        else:
            print(
                f"Model files not found in {model_dir}.\n"
                f"Run one of:\n"
                f"  python -m easycopytex download --model {target_id}            (global)\n"
                f"  python -m easycopytex download --model {target_id} --mirror   (mainland China / hf-mirror.com)\n",
                file=sys.stderr,
            )
            return 1

    print(f"Starting EasyCopyTex v{__version__} at http://{args.host}:{args.port} (engine={target_id}, dir={model_dir})")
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
    from .engine import EngineManager

    settings = _apply_env(args)
    manager = EngineManager(settings)

    payloads = []
    paths = []
    for p in args.images:
        fp = Path(p)
        if not fp.is_file():
            print(f"File not found: {fp}", file=sys.stderr)
            return 1
        paths.append(str(fp))
        payloads.append(fp.read_bytes())

    try:
        preds = manager.predict(
            payloads,
            engine=args.engine,
            num_beams=args.beams,
            keep_style=args.keep_style,
            enhance=args.enhance,
            vlm_base_url=args.vlm_base_url or settings.vlm_base_url,
            vlm_api_key=args.vlm_api_key or settings.vlm_api_key,
            vlm_model=args.vlm_model or settings.vlm_model,
        )
    except FileNotFoundError as exc:
        print(f"{exc}\nRun `python -m easycopytex download` first.", file=sys.stderr)
        return 1

    if args.json:
        out = [
            {
                "file": path,
                "latex": pred.latex,
                "confidence": pred.confidence,
                "tokens": pred.tokens,
                "elapsed_ms": pred.elapsed_ms,
                "engine": pred.engine,
                "warnings": pred.warnings,
            }
            for path, pred in zip(paths, preds)
        ]
        print(json.dumps(out if len(out) > 1 else out[0], ensure_ascii=False, indent=2))
    else:
        for path, pred in zip(paths, preds):
            if len(preds) > 1:
                conf_s = f"{pred.confidence:.2%}" if pred.confidence is not None else "n/a"
                print(f"=== {path} ({pred.engine}, conf={conf_s}, {pred.elapsed_ms:.0f} ms) ===")
            print(_format_output(pred.latex, args.format))

    if args.copy and preds:
        joined = "\n\n".join(_format_output(p.latex, args.format) for p in preds)
        if _copy_to_clipboard(joined):
            print("[Copied to clipboard]", file=sys.stderr)
        else:
            print("[Warning: failed to copy to clipboard]", file=sys.stderr)
    return 0


def cmd_watch(args: argparse.Namespace) -> int:
    from .engine import EngineManager

    settings = _apply_env(args)
    manager = EngineManager(settings)
    if args.engine != "vlm":
        target_id = manager.active_id() if args.engine == "auto" else args.engine
        if not manager.is_ready(target_id):
            print(
                f"Model files for '{target_id}' not found in {manager.model_dir_for(target_id)}. "
                f"Run `python -m easycopytex download --model {target_id}` first.",
                file=sys.stderr,
            )
            return 1
        manager.warmup(target_id)

    def recognize_once(raw: bytes):
        return manager.predict(
            [raw],
            engine=args.engine,
            num_beams=args.beams,
            keep_style=args.keep_style,
            enhance=args.enhance,
            vlm_base_url=args.vlm_base_url or settings.vlm_base_url,
            vlm_api_key=args.vlm_api_key or settings.vlm_api_key,
            vlm_model=args.vlm_model or settings.vlm_model,
        )[0]

    def on_change(item: dict) -> None:
        if item.get("error"):
            print(f"\n[error] {item['error']}", file=sys.stderr)
            return
        conf = item.get("confidence")
        conf_s = f"conf={conf:.1%}" if isinstance(conf, (int, float)) else "conf=n/a"
        status = f"copied->{item.get('format')}" if item.get("copied") else "ready"
        print(f"\n[{status} | {item.get('engine', '')} | {conf_s} | {item.get('elapsed_ms', 0):.0f} ms]\n{item.get('latex', '')}")

    watcher = ClipboardWatcher(recognize_once, interval=args.interval)
    watcher.set_on_change(on_change)
    print(
        f"Clipboard watcher active (engine={args.engine}, format={args.format}, enhance={args.enhance}).\n"
        f"Take a screenshot (Win+Shift+S / Cmd+Ctrl+Shift+4) to paste directly into Word/editor. Ctrl+C to stop."
    )
    watcher.start(fmt=args.format)
    try:
        while True:
            time.sleep(0.5)
    except KeyboardInterrupt:
        watcher.stop()
        print("\nStopped.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="easycopytex", description="Open-source formula recognition → LaTeX / Word")
    ap.add_argument("--version", action="version", version=f"easycopytex {__version__}")
    sub = ap.add_subparsers(dest="command", required=True)

    s_serve = sub.add_parser("serve", help="Run the web UI and REST API server")
    s_serve.add_argument("--host", default=os.environ.get("ECT_HOST", "0.0.0.0"))
    s_serve.add_argument("--port", type=int, default=int(os.environ.get("ECT_PORT", "8000")))
    s_serve.add_argument("--model-dir", default="")
    s_serve.add_argument("--engine", default=os.environ.get("ECT_DEFAULT_ENGINE", "pp_formulanet"), choices=["pp_formulanet", "texteller"])
    s_serve.add_argument("--beams", type=int, default=int(os.environ.get("ECT_NUM_BEAMS", "1")))
    s_serve.add_argument("--threads", type=int, default=int(os.environ.get("ECT_THREADS", "0")))
    s_serve.add_argument("--precision", default=os.environ.get("ECT_PRECISION", "auto"), choices=["auto", "fp32", "int8"])
    s_serve.add_argument("--reload", action="store_true")
    s_serve.add_argument("--auto-download", action="store_true")
    s_serve.add_argument("--mirror", action="store_true", help="Use hf-mirror.com when auto-downloading")
    s_serve.add_argument("--log-level", default="info")
    s_serve.set_defaults(func=cmd_serve)

    s_dl = sub.add_parser("download", help="Download formula ONNX weights from Hugging Face")
    s_dl.add_argument("--model", default="pp_formulanet", choices=["pp_formulanet", "texteller", "all"])
    s_dl.add_argument("--model-dir", default="")
    s_dl.add_argument("--mirror", action="store_true", help="Download from https://hf-mirror.com")
    s_dl.add_argument("--connections", type=int, default=16)
    s_dl.set_defaults(func=cmd_download)

    s_q = sub.add_parser("quantize", help="Quantize ONNX models to dynamic INT8")
    s_q.add_argument("--model-dir", default=str(_default_model_dir()))
    s_q.add_argument("--force", action="store_true")
    s_q.set_defaults(func=cmd_quantize)

    s_rec = sub.add_parser("recognize", help="Recognise formula image(s) from the CLI")
    s_rec.add_argument("images", nargs="+")
    s_rec.add_argument("--model-dir", default="")
    s_rec.add_argument("--engine", default="auto", choices=["auto", "pp_formulanet", "texteller", "vlm"])
    s_rec.add_argument("--enhance", action="store_true", help="Apply high-DPI binarization + contrast enhancement")
    s_rec.add_argument("--beams", type=int, default=1)
    s_rec.add_argument("--threads", type=int, default=0)
    s_rec.add_argument("--precision", default="auto", choices=["auto", "fp32", "int8"])
    s_rec.add_argument("--keep-style", action="store_true")
    s_rec.add_argument("--format", default="latex", choices=["word", "latex", "inline", "display"])
    s_rec.add_argument("--json", action="store_true")
    s_rec.add_argument("--copy", action="store_true", help="Copy output to clipboard")
    s_rec.add_argument("--vlm-base-url", default="")
    s_rec.add_argument("--vlm-api-key", default="")
    s_rec.add_argument("--vlm-model", default="")
    s_rec.set_defaults(func=cmd_recognize)

    s_watch = sub.add_parser("watch", help="Watch clipboard for formula screenshots")
    s_watch.add_argument("--model-dir", default="")
    s_watch.add_argument("--engine", default="auto", choices=["auto", "pp_formulanet", "texteller", "vlm"])
    s_watch.add_argument("--enhance", action="store_true")
    s_watch.add_argument("--beams", type=int, default=1)
    s_watch.add_argument("--threads", type=int, default=0)
    s_watch.add_argument("--precision", default="auto", choices=["auto", "fp32", "int8"])
    s_watch.add_argument("--keep-style", action="store_true")
    s_watch.add_argument("--format", default="word", choices=["word", "latex", "inline", "display"])
    s_watch.add_argument("--interval", type=float, default=0.5)
    s_watch.add_argument("--vlm-base-url", default="")
    s_watch.add_argument("--vlm-api-key", default="")
    s_watch.add_argument("--vlm-model", default="")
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
