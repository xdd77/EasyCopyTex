/**
 * Pure-browser ONNX Runtime Web Worker for EasyCopyTex.
 * Supports:
 *   - PP-FormulaNet+ S (384x384, ~234 MB, MTP-3 parallel decoding — Web default)
 *   - PP-FormulaNet+ L (768x768, ~730 MB, optional high-accuracy local model)
 * Weights are downloaded via streaming fetch or imported from local disk and stored
 * in Cache API (`easycopytex-models-v1`) so reloads are instant and clearable anytime.
 */

import { createByteLevelDecoder, postprocessBrowserLatex, repetitionCut } from "./browser_tokenizer.js";

const CACHE_NAME = "easycopytex-models-v1";
const ORT_VERSION = "1.31.1";
const LOCAL_ORT_BASE = new URL("./vendor/ort/", self.location.href).href;
const LOCAL_MODELS_BASE = new URL("./models/", self.location.href).href;
const CDN_ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;

const BROWSER_MODELS = {
  pp_formulanet_s: {
    id: "pp_formulanet_s",
    name: "PP-FormulaNet+ S",
    repo: "m92/pp-formulanet-plus-s-onnx",
    same_origin: true,
    license: "Apache-2.0",
    size_mb: 234,
    description_zh: "384px 轻量极速版 · MTP-3 并行解码 · 网页默认推荐（支持站点直连免翻墙）",
    description_en: "384px lightweight model · MTP-3 parallel decode · Web default (same-origin direct download)",
    files: ["config.json", "tokenizer.json", "encoder.onnx", "decoder.onnx"],
  },
  pp_formulanet_l: {
    id: "pp_formulanet_l",
    name: "PP-FormulaNet+ L",
    repo: "ningpp/PP-FormulaNet_plus-L-ONNX",
    same_origin: true,
    license: "Apache-2.0",
    size_mb: 294,
    size_hf_mb: 730,
    description_zh: "768px 高精度旗舰版（INT8 网页直连 ~294 MB · 与桌面精度对齐）",
    description_en: "768px flagship high-accuracy model (INT8 direct ~294 MB · full accuracy)",
    files: ["config.json", "generation_config.json", "tokenizer.json", "encoder.onnx", "decoder_model_merged.onnx"],
  },
};

let ort = null;
let ortBase = "";
let activeModelId = "pp_formulanet_s";
let activeProvider = "";
let loaded = null; // { id, enc, dec, cfg, genCfg, decode, encIn, decIns, decOuts }
let busy = false;

function cacheKey(modelId, file) {
  return `https://easycopytex.local/models/${modelId}/${file}`;
}

async function openCache() {
  return await caches.open(CACHE_NAME);
}

async function ensureOrt() {
  if (ort) return ort;
  try {
    const mod = await import(`${LOCAL_ORT_BASE}ort.all.min.mjs`);
    ort = mod.default || mod;
    ortBase = LOCAL_ORT_BASE;
  } catch {
    const mod = await import(`${CDN_ORT_BASE}ort.all.min.mjs`);
    ort = mod.default || mod;
    ortBase = CDN_ORT_BASE;
  }
  ort.env.wasm.wasmPaths = ortBase;
  ort.env.wasm.simd = true;
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, self.navigator?.hardwareConcurrency || 4) : 1;
  ort.env.logLevel = "error";
  return ort;
}

async function getModelCacheInfo(modelId) {
  const spec = BROWSER_MODELS[modelId];
  const cache = await openCache();
  let ready = true;
  let bytes = 0;
  const present = [];
  for (const fn of spec.files) {
    const res = await cache.match(cacheKey(modelId, fn));
    if (!res) {
      ready = false;
    } else {
      present.push(fn);
      const len = Number(res.headers.get("Content-Length") || 0);
      if (len > 0) bytes += len;
      else {
        const ab = await res.clone().arrayBuffer();
        bytes += ab.byteLength;
      }
    }
  }
  return {
    id: spec.id,
    name: spec.name,
    license: spec.license,
    size_mb: spec.size_mb,
    description_zh: spec.description_zh,
    description_en: spec.description_en,
    ready,
    cached_mb: Math.round((bytes / 1e6) * 10) / 10,
    present_files: present,
    required_files: spec.files,
    active: modelId === activeModelId,
    loaded: loaded?.id === modelId,
  };
}

