# Third-Party Notices

EasyCopyTex is licensed under the Apache License, Version 2.0 (`LICENSE`).
It builds upon and vendors the following open-source projects:

## 1. PP-FormulaNet_plus-L (Default Formula Recognition Model)
- **Repository**: https://github.com/PaddlePaddle/PaddleOCR
- **ONNX Weights**: https://huggingface.co/ningpp/PP-FormulaNet_plus-L-ONNX
- **License**: Apache License 2.0
- **Usage**: Default high-precision `768x768` formula recognition ONNX engine (`easycopytex/engine/pp_formulanet.py`).

## 2. TexTeller (Alternative Model Weights, Preprocessing & LaTeX Formatting Reference)
- **Repository**: https://github.com/OleehyO/TexTeller
- **Model**: https://huggingface.co/OleehyO/TexTeller
- **License**: Apache License 2.0 (`third_party_licenses/TexTeller-LICENSE.txt`)
- **Usage**: `easycopytex/engine/postprocess.py` adapts `texteller/api/katex.py` and `texteller/utils/latex.py`; `easycopytex/engine/preprocess.py` matches TexTeller's normalization parameters; `easycopytex/engine/texteller_onnx.py` runs TexTeller ONNX inference.

## 3. MathJax (v3.2.2)
- **Repository**: https://github.com/mathjax/MathJax
- **License**: Apache License 2.0 (`web/vendor/mathjax/LICENSE`)
- **Usage**: Vendored `web/vendor/mathjax/tex-svg-full.js` for 100% offline/self-hosted SVG rendering and LaTeX-to-MathML conversion.

## 4. mathml2omml (v0.5.0)
- **Repository**: https://github.com/fiduswriter/mathml2omml
- **License**: GNU Lesser General Public License v3.0 or later (`web/vendor/mathml2omml/LICENSE`)
- **Usage**: Vendored as a dynamically imported ES module (`web/vendor/mathml2omml/mathml2omml.esm.js`) for converting Presentation MathML into Microsoft Office Math Markup Language (OMML) in the browser for Word rich-text copy and `.docx` export.

## 5. latex2mathml (v3.x)
- **Repository**: https://github.com/roniemartinez/latex2mathml
- **License**: MIT License
- **Usage**: Python backend LaTeX-to-MathML conversion (`easycopytex/mathml.py`) powering headless CLI `--format word`, `watch`, and desktop tray clipboard integration.
