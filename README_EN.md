<div align="center">

<img src="assets/icon.png" width="76" alt="EasyCopyTex Logo" />

<h1>EasyCopyTex</h1>

<p><strong>Open-Source High-Accuracy Formula OCR &amp; Zero-Friction Screenshot-to-Word Workbench</strong></p>

<p>
  <a href="https://github.com/xdd77/EasyCopyTex/actions/workflows/ci.yml"><img src="https://github.com/xdd77/EasyCopyTex/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/github/v/release/xdd77/EasyCopyTex?color=2563eb" alt="Release" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/github/downloads/xdd77/EasyCopyTex/total?color=16a34a" alt="Downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xdd77/EasyCopyTex?color=blue" alt="License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/Inference-ONNX%20Runtime-005CED" alt="ONNX Runtime" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-64748b" alt="Platforms" />
</p>

<p>
  <a href="#highlights">Highlights</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#benchmarks-linxylatex_ocr-cpu-fp32">Benchmarks</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="README.md">中文文档</a>
</p>

<br/>

![EasyCopyTex Live Demo](assets/showcase/demo-en.gif)

</div>

**EasyCopyTex v2.2** is an open-source mathematical formula recognition (Image-to-LaTeX / Microsoft Word) workbench featuring an **Apple-inspired minimalist glass UI with silky spring micro-interactions**. Powered by **`768×768` `PP-FormulaNet_plus-L`** (default, Apache-2.0), sliding-switch **`TexTeller`** local ONNX weights, and optional **OpenAI-compatible Vision LLMs (VLMs)** — running purely on **ONNX Runtime** with zero PyTorch or PaddlePaddle dependencies.

It provides **one-click & automatic background "Screenshot → Word" clipboard sync** (generating native editable Microsoft Word / WPS / MathType equations), a **`Ctrl+K` / `⌘K` Command Palette**, **preview zoom & source comparison**, **live LaTeX linting & smart snippets**, history search/pinning, client-side `.docx` export, REST API (`/api/docs`), CLI, desktop tray app, and Docker deployment.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/showcase/preview-light.png" alt="Light Minimalist Workspace (v2.2)" />
      <br/>
      <sub><b>Light Mode (v2.2)</b> · Frosted Glass Topbar, Sliding Segmented Switcher &amp; Live Linter</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/showcase/preview-dark.png" alt="Dark OLED Theme and Pinned History (v2.2)" />
      <br/>
      <sub><b>Dark OLED Mode (v2.2)</b> · History Search, Star Pinning &amp; Batch .docx / Markdown Export</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/showcase/command-palette.png" width="76%" alt="Spotlight Command Palette (Ctrl+K / ⌘K)" />
      <br/>
      <sub><b>Command Palette (Ctrl+K / ⌘K)</b> · Search Actions, Switch Engines &amp; Jump to History</sub>
    </td>
  </tr>
</table>

## Highlights

- **Apple-Inspired Minimalist UI & Motion (v2.2)**: Frosted 3-zone topbar, spring sliding segmented engine switcher, luminous optical scan sweep with live timer, copy-to-Word emerald checkmark morph, floating HUD pill toasts, OLED dark theme, `Ctrl+K` / `⌘K` Command Palette, preview zoom (`75%–180%`) & original-image compare, live LaTeX linter, one-click tidy, smart cursor-aware snippets, and history search/pinning — 100% offline with zero external CDNs.

- **Dual Local ONNX Engines + VLM API**:
  - **PP-FormulaNet+ L (Default, ~697 MB)**: `768×768` SOTA printed formula, matrix, multi-line `cases`/`aligned`, and CJK formula accuracy.
  - **TexTeller (Hot-Swappable)**: 448px ViT+TrOCR engine with beam search and token confidence scores.
  - **VLM Vision API**: Connect local Ollama (`qwen2.5vl:7b`), Alibaba DashScope (`qwen-vl-max`), SiliconFlow, or OpenRouter (credentials saved only in browser `localStorage` or server env vars).
- **Zero-Friction "Screenshot → Word"**:
  - **Global Hotkey (`Alt+Shift+S`) & One-Click Capture**: Press `Alt+Shift+S` anywhere on Windows, trigger **Snip → Word** in the Web UI / System Tray, or keep **Watching Clipboard** (`easycopytex watch --format word`) active. Snips convert directly to Word-ready MathML with desktop toast alerts — just `Ctrl+V` in Word, WPS, or MathType.
  - **Copy for Word (`Ctrl+Shift+C`)**, **Word Rich Text (OMML)**, and **`.docx` Export** work 100% offline with vendored MathJax 3 and `mathml2omml`.
- **Smart Enhancement & Clean LaTeX Output**: 2x upscale + adaptive binarization (`--enhance`), dark-mode inversion, transparent PNG compositing, automatic LaTeX syntax tidying (`tidy_latex`), and syntax-aware retry.

## Benchmarks (`linxy/LaTeX_OCR`, CPU FP32)

