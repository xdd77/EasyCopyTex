"""Unit and integration tests for preprocessing, postprocessing, and ONNX engine."""

from __future__ import annotations

import io
from pathlib import Path

import numpy as np
import pytest
from PIL import Image, ImageDraw

from easycopytex.config import Settings
from easycopytex.engine.base import Prediction
from easycopytex.engine.postprocess import (
    add_newlines,
    check_latex_syntax,
    indent_environments,
    postprocess,
    remove_style,
    repair_latex,
    tidy_latex,
    to_web_tex,
)
from easycopytex.engine.preprocess import (
    ImageError,
    enhance_formula_image,
    load_image,
    normalize_polarity,
    preprocess_pp_formulanet,
    preprocess_texteller,
    trim_border,
)
from easycopytex.engine.pp_formulanet import PPFormulaNetOnnx
from easycopytex.engine.registry import EngineManager
from easycopytex.engine.texteller_onnx import TexTellerOnnx, _repetition_cut
from easycopytex.mathml import latex_to_word_mathml, normalize_mathml_for_word

ROOT_DIR = Path(__file__).resolve().parents[1]
FIXTURE = Path(__file__).parent / "fixtures" / "gaussian.png"
MODEL_DIR = ROOT_DIR / "models" / "texteller"
PP_MODEL_DIR = ROOT_DIR / "models" / "pp_formulanet"


def _png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_load_image_rgb_and_invalid():
    raw = _png_bytes(Image.new("RGB", (60, 30), "white"))
    out = load_image(raw)
    assert out.mode == "RGB"
    assert out.size == (60, 30)

    with pytest.raises(ImageError):
        load_image(b"")
    with pytest.raises(ImageError):
        load_image(b"not-an-image")


def test_load_image_transparent_dark_and_light_ink():
    # Transparent PNG with dark ink -> composited onto white
    dark_ink = Image.new("RGBA", (60, 30), (0, 0, 0, 0))
    ImageDraw.Draw(dark_ink).rectangle([10, 8, 50, 22], fill=(10, 10, 10, 255))
    out1 = np.asarray(load_image(_png_bytes(dark_ink)))
    assert out1[0, 0].tolist() == [255, 255, 255]
    assert out1[15, 30].tolist() == [10, 10, 10]

    # Transparent PNG with white ink -> composited onto black
    light_ink = Image.new("RGBA", (60, 30), (0, 0, 0, 0))
    ImageDraw.Draw(light_ink).rectangle([10, 8, 50, 22], fill=(245, 245, 245, 255))
    out2 = np.asarray(load_image(_png_bytes(light_ink)))
    assert out2[0, 0].tolist() == [0, 0, 0]


def test_load_image_16bit():
    arr = np.full((32, 64), 65535, dtype=np.uint16)
    arr[10:20, 20:40] = 0
    img = Image.fromarray(arr)
    out = load_image(img)
    assert out.mode == "RGB"


def test_trim_border_and_polarity():
    # Dark mode screenshot (black bg, white ink) -> inverted to light bg, dark ink
    dark = Image.new("RGB", (100, 40), (18, 20, 24))
    ImageDraw.Draw(dark).rectangle([25, 12, 75, 28], fill=(240, 240, 240))
    tensor = preprocess_texteller(dark)
    assert tensor.shape == (1, 448, 448)
    assert tensor.dtype == np.float32
    # Background corners around trimmed ink should be light (value near (1 - mean)/std > 0)
    assert tensor[0, 0, 0] < 0  # inverted white ink becomes dark (< mean)

    # Tightly cropped white-background formula whose border touches black ink must NOT invert
    tight = np.full((20, 40), 255, dtype=np.uint8)
    tight[0, :] = 0
    tight[-1, :] = 0
    tight[:, 0] = 0
    assert np.array_equal(normalize_polarity(tight), tight)

    # trim_border crops padding
    padded = np.full((80, 120, 3), 255, dtype=np.uint8)
    padded[20:50, 30:90] = 0
    trimmed = trim_border(padded)
    assert trimmed.shape == (30, 60, 3)


