"""Image preprocessing for formula recognition.

Robust input handling matters as much as the model for real-world accuracy:
- transparent PNGs (copied from web pages) are composited onto white,
- dark-mode screenshots are auto-inverted,
- borders are trimmed and the image is letter-boxed exactly like TexTeller training.
"""

from __future__ import annotations

import io
from collections import Counter

import numpy as np
from PIL import Image, ImageFilter, ImageOps

# TexTeller statistics (grayscale formula images)
IMAGE_MEAN = 0.9545467
IMAGE_STD = 0.15394445
FIXED_IMG_SIZE = 448

# PP-FormulaNet statistics (RGB formula images)
PPF_IMAGE_SIZE = 768
PPF_MEAN = np.array([0.7931, 0.7931, 0.7931], dtype=np.float32)
PPF_STD = np.array([0.1738, 0.1738, 0.1738], dtype=np.float32)

MAX_PIXELS = 40_000_000  # refuse decompression bombs


class ImageError(ValueError):
    """Raised for unreadable / invalid input images."""


def load_image(data: bytes | Image.Image | np.ndarray) -> Image.Image:
    """Decode arbitrary input to an RGB PIL image with alpha flattened onto white."""
    if isinstance(data, np.ndarray):
        img = Image.fromarray(data)
    elif isinstance(data, Image.Image):
        img = data
    else:
        if not data:
            raise ImageError("empty image")
        Image.MAX_IMAGE_PIXELS = MAX_PIXELS
        try:
            img = Image.open(io.BytesIO(data))
            img.load()
        except Exception as e:  # noqa: BLE001
            raise ImageError(f"cannot decode image: {e}") from e

    img = ImageOps.exif_transpose(img)

    if img.mode in ("I;16", "I;16B", "I;16L", "I"):
        arr = np.asarray(img, dtype=np.float32)
        arr = (arr / max(arr.max(), 1.0) * 255.0).astype(np.uint8)
        img = Image.fromarray(arr)

    if img.mode == "P":
        img = img.convert("RGBA")
    if img.mode in ("RGBA", "LA"):
        rgba = img.convert("RGBA")
        alpha = np.asarray(rgba)[..., 3]
        if alpha.min() < 250:
            # Transparent background: decide whether ink is light (dark-theme web pages) or dark.
            rgb = np.asarray(rgba)[..., :3].astype(np.float32)
            opaque = alpha > 128
            ink_lum = rgb[opaque].mean() if opaque.any() else 0.0
            bg_color = (0, 0, 0, 255) if ink_lum > 160 else (255, 255, 255, 255)
            bg = Image.new("RGBA", rgba.size, bg_color)
            img = Image.alpha_composite(bg, rgba)
    return img.convert("RGB")


def _background_color(arr: np.ndarray) -> np.ndarray:
    corners = [tuple(arr[0, 0]), tuple(arr[0, -1]), tuple(arr[-1, 0]), tuple(arr[-1, -1])]
    return np.array(Counter(corners).most_common(1)[0][0], dtype=np.int16)


def trim_border(arr: np.ndarray, threshold: int = 15) -> np.ndarray:
    """Crop to the bounding box of pixels that differ from the corner background colour."""
    bg = _background_color(arr)
    diff = np.abs(arr.astype(np.int16) - bg[None, None, :])
    gray = diff @ np.array([0.299, 0.587, 0.114])
    mask = gray > threshold
    if not mask.any():
        return arr
    ys = np.where(mask.any(axis=1))[0]
    xs = np.where(mask.any(axis=0))[0]
    return arr[ys[0] : ys[-1] + 1, xs[0] : xs[-1] + 1]


def normalize_polarity(gray: np.ndarray) -> np.ndarray:
    """Make sure we have dark ink on a light background (handles dark-mode screenshots)."""
    border = np.concatenate([gray[0, :], gray[-1, :], gray[:, 0], gray[:, -1]])
    if np.median(border) < 110 and np.median(gray) < 128:
        return 255 - gray
    return gray


def _resized_size(h: int, w: int, size: int = FIXED_IMG_SIZE - 1, max_size: int = FIXED_IMG_SIZE):
    """Replicates torchvision ``Resize(size, max_size=...)`` output size computation."""
    short, long = (w, h) if w <= h else (h, w)
    new_short, new_long = size, int(size * long / short)
    if new_long > max_size:
        new_short, new_long = int(max_size * new_short / new_long), max_size
    new_w, new_h = (new_short, new_long) if w <= h else (new_long, new_short)
    return max(new_h, 1), max(new_w, 1)


