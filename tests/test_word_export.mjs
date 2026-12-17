import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { buildDocxBytes, buildDocumentXml } from "../web/docx_export.js";
import { normalizeMathMLForWord, sanitizeOmmlXml } from "../web/mathml_word.js";
import { mml2omml } from "../web/vendor/mathml2omml/mathml2omml.esm.js";

// Realistic MathJax-style MathML (flat siblings after n-ary operators, data-mjx-*, entities, etc.)
const cases = [
  {
    name: "gaussian_integral",
    nary: true,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><msubsup><mo data-mjx-texclass="OP">&#x222B;</mo><mrow data-mjx-texclass="ORD"><mn>0</mn></mrow><mrow data-mjx-texclass="ORD"><mi mathvariant="normal">&#x221E;</mi></mrow></msubsup><msup><mi>e</mi><mrow><mo>&#x2212;</mo><msup><mi>x</mi><mn>2</mn></msup></mrow></msup><mi>d</mi><mi>x</mi><mo>=</mo><mfrac><msqrt><mi>&#x03C0;</mi></msqrt><mn>2</mn></mfrac></math>`,
  },
  {
    name: "basel_sum",
    nary: true,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><munderover><mo data-mjx-texclass="OP">&#x2211;</mo><mrow><mi>n</mi><mo>=</mo><mn>1</mn></mrow><mrow><mi mathvariant="normal">&#x221E;</mi></mrow></munderover><mfrac><mn>1</mn><msup><mi>n</mi><mn>2</mn></msup></mfrac><mo>=</mo><mfrac><msup><mi>&#x03C0;</mi><mn>2</mn></msup><mn>6</mn></mfrac></math>`,
  },
  {
    name: "two_integrals_plus",
    nary: true,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><msubsup><mo>&#x222B;</mo><mn>0</mn><mn>1</mn></msubsup><mo stretchy="false">(</mo><mi>x</mi><mo>+</mo><mn>1</mn><mo stretchy="false">)</mo><mi>d</mi><mi>x</mi><mo>+</mo><msubsup><mo>&#x222B;</mo><mn>1</mn><mn>2</mn></msubsup><mi>y</mi><mi>d</mi><mi>y</mi><mo>=</mo><mi>c</mi></math>`,
  },
  {
    name: "nested_double_integral",
    nary: true,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><msubsup><mo>&#x222B;</mo><mn>0</mn><mn>1</mn></msubsup><msubsup><mo>&#x222B;</mo><mn>0</mn><mn>1</mn></msubsup><mi>f</mi><mo stretchy="false">(</mo><mi>x</mi><mo>,</mo><mi>y</mi><mo stretchy="false">)</mo><mi>d</mi><mi>x</mi><mi>d</mi><mi>y</mi></math>`,
  },
  {
    name: "product_operator",
    nary: true,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><munderover><mo>&#x220F;</mo><mrow><mi>k</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><mo stretchy="false">(</mo><mn>1</mn><mo>+</mo><msub><mi>x</mi><mi>k</mi></msub><mo stretchy="false">)</mo></math>`,
  },
  {
    name: "unary_minus_integral",
    nary: true,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><msubsup><mo>&#x222B;</mo><mn>0</mn><mi>&#x221E;</mi></msubsup><mo>&#x2212;</mo><msup><mi>e</mi><mrow><mo>&#x2212;</mo><mi>x</mi></mrow></msup><mi>d</mi><mi>x</mi><mo>=</mo><mo>&#x2212;</mo><mn>1</mn></math>`,
  },
  {
    name: "piecewise_lt_gt",
    nary: false,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mi>f</mi><mo stretchy="false">(</mo><mi>x</mi><mo stretchy="false">)</mo><mo>=</mo><mrow><mo>{</mo><mtable><mtr><mtd><msup><mi>x</mi><mn>2</mn></msup></mtd><mtd><mi>x</mi><mo>&#x2265;</mo><mn>0</mn></mtd></mtr><mtr><mtd><mo>&#x2212;</mo><mi>x</mi></mtd><mtd><mi>x</mi><mo>&lt;</mo><mn>0</mn></mtd></mtr></mtable><mo></mo></mrow></math>`,
  },
  {
    name: "matrix",
    nary: false,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mo>(</mo><mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable><mo>)</mo></mrow></math>`,
  },
  {
    name: "ampersand_op",
    nary: false,
    mml: `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mi>A</mi><mo>&amp;</mo><mi>B</mi></math>`,
  },
];

const items = cases.map((c) => {
  const normMml = normalizeMathMLForWord(c.mml);
  assert(!normMml.includes("data-mjx-"), `${c.name}: data-mjx-* attribute leaked`);
  const omml = sanitizeOmmlXml(mml2omml(normMml));
  assert(omml.includes("<m:oMath"), `${c.name}: missing <m:oMath`);
  assert(!/<m:e\s*\/>|<m:e><\/m:e>/.test(omml), `${c.name}: empty <m:e/> box in OMML: ${omml}`);
  assert(!omml.includes('m:val="undefined"'), `${c.name}: invalid m:val="undefined" in OMML`);
  if (c.nary) {
    assert(omml.includes("<m:nary>"), `${c.name}: expected <m:nary>`);
  }
  return { latex: c.name, omml, normMml };
});

// Verify two_integrals_plus did not swallow `+` or the second integral into the first <m:nary>
const twoIntOmml = items.find((i) => i.latex === "two_integrals_plus").omml;
const naryMatches = twoIntOmml.match(/<m:nary>/g) || [];
assert.equal(naryMatches.length, 2, "two_integrals_plus should have two separate <m:nary> elements");
assert(
  twoIntOmml.includes('</m:nary><m:r><m:t xml:space="preserve">+</m:t></m:r><m:nary>'),
  "plus operator should sit between the two <m:nary> blocks"
);

const docXml = buildDocumentXml(items);
assert(docXml.includes("<m:oMathPara>"), "missing <m:oMathPara>");
assert(!docXml.includes("<m:t xml:space=\"preserve\">x<0</m:t>"), "unescaped '<' leaked into XML");
assert(docXml.includes("&lt;0</m:t>"), "escaped '&lt;' should be present");
assert(docXml.includes("&amp;"), "escaped '&amp;' should be present");
assert(!docXml.includes('m:val="undefined"'), "undefined sty leaked into document.xml");

const docxBytes = buildDocxBytes(items);
assert(docxBytes[0] === 0x50 && docxBytes[1] === 0x4b, "ZIP header magic PK missing");

const tmpOut = path.join(process.cwd(), "tests", "_tmp_test_out.docx");
fs.writeFileSync(tmpOut, docxBytes);
console.log(`Generated ${tmpOut} (${docxBytes.length} bytes), ${items.length} formulas OK (0 empty <m:e/>).`);
