# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.2] - 2027-01-01

### Added
- **Direct Same-Origin Download for Flagship `PP-FormulaNet+ L` (768px INT8, ~294 MB) on Web Edition**:
  - Updated `.github/workflows/pages.yml` to dynamically quantize `ningpp/PP-FormulaNet_plus-L-ONNX` (`QUInt8` MatMul: `encoder.onnx` `383.4 MB → 124.1 MB`, `decoder_model_merged.onnx` `344.8 MB → 167.5 MB`, verified **4/4 exact character match** vs FP32 on all sample formulas) and host `<= 45 MiB` chunks alongside `PP-FormulaNet+ S` (`~234 MB`) under `_site/models/` (~`575 MB` total, zero Git or desktop bloat).
  - Updated `web/app.js` and `web/browser_ocr.worker.js` so both `PP+ S` (`~234 MB`) and `PP+ L` (`~294 MB` INT8) expose **Direct Download**, **HF Official**, and **Import Local Weights** controls.
- **4-Way Parallel Resumable Chunk Downloading (`web/browser_ocr.worker.js`)**:
  - Upgraded `downloadFromSameOriginManifest()` to fetch up to 4 chunks concurrently, persist finished parts in `Cache API` (`__part__/*`) for instant mid-download resume across refreshes, verify exact byte lengths after assembly, and automatically clean up temporary chunk entries (including in `clearCache()`).

## [2.5.1] - 2027-01-01

### Fixed
- **Same-Origin Model Weights on GitHub Pages (Fixes Mainland China `Failed to fetch` / CORS Error)**:
  - Updated `.github/workflows/pages.yml` to fetch `m92/pp-formulanet-plus-s-onnx` (`~234 MB`) at deploy time and split `.onnx` files into `<= 45 MiB` chunks with `manifest.json` under `_site/models/pp_formulanet_s/` (0 bytes added to Git or desktop binaries).
  - Updated `web/browser_ocr.worker.js` to stream chunked weights same-origin directly into browser Cache API (`easycopytex-models-v1`) with cumulative progress/speed and byte-length integrity verification, avoiding `hf-mirror.com` / `cas-bridge.xethub.hf.co` cross-origin redirect failures in Mainland China.
  - Added async `await tensor.getData()` readback inside `runPlusS` / `runPlusL` for safe WebGPU GPU-resident tensor decoding.
  - Updated Web Edition download controls in `web/app.js` to default `PP-FormulaNet+ S` to **Direct Download (`~234 MB`)** while guiding `PP-FormulaNet+ L` users to HF Official or **Import Local Weights**, with actionable error hints if cross-origin access is blocked.

## [2.5.0] - 2026-12-31

### Added
- **Zero-Server Pure-Browser Web Edition (`web/browser_ocr.js`, `web/browser_ocr.worker.js`, `web/browser_tokenizer.js`, `.github/workflows/pages.yml`)**:
  - Automatic dual-mode runtime detection: connects to FastAPI backend when `./api/health` is available, or seamlessly switches to pure-browser **ONNX Runtime Web** inference (`WebGPU` preferred with automatic `WASM SIMD` fallback) on static hosting such as **GitHub Pages** (`https://xdd77.github.io/EasyCopyTex/`).
  - **Lightweight Default Web Model (`PP-FormulaNet+ S`, ~234 MB, Apache-2.0)**: Implements 384px preprocessing and MTP-3 parallel decoding inside a dedicated ES Module Web Worker, alongside optional **`PP-FormulaNet+ L` (~730 MB)** and **0-MB VLM API** modes.
  - **Persistent Cache API Storage & Local Import**: Streams weights with live progress/speed directly into browser Cache API (`easycopytex-models-v1`) so reloads stay offline and instant, supports local `.onnx` / `.json` weight import when mirrors are unavailable, and provides one-click per-model or full cache clearing.
  - **Browser Screen-Frame Capture**: Repurposes the capture CTA to `getDisplayMedia` frame capture in Web mode (drag-to-crop inside the source pane), while keeping zero server upload and full Word MathML / OMML / `.docx` clipboard support.
  - **Automated Tests & Pages Pipeline**: Added `tests/test_browser_ocr.mjs` (ByteLevel BPE decoding, CJK UTF-8, real 50k-entry tokenizer parity, post-processing, repetition truncation) into `ci.yml`, plus `pages.yml` bundling `onnxruntime-web@1.31.1` into the static Pages artifact without enlarging the desktop app (`EasyCopyTex-v2.5.0-win64.zip`: `44.76 MiB`).
