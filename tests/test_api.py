"""API tests using FastAPI TestClient (fast mocked engine + optional live model smoke test)."""

from __future__ import annotations

import base64
import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from easycopytex.config import Settings
from easycopytex.engine.preprocess import ImageError, load_image
from easycopytex.engine.texteller_onnx import Prediction, TexTellerOnnx
from easycopytex.server.app import create_app

from easycopytex.watcher import ClipboardWatcher

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = Path(__file__).parent / "fixtures" / "gaussian.png"
MODEL_DIR = ROOT / "models" / "texteller"


class FakeEngine:
    engine_id = "texteller"
    encoder_file = "fake_enc.onnx"
    decoder_file = "fake_dec.onnx"
    providers = ["CPUExecutionProvider"]

    def predict(self, images, *, num_beams=1, max_tokens=1024, keep_style=False, enhance=False):
        out = []
        for im in images:
            load_image(im)  # still validate image decoding
            tex = r"\mathbf{x}^2" if keep_style else r"x^2"
            out.append(Prediction(latex=tex, raw=tex, confidence=0.99, tokens=4, elapsed_ms=12.5, engine="texteller"))
        return out


def _png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 32), "white").save(buf, format="PNG")
    return buf.getvalue()


def _make_client(**kwargs) -> TestClient:
    settings = Settings(web_dir=ROOT / "web", lazy_load=True, **kwargs)
    app = create_app(settings=settings, model=FakeEngine())  # type: ignore[arg-type]
    return TestClient(app)


def test_health_info_and_web_ui():
    with _make_client() as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"
        assert h.json()["version"] == "2.5.0"
        assert h.json()["model_loaded"] is True
        assert h.json()["ui_ready"] is True

        info = client.get("/api/info")
        assert info.status_code == 200
        assert info.json()["auth_required"] is False
        assert "capture_supported" in info.json()

        ui = client.get("/")
        assert ui.status_code == 200
        assert "EasyCopyTex" in ui.text
        assert "studioSidebar" in ui.text
        assert "actionDock" in ui.text
        assert "cmdModal" in ui.text
        assert "engineSegmented" in ui.text
        assert "copyCodeBtn" in ui.text
        assert "libTabs" in ui.text
        assert "viewSwitch" in ui.text
        assert "importLocalModelBtn" in ui.text
        assert "browserCacheFooter" in ui.text

        vendor = client.get("/vendor/mathml2omml/mathml2omml.esm.js")
        assert vendor.status_code == 200


def test_recognize_input_formats():
    png = _png_bytes()
    b64 = base64.b64encode(png).decode("ascii")

    with _make_client() as client:
        # 1. multipart
        r1 = client.post("/api/recognize", files={"file": ("eq.png", png, "image/png")})
        assert r1.status_code == 200
        assert r1.json()["latex"] == "x^2"

        # 2. JSON base64
        r2 = client.post("/api/recognize", json={"image": b64, "keep_style": True})
        assert r2.status_code == 200
        assert r2.json()["latex"] == r"\mathbf{x}^2"

        # 3. JSON data URL
        r3 = client.post("/api/recognize", json={"image": f"data:image/png;base64,{b64}"})
        assert r3.status_code == 200
        assert r3.json()["latex"] == "x^2"

        # 4. Raw image/png body
        r4 = client.post("/api/recognize", content=png, headers={"Content-Type": "image/png"})
        assert r4.status_code == 200
        assert r4.json()["latex"] == "x^2"


def test_batch_and_error_handling():
    png = _png_bytes()
    with _make_client(max_batch=2) as client:
        r = client.post(
            "/api/recognize/batch",
            files=[("files", ("a.png", png, "image/png")), ("files", ("b.png", png, "image/png"))],
        )
        assert r.status_code == 200
        assert len(r.json()["results"]) == 2

        # Too many images
        r_many = client.post(
            "/api/recognize/batch",
            files=[("files", (f"{i}.png", png, "image/png")) for i in range(3)],
        )
        assert r_many.status_code == 413

        # Bad image
        r_bad = client.post("/api/recognize", files={"file": ("bad.png", b"corrupt", "image/png")})
        assert r_bad.status_code == 400


def test_auth_and_rate_limit():
    png = _png_bytes()
    with _make_client(api_keys=["secret-123"], rate_limit_per_min=2) as client:
        assert client.post("/api/recognize", files={"file": ("a.png", png, "image/png")}).status_code == 401
        ok1 = client.post(
            "/api/recognize",
            files={"file": ("a.png", png, "image/png")},
            headers={"X-API-Key": "secret-123"},
        )
        assert ok1.status_code == 200
        ok2 = client.post(
            "/api/recognize",
            files={"file": ("a.png", png, "image/png")},
            headers={"Authorization": "Bearer secret-123"},
        )
        assert ok2.status_code == 200
        limited = client.post(
            "/api/recognize",
            files={"file": ("a.png", png, "image/png")},
            headers={"X-API-Key": "secret-123"},
        )
        assert limited.status_code == 429


def test_needs_model_status(tmp_path):
    settings = Settings(models_root=tmp_path / "missing_models", model_dir=tmp_path / "missing_models", web_dir=ROOT / "web")
    app = create_app(settings=settings)
    with TestClient(app) as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "needs_model"
        assert h.json()["model_ready"] is False

        ms = client.get("/api/model/status")
        assert ms.status_code == 200
        assert ms.json()["ready"] is False
        assert ms.json()["downloading"] is False

        models = client.get("/api/models")
        assert models.status_code == 200
        assert len(models.json()["models"]) == 2

        rec = client.post("/api/recognize", files={"file": ("a.png", _png_bytes(), "image/png")})
        assert rec.status_code == 503

        sel_bad = client.post("/api/model/select", json={"model": "unknown_id"})
        assert sel_bad.status_code == 422

        sel_missing = client.post("/api/model/select", json={"model": "pp_formulanet"})
        assert sel_missing.status_code == 503


