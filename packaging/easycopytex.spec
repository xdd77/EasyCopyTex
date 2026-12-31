# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec for EasyCopyTex standalone desktop application."""

import sys
from pathlib import Path
from PyInstaller.utils.hooks import collect_data_files, collect_dynamic_libs, collect_submodules

ROOT = Path(SPECPATH).resolve().parent

binaries = collect_dynamic_libs("onnxruntime")
datas = [
    (str(ROOT / "web"), "web"),
    (str(ROOT / "assets" / "icon.png"), "assets"),
    (str(ROOT / "LICENSE"), "."),
    (str(ROOT / "THIRD_PARTY_NOTICES.md"), "."),
]
datas += collect_data_files("tokenizers")
datas += collect_data_files("latex2mathml")

hiddenimports = [
    "uvicorn.logging",
    "uvicorn.loops",
    "uvicorn.loops.auto",
    "uvicorn.protocols",
    "uvicorn.protocols.http",
    "uvicorn.protocols.http.auto",
    "uvicorn.lifespan",
    "uvicorn.lifespan.on",
    "multipart",
    "python_multipart",
    "anyio._backends._asyncio",
]
hiddenimports += collect_submodules("pystray")
hiddenimports += collect_submodules("latex2mathml")

excludes = [
    "tkinter",
    "_tkinter",
    "matplotlib",
    "scipy",
    "pandas",
    "pytest",
    "IPython",
    "torch",
    "torchvision",
    "transformers",
    "onnx",
    "setuptools",
    "pkg_resources",
    "wheel",
    "pip",
    "distutils",
    "unittest",
    "cv2",
    "pydoc",
    "PIL._avif",
    "PIL.AvifImagePlugin",
    "PIL._imagingcms",
    "PIL.ImageCms",
    "PIL._imagingtk",
    "PIL.ImageTk",
    "PIL.ImageQt",
    "PIL._imagingft",
    "PIL.ImageFont",
    "watchfiles",
    "websockets",
    "yaml",
    "httptools",
    "numpy.testing",
    "numpy.f2py",
    "doctest",
    "pdb",
    "xmlrpc",
    "lib2to3",
]

a = Analysis(
    [str(ROOT / "packaging" / "launcher.py")],
    pathex=[str(ROOT)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=excludes,
    noarchive=False,
)

# Defensively drop large unused transitive shared libraries (Pillow extras & watchfiles)
_DROP_BIN_SUBSTRINGS = ("_avif", "_imagingft", "_imagingcms", "_imagingtk", "_rust_notify")
a.binaries = [
    b for b in a.binaries
    if not any(tok in b[0].lower().replace("\\", "/") for tok in _DROP_BIN_SUBSTRINGS)
]

pyz = PYZ(a.pure)

icon_file = str(ROOT / "assets" / "icon.ico") if sys.platform == "win32" else None

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="EasyCopyTex",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    icon=icon_file,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="EasyCopyTex",
)