def test_postprocess_latex():
    raw = r"\[\mathbf{F} = \mbox{m}\bm{a} \, + \, \left( x \right)\label{eq1}\]"
    out = postprocess(raw, keep_style=False)
    assert r"\mbox" not in out
    assert r"\label" not in out
    assert r"\mathbf" not in out
    assert r"\left(" in out

    styled = to_web_tex(r"\bm{x} + \mathbf{y}", keep_style=True)
    assert r"\boldsymbol{x}" in styled
    assert r"\mathbf{y}" in styled

    assert remove_style(r"\mathbf{A} + \bm{x}") == "A + x"
    formatted = indent_environments(add_newlines(r"\begin{pmatrix} a & b \\ c & d \end{pmatrix}"))
    assert formatted == "\\begin{pmatrix}\n  a & b \\\\\n  c & d\n\\end{pmatrix}"


def test_repetition_cut():
    assert _repetition_cut([1, 2, 3]) is None
    loop = [10, 20, 30] + [7, 8] * 80
    cut = _repetition_cut(loop)
    assert cut == 5  # keeps prefix + one [7, 8]


@pytest.mark.skipif(not (MODEL_DIR / "encoder_model.onnx").is_file(), reason="TexTeller ONNX weights not downloaded")
def test_onnx_inference_gaussian():
    engine = TexTellerOnnx(MODEL_DIR)
    raw = FIXTURE.read_bytes()

    greedy = engine.predict([raw], num_beams=1)[0]
    assert greedy.confidence > 0.85
    assert r"\int" in greedy.latex
    assert r"\sqrt" in greedy.latex
    assert r"\pi" in greedy.latex

    beam = engine.predict([raw], num_beams=3)[0]
    assert beam.confidence > 0.85
    assert r"\int" in beam.latex


def test_preprocess_pp_formulanet_and_enhance():
    dark = Image.new("RGB", (80, 30), (15, 18, 22))
    ImageDraw.Draw(dark).rectangle([15, 8, 65, 22], fill=(240, 240, 240))
    tensor = preprocess_pp_formulanet(dark, enhance=True)
    assert tensor.shape == (3, 768, 768)
    assert tensor.dtype == np.float32
    # Center-padded black margins normalize to (0 - 0.7931) / 0.1738 < -4.0
    assert tensor[0, 0, 0] < -4.0

    tiny = Image.new("L", (40, 16), 210)
    ImageDraw.Draw(tiny).rectangle([8, 4, 32, 12], fill=80)
    enhanced = enhance_formula_image(tiny)
    assert enhanced.mode == "RGB"
    assert enhanced.width >= 80


def test_syntax_check_and_repair():
    warns = check_latex_syntax(r"\frac{a}{b")
    assert any("brace" in w.lower() or "unclosed" in w.lower() for w in warns)
    repaired = repair_latex(r"\left( \frac{a}{b}")
    assert check_latex_syntax(repaired) == []

    cleaned = postprocess(r"\displaystyle \lim_{x \to 0} \scriptstyle x", keep_style=False)
    assert r"\displaystyle" not in cleaned
    assert r"\scriptstyle" not in cleaned


def test_mathml_for_word():
    mml = latex_to_word_mathml(r"\int_{0}^{\infty} e^{-x^{2}} dx = \frac{\sqrt{\pi}}{2}")
    assert mml.startswith("<math ")
    assert "</msubsup><mrow>" in mml or "</msubsup>\n<mrow>" in mml
    assert "<mrow></mrow>" not in mml

    sum_mml = normalize_mathml_for_word(latex_to_word_mathml(r"\sum_{n=1}^{\infty} \frac{1}{n^2}"))
    assert "<mrow>" in sum_mml


