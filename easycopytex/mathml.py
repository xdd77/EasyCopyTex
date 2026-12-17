"""Python LaTeX -> Word-compatible Presentation MathML converter.

Mirrors ``web/mathml_word.js`` so both the background clipboard watcher and CLI
``--format word`` produce native Word / WPS / MathType MathML without empty
placeholder boxes (``⬚``) on integrals, sums, or products.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET

import latex2mathml.converter

_MATHML_NS = "http://www.w3.org/1998/Math/MathML"
_NARY_BASE_RE = re.compile(r"^[\u220f-\u2211\u2229-\u2233\u22c0-\u22c3\u2a00-\u2a1f]$")
_NARY_WRAPPERS = {"msubsup", "msub", "msup", "munderover", "munder", "mover"}
_OPEN_FENCES = {"(", "[", "{", "\u27e8", "\u2308", "\u230a", "\u2329"}
_CLOSE_FENCES = {")", "]", "}", "\u27e9", "\u2309", "\u230b", "\u232a"}
_ADDITIVE_OPS = {"+", "-", "\u2212", "\u00b1", "\u2213"}
_STOP_OPS = {
    "=", "\u2260", "<", ">", "\u2264", "\u2265", "\u2248", "\u2261", "\u223c", "\u2243", "\u2245", "\u221d",
    "\u2208", "\u2209", "\u2282", "\u2283", "\u2286", "\u2287",
    "\u2192", "\u2190", "\u2194", "\u21d2", "\u21d0", "\u21d4", "\u21a6",
    ",", ";", ":",
}


def _local_name(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _text_of(el: ET.Element) -> str:
    return "".join(el.itertext())


def _is_nary_wrapper(el: ET.Element) -> bool:
    if _local_name(el.tag) not in _NARY_WRAPPERS or len(el) == 0:
        return False
    base = el[0]
    while _local_name(base.tag) == "mrow" and len(base) == 1:
        base = base[0]
    return bool(_NARY_BASE_RE.match(_text_of(base).strip()))


def _normalize_element(el: ET.Element) -> None:
    for child in list(el):
        _normalize_element(child)

    children = list(el)
    if not children:
        return

    ns_prefix = f"{{{_MATHML_NS}}}" if el.tag.startswith(f"{{{_MATHML_NS}}}") else ""
    out = list(children)
    for i in range(len(out) - 1, -1, -1):
        if not _is_nary_wrapper(out[i]):
            continue

        depth = 0
        j = i + 1
        has_operand = False
        while j < len(out):
            sib = out[j]
            if _local_name(sib.tag) == "mo":
                op = _text_of(sib).strip()
                if op in _OPEN_FENCES:
                    depth += 1
                    has_operand = True
                    j += 1
                    continue
                if op in _CLOSE_FENCES:
                    if depth == 0:
                        break
                    depth -= 1
                    has_operand = True
                    j += 1
                    continue
                if depth == 0:
                    if op in _STOP_OPS:
                        break
                    if op in _ADDITIVE_OPS and has_operand:
                        break
            has_operand = True
            j += 1

        operands = out[i + 1 : j]
        if not operands:
            continue
        if len(operands) == 1 and _local_name(operands[0].tag) == "mrow":
            continue

        mrow = ET.Element(f"{ns_prefix}mrow")
        for op_node in operands:
            mrow.append(op_node)
        out[i + 1 : j] = [mrow]

    if len(out) != len(children) or any(a is not b for a, b in zip(out, children)):
        # Preserve element's own text/tail while replacing children cleanly
        el[:] = out


def normalize_mathml_for_word(mml: str) -> str:
    """Clean Presentation MathML and wrap n-ary operator operands in ``<mrow>`` for Word."""
    clean = re.sub(r'\s+data-mjx-[a-z-]+="[^"]*"', "", (mml or "").strip())
    if not clean:
        return clean
    if f'xmlns="{_MATHML_NS}"' not in clean:
        clean = clean.replace("<math", f'<math xmlns="{_MATHML_NS}"', 1)

    ET.register_namespace("", _MATHML_NS)
    root = ET.fromstring(clean)
    _normalize_element(root)
    return ET.tostring(root, encoding="unicode")


def _prepare_for_latex2mathml(latex: str) -> str:
    s = latex.strip()
    # latex2mathml handles aligned/cases well, normalize common synonyms it doesn't know
    s = s.replace(r"\operatorname{", r"\mathrm{")
    s = s.replace(r"\boldsymbol{", r"\mathbf{")
    s = s.replace(r"\bm{", r"\mathbf{")
    return s


def latex_to_word_mathml(latex: str, display: bool = True) -> str:
    """Convert LaTeX directly into Word-ready Presentation MathML."""
    prepared = _prepare_for_latex2mathml(latex)
    mode = "block" if display else "inline"
    try:
        raw_mml = latex2mathml.converter.convert(prepared, display=mode)
    except Exception:
        # Fallback: strip \left/\right sizing wrappers that occasionally trip strict parsers
        simplified = re.sub(r"\\(left|right)\s*([()\[\]|.]|\\\{|\\\})", r"\2", prepared).replace(r"\right.", "")
        raw_mml = latex2mathml.converter.convert(simplified, display=mode)
    return normalize_mathml_for_word(raw_mml)
