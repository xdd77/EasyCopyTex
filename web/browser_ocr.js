/**
 * Main-thread adapter for EasyCopyTex pure-browser OCR mode.
 * Lazily spawns `browser_ocr.worker.js`, handles image decoding,
 * OpenAI-compatible VLM calls, and browser screen-frame capture.
 */

import { postprocessBrowserLatex } from "./browser_tokenizer.js";

const VLM_PROMPT =
  "Transcribe the mathematical formula(s) in this image into pure LaTeX. " +
  "Output ONLY the LaTeX expression itself — no surrounding $ or $$ delimiters, " +
  "no markdown code fences, and no explanations. Use \\text{...} for any Chinese or English words.";

let worker = null;
let reqSeq = 1;
const pending = new Map();

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./browser_ocr.worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    const entry = pending.get(msg.id);
    if (!entry) return;
    if (msg.type === "progress") {
      entry.onProgress?.(msg.progress);
      return;
    }
    pending.delete(msg.id);
    if (msg.ok) entry.resolve(msg);
    else entry.reject(Object.assign(new Error(msg.error || "Worker error"), { needsDownload: !!msg.needsDownload, status: msg.status }));
  };
  worker.onerror = (err) => {
    const msg = err?.message || "Browser OCR worker crashed";
    for (const [, entry] of pending) entry.reject(new Error(msg));
    pending.clear();
  };
  return worker;
}

function callWorker(payload, { transfer = [], onProgress = null } = {}) {
  const w = ensureWorker();
  const id = reqSeq++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    w.postMessage({ id, ...payload }, transfer);
  });
}

async function blobToRgba(blob) {
  const bmp = await createImageBitmap(blob);
  const w = bmp.width;
  const h = bmp.height;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  bmp.close();

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Flatten transparent PNGs onto white (dark ink) or black (light ink), matching preprocess.py
  let hasAlpha = false;
  let lumSum = 0;
  let opaqueCount = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 250) hasAlpha = true;
    if (a > 128) {
      lumSum += (d[i] + d[i + 1] + d[i + 2]) / 3;
      opaqueCount++;
    }
  }
  if (hasAlpha) {
    const bg = opaqueCount > 0 && lumSum / opaqueCount > 160 ? 0 : 255;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255;
      d[i] = Math.round(d[i] * a + bg * (1 - a));
      d[i + 1] = Math.round(d[i + 1] * a + bg * (1 - a));
      d[i + 2] = Math.round(d[i + 2] * a + bg * (1 - a));
      d[i + 3] = 255;
    }
  }
  return { rgba: d.buffer, width: w, height: h };
}

export async function getBrowserStatus() {
  const res = await callWorker({ type: "status" });
  return res.status;
}

export async function downloadBrowserModel(modelId, source, onProgress) {
  const res = await callWorker({ type: "download", modelId, source }, { onProgress });
  return res.status;
}

export async function importBrowserModelFiles(modelId, fileList, onProgress) {
  const files = [];
  const transfer = [];
  for (const f of Array.from(fileList || [])) {
    const buf = await f.arrayBuffer();
    files.push({ name: f.name, buffer: buf });
    transfer.push(buf);
  }
  const res = await callWorker({ type: "import", modelId, files }, { transfer, onProgress });
  return res.status;
}

export async function selectBrowserModel(modelId, onProgress) {
  const res = await callWorker({ type: "select", modelId }, { onProgress });
  return res.status;
}

export async function clearBrowserModelCache(modelId = null) {
  const res = await callWorker({ type: "clear", modelId });
  return res.status;
}

export async function recognizeInBrowser(blob, { modelId, enhance = false, keepStyle = false } = {}, onProgress = null) {
  const { rgba, width, height } = await blobToRgba(blob);
  const res = await callWorker(
    { type: "recognize", modelId, rgba, width, height, opts: { enhance, keepStyle } },
    { transfer: [rgba], onProgress },
  );
  return res.result;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("Failed to read image"));
    fr.readAsDataURL(blob);
  });
}

export async function recognizeVlmInBrowser(blob, { baseUrl, apiKey, model, keepStyle = false } = {}) {
  const base = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!base) throw new Error("VLM Base URL is required");
  if (!model) throw new Error("VLM Model ID is required");
  const endpoint = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
  const dataUrl = await blobToDataUrl(blob);

  const t0 = performance.now();
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const resp = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: VLM_PROMPT },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });
  if (!resp.ok) {
    const detail = (await resp.text().catch(() => "")).slice(0, 260);
    throw new Error(`VLM HTTP ${resp.status}: ${detail}`);
  }
  const data = await resp.json();
  let raw = data?.choices?.[0]?.message?.content;
  if (Array.isArray(raw)) raw = raw.map((p) => p?.text || "").join("");
  const { latex, warnings } = postprocessBrowserLatex(raw || "", { keepStyle });
  const tokens = Number(data?.usage?.completion_tokens || latex.split(/\s+/).filter(Boolean).length);
  return {
    latex,
    confidence: null,
    tokens,
    elapsed_ms: Math.round((performance.now() - t0) * 10) / 10,
    engine: `vlm:${model}`,
    warnings,
  };
}

export function canCaptureDisplayFrame() {
  return !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
}

export async function captureDisplayFrame() {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { cursor: "never" },
    audio: false,
  });
  try {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((r) => setTimeout(r, 120));
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Screen frame capture failed"))), "image/png"),
    );
  } finally {
    stream.getTracks().forEach((tr) => tr.stop());
  }
}