- **Unified Brand Logo (`web/favicon.svg`, `assets/icon.png`, `assets/icon.ico`)**: Redesigned the icon into a cohesive precision viewfinder + geometric `Σ` mark across web favicon, sidebar header, README, and multi-resolution desktop executables (4× supersampled).

### Changed
- **Relative Asset Paths (`web/index.html`, `web/app.js`)**: Switched all static asset and API references from root-relative `/...` to `./...` so subpath deployments (e.g., `/EasyCopyTex/` on GitHub Pages or reverse proxies) work identically to desktop/root serving.
- **Instant Segmented Control Sliding (`web/app.js`)**: Applied `positionSegThumb()` synchronously on tab/view changes (with `rAF` backup) to eliminate delayed indicator movement on throttled tabs.
- **Refreshed Compact Showcase Media (`assets/showcase/`)**: Replaced `v24` assets with `v25` captures (including `web-edition-v25.png`) and delta-compressed `demo-v25-zh.gif` (`436.0 KB`) / `demo-v25-en.gif` (`436.2 KB`).

## [2.4.0] - 2026-12-31

### Changed
  - **Minimalist Split-Pane Workbench**: Polished every button, switch, icon, and interactive state across Windows / macOS / Linux:
  - **Shared Inline SVG Sprite**: Consolidated repeated vector icons into a zero-CDN `<svg class="sr-only">` symbol sprite and added sharp icons across the sidebar export dock (`.docx`, `.md`, Copy All, Clear), source pane actions (Crop, Reset, Re-run, Replace), hero picker, Tidy, and View Switch (`Split / Focus`).
  - **Directional Micro-Bevel Optics & Focus States**: Applied subtle top-to-bottom gradients, top specular inner rims (`inset 0 1px 0`), spring press feedback (`scale(0.972)`), sapphire `:focus-visible` rings, and `[aria-expanded="true"]` active tint on popover triggers.
  - **Universal Spring Sliding Thumbs**: Unified `#engineSegmented`, `#libTabs` (`All / Saved`), and `#viewSwitch` (`Split / Focus`) onto a single `.seg-container` + `.seg-thumb` engine driven by `positionSegThumb()` / `positionAllThumbs()`.
  - **Embedded Toggle, Copy-Code Button & Library Micro-Actions**: Embedded a `.mini-switch` track inside the live clipboard watch button, added one-click `#copyCodeBtn` with emerald checkmark draw-in morph inside the LaTeX drawer header, and refined sidebar formula cards with a `3px` sapphire active bar plus crisp `Word` / `TeX` / `★` / `×` micro-buttons.
- **Slimmed Desktop Bundle & Compact Showcase Media (`packaging/easycopytex.spec`, `scripts/build_app.py`, `assets/showcase/`)**:
  - Excluded unused Pillow/uvicorn/watchfiles native binaries (`PIL._avif`, `PIL._imagingft`, `PIL._imagingcms`, `PIL._imagingtk`, `watchfiles`, `websockets`, `yaml`, `httptools`, `numpy.testing`, `numpy.f2py`, etc.) and enabled defensive binary stripping + `compresslevel=9` ZIP packaging.
  - Uncompressed `dist/EasyCopyTex`: **`128.46 MB` → `116.39 MB`** (**`-12.07 MB` / `-9.4%`**).
  - Windows release archive `EasyCopyTex-v2.4.0-win64.zip`: **`53.51 MB` (`v2.3.0`) → `46.79 MB`** (`44.62 MiB`, **`-6.73 MB` / `-12.6%`**).
  - Re-encoded GitHub README showcase GIFs (`840×578`, ffmpeg `palettegen=stats_mode=diff` + Bayer dither + rectangle delta frames): `demo-v24-zh.gif` (`2385.5 KB` → **`353.2 KB`**, **`-85.2%`**) and `demo-v24-en.gif` (`2357.5 KB` → **`347.9 KB`**, **`-85.2%`**), removing stale `v23` assets.

## [2.3.0] - 2026-12-31

