# Portions adapted from TexTeller (https://github.com/OleehyO/TexTeller), Apache License 2.0.
# See third_party_licenses/TexTeller-LICENSE.txt
"""LaTeX post-processing: clean raw model output for MathJax / Word / Markdown."""

from __future__ import annotations

import re


def _change(input_str: str, old_inst: str, new_inst: str, old_surr_l: str, old_surr_r: str, new_surr_l: str, new_surr_r: str) -> str:
    result = ""
    i = 0
    n = len(input_str)

    while i < n:
        if input_str[i : i + len(old_inst)] == old_inst:
            start = i + len(old_inst)
        else:
            result += input_str[i]
            i += 1
            continue

        if start < n and input_str[start] == old_surr_l:
            count = 1
            j = start + 1
            escaped = False
            while j < n and count > 0:
                if input_str[j] == "\\" and not escaped:
                    escaped = True
                    j += 1
                    continue
                if input_str[j] == old_surr_r and not escaped:
                    count -= 1
                    if count == 0:
                        break
                elif input_str[j] == old_surr_l and not escaped:
                    count += 1
                escaped = False
                j += 1

            if count == 0:
                inner = input_str[start + 1 : j]
                result += new_inst + new_surr_l + inner + new_surr_r
                i = j + 1
                continue
            result += new_inst + new_surr_l
            i = start + 1
            continue

        result += input_str[i:start]
        i = start

    if old_inst != new_inst and (old_inst + old_surr_l) in result:
        return _change(result, old_inst, new_inst, old_surr_l, old_surr_r, new_surr_l, new_surr_r)
    return result


def change_all(input_str: str, old_inst: str, new_inst: str, old_surr_l: str, old_surr_r: str, new_surr_l: str, new_surr_r: str) -> str:
    """Replace ``old_inst{...}`` with ``new_inst<l>...<r>`` honouring nested braces."""
    positions = [m.start() for m in re.finditer(re.escape(old_inst + old_surr_l), input_str)]
    res = list(input_str)
    for p in reversed(positions):
        res[p:] = list(_change("".join(res[p:]), old_inst, new_inst, old_surr_l, old_surr_r, new_surr_l, new_surr_r))
    return "".join(res)


def remove_style(s: str) -> str:
    """Strip bold/italic styling wrappers (the model sometimes hallucinates them)."""
    for cmd in (r"\bm", r"\boldsymbol", r"\textit", r"\textbf", r"\mathbf"):
        s = change_all(s, cmd, " ", "{", "}", "", " ")
    return re.sub(r" +", " ", s).strip()


def add_newlines(latex_str: str) -> str:
    """Put ``\\begin``/``\\end`` and row breaks ``\\\\`` on their own lines."""
    s = latex_str
    s = re.sub(r"\s*(\\begin\{[^}]*\})\s*", r"\n\g<1>\n", s)
    s = re.sub(r"\s*(\\end\{[^}]*\})\s*", r"\n\g<1>\n", s)
    s = re.sub(r"\\\\(?!\n| )|\\\\ ", r"\\\\\n", s)
    s = re.sub(r"\n{2,}", "\n", s)
    return s.strip()


def indent_environments(latex_str: str, spaces: int = 2) -> str:
    """Indent lines nested inside ``\\begin{...}`` / ``\\end{...}`` blocks."""
    depth = 0
    lines: list[str] = []
    pad = " " * spaces
    for raw_line in latex_str.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith(r"\end{"):
            depth = max(0, depth - 1)
        lines.append(f"{pad * depth}{line}")
        if line.startswith(r"\begin{") and r"\end{" not in line:
            depth += 1
    return "\n".join(lines)


def _rm_dollar_surr(content: str) -> str:
    pattern = re.compile(r"\\[a-zA-Z]+\$.*?\$|\$.*?\$")
    for match in pattern.findall(content):
        if not re.match(r"\\[a-zA-Z]+", match):
            content = content.replace(match, " " + match.strip("$") + " ")
    return content


_SIZE_CMDS = (
    r"\Huge", r"\huge", r"\LARGE", r"\Large", r"\large",
    r"\normalsize", r"\small", r"\footnotesize", r"\tiny",
    r"\scriptstyle", r"\scriptscriptstyle", r"\displaystyle", r"\textstyle",
)

_DELIM_CMDS = (
    r"\left", r"\middle", r"\right",
    r"\big", r"\Big", r"\bigg", r"\Bigg",
    r"\bigl", r"\Bigl", r"\biggl", r"\Biggl",
    r"\bigm", r"\Bigm", r"\biggm", r"\Biggm",
    r"\bigr", r"\Bigr", r"\biggr", r"\Biggr",
)


