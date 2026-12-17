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
from ..config import Settings, _has_model_files
from ..download import download as download_models
from ..engine import ImageError, TexTellerOnnx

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


def create_app(settings: Settings | None = None, model: TexTellerOnnx | None = None) -> FastAPI:
    settings = settings or Settings()
    state: dict = {"model": model}
    load_lock = threading.Lock()
    dl_lock = threading.Lock()
    dl_state: dict = {
        "downloading": False,
        "file": "",
        "file_index": 0,
        "total_files": 0,
        "downloaded_mb": 0.0,
        "total_mb": 0.0,
        "percent": 0.0,
        "speed_mb_s": 0.0,
        "error": None,
    }
    limiter = RateLimiter(settings.rate_limit_per_min)
    stats = Stats()
    max_bytes = settings.max_upload_mb * 1024 * 1024

    def model_ready() -> bool:
        return state["model"] is not None or _has_model_files(settings.model_dir)

    def get_model() -> TexTellerOnnx:
        if state["model"] is None:
            with load_lock:
                if state["model"] is None:
                    if not _has_model_files(settings.model_dir):
                        raise HTTPException(
                            503,
                            f"Model files not found in {settings.model_dir}. Download the model first.",
                        )
                    state["model"] = TexTellerOnnx(settings.model_dir, threads=settings.threads)
        return state["model"]

    def _warmup(m: TexTellerOnnx) -> None:
        try:
            from PIL import Image

            img = Image.new("RGB", (64, 32), "white")
            m.predict([img], max_tokens=4)
        except Exception:  # noqa: BLE001
            log.exception("warm-up failed")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if not settings.lazy_load and state["model"] is None and _has_model_files(settings.model_dir):
            m = await run_in_threadpool(get_model)
            await run_in_threadpool(_warmup, m)
        yield

    app = FastAPI(
        title="EasyCopyTex",
        version=__version__,
        description="Open-source formula recognition (image → LaTeX / MathML / Word).",
        lifespan=lifespan,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )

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

    def parse_opts(src: dict) -> dict:
        try:
            beams = int(src.get("beams", settings.default_beams))
        except (TypeError, ValueError):
            raise HTTPException(422, "beams must be an integer")
        beams = max(1, min(beams, settings.max_beams))
        keep_style = str(src.get("keep_style", "false")).lower() in ("1", "true", "yes", "on")
        return {"num_beams": beams, "keep_style": keep_style, "max_tokens": settings.max_tokens}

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
        model = await run_in_threadpool(get_model)
        t0 = time.perf_counter()
        try:
            preds = await run_in_threadpool(model.predict, images, **opts)
        except ImageError as e:
            stats.errors += 1
            raise HTTPException(400, str(e))
        stats.add(len(images), (time.perf_counter() - t0) * 1000)
        return preds

    def to_json(p) -> dict:
        return {"latex": p.latex, "confidence": p.confidence, "tokens": p.tokens, "elapsed_ms": p.elapsed_ms}

    # ------------------------------------------------------------------ routes
    @app.get("/api/health", tags=["meta"])
    async def health():
        m = state["model"]
        ready = model_ready()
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
            "model_loaded": m is not None,
            "model_ready": ready,
            "model_dir": str(settings.model_dir),
            "model": None if m is None else {"encoder": m.encoder_file, "decoder": m.decoder_file, "providers": m.providers},
            "stats": stats.as_dict(),
        }

    @app.get("/api/model/status", tags=["meta"])
    async def model_status():
        with dl_lock:
            snap = dict(dl_state)
        return {
            "ready": model_ready(),
            "loaded": state["model"] is not None,
            "model_dir": str(settings.model_dir),
            **snap,
        }

    @app.post("/api/model/download", tags=["meta"])
    async def start_model_download(request: Request):
        mirror = False
        try:
            if request.headers.get("content-type", "").startswith("application/json"):
                body = await request.json()
                if isinstance(body, dict):
                    mirror = bool(body.get("mirror", False))
        except Exception:  # noqa: BLE001
            pass

        with dl_lock:
            if dl_state["downloading"]:
                return {"started": False, "reason": "already downloading"}
            if model_ready():
                return {"started": False, "reason": "already ready"}
            dl_state.update(
                {
                    "downloading": True,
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

        def on_progress(info: dict) -> None:
            tot = max(info.get("total_bytes", 0), 1)
            done = info.get("downloaded_bytes", 0)
            with dl_lock:
                dl_state.update(
                    {
                        "file": info.get("file", ""),
                        "file_index": info.get("file_index", 0),
                        "total_files": info.get("total_files", 0),
                        "downloaded_mb": round(done / 1e6, 1),
                        "total_mb": round(tot / 1e6, 1),
                        "percent": round(done / tot * 100.0, 1),
                        "speed_mb_s": info.get("speed_mb_s", 0.0),
                    }
                )

        def worker() -> None:
            try:
                download_models(settings.model_dir, mirror=mirror, on_progress=on_progress)
                m = get_model()
                _warmup(m)
            except Exception as e:  # noqa: BLE001
                log.exception("model download failed")
                with dl_lock:
                    dl_state["error"] = str(e)
            finally:
                with dl_lock:
                    dl_state["downloading"] = False

        threading.Thread(target=worker, daemon=True).start()
        return {"started": True, "mirror": mirror, "model_dir": str(settings.model_dir)}

    @app.get("/api/info", tags=["meta"])
    async def info():
        return {
            "version": __version__,
            "auth_required": bool(settings.api_keys),
            "default_beams": settings.default_beams,
            "max_beams": settings.max_beams,
            "max_upload_mb": settings.max_upload_mb,
            "max_batch": settings.max_batch,
        }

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
