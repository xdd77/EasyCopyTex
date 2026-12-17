# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
