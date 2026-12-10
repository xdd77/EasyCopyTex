# EasyCopyTex

[中文文档](README.md)

**EasyCopyTex** is an open-source mathematical formula recognition (Image-to-LaTeX / Microsoft Word) system powered by [TexTeller](https://github.com/OleehyO/TexTeller) on pure **ONNX Runtime** — no PyTorch runtime required in production.

It provides a self-hosted Web UI, REST API, CLI (`serve`, `recognize`, `watch`), Docker deployment, and **one-click copy directly into native editable Microsoft Word / WPS / MathType equations** plus client-side `.docx` export.

## Highlights

- **Pure ONNX Runtime Inference**: `encoder_model.onnx` + `decoder_model_merged.onnx` with KV-cache, greedy & beam search decoding, repetition loop guard, and zero PyTorch dependency.
- **Direct Word / WPS / MathType Copy**:
  - **Copy for Word (`Ctrl+Shift+C`)**: Places clean Presentation MathML on the clipboard — `Ctrl+V` in Microsoft Word, WPS Office, or MathType inserts a native editable equation.
  - **Word Rich Text (OMML)**: Converts LaTeX → MathML → OMML in the browser via vendored MathJax + `mathml2omml`.
  - **`.docx` Export**: Pure JS zero-dependency `.docx` builder embedding native `<m:oMathPara>` equations (single formula or full history batch).
- **100% Self-Contained Frontend**: Zero external CDN calls; MathJax 3 and `mathml2omml` are vendored locally under `web/vendor/`.
- **Production Features**: Global `Ctrl+V` screenshot paste, interactive drag-to-crop, auto dark-mode inversion, transparent PNG handling, batch upload, live LaTeX editor, API key auth, rate limiting, and Docker / GPU Dockerfiles.

## Benchmarks (`linxy/LaTeX_OCR`, CPU FP32)

| Subset | N | Mode | Exact Match | 1-NED | Avg Latency (CPU) |
| :--- | :---: | :--- | :---: | :---: | :---: |
| `printed_full` | 100 | FP32, `beams=1` | 53.0% | **94.1%** | 2683 ms/img |
| `printed_small` | 30 | FP32, `beams=1` | **63.3%** | **93.2%** | 2679 ms/img |
| `printed_small` | 30 | FP32, `beams=3` | 56.7% | 93.0% | 6782 ms/img |
| `handwritten` | 70 | FP32, `beams=1` | **100.0%** | **100.0%** | 1970 ms/img |

## Quick Start

### Option 1: Standalone Desktop App (Recommended)

Download the prebuilt archive from **GitHub Releases** (e.g. `EasyCopyTex-v1.0.0-win64.zip`), unzip, and double-click **`EasyCopyTex.exe`**:
- Runs in a dedicated app window + system tray icon (`Open`, `Open in Browser`, `Open Model Folder`, `Quit`).
- On first launch, click one button inside the UI to download the TexTeller ONNX weights (~1.2 GB, supports `hf-mirror.com`), then work 100% offline.

To build the desktop bundle yourself:

```bash
pip install -e ".[desktop]"
python scripts/build_app.py
```

### Option 2: From Source

```bash
python -m venv .venv
# Activate venv, then:
pip install -e .

# Download ONNX weights (use --mirror for hf-mirror.com)
easycopytex download

# Launch Web UI + REST API at http://127.0.0.1:8000
easycopytex serve
```

Or deploy via Docker Compose:

```bash
docker compose up -d --build
```

## CLI Commands

- `easycopytex download [--mirror]` — multi-connection model downloader
- `easycopytex quantize` — dynamic INT8 encoder quantization
- `easycopytex serve [--host 0.0.0.0] [--port 8000]` — run Web UI & FastAPI server
- `easycopytex recognize img.png [--copy] [--json]` — recognize images from terminal
- `easycopytex watch` — monitor OS clipboard for screenshots and auto-copy recognized LaTeX

## License

Apache License 2.0 ([LICENSE](LICENSE)). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party attributions.