async function getStatus() {
  const models = [];
  for (const id of Object.keys(BROWSER_MODELS)) {
    models.push(await getModelCacheInfo(id));
  }
  const active = models.find((m) => m.id === activeModelId) || models[0];
  return {
    active_model: activeModelId,
    ready: !!active?.ready,
    loaded: loaded?.id === activeModelId,
    provider: activeProvider || (self.navigator?.gpu ? "WebGPU?" : "WASM"),
    models,
  };
}

async function disposeLoaded() {
  if (!loaded) return;
  try { await loaded.enc?.release?.(); } catch { /* ignore */ }
  try { await loaded.dec?.release?.(); } catch { /* ignore */ }
  loaded = null;
  activeProvider = "";
}

async function createSession(buffer) {
  const ortMod = await ensureOrt();
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const canWebGpu = !!self.navigator?.gpu;
  if (canWebGpu) {
    try {
      const s = await ortMod.InferenceSession.create(bytes, {
        executionProviders: ["webgpu", "wasm"],
        graphOptimizationLevel: "all",
      });
      return { session: s, provider: "WebGPU" };
    } catch {
      // fall through cleanly to pure WASM
    }
  }
  const s = await ortMod.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  return { session: s, provider: "WASM" };
}

async function loadModel(modelId, progress) {
  if (!BROWSER_MODELS[modelId]) throw new Error(`Unknown model: ${modelId}`);
  const spec = BROWSER_MODELS[modelId];
  if (loaded?.id === modelId) {
    activeModelId = modelId;
    return await getStatus();
  }
  await disposeLoaded();
  const cache = await openCache();
  progress?.({ stage: "loading", file: "config.json", percent: 10 });

  const readJson = async (name, optional = false) => {
    const r = await cache.match(cacheKey(modelId, name));
    if (!r) {
      if (optional) return {};
      throw new Error(`Missing cached file: ${name}`);
    }
    return await r.json();
  };
  const readBytes = async (name) => {
    const r = await cache.match(cacheKey(modelId, name));
    if (!r) throw new Error(`Missing cached file: ${name}`);
    return new Uint8Array(await r.arrayBuffer());
  };

  const cfg = await readJson("config.json");
  const genCfg = spec.files.includes("generation_config.json") ? await readJson("generation_config.json", true) : {};
  const tokJson = await readJson("tokenizer.json");
  const decoder = createByteLevelDecoder(tokJson);

  progress?.({ stage: "loading", file: "encoder.onnx", percent: 35 });
  const encName = "encoder.onnx";
  const decName = modelId === "pp_formulanet_s" ? "decoder.onnx" : "decoder_model_merged.onnx";
  const encBuf = await readBytes(encName);
  const encRes = await createSession(encBuf);

  progress?.({ stage: "loading", file: decName, percent: 70 });
  const decBuf = await readBytes(decName);
  const decRes = await createSession(decBuf);

  activeModelId = modelId;
  activeProvider = encRes.provider === "WebGPU" && decRes.provider === "WebGPU" ? "WebGPU" : "WASM";
  loaded = {
    id: modelId,
    enc: encRes.session,
    dec: decRes.session,
    cfg,
    genCfg,
    decode: decoder.decode,
  };
  progress?.({ stage: "ready", file: "", percent: 100 });
  return await getStatus();
}

