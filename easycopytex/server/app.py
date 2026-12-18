"""FastAPI application: REST API + static web UI."""

from __future__ import annotations

import base64
import binascii
import logging
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from .. import __version__
from ..config import Settings
from ..download import MODEL_CATALOG, download as download_models
from ..engine import EngineManager, ImageError, VlmError
from ..watcher import ClipboardWatcher, capture_supported, clipboard_supported, trigger_system_screenshot

log = logging.getLogger("easycopytex")


class RateLimiter:
    """Sliding-window limiter per client key (in-memory, per process)."""

    def __init__(self, per_minute: int) -> None:
        self.per_minute = per_minute
        self.hits: dict[str, deque] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str) -> tuple[bool, int]:
        if self.per_minute <= 0:
            return True, 0
        now = time.monotonic()
        with self.lock:
            q = self.hits[key]
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= self.per_minute:
                return False, int(60 - (now - q[0])) + 1
            q.append(now)
            if len(self.hits) > 50_000:  # crude memory guard
                self.hits = defaultdict(deque, {k: v for k, v in self.hits.items() if v})
            return True, 0


class Stats:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.requests = 0
        self.images = 0
        self.errors = 0
        self.total_ms = 0.0
        self.started = time.time()

    def add(self, images: int, ms: float) -> None:
        with self.lock:
            self.requests += 1
            self.images += images
            self.total_ms += ms

    def as_dict(self) -> dict:
        with self.lock:
            return {
                "uptime_s": int(time.time() - self.started),
                "requests": self.requests,
                "images": self.images,
                "errors": self.errors,
                "avg_ms_per_image": round(self.total_ms / self.images, 1) if self.images else None,
            }


