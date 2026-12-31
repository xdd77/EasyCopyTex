import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  checkBrowserLatexSyntax,
  createByteLevelDecoder,
  postprocessBrowserLatex,
  repetitionCut,
} from "../web/browser_tokenizer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

// 1. Synthetic ByteLevel BPE fixture (runs on CI without downloading weights)
{
  const fixture = {
    model: {
      vocab: {
        "<s>": 0,
        "<pad>": 1,
        "</s>": 2,
        "<unk>": 3,
        "\\int": 10,
        "_{0}": 11,
        "^{\\infty}": 12,
        "Ġe^{-x^{2}}": 13,
        "Ġdx": 14,
        "Ġ=Ġ": 15,
        "\\frac{\\sqrt{\\pi}}{2}": 16,
        "åħ¬": 17, // UTF-8 bytes of "公"
        "å¼ı": 18, // wait - verify exact GPT-2 byte-level encoding dynamically below
      },
    },
    added_tokens: [
      { id: 0, content: "<s>", special: true },
      { id: 1, content: "<pad>", special: true },
      { id: 2, content: "</s>", special: true },
      { id: 3, content: "<unk>", special: true },
    ],
  };

  // Encode "公式" into exact GPT-2 ByteLevel chars
  const bs = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const byteToUni = new Map();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (bs.includes(b)) byteToUni.set(b, String.fromCodePoint(b));
    else byteToUni.set(b, String.fromCodePoint(256 + n++));
  }
  const cjkToken = Array.from(Buffer.from("公式", "utf8"), (b) => byteToUni.get(b)).join("");
  fixture.model.vocab[cjkToken] = 20;

  const dec = createByteLevelDecoder(fixture);
  const out1 = dec.decode([0, 0, 10, 11, 12, 13, 14, 15, 16, 2, 13]);
  assert.equal(out1, "\\int_{0}^{\\infty} e^{-x^{2}} dx = \\frac{\\sqrt{\\pi}}{2}");

  const out2 = dec.decode([0, 20, 2]);
  assert.equal(out2, "公式");
}

// 2. Real tokenizer.json parity test when local model is present
const realTokPath = path.join(root, "models", "pp_formulanet", "tokenizer.json");
if (fs.existsSync(realTokPath)) {
  const realTok = JSON.parse(fs.readFileSync(realTokPath, "utf8"));
  const dec = createByteLevelDecoder(realTok);
  assert.ok(dec.vocabSize >= 50000, `Expected >=50000 vocab entries, got ${dec.vocabSize}`);
  const sampleIds = [];
  const want = ["x", "+", "1"];
  for (const w of want) {
    if (w in realTok.model.vocab) sampleIds.push(realTok.model.vocab[w]);
  }
  assert.equal(dec.decode([0, ...sampleIds, 2, ...sampleIds]), "x+1");
  console.log(`Real PP-FormulaNet tokenizer OK (${dec.vocabSize} entries).`);
} else {
  console.log("Real tokenizer not present in CI — synthetic ByteLevel BPE checks passed.");
}

// 3. Post-processing & syntax checking
{
  const p1 = postprocessBrowserLatex("```latex\n\\displaystyle \\frac { 1 } { x _ { 2 } } + \\text{hello world} + \\mathbf{a}\n```");
  assert.equal(p1.latex, "\\frac{1}{x_{2}} + \\text{hello world} + a");
  assert.deepEqual(p1.warnings, []);

  const p2 = postprocessBrowserLatex("$$\\text{测试} \\operatorname*{ l i m } \\underset{x \\to 0} \\frac{\\sin x}{x} = 1$$", { keepStyle: true });
  assert.ok(p2.latex.includes("测试"), `Expected CJK unwrapped: ${p2.latex}`);
  assert.ok(p2.latex.includes("\\lim_{x \\to 0}"), `Expected lim normalized: ${p2.latex}`);

  const w = checkBrowserLatexSyntax("\\left(\\frac{1}{2");
  assert.ok(w.length >= 2, `Expected brace & left/right warnings, got ${JSON.stringify(w)}`);
}

// 4. Tail repetition detection
{
  const looping = [...Array(20).fill(5), ...Array(160).fill(9)];
  const cut = repetitionCut(looping);
  assert.equal(cut, 21);

  const normal = Array.from({ length: 120 }, (_, i) => i);
  assert.equal(repetitionCut(normal), null);
}

console.log("Browser OCR tokenizer/postprocess/repetition checks OK.");