async function streamResponseToBytes(res, onChunkBytes) {
  if (!res.body) {
    const ab = await res.arrayBuffer();
    onChunkBytes?.(ab.byteLength);
    return new Uint8Array(ab);
  }
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onChunkBytes?.(value.byteLength);
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

async function downloadFromSameOriginManifest(modelId, onProgress) {
  const spec = BROWSER_MODELS[modelId];
  if (!spec?.same_origin) return false;
  const manifestUrl = `${LOCAL_MODELS_BASE}${modelId}/manifest.json`;
  let manifestRes;
  try {
    manifestRes = await fetch(manifestUrl, { cache: "no-store" });
  } catch {
    return false;
  }
  if (!manifestRes.ok) return false;
  const manifest = await manifestRes.json();
  const filesMap = manifest?.files || {};
  const cache = await openCache();

  let grandTotal = 0;
  let downloadedAll = 0;
  const pendingFiles = [];
  for (const name of spec.files) {
    const entry = filesMap[name];
    if (!entry) return false;
    const size = Number(entry.size || 0);
    if (await cache.match(cacheKey(modelId, name))) {
      continue;
    }
    grandTotal += size;
    const parts = Array.isArray(entry.parts) && entry.parts.length ? entry.parts : [name];
    const partKeys = parts.map((p) => cacheKey(modelId, `__part__/${p}`));
    const cachedParts = [];
    for (let i = 0; i < parts.length; i++) {
      const m = await cache.match(partKeys[i]);
      if (m) {
        const len = Number(m.headers.get("Content-Length") || 0);
        downloadedAll += len;
        cachedParts.push(true);
      } else {
        cachedParts.push(false);
      }
    }
    pendingFiles.push({ name, entry, parts, partKeys, cachedParts });
  }

  const startBytes = downloadedAll;
  const t0 = performance.now();
  let lastEmit = 0;
  const emit = (file, fileIndex, force = false) => {
    const now = performance.now();
    if (!force && now - lastEmit < 120) return;
    lastEmit = now;
    const elapsedSec = Math.max((now - t0) / 1000, 1e-3);
    const sessionBytes = Math.max(0, downloadedAll - startBytes);
    onProgress({
      model: modelId,
      file,
      file_index: fileIndex,
      total_files: spec.files.length,
      downloaded_mb: Math.round((downloadedAll / 1e6) * 10) / 10,
      total_mb: Math.round((grandTotal / 1e6) * 10) / 10,
      percent: grandTotal > 0 ? Math.min(100, Math.round((downloadedAll / grandTotal) * 1000) / 10) : 50,
      speed_mb_s: Math.round(((sessionBytes / 1e6) / elapsedSec) * 10) / 10,
    });
  };

  // Build flat list of missing chunk tasks and fetch with 4-way concurrency + resumable part cache
  const CONCURRENCY = 4;
  for (let i = 0; i < pendingFiles.length; i++) {
    const { name, entry, parts, partKeys, cachedParts } = pendingFiles[i];
    const expectedSize = Number(entry.size || 0);
    const fileIdx = spec.files.indexOf(name) + 1;
    const tasks = [];
    for (let j = 0; j < parts.length; j++) {
      if (!cachedParts[j]) tasks.push(j);
    }

    if (tasks.length) {
      let cursor = 0;
      const worker = async () => {
        while (cursor < tasks.length) {
          const j = tasks[cursor++];
          const partName = parts[j];
          const partUrl = `${LOCAL_MODELS_BASE}${modelId}/${partName}`;
          const res = await fetch(partUrl, { cache: "default" });
          if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${partName}`);
          const buf = await streamResponseToBytes(res, (n) => {
            downloadedAll += n;
            emit(name, fileIdx, false);
          });
          await cache.put(
            partKeys[j],
            new Response(buf, {
              headers: { "Content-Type": "application/octet-stream", "Content-Length": String(buf.byteLength) },
            }),
          );
          emit(name, fileIdx, true);
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, () => worker()));
    }

    // Reassemble all parts in exact order from Cache API and verify size
    const partBuffers = [];
    let fileBytes = 0;
    for (let j = 0; j < parts.length; j++) {
      const cached = await cache.match(partKeys[j]);
      if (!cached) throw new Error(`Missing cached part: ${parts[j]}`);
      const ab = new Uint8Array(await cached.arrayBuffer());
      partBuffers.push(ab);
      fileBytes += ab.byteLength;
    }

    const merged = new Uint8Array(fileBytes);
    let off = 0;
    for (const b of partBuffers) {
      merged.set(b, off);
      off += b.byteLength;
    }
    if (expectedSize > 0 && merged.byteLength !== expectedSize) {
      throw new Error(`Size mismatch for ${name}: ${merged.byteLength} != ${expectedSize}`);
    }
    const ctype = name.endsWith(".json") ? "application/json" : "application/octet-stream";
    await cache.put(
      cacheKey(modelId, name),
      new Response(merged, {
        headers: { "Content-Type": ctype, "Content-Length": String(merged.byteLength) },
      }),
    );
    // Clean temporary part entries once full assembled file is safely cached
    for (let j = 0; j < partKeys.length; j++) {
      await cache.delete(partKeys[j]);
    }
    emit(name, fileIdx, true);
  }
  return true;
}

function formatDownloadError(err, modelId, source) {
  const raw = String(err?.message || err);
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    if (source !== "site") {
      return "跨域/网络拦截（常见于中国大陆直连 HF 或镜像 302 跳转）。请点击「站点直连下载」免翻墙并发拉取权重，或使用「导入本地权重」。";
    }
    return `网络连接被中断或拦截 (${raw})，再次点击可断点续下，或使用「导入本地权重」。`;
  }
  return raw;
}

async function downloadModel(modelId, sourceOrMirror, onProgress) {
  const spec = BROWSER_MODELS[modelId];
  if (!spec) throw new Error(`Unknown model: ${modelId}`);

  // Normalize boolean (legacy) or explicit source: "site" | "hf" | "mirror"
  let source;
  if (sourceOrMirror === "site" || sourceOrMirror === "hf" || sourceOrMirror === "mirror") {
    source = sourceOrMirror;
  } else if (sourceOrMirror) {
    source = spec.same_origin ? "site" : "mirror";
  } else {
    source = "hf";
  }

  try {
    if (source === "site" || (spec.same_origin && source === "mirror")) {
      const ok = await downloadFromSameOriginManifest(modelId, onProgress);
      if (ok) {
        activeModelId = modelId;
        return await loadModel(modelId, (p) => onProgress({ model: modelId, ...p }));
      }
      // Fall back to Hugging Face when running on a local static server without bundled chunks
      source = "hf";
    }

    const host = source === "mirror" ? "https://hf-mirror.com" : "https://huggingface.co";
    const base = `${host}/${spec.repo}/resolve/main`;
    const cache = await openCache();
    const totalFiles = spec.files.length;

    for (let idx = 0; idx < totalFiles; idx++) {
      const file = spec.files[idx];
      const key = cacheKey(modelId, file);
      if (await cache.match(key)) {
        onProgress({
          model: modelId,
          file,
          file_index: idx + 1,
          total_files: totalFiles,
          downloaded_mb: 0,
          total_mb: 0,
          percent: 100,
          speed_mb_s: 0,
        });
        continue;
      }
      const url = `${base}/${file}`;
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} downloading ${file} from ${host}`);
      }
      const totalBytes = Number(res.headers.get("Content-Length") || 0);
      let received = 0;
      const t0 = performance.now();
      let lastEmit = 0;
      const merged = await streamResponseToBytes(res, (n) => {
        received += n;
        const now = performance.now();
        if (now - lastEmit >= 120) {
          lastEmit = now;
          const elapsedSec = Math.max((now - t0) / 1000, 1e-3);
          onProgress({
            model: modelId,
            file,
            file_index: idx + 1,
            total_files: totalFiles,
            downloaded_mb: Math.round((received / 1e6) * 10) / 10,
            total_mb: Math.round((totalBytes / 1e6) * 10) / 10,
            percent: totalBytes > 0 ? Math.round((received / totalBytes) * 1000) / 10 : 50,
            speed_mb_s: Math.round(((received / 1e6) / elapsedSec) * 10) / 10,
          });
        }
      });
      const ctype = file.endsWith(".json") ? "application/json" : "application/octet-stream";
      await cache.put(
        key,
        new Response(merged, {
          headers: {
            "Content-Type": ctype,
            "Content-Length": String(merged.byteLength),
          },
        }),
      );
      onProgress({
        model: modelId,
        file,
        file_index: idx + 1,
        total_files: totalFiles,
        downloaded_mb: Math.round((received / 1e6) * 10) / 10,
        total_mb: Math.round((received / 1e6) * 10) / 10,
        percent: 100,
        speed_mb_s: 0,
      });
    }

    activeModelId = modelId;
    return await loadModel(modelId, (p) => onProgress({ model: modelId, ...p }));
  } catch (err) {
    throw new Error(formatDownloadError(err, modelId, source));
  }
}

async function importLocalFiles(modelId, fileEntries, onProgress) {
  const spec = BROWSER_MODELS[modelId];
  if (!spec) throw new Error(`Unknown model: ${modelId}`);
  const cache = await openCache();
  let matched = 0;
  for (let i = 0; i < fileEntries.length; i++) {
    const entry = fileEntries[i];
    const baseName = String(entry.name || "").split(/[\\/]/).pop();
    if (!spec.files.includes(baseName)) continue;
    const ctype = baseName.endsWith(".json") ? "application/json" : "application/octet-stream";
    const buf = new Uint8Array(entry.buffer);
    await cache.put(
      cacheKey(modelId, baseName),
      new Response(buf, {
        headers: { "Content-Type": ctype, "Content-Length": String(buf.byteLength) },
      }),
    );
    matched++;
    onProgress?.({
      model: modelId,
      file: baseName,
      file_index: matched,
      total_files: spec.files.length,
      downloaded_mb: Math.round((buf.byteLength / 1e6) * 10) / 10,
      total_mb: Math.round((buf.byteLength / 1e6) * 10) / 10,
      percent: Math.round((matched / spec.files.length) * 100),
      speed_mb_s: 0,
    });
  }
  const info = await getModelCacheInfo(modelId);
  if (!info.ready) {
    const missing = spec.files.filter((f) => !info.present_files.includes(f));
    throw new Error(`Missing files for ${spec.name}: ${missing.join(", ")}`);
  }
  activeModelId = modelId;
  return await loadModel(modelId, onProgress);
}

async function clearCache(modelId) {
  const cache = await openCache();
  const targets = modelId && BROWSER_MODELS[modelId] ? [modelId] : Object.keys(BROWSER_MODELS);
  const allKeys = await cache.keys();
  for (const id of targets) {
    const prefix = `https://easycopytex.local/models/${id}/`;
    for (const req of allKeys) {
      if (req.url.startsWith(prefix)) await cache.delete(req);
    }
    if (loaded?.id === id) await disposeLoaded();
  }
  return await getStatus();
}

/* ==================== Pure-JS Image Preprocessing ==================== */
function ensureLightBgRgb(rgba, w, h) {
  const rgb = new Uint8Array(w * h * 3);
  const borderLums = [];
  const sampleStep = Math.max(1, Math.floor((w * h) / 4000));
  const allLums = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const r = rgba[si], g = rgba[si + 1], b = rgba[si + 2];
      const di = (y * w + x) * 3;
      rgb[di] = r; rgb[di + 1] = g; rgb[di + 2] = b;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (y === 0 || y === h - 1 || x === 0 || x === w - 1) borderLums.push(lum);
      if ((y * w + x) % sampleStep === 0) allLums.push(lum);
    }
  }
  borderLums.sort((a, b) => a - b);
  allLums.sort((a, b) => a - b);
  const bMed = borderLums[borderLums.length >> 1] ?? 255;
  const aMed = allLums[allLums.length >> 1] ?? 255;
  if (bMed < 110 && aMed < 128) {
    for (let i = 0; i < rgb.length; i++) rgb[i] = 255 - rgb[i];
  }
  return rgb;
}