def test_engine_manager_retry_and_catalog(tmp_path):
    class FlakyEngine:
        engine_id = "texteller"
        encoder_file = "enc.onnx"
        decoder_file = "dec.onnx"
        providers = ["CPUExecutionProvider"]

        def __init__(self) -> None:
            self.calls: list[dict] = []

        def predict(self, images, *, num_beams=1, max_tokens=1024, keep_style=False, enhance=False):
            self.calls.append({"num_beams": num_beams, "enhance": enhance})
            if not enhance:
                return [Prediction(latex=r"\frac{a}{b", raw=r"\frac{a}{b", confidence=0.55, tokens=5, elapsed_ms=10.0, engine="texteller", warnings=["unclosed_brace"])]
            return [Prediction(latex=r"\frac{a}{b}", raw=r"\frac{a}{b}", confidence=0.95, tokens=6, elapsed_ms=12.0, engine="texteller", warnings=[])]

    fake = FlakyEngine()
    settings = Settings(models_root=tmp_path, model_dir=tmp_path)
    mgr = EngineManager(settings, preloaded=fake)  # type: ignore[arg-type]
    preds = mgr.predict([FIXTURE.read_bytes()], auto_retry=True)
    assert len(fake.calls) == 2
    assert fake.calls[1]["enhance"] is True
    assert fake.calls[1]["num_beams"] == 3
    assert preds[0].latex == r"\frac{a}{b}"
    cat = mgr.catalog()
    assert [c["id"] for c in cat] == ["pp_formulanet", "texteller"]


@pytest.mark.skipif(not (PP_MODEL_DIR / "encoder.onnx").is_file(), reason="PP-FormulaNet+ L ONNX weights not downloaded")
def test_pp_formulanet_onnx_gaussian():
    engine = PPFormulaNetOnnx(PP_MODEL_DIR)
    pred = engine.predict([FIXTURE.read_bytes()])[0]
    assert pred.engine == "pp_formulanet"
    assert pred.confidence is None
    assert pred.warnings == []
    assert r"\int" in pred.latex
    assert r"\pi" in pred.latex


def test_tidy_latex_and_archive_guard_and_quantize_targets(tmp_path):
    gauss = tidy_latex(r"\int _ { 0 } ^ { \infty } e ^ { - x ^ { 2 } } d x = { \frac { \sqrt { \pi } } { 2 } }")
    assert gauss == r"\int_{0}^{\infty} e^{-x^{2}} dx = {\frac{\sqrt{\pi}}{2}}"

    basel = tidy_latex(r"\sum _ { n = 1 } ^ { \infty } { \frac { 1 } { n ^ { 2 } } } { = } { \frac { \pi ^ { 2 } } { 6 } }")
    assert basel == r"\sum_{n = 1}^{\infty}{\frac{1}{n^{2}}} = {\frac{\pi^{2}}{6}}"

    lim = postprocess(r"{ \underset { x \to 0 } { \operatorname* { l i m } } } { \frac { \sin x } { x } } = 1")
    assert lim == r"\lim_{x \to 0}{\frac{\sin x}{x}} = 1"

    txt = tidy_latex(r"\text { when  x > 0 } , x \in ( 0 , 1 )")
    assert r"\text{ when  x > 0 }, x \in (0, 1)" == txt

    from easycopytex.desktop import _is_archive_temp_path
    assert _is_archive_temp_path(Path(r"C:\Users\u\AppData\Local\Temp\BNZ.6b23\EasyCopyTex\EasyCopyTex.exe")) is True
    assert _is_archive_temp_path(Path(r"C:\Users\u\AppData\Local\Temp\Rar$DIa0.123\EasyCopyTex.exe")) is True
    assert _is_archive_temp_path(Path(r"C:\Users\u\AppData\Local\Temp\7zO123\EasyCopyTex.exe")) is True
    assert _is_archive_temp_path(Path(r"D:\Tools\EasyCopyTex\EasyCopyTex.exe")) is False

    from easycopytex.quantize import quantization_targets
    pp_dir = tmp_path / "pp"
    pp_dir.mkdir()
    (pp_dir / "encoder.onnx").write_bytes(b"")
    assert quantization_targets(pp_dir)[0] == ("encoder.onnx", "encoder.int8.onnx")

    tt_dir = tmp_path / "tt"
    tt_dir.mkdir()
    (tt_dir / "encoder_model.onnx").write_bytes(b"")
    assert quantization_targets(tt_dir)[0] == ("encoder_model.onnx", "encoder_model.int8.onnx")
