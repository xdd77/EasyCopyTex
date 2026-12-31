/**
 * Zero-dependency ByteLevel BPE decoder, tail repetition detector,
 * and LaTeX post-processor for EasyCopyTex pure-browser inference.
 * Safe to import from both Web Workers and Node.js tests.
 */

function buildUnicodeToByteMap() {
  const bs = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }
  const map = new Map();
  for (let i = 0; i < bs.length; i++) {
    map.set(String.fromCodePoint(cs[i]), bs[i]);
  }
  return map;
}

const UNICODE_TO_BYTE = buildUnicodeToByteMap();
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: false });

/**
 * Create a fast decode-only ByteLevel BPE tokenizer from Hugging Face `tokenizer.json`.
 */
export function createByteLevelDecoder(tokenizerJson) {
  const idToToken = new Map();
  const specialIds = new Set([0, 1, 2, 3]);

  const vocab = tokenizerJson?.model?.vocab;
  if (Array.isArray(vocab)) {
    for (let i = 0; i < vocab.length; i++) {
      const entry = vocab[i];
      idToToken.set(i, Array.isArray(entry) ? String(entry[0]) : String(entry));
    }
  } else if (vocab && typeof vocab === "object") {
    for (const [tok, id] of Object.entries(vocab)) {
      idToToken.set(Number(id), tok);
    }
  }

  const added = tokenizerJson?.added_tokens;
  if (Array.isArray(added)) {
    for (const item of added) {
      if (item && typeof item.id === "number") {
        idToToken.set(item.id, String(item.content ?? ""));
        if (item.special) specialIds.add(item.id);
      }
    }
  }

  function decode(tokenIds, { eosId = 2, skipSpecial = true } = {}) {
    if (!tokenIds || !tokenIds.length) return "";
    const bytes = [];
    for (let i = 0; i < tokenIds.length; i++) {
      const id = Number(tokenIds[i]);
      if (id === eosId) break;
      if (skipSpecial && specialIds.has(id)) continue;
      const piece = idToToken.get(id);
      if (!piece) continue;
      for (const ch of piece) {
        const b = UNICODE_TO_BYTE.get(ch);
        if (b !== undefined) {
          bytes.push(b);
        } else {
          const encoded = new TextEncoder().encode(ch);
          for (let k = 0; k < encoded.length; k++) bytes.push(encoded[k]);
        }
      }
    }
    return UTF8_DECODER.decode(new Uint8Array(bytes));
  }

  return { decode, vocabSize: idToToken.size, specialIds };
}

/**
 * Mirror `easycopytex/engine/base.py:repetition_cut`: detect degenerate tail loops.
 */
export function repetitionCut(tokens) {
  const n = tokens.length;
  if (n < 80) return null;
  for (let p = 1; p <= 32; p++) {
    const reps = p <= 16 ? Math.max(12, Math.floor(160 / p)) : Math.max(8, Math.floor(200 / p));
    const win = p * reps;
    if (win > n) continue;
    const start = n - win;
    let match = true;
    for (let i = 0; i < win; i++) {
      if (tokens[start + i] !== tokens[start + (i % p)]) {
        match = false;
        break;
      }
    }
    if (match) return start + p;
  }
  return null;
}

function replaceCommandGroup(input, cmd, replPrefix, replSuffix) {
  let out = "";
  let i = 0;
  const n = input.length;
  const len = cmd.length;
  while (i < n) {
    if (input.startsWith(cmd, i)) {
      let j = i + len;
      while (j < n && input[j] === " ") j++;
      if (j < n && input[j] === "{") {
        let depth = 1;
        let k = j + 1;
        let escaped = false;
        while (k < n && depth > 0) {
          const ch = input[k];
          if (ch === "\\" && !escaped) {
            escaped = true;
            k++;
            continue;
          }
          if (ch === "}" && !escaped) {
            depth--;
            if (depth === 0) break;
          } else if (ch === "{" && !escaped) {
            depth++;
          }
          escaped = false;
          k++;
        }
        if (depth === 0) {
          const inner = input.slice(j + 1, k);
          out += replPrefix + inner + replSuffix;
          i = k + 1;
          continue;
        }
      }
    }
    out += input[i];
    i++;
  }
  return out;
}

/**
 * Lightweight client-side syntax checker matching backend `check_latex_syntax`.
 */
export function checkBrowserLatexSyntax(latex) {
  const s = String(latex || "").trim();
  const warnings = [];
  if (!s) return ["empty formula"];

  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\") {
      i++;
      continue;
    }
    if (s[i] === "{") depth++;
    else if (s[i] === "}") {
      depth--;
      if (depth < 0) {
        warnings.push("unbalanced '}'");
        depth = 0;
      }
    }
  }
  if (depth > 0) warnings.push(`unclosed '{' (${depth})`);

  const lefts = (s.match(/\\left(?![a-zA-Z])/g) || []).length;
  const rights = (s.match(/\\right(?![a-zA-Z])/g) || []).length;
  if (lefts !== rights) warnings.push(`unmatched \\left (${lefts}) / \\right (${rights})`);

  const begins = (s.match(/\\begin\{[^}]*\}/g) || []).map((m) => m.slice(7, -1));
  const ends = (s.match(/\\end\{[^}]*\}/g) || []).map((m) => m.slice(5, -1));
  if (begins.length !== ends.length) {
    warnings.push(`unmatched \\begin (${begins.length}) / \\end (${ends.length})`);
  }
  return warnings;
}

