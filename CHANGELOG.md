# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.1.0] - 2026-12-18

### Added
- **Global Screenshot-to-Word Hotkey (`Alt+Shift+S`) & One-Click UI Capture**: Added `POST /api/capture` (localhost-guarded), topbar **「截图识别」** (`#captureBtn`), system tray action **「截图识别 → Word (Alt+Shift+S)」**, Windows system-wide `Alt+Shift+S` hotkey registration, and native OS toast notifications when background recognition copies a formula to Word.
- **Publication-Grade LaTeX Tidying (`tidy_latex`)**: Automatically compacts noisy tokenizer spacing emitted by `PP-FormulaNet+ L` / SPM decoders (`\operatorname*{ l i m }` + `\underset` → `\lim_{x \to 0}`, `_ {` → `_{`, `{ = }` → `=`, `d x` → `dx`) while keeping literal `\text{...}` spans and matrix/cases line breaks intact.
- **Universal INT8 Quantization & Precision Selection**: Extended `easycopytex quantize` and `PPFormulaNetOnnx` precision selection (`ECT_PRECISION=auto|fp32|int8`, defaulting cleanly to FP32).

### Fixed
- **Desktop Archive Temp Guard & Resilient Single-Instance Check**: Blocks accidental launches directly inside archive preview temp folders (`Temp/BNZ.`, `Temp/Rar$`, `Temp/7z`, etc.) with a helpful extraction dialog, and upgrades `_find_running_instance` to check both `/api/health` (`ui_ready`) and `GET /` so stale/broken instances never serve a blank page.

## [2.0.0] - 2026-12-17

### Added
- **SOTA Default Engine (`PP-FormulaNet_plus-L`)**: Switched default local ONNX engine to `768×768` `PP-FormulaNet_plus-L` (~697 MB, Apache-2.0) while keeping `TexTeller` as an instant hot-swappable local engine via `EngineManager` (`easycopytex/engine/registry.py`).
- **Multi-Engine & Vision LLM (VLM) Support**: Added OpenAI-compatible Vision API client (`easycopytex/engine/vlm.py`) supporting local Ollama (`qwen2.5vl`), Alibaba DashScope (`qwen-vl-max`), SiliconFlow, OpenRouter, or custom endpoints, configurable in the Web UI (stored only in browser `localStorage`) or via `ECT_VLM_*` environment variables.
- **Zero-Friction "Screenshot → Word" Clipboard Watcher**: Added backend Python LaTeX-to-Word MathML converter (`easycopytex/mathml.py` with n-ary `<mrow>` Word normalization) and background `ClipboardWatcher` (`easycopytex/watcher.py`), integrated across Web UI (`/api/watch/status`, `/api/watch/toggle` localhost-guarded), Desktop System Tray (**「监听截图自动复制到 Word」**), and `easycopytex watch` (defaulting to `--format word`).
- **Smart Image Enhancement & Syntax Auto-Retry**: Added `enhance_formula_image()` (2x upscale, autocontrast, adaptive Otsu/Sauvola-style binarization & unsharp mask for blurry/low-contrast screenshots) plus LaTeX brace/environment validator & repair (`check_latex_syntax`, `repair_latex`) with automatic retry when syntax warnings or low confidence occur.
- **Multi-Model Management & Web UI v2.0**: Added `/api/models`, `/api/model/select`, multi-model `/api/model/download`, engine switcher, Models Manager modal, VLM setup modal, live clipboard-watcher sync, `#optEnhance`, syntax warning pill, and `ECT_MODELS_ROOT`.

## [1.0.1] - 2026-12-17

### Fixed
- Wrap operands following n-ary operators (`\int`, `\sum`, `\prod`, `\oint`, etc.) in `<mrow>` before copying MathML or converting to OMML (`web/mathml_word.js`), eliminating the empty dotted placeholder box (`⬚`) in Microsoft Word.
- Strip invalid `<m:sty m:val="undefined"/>` elements from `mathml2omml` output and enforce `Cache-Control: no-cache` on `mathml_word.js`.
- Verified 0 empty `<m:e/>` nodes against both Microsoft Office `MML2OMML.XSL` and `mathml2omml` across integrals, sums, products, nested integrals, and unary-minus integrands.

## [1.0.0] - 2026-12-10

### Added
- Pure ONNX Runtime inference engine (`TexTellerOnnx`) with KV-cache greedy & beam decoding, auto dark-mode polarity inversion, transparent PNG compositing, and LaTeX post-processing.
- Self-hosted Web UI with `Ctrl+V` screenshot paste, drag-to-crop, batch recognition, live MathJax SVG preview, one-click Word MathML / OMML copy, and client-side `.docx` export.
- FastAPI REST API (`/api/recognize`, `/api/recognize/batch`, `/api/health`, `/api/model/status`, `/api/model/download`) with API key auth and rate limiting.
- Standalone desktop application (`EasyCopyTex.exe`) with system tray, single-instance guard, and in-app model downloader supporting `hf-mirror.com`.
- CLI (`serve`, `download`, `quantize`, `recognize`, `watch`), Dockerfiles, and cross-platform GitHub Actions CI/Release workflows.