function resizeBilinearRgb(src, sw, sh, dw, dh) {
  const dst = new Uint8Array(dw * dh * 3);
  const xRatio = sw / dw;
  const yRatio = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * yRatio - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * xRatio - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = fx - x0;
      const i00 = (y0 * sw + x0) * 3;
      const i01 = (y0 * sw + x1) * 3;
      const i10 = (y1 * sw + x0) * 3;
      const i11 = (y1 * sw + x1) * 3;
      const di = (y * dw + x) * 3;
      for (let c = 0; c < 3; c++) {
        const top = src[i00 + c] * (1 - wx) + src[i01 + c] * wx;
        const bot = src[i10 + c] * (1 - wx) + src[i11 + c] * wx;
        dst[di + c] = Math.round(top * (1 - wy) + bot * wy);
      }
    }
  }
  return dst;
}

function enhanceRgb(rgb, w, h) {
  let out = rgb, nw = w, nh = h;
  if (w < 48 || h < 48) {
    const scale = Math.min(w, h) >= 20 ? 2 : 3;
    nw = w * scale; nh = h * scale;
    out = resizeBilinearRgb(rgb, w, h, nw, nh);
  }
  const n = nw * nh;
  const step = Math.max(1, Math.floor(n / 8000));
  const lums = [];
  for (let i = 0; i < n; i += step) {
    const p = i * 3;
    lums.push(0.299 * out[p] + 0.587 * out[p + 1] + 0.114 * out[p + 2]);
  }
  lums.sort((a, b) => a - b);
  const lo = lums[Math.floor(lums.length * 0.02)] ?? 0;
  const hi = lums[Math.floor(lums.length * 0.98)] ?? 255;
  if (hi - lo > 10 && hi - lo < 190) {
    const scale = 255 / (hi - lo);
    for (let i = 0; i < out.length; i++) {
      out[i] = Math.max(0, Math.min(255, Math.round((out[i] - lo) * scale)));
    }
  }
  // Light unsharp sharpen pass (3x3 Laplacian)
  const sharp = new Uint8Array(out.length);
  sharp.set(out);
  for (let y = 1; y < nh - 1; y++) {
    for (let x = 1; x < nw - 1; x++) {
      const i = (y * nw + x) * 3;
      for (let c = 0; c < 3; c++) {
        const v = out[i + c] * 1.45 - 0.1125 * (out[i - 3 + c] + out[i + 3 + c] + out[i - nw * 3 + c] + out[i + nw * 3 + c]);
        sharp[i + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
  }
  return { rgb: sharp, w: nw, h: nh };
}

function cropMarginRgb(rgb, w, h, threshold = 200) {
  let minV = 255, maxV = 0;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 3;
    const g = 0.299 * rgb[p] + 0.587 * rgb[p + 1] + 0.114 * rgb[p + 2];
    gray[i] = g;
    if (g < minV) minV = g;
    if (g > maxV) maxV = g;
  }
  if (maxV <= minV) return { rgb, w, h };
  const scale = 255 / (maxV - minV);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((gray[y * w + x] - minV) * scale < threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0 || y1 < y0) return { rgb, w, h };
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const cropped = new Uint8Array(cw * ch * 3);
  for (let y = 0; y < ch; y++) {
    const srcOff = ((y0 + y) * w + x0) * 3;
    cropped.set(rgb.subarray(srcOff, srcOff + cw * 3), y * cw * 3);
  }
  return { rgb: cropped, w: cw, h: ch };
}

function preprocessFormulaTensor(rgba, width, height, targetSize, channels, enhance) {
  let rgb = ensureLightBgRgb(rgba, width, height);
  let w = width, h = height;
  if (enhance) {
    const enh = enhanceRgb(rgb, w, h);
    rgb = enh.rgb; w = enh.w; h = enh.h;
  }
  const cropped = cropMarginRgb(rgb, w, h, 200);
  rgb = cropped.rgb; w = cropped.w; h = cropped.h;

  // Resize shortest edge to targetSize, then fit longest edge <= targetSize
  let rw, rh;
  if (w < h) {
    rw = targetSize;
    rh = Math.max(1, Math.round((targetSize * h) / w));
  } else {
    rh = targetSize;
    rw = Math.max(1, Math.round((targetSize * w) / h));
  }
  let resized = resizeBilinearRgb(rgb, w, h, rw, rh);
  let tw = Math.min(rw, targetSize);
  let th = Math.min(rh, targetSize);
  if (rh > rw) tw = Math.max(1, Math.floor((rw * th) / rh));
  else if (rw > rh) th = Math.max(1, Math.floor((rh * tw) / rw));
  if (tw !== rw || th !== rh) {
    resized = resizeBilinearRgb(resized, rw, rh, tw, th);
  }

  // Center-pad onto zero-filled targetSize x targetSize canvas
  const canvas = new Uint8Array(targetSize * targetSize * 3);
  const top = Math.floor((targetSize - th) / 2);
  const left = Math.floor((targetSize - tw) / 2);
  for (let y = 0; y < th; y++) {
    const srcOff = y * tw * 3;
    const dstOff = ((top + y) * targetSize + left) * 3;
    canvas.set(resized.subarray(srcOff, srcOff + tw * 3), dstOff);
  }

  const MEAN = 0.7931;
  const STD = 0.1738;
  const hw = targetSize * targetSize;
  if (channels === 1) {
    const out = new Float32Array(hw);
    for (let i = 0; i < hw; i++) {
      const p = i * 3;
      const r = (canvas[p] / 255 - MEAN) / STD;
      const g = (canvas[p + 1] / 255 - MEAN) / STD;
      const b = (canvas[p + 2] / 255 - MEAN) / STD;
      // Match cv2.COLOR_BGR2GRAY weighting used by m92/pp-formulanet-plus-s-onnx
      out[i] = 0.114 * r + 0.587 * g + 0.299 * b;
    }
    return out;
  }
  const out = new Float32Array(3 * hw);
  for (let i = 0; i < hw; i++) {
    const p = i * 3;
    out[i] = (canvas[p] / 255 - MEAN) / STD;
    out[hw + i] = (canvas[p + 1] / 255 - MEAN) / STD;
    out[2 * hw + i] = (canvas[p + 2] / 255 - MEAN) / STD;
  }
  return out;
}

function argmaxRow(data, offset, vocabSize) {
  let best = 0;
  let bestVal = data[offset];
  for (let v = 1; v < vocabSize; v++) {
    const val = data[offset + v];
    if (val > bestVal) {
      bestVal = val;
      best = v;
    }
  }
  return best;
}

async function runPlusS(rgba, width, height, { enhance = false, keepStyle = false, maxTokens = 341 } = {}) {
  const ortMod = await ensureOrt();
  const cfg = loaded.cfg;
  const bosId = Number(cfg.bos_token_id ?? 0);
  const eosId = Number(cfg.eos_token_id ?? 2);
  const numLayers = Number(cfg.num_decoder_layers ?? 2);
  const numHeads = Number(cfg.num_heads ?? 16);
  const headDim = Number(cfg.head_dim ?? 24);
  const parallel = Number(cfg.parallel_tokens ?? 3);
  const maxSteps = Math.min(maxTokens, Number(cfg.max_new_tokens ?? 341));

  const pixel = preprocessFormulaTensor(rgba, width, height, 384, 1, enhance);
  const imgTensor = new ortMod.Tensor("float32", pixel, [1, 1, 384, 384]);
  const encOut = await loaded.enc.run({ image: imgTensor });
  imgTensor.dispose();

  const crossK = encOut.cross_k;
  const crossV = encOut.cross_v;
  let pastK = new ortMod.Tensor("float32", new Float32Array(0), [numLayers, 1, numHeads, 0, headDim]);
  let pastV = new ortMod.Tensor("float32", new Float32Array(0), [numLayers, 1, numHeads, 0, headDim]);
  const generated = new Array(parallel).fill(bosId);
  let curIds = BigInt64Array.from(generated.map((v) => BigInt(v)));

  try {
    for (let step = 0; step < maxSteps; step++) {
      const idsTensor = new ortMod.Tensor("int64", curIds, [1, parallel]);
      const outs = await loaded.dec.run({
        input_ids: idsTensor,
        past_self_k: pastK,
        past_self_v: pastV,
        cross_k: crossK,
        cross_v: crossV,
      });
      idsTensor.dispose();
      pastK.dispose();
      pastV.dispose();

      const logits = outs.logits;
      pastK = outs.present_self_k;
      pastV = outs.present_self_v;
      const vocabSize = logits.dims[logits.dims.length - 1];
      const seqLen = logits.dims[1];
      const data = typeof logits.getData === "function" ? await logits.getData() : logits.data;
      const next = [];
      let hitEos = false;
      for (let k = 0; k < parallel; k++) {
        const tok = argmaxRow(data, (seqLen - parallel + k) * vocabSize, vocabSize);
        next.push(tok);
        generated.push(tok);
        if (tok === eosId) hitEos = true;
      }
      logits.dispose();
      if (hitEos) break;
      if (generated.length >= 90 && generated.length % 24 < parallel) {
        const cut = repetitionCut(generated);
        if (cut !== null) {
          generated.length = cut;
          break;
        }
      }
      curIds = BigInt64Array.from(next.map((v) => BigInt(v)));
    }
  } finally {
    try { crossK.dispose(); } catch { /* ignore */ }
    try { crossV.dispose(); } catch { /* ignore */ }
    try { pastK.dispose(); } catch { /* ignore */ }
    try { pastV.dispose(); } catch { /* ignore */ }
  }

  const raw = loaded.decode(generated, { eosId, skipSpecial: true });
  const { latex, warnings } = postprocessBrowserLatex(raw, { keepStyle });
  return { latex, raw, tokens: Math.max(0, generated.length - parallel), warnings };
}

async function runPlusL(rgba, width, height, { enhance = false, keepStyle = false, maxTokens = 1024 } = {}) {
  const ortMod = await ensureOrt();
  const cfg = loaded.cfg;
  const gen = loaded.genCfg || {};
  const textCfg = cfg.text_config || {};
  const numHeads = Number(textCfg.decoder_attention_heads ?? textCfg.num_attention_heads ?? 16);
  const dModel = Number(textCfg.d_model ?? textCfg.hidden_size ?? 512);
  const headDim = Number(textCfg.head_dim ?? Math.floor(dModel / numHeads));
  const startId = Number(gen.decoder_start_token_id ?? textCfg.decoder_start_token_id ?? gen.bos_token_id ?? textCfg.bos_token_id ?? 2);
  const eosId = Number(gen.eos_token_id ?? textCfg.eos_token_id ?? 2);
  const maxSteps = Math.min(maxTokens, Number(gen.max_length ?? textCfg.max_position_embeddings ?? 1536) - 1);

  const encInName = loaded.enc.inputNames[0];
  const pixel = preprocessFormulaTensor(rgba, width, height, 768, 3, enhance);
  const imgTensor = new ortMod.Tensor("float32", pixel, [1, 3, 768, 768]);
  const encRes = await loaded.enc.run({ [encInName]: imgTensor });
  imgTensor.dispose();
  const encHidden = encRes[loaded.enc.outputNames[0]];

  const decIns = loaded.dec.inputNames;
  const decOuts = loaded.dec.outputNames;
  const idsName = decIns.includes("ids") ? "ids" : "input_ids";
  const encName = decIns.includes("enc") ? "enc" : "encoder_hidden_states";
  const pastNames = decIns.filter((n) => n.startsWith("past"));
  const hasCacheBranch = decIns.includes("use_cache_branch");

  let past = pastNames.map(() => new ortMod.Tensor("float32", new Float32Array(0), [1, numHeads, 0, headDim]));
  let tok = startId;
  const generated = [];

  try {
    for (let step = 0; step < maxSteps; step++) {
      const idsTensor = new ortMod.Tensor("int64", BigInt64Array.from([BigInt(tok)]), [1, 1]);
      const feeds = { [idsName]: idsTensor, [encName]: encHidden };
      for (let i = 0; i < pastNames.length; i++) feeds[pastNames[i]] = past[i];
      let branchTensor = null;
      if (hasCacheBranch) {
        branchTensor = new ortMod.Tensor("bool", [step > 0], [1]);
        feeds.use_cache_branch = branchTensor;
      }

      const outs = await loaded.dec.run(feeds);
      idsTensor.dispose();
      if (branchTensor) branchTensor.dispose();
      for (const p of past) p.dispose();

      const firstOut = outs[decOuts[0]];
      const outData = typeof firstOut.getData === "function" ? await firstOut.getData() : firstOut.data;
      let nxt;
      if (firstOut.type === "int64" || firstOut.type === "int32") {
        nxt = Number(outData[0]);
      } else {
        const vocabSize = firstOut.dims[firstOut.dims.length - 1];
        const seqLen = firstOut.dims[1];
        nxt = argmaxRow(outData, (seqLen - 1) * vocabSize, vocabSize);
      }
      firstOut.dispose();

      past = [];
      for (let i = 1; i < decOuts.length; i++) {
        const t = outs[decOuts[i]];
        if (i - 1 < pastNames.length) past.push(t);
        else t.dispose();
      }

      if (step > 0 && nxt === eosId) break;
      generated.push(nxt);
      tok = nxt;
      if (generated.length % 25 === 0) {
        const cut = repetitionCut(generated);
        if (cut !== null) {
          generated.length = cut;
          break;
        }
      }
    }
  } finally {
    try { encHidden.dispose(); } catch { /* ignore */ }
    for (const p of past) {
      try { p.dispose(); } catch { /* ignore */ }
    }
  }

  const raw = loaded.decode(generated, { eosId, skipSpecial: true });
  const { latex, warnings } = postprocessBrowserLatex(raw, { keepStyle });
  return { latex, raw, tokens: generated.length, warnings };
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  const { id, type } = msg;
  const reply = (payload) => self.postMessage({ id, ...payload });
  const emitProgress = (progress) => self.postMessage({ id, type: "progress", progress });

  try {
    if (type === "status") {
      reply({ ok: true, status: await getStatus() });
    } else if (type === "download") {
      const source = msg.source !== undefined ? msg.source : msg.mirror;
      const status = await downloadModel(msg.modelId || activeModelId, source, emitProgress);
      reply({ ok: true, status });
    } else if (type === "import") {
      const status = await importLocalFiles(msg.modelId || activeModelId, msg.files || [], emitProgress);
      reply({ ok: true, status });
    } else if (type === "select") {
      activeModelId = msg.modelId || activeModelId;
      const info = await getModelCacheInfo(activeModelId);
      if (!info.ready) {
        reply({ ok: false, needsDownload: true, status: await getStatus() });
        return;
      }
      const status = await loadModel(activeModelId, emitProgress);
      reply({ ok: true, status });
    } else if (type === "clear") {
      const status = await clearCache(msg.modelId || null);
      reply({ ok: true, status });
    } else if (type === "recognize") {
      if (busy) throw new Error("OCR worker is busy, please wait");
      busy = true;
      try {
        const targetId = msg.modelId || activeModelId;
        if (loaded?.id !== targetId) {
          const info = await getModelCacheInfo(targetId);
          if (!info.ready) throw new Error(`Model ${targetId} not cached yet`);
          await loadModel(targetId, emitProgress);
        }
        const t0 = performance.now();
        const rgba = new Uint8ClampedArray(msg.rgba);
        const res = loaded.id === "pp_formulanet_s"
          ? await runPlusS(rgba, msg.width, msg.height, msg.opts || {})
          : await runPlusL(rgba, msg.width, msg.height, msg.opts || {});
        const elapsed = Math.round((performance.now() - t0) * 10) / 10;
        reply({
          ok: true,
          result: {
            latex: res.latex,
            confidence: null,
            tokens: res.tokens,
            elapsed_ms: elapsed,
            engine: loaded.id,
            provider: activeProvider,
            warnings: res.warnings,
          },
        });
      } finally {
        busy = false;
      }
    } else {
      reply({ ok: false, error: `Unknown worker message: ${type}` });
    }
  } catch (err) {
    reply({ ok: false, error: String(err?.message || err) });
  }
};