/**
 * Clean raw model/VLM output for MathJax and Word MathML import, preserving `\text{...}` spans.
 */
export function postprocessBrowserLatex(raw, { keepStyle = false } = {}) {
  let s = String(raw || "").trim();
  // Strip markdown fences or surrounding math delimiters emitted by VLMs
  s = s.replace(/^```(?:latex|tex|math)?\s*/i, "").replace(/\s*```$/, "").trim();
  if (s.startsWith("\\[") && s.endsWith("\\]") && s.length > 4) s = s.slice(2, -2).trim();
  else if (s.startsWith("$$") && s.endsWith("$$") && s.length > 4) s = s.slice(2, -2).trim();
  else if (s.startsWith("$") && s.endsWith("$") && s.length > 2 && !s.slice(1, -1).includes("$")) {
    s = s.slice(1, -1).trim();
  }

  // Unwrap CJK `\text{中文}` noise matching PP-FormulaNet post_process
  s = s.replace(/\\text\s*\{([^{}]*[\u4e00-\u9fff]+[^{}]*)\}/g, "$1");

  // Protect literal `\text{...}` blocks while compacting noisy tokenizer spaces
  const spans = [];
  s = s.replace(/\\text\s*\{[^{}]*\}/g, (m) => {
    const idx = spans.length;
    spans.push(m);
    return `\u0000TXT${idx}\u0000`;
  });

  // Remove sizing/layout noise
  s = s.replace(/\\(?:displaystyle|textstyle|scriptstyle|scriptscriptstyle|nonumber|notag)(?![a-zA-Z])\s*/g, "");
  s = s.replace(/\\label\{[^}]*\}/g, "");
  s = s.replace(/\\(?:,|;|!|:)(?![a-zA-Z])/g, " ");

  // Strip box wrappers
  for (const box of ["\\mbox", "\\hbox", "\\vbox", "\\makebox"]) {
    s = replaceCommandGroup(s, box, " ", " ");
  }

  if (!keepStyle) {
    for (const st of ["\\boldsymbol", "\\mathbf", "\\bm"]) {
      s = replaceCommandGroup(s, st, " ", " ");
    }
  } else {
    s = replaceCommandGroup(s, "\\bm", "\\boldsymbol{", "}");
  }

  // Normalize spaced operator names like `\operatorname*{ l i m }` -> `\lim`
  s = s.replace(/\\operatorname\s*\*?\s*\{\s*([a-zA-Z](?:\s+[a-zA-Z])+)\s*\}/g, (_, letters) => {
    const name = letters.replace(/\s+/g, "");
    if (["lim", "sup", "inf", "max", "min", "log", "ln", "sin", "cos", "tan", "exp", "det", "dim"].includes(name)) {
      return `\\${name}`;
    }
    return `\\operatorname{${name}}`;
  });

  // Clean tokenizer spacing around braces, sub/superscripts, and punctuation
  let prev = "";
  while (s !== prev) {
    prev = s;
    s = s
      .replace(/([_^])\s+\{/g, "$1{")
      .replace(/([a-zA-Z0-9}\])'])\s+([_^])/g, "$1$2")
      .replace(/\}\s+\{/g, "}{")
      .replace(/\{\s+/g, "{")
      .replace(/\s+\}/g, "}")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")")
      .replace(/\[\s+/g, "[")
      .replace(/\s+\]/g, "]")
      .replace(/\s+([,.;:])/g, "$1")
      .replace(/([a-zA-Z])\s+([a-zA-Z])(?=\s|$|[=+\-*/^_},.)\]:;])/g, (m, a, b) => {
        if ((a === "d" || a === "D") && /^[xyzuvwt]$/.test(b)) return `${a}${b}`;
        return m;
      });
  }
  s = s.replace(/ +/g, " ").replace(/\\lim\s*\\underset\s*\{([^}]*)\}\s*/g, "\\lim_{$1} ").trim();

  // Restore protected `\text{...}` spans
  s = s.replace(/\u0000TXT(\d+)\u0000/g, (_, idx) => spans[Number(idx)] || "");
  s = s.replace(/\\([a-zA-Z]+)\s+\{/g, (m, cmd) => (["text", "frac", "sqrt", "mathbf", "mathrm", "mathcal", "boldsymbol", "hat", "bar", "vec", "tilde"].includes(cmd) ? `\\${cmd}{` : m));
  s = s.replace(/ +/g, " ").trim();

  return { latex: s, warnings: checkBrowserLatexSyntax(s) };
}
