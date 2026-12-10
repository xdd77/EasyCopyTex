/**
 * LaTeX -> MathML / OMML / Word clipboard / SVG / PNG conversion helpers.
 * Runs 100% locally in the browser using vendored MathJax + mathml2omml.
 */

import { mml2omml } from "./vendor/mathml2omml/mathml2omml.esm.js";

function requireMathJax() {
  if (!window.MathJax || typeof window.MathJax.tex2mml !== "function") {
    throw new Error("MathJax is still loading, please retry in a moment.");
  }
  return window.MathJax;
}

/**
 * Convert a LaTeX expression to clean Presentation MathML accepted by Word, WPS, and MathType.
 */
export function latexToMathML(latex, display = true) {
  const mj = requireMathJax();
  let mml = mj.tex2mml(latex, { display });
  // Strip MathJax internal data-* attributes so Word/WPS/MathType parse cleanly
  mml = mml.replace(/\s+data-mjx-[a-z-]+="[^"]*"/g, "");
  if (!mml.includes('xmlns="http://www.w3.org/1998/Math/MathML"')) {
    mml = mml.replace("<math", '<math xmlns="http://www.w3.org/1998/Math/MathML"');
  }
  return mml.trim();
}

/**
 * Escape raw XML special characters that mathml2omml leaves unescaped inside <m:t> or m:val="...".
 */
export function sanitizeOmmlXml(omml) {
  const esc = (s) =>
    s
      .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  return omml
    .replace(/(<m:t\b[^>]*>)([\s\S]*?)(<\/m:t>)/g, (_, open, text, close) => `${open}${esc(text)}${close}`)
    .replace(/(\bm:(?:val|begChr|endChr|sepChr|chr)=")([^"]*)(")/g, (_, pre, val, post) => `${pre}${esc(val)}${post}`);
}

/**
 * Convert a LaTeX expression to Office Math Markup Language (OMML).
 */
export function latexToOmml(latex, display = true) {
  const mml = latexToMathML(latex, display);
  return sanitizeOmmlXml(mml2omml(mml));
}

/**
 * Copy plain text to clipboard, falling back to `document.execCommand("copy")` on non-HTTPS LAN origins.
 */
export async function copyPlainText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to execCommand fallback
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  ta.style.top = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, ta.value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } finally {
    ta.remove();
  }
  if (!ok) {
    throw new Error("Clipboard write blocked by browser.");
  }
  return true;
}

/**
 * Recommended Word / WPS / MathType copy: puts clean Presentation MathML on the clipboard.
 * Pasting with Ctrl+V in Microsoft Word, WPS Office, or MathType yields a native editable equation.
 */
export async function copyForWordMathML(latex) {
  const mml = latexToMathML(latex, true);
  await copyPlainText(mml);
  return mml;
}

/**
 * Alternative Word rich-text copy: puts Word conditional HTML (`<m:oMathPara>`) in `text/html`
 * alongside MathML in `text/plain` for PowerPoint / OneNote / Word rich paste.
 * Automatically falls back to `copyForWordMathML` when `ClipboardItem` is unavailable (e.g. HTTP LAN).
 */
export async function copyForWordOmmlHtml(latex) {
  const mml = latexToMathML(latex, true);
  const omml = sanitizeOmmlXml(mml2omml(mml));

  if (typeof ClipboardItem === "function" && navigator.clipboard && typeof navigator.clipboard.write === "function" && window.isSecureContext) {
    const html = `<!DOCTYPE html>
<html xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"></head>
<body><!--StartFragment--><!--[if gte msEquation 12]><m:oMathPara>${omml}</m:oMathPara><![endif]--><!--EndFragment--></body>
</html>`;
    try {
      const item = new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([mml], { type: "text/plain" }),
      });
      await navigator.clipboard.write([item]);
      return { mode: "omml-html", mml, omml };
    } catch {
      // fall back to MathML text
    }
  }
  await copyPlainText(mml);
  return { mode: "mathml-fallback", mml, omml };
}

/**
 * Render an inline SVG element (e.g. from MathJax `tex2svg`) to a crisp high-DPI PNG Blob.
 */
export async function svgToPngBlob(svgElement, scale = 3) {
  const clone = svgElement.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const bbox = svgElement.getBoundingClientRect();
  const width = Math.max(Math.ceil(bbox.width), 32);
  const height = Math.max(Math.ceil(bbox.height), 24);
  const pad = 16;
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.style.color = "#111827";

  const svgStr = new XMLSerializer().serializeToString(clone);
  const svgUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Failed to rasterize SVG"));
    el.src = svgUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = (width + pad * 2) * scale;
  canvas.height = (height + pad * 2) * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, pad, pad, width, height);

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed"))), "image/png");
  });
}
