/**
 * MathML -> Word compatibility normalizer and OMML XML sanitizer.
 *
 * Why this exists:
 * MathJax's `tex2mml()` emits flat sibling elements after n-ary operators
 * (`\int`, `\sum`, `\prod`, ...), e.g.:
 *   <msubsup><mo>&#x222B;</mo>...</msubsup><msup>e...</msup><mi>d</mi><mi>x</mi>
 * Both Microsoft Office's `MML2OMML.XSL` and `mathml2omml` require the integrand
 * / summand to be grouped in a single `<mrow>` sibling right after the n-ary
 * element; otherwise they emit an empty `<m:e/>`, which Word displays as a
 * dotted empty placeholder box (`⬚`).
 */

const NARY_BASE_RE = /^[\u220f-\u2211\u2229-\u2233\u22c0-\u22c3\u2a00-\u2a1f]$/;
const NARY_WRAPPER_TAGS = new Set(["msubsup", "msub", "msup", "munderover", "munder", "mover"]);

const OPEN_FENCES = new Set(["(", "[", "{", "\u27e8", "\u2308", "\u230a", "\u2329"]);
const CLOSE_FENCES = new Set([")", "]", "}", "\u27e9", "\u2309", "\u230b", "\u232a"]);
const ADDITIVE_OPS = new Set(["+", "-", "\u2212", "\u00b1", "\u2213"]);
const STOP_OPS = new Set([
  "=", "\u2260", "<", ">", "\u2264", "\u2265", "\u2248", "\u2261", "\u223c", "\u2243", "\u2245", "\u221d",
  "\u2208", "\u2209", "\u2282", "\u2283", "\u2286", "\u2287",
  "\u2192", "\u2190", "\u2194", "\u21d2", "\u21d0", "\u21d4", "\u21a6",
  ",", ";", ":",
]);

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  minus: "\u2212",
  plus: "+",
  equals: "=",
  le: "\u2264",
  ge: "\u2265",
  ne: "\u2260",
  int: "\u222b",
  sum: "\u2211",
  prod: "\u220f",
  oint: "\u222e",
};

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, ent) => {
    if (ent[0] === "#") {
      const code = ent[1] === "x" || ent[1] === "X" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[ent] ?? full;
  });
}