def test_watch_endpoints_and_localhost_guard(monkeypatch):
    monkeypatch.setattr("easycopytex.watcher.clipboard_supported", lambda: True)

    class StubWatcher(ClipboardWatcher):
        def start(self, fmt: str | None = None) -> None:
            if fmt:
                self._fmt = fmt
            self._enabled = True

        def stop(self) -> None:
            self._enabled = False

    watcher = StubWatcher(lambda b: None)  # type: ignore[arg-type]
    settings = Settings(web_dir=ROOT / "web", lazy_load=True, trust_proxy=True)
    app = create_app(settings=settings, model=FakeEngine(), watcher=watcher)  # type: ignore[arg-type]
    with TestClient(app) as client:
        s0 = client.get("/api/watch/status")
        assert s0.status_code == 200
        assert s0.json()["enabled"] is False

        t1 = client.post("/api/watch/toggle", json={"enabled": True, "format": "word", "enhance": True})
        assert t1.status_code == 200
        assert t1.json()["enabled"] is True
        assert t1.json()["format"] == "word"

        bad_fmt = client.post("/api/watch/toggle", json={"format": "pdf"})
        assert bad_fmt.status_code == 422

        remote_headers = {"X-Forwarded-For": "203.0.113.5"}
        assert client.get("/api/watch/status", headers=remote_headers).status_code == 403
        assert client.post("/api/watch/toggle", json={"enabled": False}, headers=remote_headers).status_code == 403

        t2 = client.post("/api/watch/toggle", json={"enabled": False})
        assert t2.status_code == 200
        assert t2.json()["enabled"] is False


def test_capture_endpoint_and_localhost_guard(monkeypatch):
    calls: list[bool] = []
    monkeypatch.setattr("easycopytex.server.app.capture_supported", lambda: True)
    monkeypatch.setattr("easycopytex.server.app.trigger_system_screenshot", lambda: calls.append(True) or True)

    class StubWatcher(ClipboardWatcher):
        def start(self, fmt: str | None = None) -> None:
            if fmt:
                self._fmt = fmt
            self._enabled = True

        def stop(self) -> None:
            self._enabled = False

    watcher = StubWatcher(lambda b: None)  # type: ignore[arg-type]
    settings = Settings(web_dir=ROOT / "web", lazy_load=True, trust_proxy=True)
    app = create_app(settings=settings, model=FakeEngine(), watcher=watcher)  # type: ignore[arg-type]
    with TestClient(app) as client:
        assert client.post("/api/capture", headers={"X-Forwarded-For": "203.0.113.9"}).status_code == 403
        res = client.post("/api/capture", json={"format": "word", "enhance": True})
        assert res.status_code == 200
        body = res.json()
        assert body["triggered"] is True
        assert body["watch"]["enabled"] is True
        assert len(calls) == 1


def test_recognize_enhance_and_vlm_error():
    png = _png_bytes()
    with _make_client() as client:
        ok = client.post(
            "/api/recognize",
            files={"file": ("eq.png", png, "image/png")},
            data={"enhance": "true"},
        )
        assert ok.status_code == 200
        assert ok.json()["engine"] == "texteller"

        vlm_err = client.post(
            "/api/recognize",
            files={"file": ("eq.png", png, "image/png")},
            data={"engine": "vlm"},
        )
        assert vlm_err.status_code == 502


def test_watcher_on_result_callback(monkeypatch):
    monkeypatch.setattr("easycopytex.watcher.copy_to_clipboard", lambda _txt: True)
    seen: list[dict] = []

    def fake_rec(_raw: bytes):
        return Prediction(latex=r"x^2 + 1", raw=r"x^2 + 1", confidence=0.98, tokens=5, elapsed_ms=9.0, engine="texteller")

    watcher = ClipboardWatcher(fake_rec)
    watcher.set_on_result(lambda snap: seen.append(snap))
    watcher._handle_image(_png_bytes())

    assert len(seen) == 1
    assert seen[0]["latex"] == r"x^2 + 1"
    assert seen[0]["copied"] is True
    assert seen[0]["error"] is None
    assert str(seen[0]["image_b64"]).startswith("data:image/png;base64,")


def test_single_instance_lookup(tmp_path):
    from easycopytex.desktop import _find_running_instance

    inst = tmp_path / "instance.json"
    assert _find_running_instance(inst) is None
    inst.write_text('{"pid": 999999, "url": "http://127.0.0.1:1"}', encoding="utf-8")
    assert _find_running_instance(inst) is None


@pytest.mark.skipif(not (MODEL_DIR / "encoder_model.onnx").is_file(), reason="TexTeller ONNX weights not downloaded")
def test_live_api_integration():
    settings = Settings(model_dir=MODEL_DIR, web_dir=ROOT / "web")
    engine = TexTellerOnnx(MODEL_DIR)
    app = create_app(settings=settings, model=engine)
    with TestClient(app) as client:
        r = client.post("/api/recognize", files={"file": ("gaussian.png", FIXTURE.read_bytes(), "image/png")})
        assert r.status_code == 200
        body = r.json()
        assert r"\int" in body["latex"]
        assert body["confidence"] > 0.85