| Engine | Subset | N | Mode | Exact Match | 1-NED | Avg Latency (CPU) |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: |
| **`PP-FormulaNet+ L` (v2 Default)** | `printed_full` | 100 | FP32 (`768×768`) | **71.0%** (+18.0%) | **96.8%** | 5067 ms/img |
| **`PP-FormulaNet+ L` (v2 Default)** | `printed_small` | 30 | FP32 (`768×768`) | **66.7%** (+3.4%) | **96.8%** | 5498 ms/img |
| **`PP-FormulaNet+ L` (v2 Default)** | `handwritten` | 70 | FP32 (`768×768`) | 82.9% | 97.4% | 4184 ms/img |
| `TexTeller` (v1 / Optional) | `printed_full` | 100 | FP32, `beams=1` | 53.0% | 94.1% | 2683 ms/img |
| `TexTeller` (v1 / Optional) | `printed_small` | 30 | FP32, `beams=1` | 63.3% | 93.2% | 2679 ms/img |
| `TexTeller` (v1 / Optional) | `handwritten` | 70 | FP32, `beams=1` | **100.0%** | **100.0%** | 1970 ms/img |

## Quick Start

### Option 1: Standalone Desktop App (Recommended)

Download the prebuilt archive from **GitHub Releases** (e.g. `EasyCopyTex-v2.2.0-win64.zip`), **extract to a permanent folder**, and double-click **`EasyCopyTex.exe`**:
- Runs in a dedicated app window + system tray icon with global **`Alt+Shift+S` Snip → Word** hotkey, desktop toast notifications, and archive temp-folder launch protection.
- On first launch, click one button inside the UI to download `PP-FormulaNet+ L` ONNX weights (~697 MB, supports `hf-mirror.com`), then work 100% offline.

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

# Download default PP-FormulaNet+ L (~697 MB; add --mirror for hf-mirror.com)
easycopytex download --mirror
# Or download TexTeller / both:
# easycopytex download --model all --mirror

# Launch Web UI + REST API at http://127.0.0.1:8000
easycopytex serve
```

Or deploy via Docker Compose (`ECT_MODELS_ROOT=/models`):

```bash
easycopytex download --model pp_formulanet --mirror
docker compose up -d --build
```

## CLI Commands

- `easycopytex download [--model pp_formulanet|texteller|all] [--mirror]` — multi-connection model downloader
- `easycopytex quantize --model-dir models/pp_formulanet` — dynamic INT8 quantization (`PP-FormulaNet+ L` or `TexTeller`; enable via `ECT_PRECISION=int8`)
- `easycopytex serve [--engine pp_formulanet|texteller] [--host 0.0.0.0] [--port 8000]` — run Web UI & FastAPI server
- `easycopytex recognize img.png [--engine auto|pp_formulanet|texteller|vlm] [--enhance] [--format word|latex] [--copy]` — recognize images from terminal
- `easycopytex watch [--format word|latex]` — monitor OS clipboard for screenshots and auto-copy Word MathML or LaTeX

## Architecture

```mermaid
flowchart LR
    In["Screenshot / Clipboard / Drag-Drop"] --> Pre["Preprocess: Invert / Trim / 2x Enhance"]
    Pre --> Mgr["EngineManager"]
    Mgr --> PP["PP-FormulaNet+ L 768px (ONNX)"]
    Mgr --> TT["TexTeller 448px (ONNX)"]
    Mgr --> VLM["OpenAI-Compatible VLM API"]
    PP --> Post["LaTeX Syntax Check & Auto-Retry"]
    TT --> Post
    VLM --> Post
    Post --> Out["Word Native MathML / OMML / .docx / LaTeX"]
```

## Release History

See [CHANGELOG.md](CHANGELOG.md) and [GitHub Releases](https://github.com/xdd77/EasyCopyTex/releases) for full details.

| Version | Date | Highlights |
| :--- | :---: | :--- |
| **`v2.2.0`** | 2026-12-30 | Apple-inspired minimalist UI redesign, frosted glass & spring motion, optical scan sweep, `Ctrl+K` Command Palette, preview zoom/compare, live LaTeX linter & tidy, history search/pinning |
| **`v2.1.0`** | 2026-12-18 | Global `Alt+Shift+S` snip-to-Word hotkey, native tray alerts, `tidy_latex` spacing cleaner, universal INT8 quantization, archive-temp launch guard |
| **`v2.0.0`** | 2026-12-17 | Default `PP-FormulaNet+ L (768px)` engine, multi-model manager, VLM API support, clipboard screenshot-to-Word watcher, 2x image enhance & syntax auto-retry |
| **`v1.0.1`** | 2026-12-17 | Normalized Word n-ary MathML `<mrow>` operands to eliminate dotted placeholder boxes (`⬚`) |
| **`v1.0.0`** | 2026-12-10 | Initial open-source release: pure ONNX `TexTeller`, Web UI, FastAPI, CLI, Docker & cross-platform desktop app |

## License

Apache License 2.0 ([LICENSE](LICENSE)). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party attributions.