def to_web_tex(formula: str, keep_style: bool = False) -> str:
    """Convert raw LaTeX into a dialect accepted by MathJax and Word's MathML importer."""
    res = formula
    res = change_all(res, r"\mbox ", " ", "{", "}", "", "")
    res = change_all(res, r"\mbox", " ", "{", "}", "", "")
    res = re.sub(r"\\hbox to ?-? ?\d+\.\d+(pt)?\{", r"\\hbox{", res)
    res = change_all(res, r"\hbox", " ", "{", "}", "", " ")
    res = re.sub(r"\\raise ?-? ?\d+\.\d+(pt)?", " ", res)
    res = re.sub(r"\\makebox ?\[\d+\.\d+(pt)?\]\{", r"\\makebox{", res)
    res = change_all(res, r"\makebox", " ", "{", "}", "", " ")
    res = re.sub(r"\\raisebox\{-? ?\d+\.\d+(pt)?\}\{", r"\\raisebox{", res)
    res = re.sub(r"\\scalebox\{-? ?\d+\.\d+(pt)?\}\{", r"\\scalebox{", res)
    res = change_all(res, r"\scalebox", " ", "{", "}", "", " ")
    res = change_all(res, r"\raisebox", " ", "{", "}", "", " ")
    res = change_all(res, r"\vbox", " ", "{", "}", "", " ")

    for ins in _SIZE_CMDS:
        res = change_all(res, ins, ins, "$", "$", "{", "}")

    res = change_all(res, r"\boldmath ", r"\bm", "{", "}", "{", "}")
    res = change_all(res, r"\boldmath", r"\bm", "{", "}", "{", "}")
    res = change_all(res, r"\boldmath ", r"\bm", "$", "$", "{", "}")
    res = change_all(res, r"\boldmath", r"\bm", "$", "$", "{", "}")
    res = change_all(res, r"\scriptsize", r"\scriptsize", "$", "$", "{", "}")
    res = change_all(res, r"\emph", r"\textit", "{", "}", "{", "}")
    res = change_all(res, r"\emph ", r"\textit", "{", "}", "{", "}")

    if keep_style:
        res = change_all(res, r"\bm", r"\boldsymbol", "{", "}", "{", "}")
    else:
        res = change_all(res, r"\mathbf", r"\bm", "{", "}", "{", "}")
        res = change_all(res, r"\bm", " ", "{", "}", "", "")

    for ins in _DELIM_CMDS:
        res = change_all(res, ins, ins, "{", "}", "", "")

    # Strip standalone sizing switches emitted by PP-FormulaNet / UniMERNet
    for sz in (r"\displaystyle", r"\textstyle", r"\scriptstyle", r"\scriptscriptstyle"):
        res = re.sub(re.escape(sz) + r"(?![a-zA-Z])\s*", "", res)

    res = re.sub(r"\\\[(.*?)\\\]", r"\1\\newline", res, flags=re.DOTALL)
    while res.startswith(r"\newline"):
        res = res[len(r"\newline") :].lstrip()
    while res.endswith(r"\newline"):
        res = res[: -len(r"\newline")].rstrip()

    res = re.sub(r"(\\,){1,}", " ", res)
    res = re.sub(r"(\\!){1,}", " ", res)
    res = re.sub(r"(\\;){1,}", " ", res)
    res = re.sub(r"(\\:){1,}", " ", res)
    res = re.sub(r"\\vspace\{.*?}", "", res)
    res = re.sub(r"\\label\{[^}]*\}", "", res)
    res = res.replace(r"\nonumber", "").replace(r"\notag", "")

    def merge_texts(match: re.Match[str]) -> str:
        merged = "".join(re.findall(r"\\text\{([^}]*)\}", match.group(0)))
        return f"\\text{{{merged}}}"

    res = re.sub(r"(\\text\{[^}]*\}\s*){2,}", merge_texts, res)
    res = res.replace(r"\bf ", "")
    res = _rm_dollar_surr(res)
    return re.sub(r" +", " ", res).strip()


def check_latex_syntax(latex: str) -> list[str]:
    """Return human-readable syntax warnings (unbalanced braces, environments, or \\left/\\right)."""
    warnings: list[str] = []
    if not latex.strip():
        return ["empty formula"]

    # 1. Braces balance (ignoring escaped \{ and \})
    depth = 0
    i = 0
    n = len(latex)
    while i < n:
        ch = latex[i]
        if ch == "\\":
            i += 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                warnings.append("extra closing brace '}'")
                break
        i += 1
    if depth > 0:
        warnings.append(f"unclosed '{{' ({depth})")

    # 2. \begin{...} / \end{...} matching
    begins = re.findall(r"\\begin\{([^}]+)\}", latex)
    ends = re.findall(r"\\end\{([^}]+)\}", latex)
    if len(begins) != len(ends):
        warnings.append("unmatched \\begin / \\end environment")

    # 3. \left / \right balance
    lefts = len(re.findall(r"\\left(?![a-zA-Z])", latex))
    rights = len(re.findall(r"\\right(?![a-zA-Z])", latex))
    if lefts != rights:
        warnings.append("unmatched \\left / \\right")

    return warnings


def repair_latex(latex: str) -> str:
    """Safely fix trivial dangling delimiters (1-2 missing '}' or '\\right.') without altering meaning."""
    s = latex.strip()
    if not s:
        return s

    depth = 0
    i = 0
    while i < len(s):
        if s[i] == "\\":
            i += 2
            continue
        if s[i] == "{":
            depth += 1
        elif s[i] == "}":
            depth -= 1
        i += 1
    if 0 < depth <= 2:
        s = s + ("}" * depth)

    lefts = len(re.findall(r"\\left(?![a-zA-Z])", s))
    rights = len(re.findall(r"\\right(?![a-zA-Z])", s))
    if 0 < (lefts - rights) <= 2:
        s = s + (r" \right." * (lefts - rights))
    return s


def postprocess(raw: str, keep_style: bool = False, *, repair: bool = True) -> str:
    """Full post-processing pipeline used by the recognition engine."""
    s = raw.strip()
    # Strip outer $$...$$ or $...$ if a model emitted math delimiters
    if s.startswith("$$") and s.endswith("$$") and len(s) > 4:
        s = s[2:-2].strip()
    elif s.startswith("$") and s.endswith("$") and len(s) > 2 and "$" not in s[1:-1]:
        s = s[1:-1].strip()
    s = to_web_tex(s, keep_style=keep_style)
    if not keep_style:
        s = remove_style(s)
    if repair:
        s = repair_latex(s)
    s = add_newlines(s)
    return indent_environments(s).strip()
