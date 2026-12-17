"""Standalone desktop launcher for EasyCopyTex.

Starts an embedded FastAPI + ONNX server on localhost, opens a chromeless
Edge/Chrome app window (falling back to the default browser), and places a
control icon in the system tray.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

import uvicorn

from .config import Settings, resource_root, user_data_dir
from .server.app import create_app

_LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _writable_data_dir() -> Path | None:
    import tempfile

    for candidate in (user_data_dir(), Path(tempfile.gettempdir()) / "EasyCopyTex"):
        try:
            candidate.mkdir(parents=True, exist_ok=True)
            probe = candidate / ".write_probe"
            probe.write_text("", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return candidate
        except OSError:
            continue
    return None


def _setup_logging(data_dir: Path | None) -> Path | None:
    log_path: Path | None = (data_dir / "easycopytex.log") if data_dir is not None else None
    handlers: list[logging.Handler] = []
    if log_path is not None:
        try:
            handlers.append(logging.FileHandler(log_path, encoding="utf-8"))
            # In PyInstaller --windowed mode on Windows, stdout/stderr are None.
            if sys.stdout is None or sys.stderr is None:
                stream = open(log_path, "a", encoding="utf-8", buffering=1)
                if sys.stdout is None:
                    sys.stdout = stream
                if sys.stderr is None:
                    sys.stderr = stream
        except OSError:
            log_path = None
            handlers = [logging.NullHandler()]
    else:
        handlers.append(logging.NullHandler())

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        handlers=handlers,
    )
    return log_path


def _find_running_instance(instance_file: Path | None) -> str | None:
    if instance_file is None or not instance_file.is_file():
        return None
    try:
        info = json.loads(instance_file.read_text(encoding="utf-8"))
        existing_url = str(info.get("url", ""))
        if not existing_url.startswith("http://127.0.0.1:"):
            return None
        with _LOCAL_OPENER.open(f"{existing_url}/api/health", timeout=1.0) as r:
            if r.status == 200:
                return existing_url
    except Exception:  # noqa: BLE001
        return None
    return None


def _pick_port(preferred: int = 18765) -> int:
    for port in (preferred, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return int(s.getsockname()[1])
            except OSError:
                continue
    return 18765


def _find_chromium_app_browser() -> str | None:
    if sys.platform == "win32":
        candidates = [
            Path(os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)")) / "Microsoft/Edge/Application/msedge.exe",
            Path(os.environ.get("PROGRAMFILES", r"C:\Program Files")) / "Microsoft/Edge/Application/msedge.exe",
            Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft/Edge/Application/msedge.exe",
            Path(os.environ.get("PROGRAMFILES", r"C:\Program Files")) / "Google/Chrome/Application/chrome.exe",
            Path(os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)")) / "Google/Chrome/Application/chrome.exe",
            Path(os.environ.get("LOCALAPPDATA", "")) / "Google/Chrome/Application/chrome.exe",
        ]
        for p in candidates:
            if p.is_file():
                return str(p)
        return shutil.which("msedge") or shutil.which("chrome")
    if sys.platform == "darwin":
        for p in (
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ):
            if Path(p).is_file():
                return p
        return None
    for name in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge"):
        found = shutil.which(name)
        if found:
            return found
    return None


def _open_app_window(url: str) -> None:
    browser = _find_chromium_app_browser()
    if browser:
        try:
            kwargs: dict = {}
            if sys.platform == "win32":
                kwargs["creationflags"] = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
            subprocess.Popen(
                [browser, f"--app={url}", "--window-size=1280,860"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                **kwargs,
            )
            return
        except Exception:  # noqa: BLE001
            pass
    webbrowser.open(url)


def _open_folder(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)
    if sys.platform == "win32":
        os.startfile(str(path))  # noqa: S606
    elif sys.platform == "darwin":
        subprocess.Popen(["open", str(path)])
    else:
        subprocess.Popen(["xdg-open", str(path)])


def _wait_ready(url: str, timeout: float = 30.0) -> dict:
    deadline = time.monotonic() + timeout
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with _LOCAL_OPENER.open(f"{url}/api/health", timeout=2.0) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            last_err = e
            time.sleep(0.25)
    raise RuntimeError(f"Server did not become ready within {timeout}s: {last_err}")


def _load_tray_icon():
    from PIL import Image, ImageDraw

    icon_path = resource_root() / "assets" / "icon.png"
    if icon_path.is_file():
        return Image.open(icon_path)
    img = Image.new("RGBA", (64, 64), (37, 99, 235, 255))
    ImageDraw.Draw(img).rectangle([16, 16, 48, 48], outline=(255, 255, 255, 255), width=4)
    return img


def _run_smoke_test(url: str) -> int:
    health = _wait_ready(url, timeout=60.0)
    with _LOCAL_OPENER.open(f"{url}/api/model/status", timeout=5.0) as r:
        model_status = json.loads(r.read().decode("utf-8"))
    with _LOCAL_OPENER.open(f"{url}/api/models", timeout=5.0) as r:
        models_info = json.loads(r.read().decode("utf-8"))
    with _LOCAL_OPENER.open(f"{url}/", timeout=5.0) as r:
        html_ok = r.status == 200 and b"EasyCopyTex" in r.read(4096)

    rec_result = None
    if health.get("model_loaded"):
        sample = resource_root() / "web" / "samples" / "gaussian.png"
        if sample.is_file():
            req = urllib.request.Request(
                f"{url}/api/recognize",
                data=sample.read_bytes(),
                headers={"Content-Type": "image/png"},
                method="POST",
            )
            with _LOCAL_OPENER.open(req, timeout=30.0) as r:
                rec_result = json.loads(r.read().decode("utf-8"))

    report = {
        "health_status": health.get("status"),
        "active_model": health.get("active_model"),
        "model_loaded": health.get("model_loaded"),
        "model_dir": model_status.get("model_dir"),
        "models_count": len(models_info.get("models", [])),
        "html_ok": html_ok,
        "recognize": rec_result,
    }
    print(json.dumps(report, ensure_ascii=False))
    if not html_ok:
        return 1
    if health.get("model_loaded") and (not rec_result or r"\int" not in rec_result.get("latex", "")):
        return 1
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="easycopytex-desktop", description="EasyCopyTex Desktop Launcher")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--model-dir", default="")
    ap.add_argument("--no-window", action="store_true", help="Do not launch browser/app window or tray")
    ap.add_argument("--smoke-test", action="store_true", help="Start server, verify endpoints, and exit")
    args = ap.parse_args(argv)

    data_dir = _writable_data_dir()
    _setup_logging(data_dir)
    if args.model_dir:
        os.environ["ECT_MODEL_DIR"] = args.model_dir

    single_instance = not args.smoke_test and not args.no_window and args.port == 0
    instance_file = (data_dir / "instance.json") if (single_instance and data_dir is not None) else None
    if single_instance:
        existing_url = _find_running_instance(instance_file)
        if existing_url:
            _open_app_window(existing_url)
            return 0

    settings = Settings()
    port = args.port if args.port > 0 else _pick_port(18765)
    url = f"http://{args.host}:{port}"

    app = create_app(settings=settings)
    watcher = app.state.watcher
    config = uvicorn.Config(
        app,
        host=args.host,
        port=port,
        log_config=None,  # safe in PyInstaller --windowed where stdout/stderr can be None
        access_log=False,
    )
    server = uvicorn.Server(config)

    srv_thread = threading.Thread(target=server.run, daemon=True)
    srv_thread.start()

    try:
        if args.smoke_test:
            rc = _run_smoke_test(url)
            server.should_exit = True
            srv_thread.join(timeout=5.0)
            return rc

        _wait_ready(url, timeout=60.0)
        if args.no_window:
            while srv_thread.is_alive():
                time.sleep(0.5)
            return 0

        if instance_file is not None:
            try:
                instance_file.write_text(json.dumps({"pid": os.getpid(), "url": url}), encoding="utf-8")
            except OSError:
                pass

        _open_app_window(url)

        try:
            import pystray

            def on_open(icon, item):  # noqa: ARG001
                _open_app_window(url)

            def on_browser(icon, item):  # noqa: ARG001
                webbrowser.open(url)

            def on_models(icon, item):  # noqa: ARG001
                _open_folder(settings.models_root)

            def on_toggle_watch(icon, item):  # noqa: ARG001
                if watcher.enabled:
                    watcher.stop()
                else:
                    watcher.start(fmt="word")

            def on_quit(icon, item):  # noqa: ARG001
                watcher.stop()
                server.should_exit = True
                icon.stop()

            menu = pystray.Menu(
                pystray.MenuItem("打开 EasyCopyTex", on_open, default=True),
                pystray.MenuItem("在浏览器中打开", on_browser),
                pystray.MenuItem(
                    "监听截图自动复制到 Word",
                    on_toggle_watch,
                    checked=lambda item: watcher.enabled,
                ),
                pystray.MenuItem("打开模型目录", on_models),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("退出", on_quit),
            )
            tray = pystray.Icon("EasyCopyTex", _load_tray_icon(), f"EasyCopyTex ({url})", menu)
            tray.run()
        except Exception:  # noqa: BLE001
            logging.exception("Tray unavailable; keeping server running until interrupted")
            while srv_thread.is_alive():
                time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        if watcher.enabled:
            watcher.stop()
        if instance_file is not None:
            try:
                info = json.loads(instance_file.read_text(encoding="utf-8"))
                if info.get("pid") == os.getpid():
                    instance_file.unlink(missing_ok=True)
            except Exception:  # noqa: BLE001
                pass
        server.should_exit = True
        srv_thread.join(timeout=5.0)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
