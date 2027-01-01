<div align="center">

<img src="assets/icon.png" width="76" alt="EasyCopyTex Logo" />

<h1>EasyCopyTex</h1>

<p><strong>Open-Source High-Accuracy Formula OCR &amp; Zero-Friction Screenshot-to-Word Workbench</strong></p>

<p>
  <a href="https://xdd77.github.io/EasyCopyTex/"><img src="https://img.shields.io/badge/Live%20Web%20App-Try%20Now-0A84FF?style=for-the-badge" alt="Live Web App" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/badge/Desktop%20App-v2.5.2-16a34a?style=for-the-badge" alt="Desktop Download" /></a>
</p>

<p>
  <a href="https://github.com/xdd77/EasyCopyTex/actions/workflows/ci.yml"><img src="https://github.com/xdd77/EasyCopyTex/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/actions/workflows/pages.yml"><img src="https://github.com/xdd77/EasyCopyTex/actions/workflows/pages.yml/badge.svg" alt="Web Pages" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/github/v/release/xdd77/EasyCopyTex?color=2563eb" alt="Release" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/github/downloads/xdd77/EasyCopyTex/total?color=16a34a" alt="Downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xdd77/EasyCopyTex?color=blue" alt="License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/Inference-ONNX%20Runtime-005CED" alt="ONNX Runtime" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-64748b" alt="Platforms" />
</p>

<p>
  <a href="https://xdd77.github.io/EasyCopyTex/"><b>Live Web App</b></a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#benchmarks-linxylatex_ocr-cpu-fp32">Benchmarks</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="README.md">中文文档</a>
</p>

<br/>

![EasyCopyTex v2.5 Live Demo](assets/showcase/demo-v25-en.gif)

</div>

