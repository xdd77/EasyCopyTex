"""Model downloader with multi-connection range requests and mirror support.

    python -m easycopytex download                 # huggingface.co
    python -m easycopytex download --mirror        # https://hf-mirror.com (mainland China)
    HF_ENDPOINT=https://hf-mirror.com python -m easycopytex download
"""

from __future__ import annotations

import os
import shutil
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable

REPO = "OleehyO/TexTeller"
SMALL_FILES = [
    "config.json",
    "generation_config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "special_tokens_map.json",
    "added_tokens.json",
    "vocab.json",
    "merges.txt",
]
LARGE_FILES = ["encoder_model.onnx", "decoder_model_merged.onnx"]
ALL_FILES = SMALL_FILES + LARGE_FILES
UA = {"User-Agent": "easycopytex-downloader/1.0"}

ProgressCallback = Callable[[dict], None]


def _endpoint(mirror: bool) -> str:
    if mirror:
        return "https://hf-mirror.com"
    return os.environ.get("HF_ENDPOINT", "https://huggingface.co").rstrip("/")


def _head(url: str) -> tuple[str, int]:
    """Follow redirects and return (final_url, size)."""
    req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        final = r.geturl()
        cr = r.headers.get("Content-Range")
        if cr and "/" in cr:
            return final, int(cr.rsplit("/", 1)[1])
        return final, int(r.headers.get("Content-Length", 0))


def _fetch_range(url: str, start: int, end: int, dst: Path, progress: list, lock: threading.Lock):
    for attempt in range(8):
        try:
            have = dst.stat().st_size if dst.exists() else 0
            if start + have > end:
                return
            req = urllib.request.Request(url, headers={**UA, "Range": f"bytes={start + have}-{end}"})
            with urllib.request.urlopen(req, timeout=60) as r, open(dst, "ab") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
                    with lock:
                        progress[0] += len(chunk)
            if dst.stat().st_size >= end - start + 1:
                return
        except Exception as e:  # noqa: BLE001
            if attempt == 7:
                raise
            time.sleep(2 + attempt * 2)
            print(f"\n  retry {dst.name}: {e}", file=sys.stderr)


def download_file(
    url: str,
    out: Path,
    connections: int = 16,
    *,
    file_index: int = 1,
    total_files: int = 1,
    on_progress: ProgressCallback | None = None,
) -> None:
    if out.exists() and out.stat().st_size > 0:
        size = out.stat().st_size
        print(f"  ✓ {out.name} (exists)")
        if on_progress:
            on_progress(
                {
                    "file": out.name,
                    "file_index": file_index,
                    "total_files": total_files,
                    "downloaded_bytes": size,
                    "total_bytes": size,
                    "speed_mb_s": 0.0,
                }
            )
        return
    final, size = _head(url)
    tmpdir = out.parent / (out.name + ".parts")
    tmpdir.mkdir(parents=True, exist_ok=True)
    if size <= 0 or size < 8 << 20:
        connections = 1
    if size <= 0:
        with urllib.request.urlopen(urllib.request.Request(final, headers=UA), timeout=120) as r, open(out, "wb") as f:
            shutil.copyfileobj(r, f)
        shutil.rmtree(tmpdir, ignore_errors=True)
        print(f"  ✓ {out.name}")
        return

    seg = (size + connections - 1) // connections
    ranges = [(i * seg, min(size, (i + 1) * seg) - 1) for i in range(connections) if i * seg < size]
    progress = [sum((tmpdir / f"{i}.part").stat().st_size for i in range(len(ranges)) if (tmpdir / f"{i}.part").exists())]
    lock = threading.Lock()
    t0 = time.time()
    start_bytes = progress[0]
    with ThreadPoolExecutor(len(ranges)) as ex:
        futs = [ex.submit(_fetch_range, final, s, e, tmpdir / f"{i}.part", progress, lock) for i, (s, e) in enumerate(ranges)]
        while not all(f.done() for f in futs):
            time.sleep(0.5)
            done = progress[0]
            speed = (done - start_bytes) / max(time.time() - t0, 1e-6) / 1e6
            print(f"\r  {out.name}: {done / size * 100:5.1f}%  {done / 1e6:7.1f}/{size / 1e6:.1f} MB  {speed:5.1f} MB/s", end="", flush=True)
            if on_progress:
                on_progress(
                    {
                        "file": out.name,
                        "file_index": file_index,
                        "total_files": total_files,
                        "downloaded_bytes": done,
                        "total_bytes": size,
                        "speed_mb_s": round(speed, 2),
                    }
                )
        for f in futs:
            f.result()
    with open(out.with_suffix(out.suffix + ".tmp"), "wb") as w:
        for i in range(len(ranges)):
            with open(tmpdir / f"{i}.part", "rb") as r:
                shutil.copyfileobj(r, w, 16 << 20)
    tmp = out.with_suffix(out.suffix + ".tmp")
    if tmp.stat().st_size != size:
        raise RuntimeError(f"size mismatch for {out.name}: {tmp.stat().st_size} != {size}")
    tmp.replace(out)
    shutil.rmtree(tmpdir, ignore_errors=True)
    if on_progress:
        on_progress(
            {
                "file": out.name,
                "file_index": file_index,
                "total_files": total_files,
                "downloaded_bytes": size,
                "total_bytes": size,
                "speed_mb_s": 0.0,
            }
        )
    print(f"\r  ✓ {out.name} ({size / 1e6:.0f} MB)" + " " * 40)


def download(
    model_dir: str | Path,
    mirror: bool = False,
    connections: int = 16,
    on_progress: ProgressCallback | None = None,
) -> Path:
    model_dir = Path(model_dir)
    model_dir.mkdir(parents=True, exist_ok=True)
    base = f"{_endpoint(mirror)}/{REPO}/resolve/main"
    print(f"Downloading {REPO} from {base} -> {model_dir}")
    total = len(ALL_FILES)
    for idx, name in enumerate(ALL_FILES, 1):
        download_file(
            f"{base}/{name}",
            model_dir / name,
            connections=connections,
            file_index=idx,
            total_files=total,
            on_progress=on_progress,
        )
    print("Done.")
    return model_dir
