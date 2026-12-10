# Third-Party Notices

EasyCopyTex is licensed under the Apache License, Version 2.0 (`LICENSE`).
It builds upon and vendors the following open-source projects:

## 1. TexTeller (Model Weights, Preprocessing & LaTeX Formatting Reference)
- **Repository**: https://github.com/OleehyO/TexTeller
- **Model**: https://huggingface.co/OleehyO/TexTeller
- **License**: Apache License 2.0 (`third_party_licenses/TexTeller-LICENSE.txt`)
- **Usage**: `easycopytex/engine/postprocess.py` adapts `texteller/api/katex.py` and `texteller/utils/latex.py`; `easycopytex/engine/preprocess.py` matches TexTeller's normalization parameters.

## 2. MathJax (v3.2.2)
- **Repository**: https://github.com/mathjax/MathJax
- **License**: Apache License 2.0 (`web/vendor/mathjax/LICENSE`)
- **Usage**: Vendored `web/vendor/mathjax/tex-svg-full.js` for 100% offline/self-hosted SVG rendering and LaTeX-to-MathML conversion.

## 3. mathml2omml (v0.5.0)
- **Repository**: https://github.com/fiduswriter/mathml2omml
- **License**: GNU Lesser General Public License v3.0 or later (`web/vendor/mathml2omml/LICENSE`)
- **Usage**: Vendored as a dynamically imported ES module (`web/vendor/mathml2omml/mathml2omml.esm.js`) for converting Presentation MathML into Microsoft Office Math Markup Language (OMML) in the browser for Word rich-text copy and `.docx` export.