**EasyCopyTex v2.5** is an open-source mathematical formula recognition (Image-to-LaTeX / Microsoft Word) workbench available as both a **standalone desktop app (Windows / macOS / Linux)** and a **zero-server pure-browser Web Edition ([xdd77.github.io/EasyCopyTex](https://xdd77.github.io/EasyCopyTex/))**. It features a **Minimalist Split-Pane Formula Workbench** with a unified optical viewfinder + `Σ` brand mark, dot-grid canvas, floating glass Action Dock, tactile micro-bevel buttons, unified spring-sliding switches, and a dark LaTeX code drawer.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/showcase/web-edition-v25.png" alt="Zero-Server Browser Web Edition (v2.5)" />
      <br/>
      <sub><b>Web Edition (v2.5)</b> · Zero-server ONNX Runtime Web, cached ~234 MB weights, local import &amp; cache clear</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/showcase/preview-v25-light.png" alt="Light Split Workbench (v2.5)" />
      <br/>
      <sub><b>Light Split View (v2.5)</b> · New Viewfinder Σ Icon, Sidebar Library, Glass Dock &amp; Code Copy</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/showcase/preview-v25-dark.png" alt="OLED Dark Mode and Pinned Library (v2.5)" />
      <br/>
      <sub><b>OLED Dark Mode (v2.5)</b> · Card Word/TeX/Pin Actions &amp; Batch .docx / Markdown Export</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/showcase/focus-v25-light.png" alt="Focus View Hero Canvas (v2.5)" />
      <br/>
      <sub><b>Focus View (Ctrl+/)</b> · Spring Sliding Switch &amp; Distraction-Free Hero Canvas</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/showcase/command-palette-v25.png" width="76%" alt="Command Palette (Ctrl+K / ⌘K)" />
  <br/>
  <sub><b>Command Palette (Ctrl+K / ⌘K)</b> · Search Actions, Toggle Layout, Switch Engines &amp; History</sub>
</p>

## Highlights

- **Dual-Mode: Standalone Desktop + Zero-Server Web Edition (v2.5)**:
  - **Web Edition ([Open App](https://xdd77.github.io/EasyCopyTex/))**: Static GitHub Pages site running pure-browser **ONNX Runtime Web** (`WebGPU` preferred, `WASM SIMD` fallback). Offers **same-origin direct download** for both lightweight **`PP-FormulaNet+ S` (~234 MB)** and flagship **`768px` `PP-FormulaNet+ L` INT8 (~294 MB)** with **4-way parallel resumable chunk caching**, plus **local `.onnx` import**, **0-MB VLM API**, screen-frame capture (`getDisplayMedia`), and one-click cache clear.
  - **Desktop App (Windows / macOS / Linux)**: Dedicated window + tray icon with global `Alt+Shift+S` snip-to-Word hotkey; compact `44.76 MiB` Windows archive.
- **Minimalist Split-Pane Formula Workbench**: Full-viewport `100vh` layout with tactile micro-bevel buttons, shared inline SVG sprite, synchronous spring sliding thumbs across **Engine**, **All / Saved**, and **Split / Focus** switches, embedded watch `.mini-switch`, one-click LaTeX **Copy** button with emerald checkmark morph, `Ctrl+K` / `⌘K` Command Palette, and zero-upload privacy.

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

### Option 1: Live Web Edition (Zero-Server, Instant Access)

Open **[https://xdd77.github.io/EasyCopyTex/](https://xdd77.github.io/EasyCopyTex/)** directly in Chrome / Edge:
- Runs 100% locally in your browser via **ONNX Runtime Web** (`WebGPU` preferred, `WASM SIMD` fallback) — zero uploads, zero server bottlenecks.
- Downloads either lightweight **`PP-FormulaNet+ S` (~234 MB)** or flagship **`768px` `PP-FormulaNet+ L` INT8 (~294 MB)** directly from the same origin with **4-way parallel resumable caching** (also supports local `.onnx` file import, **0-MB VLM API**, and one-click cache clear).

### Option 2: Standalone Desktop App (Recommended for Daily Writing)

Download the prebuilt archive from **GitHub Releases** (e.g. `EasyCopyTex-v2.5.0-win64.zip`, ~44.8 MiB), **extract to a permanent folder**, and double-click **`EasyCopyTex.exe`**:
- Runs in a dedicated app window + system tray icon with global **`Alt+Shift+S` Snip → Word** hotkey, desktop toast notifications, and archive temp-folder launch protection.
- On first launch, click one button inside the UI to download `PP-FormulaNet+ L` ONNX weights (~697 MB, supports `hf-mirror.com`), then work 100% offline.

To build the desktop bundle yourself:

```bash
pip install -e ".[desktop]"
python scripts/build_app.py
```

### Option 3: From Source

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
| **`v2.5.2`** | 2027-01-01 | Added same-origin direct download for flagship **`PP-FormulaNet+ L` (768px INT8, ~294 MB)** on Web Edition plus **4-way parallel resumable chunk downloading** |
| **`v2.5.1`** | 2027-01-01 | Fixed Mainland China Web Edition `Failed to fetch` / CORS block via same-origin GitHub Pages chunks and async WebGPU tensor readback |
| **`v2.5.0`** | 2026-12-31 | Zero-server **Browser Web Edition** on GitHub Pages (`ONNX Runtime Web`, `PP-FormulaNet+ S` 234 MB default, optional `PP-FormulaNet+ L`, local weight import, 0-MB VLM, Cache API clear), upgraded viewfinder `Σ` brand logo, relative asset paths & sync sliding thumbs |
| **`v2.4.0`** | 2026-12-31 | Refined tactile button optics, inline SVG sprite, unified sliding thumbs, embedded watch switch, drawer Copy button & sidebar `TeX` action; slimmed desktop ZIP `-12.6%` (`53.51 MB` → `46.79 MB`) and demo GIFs `-85.2%` (`348–353 KB`) |
| **`v2.3.0`** | 2026-12-31 | Minimalist split-pane workbench redesign (vibrancy sidebar + dot-grid canvas + liquid-glass Action Dock + dark code drawer + Split/Focus views), fixed tray toast callback & data-URL decoding |
| **`v2.2.0`** | 2026-12-30 | Minimalist UI redesign, frosted glass & spring motion, optical scan sweep, `Ctrl+K` Command Palette, preview zoom/compare, live LaTeX linter & tidy, history search/pinning |
| **`v2.1.0`** | 2026-12-18 | Global `Alt+Shift+S` snip-to-Word hotkey, native tray alerts, `tidy_latex` spacing cleaner, universal INT8 quantization, archive-temp launch guard |
| **`v2.0.0`** | 2026-12-17 | Default `PP-FormulaNet+ L (768px)` engine, multi-model manager, VLM API support, clipboard screenshot-to-Word watcher, 2x image enhance & syntax auto-retry |
| **`v1.0.1`** | 2026-12-17 | Normalized Word n-ary MathML `<mrow>` operands to eliminate dotted placeholder boxes (`⬚`) |
| **`v1.0.0`** | 2026-12-10 | Initial open-source release: pure ONNX `TexTeller`, Web UI, FastAPI, CLI, Docker & cross-platform desktop app |

## License

Apache License 2.0 ([LICENSE](LICENSE)). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party attributions.