function parseXml(xml) {
  const root = { type: "elem", tag: "#root", attrsRaw: "", children: [] };
  const stack = [root];
  const tokenRe = /(<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/([A-Za-z_][\w:.-]*)\s*>|<([A-Za-z_][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)\s*>|[^<]+)/g;
  let m;
  while ((m = tokenRe.exec(xml)) !== null) {
    const [full, , closeTag, openTag, attrsRaw = "", selfClose] = m;
    const top = stack[stack.length - 1];
    if (full.startsWith("<!--") || full.startsWith("<?")) {
      top.children.push({ type: "raw", text: full });
    } else if (closeTag) {
      if (stack.length > 1 && top.tag === closeTag) {
        stack.pop();
      } else {
        // Unmatched close tag: search stack safely
        for (let i = stack.length - 1; i >= 1; i--) {
          if (stack[i].tag === closeTag) {
            stack.length = i;
            break;
          }
        }
      }
    } else if (openTag) {
      const node = { type: "elem", tag: openTag, attrsRaw, children: [] };
      top.children.push(node);
      if (!selfClose) {
        stack.push(node);
      }
    } else {
      top.children.push({ type: "text", text: full });
    }
  }
  return root;
}

function serializeXml(node) {
  if (node.type === "text" || node.type === "raw") return node.text;
  const inner = node.children.map(serializeXml).join("");
  if (node.tag === "#root") return inner;
  if (!inner && node.tag !== "mrow") {
    return `<${node.tag}${node.attrsRaw}/>`;
  }
  return `<${node.tag}${node.attrsRaw}>${inner}</${node.tag}>`;
}

function textContentDecoded(node) {
  if (node.type === "text") return decodeEntities(node.text);
  if (node.type === "raw") return "";
  return node.children.map(textContentDecoded).join("");
}

function firstElementChild(node) {
  return node.children.find((c) => c.type === "elem") || null;
}

function isNaryWrapper(node) {
  if (!node || node.type !== "elem" || !NARY_WRAPPER_TAGS.has(node.tag)) return false;
  let base = firstElementChild(node);
  while (base && base.tag === "mrow") {
    const elems = base.children.filter((c) => c.type === "elem");
    if (elems.length !== 1) break;
    base = elems[0];
  }
  if (!base) return false;
  const txt = textContentDecoded(base).trim();
  return NARY_BASE_RE.test(txt);
}

function isWhitespaceNode(node) {
  return node.type === "text" && !node.text.trim();
}

function normalizeChildren(children) {
  for (const child of children) {
    if (child.type === "elem") {
      child.children = normalizeChildren(child.children);
    }
  }

  // Process right-to-left so nested integrals/sums naturally nest inside outer <mrow>s.
  const out = [...children];
  for (let i = out.length - 1; i >= 0; i--) {
    if (!isNaryWrapper(out[i])) continue;

    let depth = 0;
    let j = i + 1;
    let hasOperand = false;

    while (j < out.length) {
      const sib = out[j];
      if (isWhitespaceNode(sib) || sib.type === "raw") {
        j++;
        continue;
      }
      if (sib.type === "elem" && sib.tag === "mo") {
        const op = textContentDecoded(sib).trim();
        if (OPEN_FENCES.has(op)) {
          depth++;
          hasOperand = true;
          j++;
          continue;
        }
        if (CLOSE_FENCES.has(op)) {
          if (depth === 0) break;
          depth--;
          hasOperand = true;
          j++;
          continue;
        }
        if (depth === 0) {
          if (STOP_OPS.has(op)) break;
          if (ADDITIVE_OPS.has(op) && hasOperand) break;
        }
      }
      hasOperand = true;
      j++;
    }

    // Trim trailing whitespace outside the wrapped <mrow>
    let end = j;
    while (end > i + 1 && isWhitespaceNode(out[end - 1])) {
      end--;
    }
    const slice = out.slice(i + 1, end);
    const elemSlice = slice.filter((n) => n.type === "elem");
    if (elemSlice.length === 0) continue;

    // Already a single <mrow>: no redundant double-wrapping needed
    if (elemSlice.length === 1 && elemSlice[0].tag === "mrow") continue;

    const mrow = { type: "elem", tag: "mrow", attrsRaw: "", children: slice };
    out.splice(i + 1, end - (i + 1), mrow);
  }
  return out;
}

/**
 * Strip MathJax internal attributes, ensure the MathML namespace, and group
 * n-ary operator operands in `<mrow>` so Word renders integrals/sums cleanly
 * without an empty placeholder box (`⬚`).
 */
export function normalizeMathMLForWord(mml) {
  let clean = String(mml || "")
    .replace(/\s+data-mjx-[a-z-]+="[^"]*"/g, "")
    .trim();
  if (!clean) return clean;
  if (!clean.includes('xmlns="http://www.w3.org/1998/Math/MathML"')) {
    clean = clean.replace("<math", '<math xmlns="http://www.w3.org/1998/Math/MathML"');
  }
  const tree = parseXml(clean);
  tree.children = normalizeChildren(tree.children);
  return serializeXml(tree).trim();
}

/**
 * Clean up OMML output from `mathml2omml` so Word/OOXML parsers accept it cleanly.
 */
export function sanitizeOmmlXml(omml) {
  const esc = (s) =>
    s
      .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  return String(omml || "")
    .replace(/<m:sty\s+m:val="undefined"\s*\/>/g, "")
    .replace(/(<m:t\b[^>]*>)([\s\S]*?)(<\/m:t>)/g, (_, open, text, close) => `${open}${esc(text)}${close}`)
    .replace(/(\bm:(?:val|begChr|endChr|sepChr|chr)=")([^"]*)(")/g, (_, pre, val, post) => `${pre}${esc(val)}${post}`);
}
