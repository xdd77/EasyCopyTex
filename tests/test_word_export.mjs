import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// Load vendored MathJax 3 (tex-svg-full.js) inside Node using browser-like globals?
// Instead, test mathml2omml + sanitizeOmmlXml + buildDocxBytes directly using MathML produced by MathJax or realistic MathML!
import { buildDocxBytes, buildDocumentXml } from "../web/docx_export.js";
import { mml2omml } from "../web/vendor/mathml2omml/mathml2omml.esm.js";

function sanitizeOmml(omml) {
  const esc = (s) =>
    s
      .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  return omml
    .replace(/(<m:t\b[^>]*>)([\s\S]*?)(<\/m:t>)/g, (_, o, t, c) => `${o}${esc(t)}${c}`)
    .replace(/(\bm:(?:val|begChr|endChr|sepChr|chr)=")([^"]*)(")/g, (_, p, v, q) => `${p}${esc(v)}${q}`);
}

const sampleMmls = [
  // 1. Integral
  `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><msubsup><mo>&#x222B;</mo><mn>0</mn><mi>&#x221E;</mi></msubsup><msup><mi>e</mi><mrow><mo>&#x2212;</mo><msup><mi>x</mi><mn>2</mn></msup></mrow></msup><mi>d</mi><mi>x</mi><mo>=</mo><mfrac><msqrt><mi>&#x03C0;</mi></msqrt><mn>2</mn></mfrac></math>`,
  // 2. Piecewise with '<' and '&' (tests XML sanitization!)
  `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mi>f</mi><mo stretchy="false">(</mo><mi>x</mi><mo stretchy="false">)</mo><mo>=</mo><mrow><mo>{</mo><mtable><mtr><mtd><msup><mi>x</mi><mn>2</mn></msup></mtd><mtd><mi>x</mi><mo>&#x2265;</mo><mn>0</mn></mtd></mtr><mtr><mtd><mo>&#x2212;</mo><mi>x</mi></mtd><mtd><mi>x</mi><mo>&lt;</mo><mn>0</mn></mtd></mtr></mtable><mo></mo></mrow></math>`,
  // 3. Matrix
  `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mo>(</mo><mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable><mo>)</mo></mrow></math>`,
  // 4. Ampersand operator
  `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mi>A</mi><mo>&amp;</mo><mi>B</mi></math>`,
];

const items = sampleMmls.map((mml, idx) => {
  const omml = sanitizeOmml(mml2omml(mml));
  assert(omml.includes("<m:oMath"), `item ${idx} missing <m:oMath`);
  return { latex: `eq_${idx}`, omml };
});

const docXml = buildDocumentXml(items);
assert(docXml.includes("<m:oMathPara>"), "missing <m:oMathPara>");
assert(!docXml.includes("<m:t xml:space=\"preserve\">x<0</m:t>"), "unescaped '<' leaked into XML");
assert(docXml.includes("&lt;0</m:t>"), "escaped '&lt;' should be present");
assert(docXml.includes("&amp;"), "escaped '&amp;' should be present");

const docxBytes = buildDocxBytes(items);
assert(docxBytes[0] === 0x50 && docxBytes[1] === 0x4b, "ZIP header magic PK missing");

const tmpOut = path.join(process.cwd(), "tests", "_tmp_test_out.docx");
fs.writeFileSync(tmpOut, docxBytes);
console.log(`Generated ${tmpOut} (${docxBytes.length} bytes), ${items.length} formulas OK.`);