def enhance_formula_image(img: Image.Image) -> Image.Image:
    """Upscale tiny crops, gently stretch low contrast, and sharpen blurry screenshots."""
    w, h = img.size
    if h < 48 or w < 48:
        scale = 2 if min(w, h) >= 20 else 3
        img = img.resize((w * scale, h * scale), Image.Resampling.BICUBIC)
    arr = np.asarray(img.convert("RGB"), dtype=np.float32)
    gray = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    lo, hi = float(np.percentile(gray, 2)), float(np.percentile(gray, 98))
    if 10.0 < (hi - lo) < 190.0:
        arr = np.clip((arr - lo) * (255.0 / (hi - lo)), 0.0, 255.0)
        img = Image.fromarray(arr.astype(np.uint8))
    return img.filter(ImageFilter.UnsharpMask(radius=1.2, percent=120, threshold=3))


def _ensure_light_bg_rgb(img: Image.Image) -> np.ndarray:
    rgb = img.convert("RGB")
    orig_gray = np.asarray(rgb.convert("L"))
    border = np.concatenate([orig_gray[0, :], orig_gray[-1, :], orig_gray[:, 0], orig_gray[:, -1]])
    arr = np.asarray(rgb)
    if np.median(border) < 110 and np.median(orig_gray) < 128:
        arr = 255 - arr
    return arr


def preprocess_texteller(img: Image.Image, *, enhance: bool = False) -> np.ndarray:
    """Return a float32 tensor of shape (1, 448, 448) normalised for TexTeller."""
    if enhance:
        img = enhance_formula_image(img)
    arr = _ensure_light_bg_rgb(img)
    arr = trim_border(arr)
    gray = np.asarray(Image.fromarray(arr).convert("L"))

    h, w = gray.shape
    nh, nw = _resized_size(h, w)
    resized = Image.fromarray(gray).resize((nw, nh), Image.Resampling.BICUBIC)
    x = np.asarray(resized, dtype=np.float32) / 255.0
    x = (x - IMAGE_MEAN) / IMAGE_STD

    out = np.zeros((1, FIXED_IMG_SIZE, FIXED_IMG_SIZE), dtype=np.float32)  # pad value == mean (≈white)
    out[0, :nh, :nw] = x
    return out


def crop_margin(arr: np.ndarray, gray_threshold: int = 200) -> np.ndarray:
    """Crop margins matching Hugging Face ``PPFormulaNetImageProcessor.crop_margin``."""
    gray = np.asarray(Image.fromarray(arr).convert("L"), dtype=np.float32)
    min_v, max_v = float(gray.min()), float(gray.max())
    if max_v <= min_v:
        return arr
    norm = (gray - min_v) / (max_v - min_v) * 255.0
    mask = norm < gray_threshold
    if not mask.any():
        return arr
    ys = np.where(mask.any(axis=1))[0]
    xs = np.where(mask.any(axis=0))[0]
    return arr[ys[0] : ys[-1] + 1, xs[0] : xs[-1] + 1]


def preprocess_pp_formulanet(img: Image.Image, *, enhance: bool = False) -> np.ndarray:
    """Return a float32 tensor of shape (3, 768, 768) matching ``PPFormulaNetImageProcessor``."""
    if enhance:
        img = enhance_formula_image(img)
    arr = _ensure_light_bg_rgb(img)
    arr = crop_margin(arr, gray_threshold=200)

    h, w = arr.shape[:2]
    # 1. Resize shortest edge to 768 (bilinear)
    if w < h:
        rw, rh = PPF_IMAGE_SIZE, max(1, int(round(PPF_IMAGE_SIZE * h / w)))
    else:
        rh, rw = PPF_IMAGE_SIZE, max(1, int(round(PPF_IMAGE_SIZE * w / h)))
    pil = Image.fromarray(arr).resize((rw, rh), Image.Resampling.BILINEAR)

    # 2. Thumbnail so longest edge <= 768 (bicubic)
    cw, ch = pil.size
    th, tw = min(ch, PPF_IMAGE_SIZE), min(cw, PPF_IMAGE_SIZE)
    if ch > cw:
        tw = max(1, int(cw * th / ch))
    elif cw > ch:
        th = max(1, int(ch * tw / cw))
    if (tw, th) != (cw, ch):
        pil = pil.resize((tw, th), Image.Resampling.BICUBIC)

    # 3. Center-pad onto zero-filled 768x768 RGB canvas, then rescale + normalize
    canvas = np.zeros((PPF_IMAGE_SIZE, PPF_IMAGE_SIZE, 3), dtype=np.uint8)
    top = (PPF_IMAGE_SIZE - th) // 2
    left = (PPF_IMAGE_SIZE - tw) // 2
    canvas[top : top + th, left : left + tw] = np.asarray(pil, dtype=np.uint8)

    x = canvas.astype(np.float32) / 255.0
    x = (x - PPF_MEAN) / PPF_STD
    return np.transpose(x, (2, 0, 1)).astype(np.float32)
