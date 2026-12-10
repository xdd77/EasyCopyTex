"""Unit and integration tests for preprocessing, postprocessing, and ONNX engine."""

from __future__ import annotations

import io
from pathlib import Path

import numpy as np
import pytest
from PIL import Image, ImageDraw

from easycopytex.engine.postprocess import add_newlines, indent_environments, postprocess, remove_style, to_web_tex
from easycopytex.engine.preprocess import ImageError, load_image, normalize_polarity, preprocess_texteller, trim_border
from easycopytex.engine.texteller_onnx import TexTellerOnnx, _repetition_cut

FIXTURE = Path(__file__).parent / "fixtures" / "gaussian.png"
MODEL_DIR = Path(__file__).resolve().parents[1] / "models" / "texteller"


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