### Changed
- **Native macOS Studio Architecture Redesign (`web/index.html`, `web/style.css`, `web/app.js`)**: Replaced the scrolling 3-box webpage layout with a full-viewport (`100vh`) native desktop studio:
  - **Left Translucent Vibrancy Sidebar (`#studioSidebar`, collapsible `Ctrl+B`)**: Finder/Notes-style formula library with capture CTA, live watch button, rounded search, **All / Saved (`★`)** filter tabs, active highlight, compact export dock (`.docx`, `.md`, Copy All, Clear), and bottom health/models/guide/language footer.
  - **Apple Freeform Dot-Grid Studio Canvas (`.studio-main`)**: Subtle `22px` dot-grid workspace (`#FBFBFD` light / `#0B0C10` OLED dark) with a calm `54px` frosted toolbar containing live metrics, spring sliding segmented engine control (`PP+ L` | `TexTeller` | `VLM`), **Split / Focus** view switch (`Ctrl+/`), frosted **Options Popover** for clean uncluttered layout, `⌘ K` Spotlight trigger, and theme switch.
  - **Centered Empty Hero Canvas & Active Formula Stage**: Clean hero dropzone with 4 floating sample cards when idle; Split source/equation canvas or centered Focus hero canvas when active.
  - **Floating Liquid-Glass Action Dock (`#actionDock`)**: Centered frosted capsule anchored between the formula canvas and editor with a dominant Apple-Blue **Copy for Word** pill (animated emerald checkmark morph) and tactile format pills (`OMML`, `.docx`, `LaTeX`, `$…$`, `$$…$$`, `MathML`, `SVG`, `PNG`).
  - **Xcode-Style Live LaTeX Inspector Drawer (`.code-drawer`)**: Dark recessed code bar with live syntax lint badge, one-click **Tidy**, and cursor-wrapping snippet chips.
- **Refreshed GitHub Showcase Media**: Generated brand-new cache-busted animated demo GIFs (`demo-v23-zh.gif`, `demo-v23-en.gif`) and 4 full-viewport Studio screenshots (`preview-v23-light.png`, `preview-v23-dark.png`, `focus-v23-light.png`, `command-palette-v23.png`), removing stale v2.0/v2.2 showcase files.

### Fixed
- **Desktop Tray Notification Delivery (`easycopytex/watcher.py`, `easycopytex/desktop.py`)**: Added `ClipboardWatcher.set_on_result(cb)` invoking the result snapshot dict on every recognition attempt (success or error) and wired `desktop.py` to it instead of the 0-arg `set_on_change` hook so OS toast notifications reliably fire after `Alt+Shift+S` captures.
- **Watcher Data-URL Base64 Decoding (`web/app.js`)**: Safely strips the `data:image/...;base64,` prefix before calling `atob()` in `handleWatchLatest`.

## [2.2.0] - 2026-12-30

### Changed
- **Apple-Inspired Minimalist UI Redesign (`web/style.css`, `web/index.html`, `web/favicon.svg`)**: Rebuilt the entire interface with warm neutral light (`#F5F5F7`) and macOS Sequoia OLED graphite dark (`#0A0B0E`) palettes, frosted-glass sticky 3-zone topbar, refined squircle app icon, pure `1.75px` inline SF-style SVG icons (zero emoji chrome), rounded `20px` cards with soft ambient shadows, Apple-style pill toggle switches, frosted popover menu (`⋯`), and thin rounded scrollbars — still 100% offline with zero external CDNs.
- **Silky Micro-Animations & Optical Feedback (`web/app.js`, `web/style.css`)**: Added spring-physics sliding segmented engine switcher (`PP+ L` | `TexTeller` | `VLM`), luminous optical scan sweep over the input image during inference with live elapsed timer and skeleton shimmer, smooth formula fade-lift reveal, copy-to-Word emerald checkmark SVG draw-in morph, floating centered-bottom HUD pill toasts, frosted modal spring scale transitions, full-viewport drag-and-drop halo, and full `@media (prefers-reduced-motion: reduce)` accessibility support.

### Added
- **Spotlight Command Palette (`Ctrl+K` / `⌘K`)**: Keyboard-navigable glass modal to search and execute bilingual actions (capture, watch, copy, export, tidy, theme, language, modals), switch engines, or jump directly to recent formulas (loading & copying to Word).
- **Interactive Preview Zoom & Original-Image Compare**: Floating preview utility bar inside the render canvas for `75%–180%` zoom (with click-to-reset) and one-click side-by-side reference strip comparing the rendered equation against the original screenshot.
- **Smart LaTeX Editor (Live Linter, Tidy & Cursor-Aware Snippets)**: Added live client-side syntax checking (`{}` balance, `\left`/`\right`, `\begin`/`\end` matching), one-click **排版清理 / Tidy** spacing cleaner (preserving `\text{...}` spans), and cursor-aware snippet templates (`\frac{|}{}`, `\sqrt{|}`, etc.) that wrap selected text.
- **History Search, Pinning (`★`), & Copy All**: Added live history filtering, star-pinning to keep favorite formulas at the top, engine tags per card, one-click **Copy All LaTeX**, and smart clear (clears unpinned records first while keeping pinned favorites).
- **Live Crop Pixel Dimensions**: Displays real image pixel dimensions (`W × H`) above the drag-to-crop selection box.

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
