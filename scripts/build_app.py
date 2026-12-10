"""Build the standalone EasyCopyTex application and release archive.

Usage:
    python scripts/build_app.py
    python scripts/build_app.py --bundle-models   # include models/texteller inside the zip
"""

from __future__ import annotations

import argparse
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from easycopytex import __version__  # noqa: E402


def _platform_tag() -> str:
    sys_name = sys.platform
    arch = platform.machine().lower()
    if sys_name == "win32":
        return "win64" if "64" in arch or "amd64" in arch else f"win-{arch}"
    if sys_name == "darwin":
        return "macos-arm64" if "arm" in arch or "aarch64" in arch else "macos-x64"
    return f"linux-{arch}"


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--bundle-models", action="store_true", help="Copy models/texteller into the packaged app")
    ap.add_argument("--skip-archive", action="store_true", help="Only build dist/EasyCopyTex without zipping")
    args = ap.parse_args()

    spec = ROOT / "packaging" / "easycopytex.spec"
    dist_app = ROOT / "dist" / "EasyCopyTex"
    release_dir = ROOT / "release"

    for p in (ROOT / "build", dist_app):
        if p.exists():
            shutil.rmtree(p)

    cmd = [sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", str(spec)]
    print("Running:", " ".join(cmd))
    subprocess.run(cmd, cwd=ROOT, check=True)

    # Copy quick-start README next to the executable
    for fname in ("README.md", "README_EN.md", "LICENSE", "THIRD_PARTY_NOTICES.md"):
        src = ROOT / fname
        if src.is_file():
            shutil.copy2(src, dist_app / fname)

    if args.bundle_models:
        src_models = ROOT / "models" / "texteller"
        if not src_models.is_dir():
            raise FileNotFoundError(f"--bundle-models requested, but {src_models} does not exist")
        dst_models = dist_app / "models" / "texteller"
        dst_models.mkdir(parents=True, exist_ok=True)
        for item in src_models.iterdir():
            if item.is_file() and not item.name.endswith(".parts"):
                shutil.copy2(item, dst_models / item.name)

    if args.skip_archive:
        print(f"Built app directory: {dist_app}")
        return 0

    release_dir.mkdir(parents=True, exist_ok=True)
    tag = _platform_tag()
    base_name = f"EasyCopyTex-v{__version__}-{tag}"

    if sys.platform == "win32":
        archive = release_dir / f"{base_name}.zip"
        tmp_archive = release_dir / f"{base_name}.zip.tmp"
        print(f"Creating {archive} ...")
        with zipfile.ZipFile(tmp_archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for file in sorted(dist_app.rglob("*")):
                if file.is_file():
                    arcname = Path("EasyCopyTex") / file.relative_to(dist_app)
                    zf.write(file, arcname.as_posix())
        tmp_archive.replace(archive)
    else:
        archive = release_dir / f"{base_name}.tar.gz"
        if archive.exists():
            archive.unlink()
        print(f"Creating {archive} ...")
        with tarfile.open(archive, "w:gz") as tf:
            tf.add(dist_app, arcname="EasyCopyTex")

    digest = _sha256(archive)
    sums_file = release_dir / "SHA256SUMS.txt"
    existing = []
    if sums_file.is_file():
        existing = [l for l in sums_file.read_text(encoding="utf-8").splitlines() if l and not l.endswith(archive.name)]
    existing.append(f"{digest}  {archive.name}")
    sums_file.write_text("\n".join(existing) + "\n", encoding="utf-8")

    print(f"Done: {archive} ({archive.stat().st_size / 1e6:.1f} MB)")
    print(f"SHA256: {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