def create_app(
    settings: Settings | None = None,
    model: object | None = None,
    watcher: ClipboardWatcher | None = None,
) -> FastAPI:
    settings = settings or Settings()
    manager = EngineManager(settings, preloaded=model)
    dl_lock = threading.Lock()
    dl_state: dict = {
        "downloading": False,
        "model": None,
        "file": "",
        "file_index": 0,
        "total_files": 0,
        "downloaded_mb": 0.0,
        "total_mb": 0.0,
        "percent": 0.0,
        "speed_mb_s": 0.0,
        "error": None,
    }
    watch_opts: dict = {
        "engine": "auto",
        "enhance": False,
        "auto_retry": True,
        "vlm_base_url": "",
        "vlm_api_key": "",
        "vlm_model": "",
    }
    limiter = RateLimiter(settings.rate_limit_per_min)
    stats = Stats()
    max_bytes = settings.max_upload_mb * 1024 * 1024

    def _watch_recognize(img_bytes: bytes):
        t0 = time.perf_counter()
        pred = manager.predict(
            [img_bytes],
            engine=watch_opts["engine"],
            num_beams=settings.default_beams,
            max_tokens=settings.max_tokens,
            enhance=watch_opts["enhance"],
            auto_retry=watch_opts["auto_retry"],
            vlm_base_url=watch_opts["vlm_base_url"] or settings.vlm_base_url,
            vlm_api_key=watch_opts["vlm_api_key"] or settings.vlm_api_key,
            vlm_model=watch_opts["vlm_model"] or settings.vlm_model,
        )[0]
        stats.add(1, (time.perf_counter() - t0) * 1000)
        return pred

    clip_watcher = watcher or ClipboardWatcher(_watch_recognize)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if not settings.lazy_load and manager.active_engine() is None and manager.is_ready(manager.active_id()):
            try:
                await run_in_threadpool(manager.warmup)
            except Exception:  # noqa: BLE001
                log.exception("warm-up failed")
        yield
        if clip_watcher.enabled:
            clip_watcher.stop()

    app = FastAPI(
        title="EasyCopyTex",
        version=__version__,
        description="Open-source formula recognition (image → LaTeX / MathML / Word).",
        lifespan=lifespan,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )
    app.state.manager = manager
    app.state.watcher = clip_watcher

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["*"],
        )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        if request.url.path.startswith("/vendor/"):
            response.headers.setdefault("Cache-Control", "public, max-age=604800")
        elif request.url.path in ("/", "/style.css", "/app.js", "/word_copy.js", "/docx_export.js", "/mathml_word.js"):
            response.headers.setdefault("Cache-Control", "no-cache")
        return response

    def client_id(request: Request) -> str:
        if settings.trust_proxy:
            fwd = request.headers.get("x-forwarded-for")
            if fwd:
                return fwd.split(",")[0].strip()
            real = request.headers.get("x-real-ip")
            if real:
                return real.strip()
        return request.client.host if request.client else "unknown"

    def check_auth(request: Request) -> str | None:
        if not settings.api_keys:
            return None
        key = request.headers.get("x-api-key")
        auth = request.headers.get("authorization", "")
        if not key and auth.lower().startswith("bearer "):
            key = auth[7:].strip()
        if key not in settings.api_keys:
            raise HTTPException(401, "invalid or missing API key")
        return key

    def check_rate(request: Request, key: str | None) -> None:
        ok, retry = limiter.allow(key or client_id(request))
        if not ok:
            raise HTTPException(429, f"rate limit exceeded, retry in {retry}s", headers={"Retry-After": str(retry)})

    def require_localhost(request: Request) -> None:
        host = client_id(request)
        if host not in ("127.0.0.1", "::1", "localhost", "testclient"):
            raise HTTPException(403, "Clipboard watcher is only available on localhost")

    def parse_bool(val: object, default: bool = False) -> bool:
        if val is None:
            return default
        if isinstance(val, bool):
            return val
        return str(val).strip().lower() in ("1", "true", "yes", "on")

    def parse_opts(src: dict) -> dict:
        try:
            beams = int(src.get("beams", settings.default_beams))
        except (TypeError, ValueError):
            raise HTTPException(422, "beams must be an integer")
        beams = max(1, min(beams, settings.max_beams))
        engine = str(src.get("engine", "auto") or "auto").strip()
        if engine not in ("auto", "vlm", *MODEL_CATALOG):
            raise HTTPException(422, f"unknown engine: {engine}")
        return {
            "num_beams": beams,
            "keep_style": parse_bool(src.get("keep_style"), False),
            "enhance": parse_bool(src.get("enhance"), False),
            "auto_retry": parse_bool(src.get("auto_retry"), True),
            "engine": engine,
            "vlm_base_url": str(src.get("vlm_base_url", "") or "").strip(),
            "vlm_api_key": str(src.get("vlm_api_key", "") or "").strip(),
            "vlm_model": str(src.get("vlm_model", "") or "").strip(),
            "max_tokens": settings.max_tokens,
        }

    def decode_b64(s: str) -> bytes:
        if not isinstance(s, str) or not s:
            raise HTTPException(422, "`image` must be a base64 string or data URL")
        if s.startswith("data:"):
            s = s.split(",", 1)[-1]
        if len(s) > max_bytes * 4 // 3 + 16:
            raise HTTPException(413, f"image larger than {settings.max_upload_mb} MB")
        try:
            return base64.b64decode(s, validate=False)
        except (binascii.Error, ValueError):
            raise HTTPException(422, "invalid base64 image")

    async def read_images(request: Request, multi: bool) -> tuple[list[bytes], dict]:
        ctype = request.headers.get("content-type", "")
        cl = request.headers.get("content-length")
        limit = max_bytes * (settings.max_batch if multi else 1) + 64 * 1024
        if cl and cl.isdigit() and int(cl) > limit:
            raise HTTPException(413, f"request larger than allowed ({limit // 1024 // 1024} MB)")
        images: list[bytes] = []
        if ctype.startswith("multipart/form-data"):
            form = await request.form()
            opts = parse_opts({k: v for k, v in form.items() if isinstance(v, str)})
            for k, v in form.multi_items():
                if hasattr(v, "read") and k in ("file", "files", "image", "images"):
                    data = await v.read()
                    if len(data) > max_bytes:
                        raise HTTPException(413, f"image larger than {settings.max_upload_mb} MB")
                    images.append(data)
        elif ctype.startswith("application/json"):
            try:
                body = await request.json()
            except Exception:  # noqa: BLE001
                raise HTTPException(422, "invalid JSON body")
            if not isinstance(body, dict):
                raise HTTPException(422, "JSON body must be an object")
            opts = parse_opts({**dict(request.query_params), **body})
            raw = body.get("images") if multi else body.get("image")
            if multi and raw is None and "image" in body:
                raw = [body["image"]]
            items = raw if isinstance(raw, list) else [raw]
            images = [decode_b64(x) for x in items if x]
        elif ctype.startswith("image/") or ctype == "application/octet-stream":
            data = await request.body()
            if len(data) > max_bytes:
                raise HTTPException(413, f"image larger than {settings.max_upload_mb} MB")
            images = [data]
            opts = parse_opts(dict(request.query_params))
        else:
            raise HTTPException(415, "send multipart/form-data, application/json or a raw image body")
        if not images:
            raise HTTPException(422, "no image provided")
        if len(images) > (settings.max_batch if multi else 1):
            raise HTTPException(413, f"too many images (max {settings.max_batch if multi else 1})")
        return images, opts

    async def run(images: list[bytes], opts: dict):
        t0 = time.perf_counter()
        try:
            preds = await run_in_threadpool(manager.predict, images, **opts)
        except ImageError as e:
            stats.errors += 1
            raise HTTPException(400, str(e))
        except FileNotFoundError as e:
            stats.errors += 1
            raise HTTPException(503, str(e))
        except VlmError as e:
            stats.errors += 1
            raise HTTPException(502, str(e))
        stats.add(len(images), (time.perf_counter() - t0) * 1000)
        return preds

    def to_json(p) -> dict:
        return {
            "latex": p.latex,
            "confidence": p.confidence,
            "tokens": p.tokens,
            "elapsed_ms": p.elapsed_ms,
            "engine": getattr(p, "engine", ""),
            "warnings": list(getattr(p, "warnings", None) or []),
        }

    # ------------------------------------------------------------------ routes
    @app.get("/api/health", tags=["meta"])
    async def health():
        m = manager.active_engine()
        active_id = manager.active_id()
        ready = m is not None or manager.is_ready(active_id)
        if m is not None:
            status = "ok"
        elif not ready:
            status = "needs_model"
        elif settings.lazy_load:
            status = "ok"
        else:
            status = "loading"
        return {
            "status": status,
            "version": __version__,
            "ui_ready": (settings.web_dir / "index.html").is_file(),
            "active_model": active_id,
            "model_loaded": m is not None,
            "model_ready": ready,
            "model_dir": str(manager.model_dir_for(active_id)),
            "model": None
            if m is None
            else {
                "id": active_id,
                "encoder": getattr(m, "encoder_file", ""),
                "decoder": getattr(m, "decoder_file", ""),
                "providers": getattr(m, "providers", []),
            },
            "models": manager.catalog(),
            "vlm_configured": bool(settings.vlm_base_url and settings.vlm_model),
            "clipboard_supported": clipboard_supported(),
            "watch_enabled": clip_watcher.enabled,
            "stats": stats.as_dict(),
        }

    @app.get("/api/models", tags=["meta"])
    async def list_models():
        with dl_lock:
            snap = dict(dl_state)
        return {
            "active": manager.active_id(),
            "loaded": manager.active_engine() is not None,
            "models_root": str(settings.models_root),
            "models": manager.catalog(),
            "vlm_configured": bool(settings.vlm_base_url and settings.vlm_model),
            "download": snap,
        }

    @app.post("/api/model/select", tags=["meta"])
    async def select_model(request: Request):
        model_id = request.query_params.get("model", "")
        if request.headers.get("content-type", "").startswith("application/json"):
            try:
                body = await request.json()
                if isinstance(body, dict) and body.get("model"):
                    model_id = str(body["model"])
            except Exception:  # noqa: BLE001
                pass
        model_id = model_id.strip()
        if model_id not in MODEL_CATALOG:
            raise HTTPException(422, f"unknown model: {model_id}")
        if not manager.is_ready(model_id):
            raise HTTPException(503, f"Model '{model_id}' is not downloaded yet")
        await run_in_threadpool(manager.select, model_id)
        return {"selected": model_id, "loaded": True, "models": manager.catalog()}

    @app.get("/api/model/status", tags=["meta"])
    async def model_status():
        with dl_lock:
            snap = dict(dl_state)
        active_id = manager.active_id()
        return {
            "ready": manager.active_engine() is not None or manager.is_ready(active_id),
            "loaded": manager.active_engine() is not None,
            "active_model": active_id,
            "model_dir": str(manager.model_dir_for(active_id)),
            "models": manager.catalog(),
            **snap,
        }

    @app.post("/api/model/download", tags=["meta"])
    async def start_model_download(request: Request):
        mirror = False
        req_model: str | None = request.query_params.get("model")
        try:
            if request.headers.get("content-type", "").startswith("application/json"):
                body = await request.json()
                if isinstance(body, dict):
                    mirror = bool(body.get("mirror", False))
                    if body.get("model"):
                        req_model = str(body["model"])
        except Exception:  # noqa: BLE001
            pass

        default_target = manager.active_id() if manager.active_id() in MODEL_CATALOG else "pp_formulanet"
        target_spec = (req_model or default_target).strip()
        if target_spec == "all":
            targets = list(MODEL_CATALOG.keys())
        elif target_spec in MODEL_CATALOG:
            targets = [target_spec]
        else:
            raise HTTPException(422, f"unknown model: {target_spec}")

        pending = [m for m in targets if not manager.is_ready(m)]
        with dl_lock:
            if dl_state["downloading"]:
                return {"started": False, "reason": "already downloading"}
            if not pending:
                return {"started": False, "reason": "already ready"}
            dl_state.update(
                {
                    "downloading": True,
                    "model": pending[0],
                    "file": "",
                    "file_index": 0,
                    "total_files": 0,
                    "downloaded_mb": 0.0,
                    "total_mb": 0.0,
                    "percent": 0.0,
                    "speed_mb_s": 0.0,
                    "error": None,
                }
            )

        def worker() -> None:
            try:
                for m_id in pending:
                    with dl_lock:
                        dl_state["model"] = m_id

                    def on_progress(info: dict, cur_id: str = m_id) -> None:
                        tot = max(info.get("total_bytes", 0), 1)
                        done = info.get("downloaded_bytes", 0)
                        with dl_lock:
                            dl_state.update(
                                {
                                    "model": cur_id,
                                    "file": info.get("file", ""),
                                    "file_index": info.get("file_index", 0),
                                    "total_files": info.get("total_files", 0),
                                    "downloaded_mb": round(done / 1e6, 1),
                                    "total_mb": round(tot / 1e6, 1),
                                    "percent": round(done / tot * 100.0, 1),
                                    "speed_mb_s": info.get("speed_mb_s", 0.0),
                                }
                            )

                    dest_dir = manager.model_dir_for(m_id)
                    download_models(dest_dir, mirror=mirror, on_progress=on_progress, model_id=m_id)
                select_id = pending[0]
                manager.select(select_id)
                manager.warmup(select_id)
            except Exception as e:  # noqa: BLE001
                log.exception("model download failed")
                with dl_lock:
                    dl_state["error"] = str(e)
            finally:
                with dl_lock:
                    dl_state["downloading"] = False

        threading.Thread(target=worker, daemon=True).start()
        return {
            "started": True,
            "mirror": mirror,
            "models": pending,
            "model_dir": str(manager.model_dir_for(pending[0])),
        }

    @app.get("/api/info", tags=["meta"])
    async def info():
        return {
            "version": __version__,
            "auth_required": bool(settings.api_keys),
            "default_engine": manager.active_id(),
            "default_beams": settings.default_beams,
            "max_beams": settings.max_beams,
            "max_upload_mb": settings.max_upload_mb,
            "max_batch": settings.max_batch,
            "vlm_configured": bool(settings.vlm_base_url and settings.vlm_model),
            "clipboard_supported": clipboard_supported(),
            "capture_supported": capture_supported(),
        }

    @app.get("/api/watch/status", tags=["watch"])
    async def watch_status(request: Request):
        require_localhost(request)
        return clip_watcher.status()

    @app.post("/api/watch/toggle", tags=["watch"])
    async def watch_toggle(request: Request):
        require_localhost(request)
        body: dict = {}
        if request.headers.get("content-type", "").startswith("application/json"):
            try:
                parsed = await request.json()
                if isinstance(parsed, dict):
                    body = parsed
            except Exception:  # noqa: BLE001
                pass

        if "format" in body and body["format"]:
            fmt = str(body["format"])
            if fmt not in ("word", "latex", "inline", "display"):
                raise HTTPException(422, f"invalid watch format: {fmt}")
            clip_watcher.set_format(fmt)
        if "engine" in body and body["engine"]:
            eng = str(body["engine"]).strip()
            if eng not in ("auto", "vlm", *MODEL_CATALOG):
                raise HTTPException(422, f"unknown engine: {eng}")
            watch_opts["engine"] = eng
        if "enhance" in body:
            watch_opts["enhance"] = parse_bool(body["enhance"], False)
        for k in ("vlm_base_url", "vlm_api_key", "vlm_model"):
            if k in body and isinstance(body[k], str):
                watch_opts[k] = body[k].strip()

        desired = parse_bool(body.get("enabled"), not clip_watcher.enabled) if "enabled" in body else not clip_watcher.enabled
        if desired:
            clip_watcher.start(fmt=body.get("format"))
        else:
            clip_watcher.stop()
        return clip_watcher.status()

    @app.post("/api/capture", tags=["watch"])
    async def capture_screenshot(request: Request):
        """Enable clipboard watcher (default: Word format) and trigger the OS region screenshot tool."""
        require_localhost(request)
        if not capture_supported():
            raise HTTPException(501, "Interactive OS screenshot capture is unavailable in this environment")
        body: dict = {}
        if request.headers.get("content-type", "").startswith("application/json"):
            try:
                parsed = await request.json()
                if isinstance(parsed, dict):
                    body = parsed
            except Exception:  # noqa: BLE001
                pass
        fmt = str(body.get("format") or "word")
        if fmt not in ("word", "latex", "inline", "display"):
            raise HTTPException(422, f"invalid watch format: {fmt}")
        if "engine" in body and body["engine"]:
            eng = str(body["engine"]).strip()
            if eng not in ("auto", "vlm", *MODEL_CATALOG):
                raise HTTPException(422, f"unknown engine: {eng}")
            watch_opts["engine"] = eng
        if "enhance" in body:
            watch_opts["enhance"] = parse_bool(body["enhance"], False)
        for k in ("vlm_base_url", "vlm_api_key", "vlm_model"):
            if k in body and isinstance(body[k], str):
                watch_opts[k] = body[k].strip()

        clip_watcher.start(fmt=fmt)
        ok = await run_in_threadpool(trigger_system_screenshot)
        return {"triggered": ok, "watch": clip_watcher.status()}

    @app.post("/api/recognize", tags=["recognition"])
    async def recognize(request: Request):
        """Recognise a single formula image.

        Accepts `multipart/form-data` (field `file`), JSON `{"image": "<base64 | data URL>"}`
        or a raw `image/*` body. Optional parameters: `beams` (1-5), `keep_style` (bool).
        """
        key = check_auth(request)
        check_rate(request, key)
        images, opts = await read_images(request, multi=False)
        preds = await run(images, opts)
        return to_json(preds[0])

    @app.post("/api/recognize/batch", tags=["recognition"])
    async def recognize_batch(request: Request):
        """Recognise several images at once (multipart field `files`, or JSON `{"images": [...]}`)."""
        key = check_auth(request)
        check_rate(request, key)
        images, opts = await read_images(request, multi=True)
        preds = await run(images, opts)
        return {"results": [to_json(p) for p in preds]}

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        return JSONResponse({"error": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))

    # ------------------------------------------------------------------ static web UI
    web_dir = settings.web_dir
    if web_dir.is_dir():
        @app.get("/", include_in_schema=False)
        async def index():
            return FileResponse(web_dir / "index.html", headers={"Cache-Control": "no-cache"})

        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")

    return app
