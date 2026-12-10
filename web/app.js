import {
  copyForWordMathML,
  copyForWordOmmlHtml,
  copyPlainText,
  latexToMathML,
  latexToOmml,
  svgToPngBlob,
} from "./word_copy.js";
import { downloadDocx } from "./docx_export.js";

const $ = (id) => document.getElementById(id);

const I18N = {
  zh: {
    subtitle: "开源高精度公式识别 · 一键粘贴至 Word 原生公式",
    guideBtn: "Word 粘贴说明",
    inputTitle: "公式截图 / 上传图片",
    pasteHint: "全局直接粘贴截图",
    dropMain: "拖拽图片到此处、点击选择文件，或直接 Ctrl+V 粘贴截图",
    dropSub: "支持 PNG / JPG / WebP / 透明背景公式 / 深色截图自动反色 · 支持多图批量识别",
    cropTip: "在图片上拖拽可框选公式区域",
    applyCrop: "识别选区",
    resetCrop: "重置选区",
    reRecognize: "重新识别",
    pickOther: "换一张",
    optBeams: "高精度模式 (Beam=3)",
    optStyle: "保留粗体/斜体",
    optAutoWord: "识别后自动复制到 Word",
    samplesLabel: "示例公式（点击体验）：",
    outputTitle: "识别结果与 Word 导出",
    renderEmpty: "上传或粘贴公式图片后，此处将实时渲染预览结果",
    recognizing: "正在识别公式...",
    copyWord: "复制到 Word (推荐)",
    copyOmmlHtml: "Word 富文本 (OMML)",
    exportDocx: "导出 .docx",
    copySvg: "复制 SVG",
    downloadPng: "下载 PNG",
    latexSource: "LaTeX 源码（支持实时编辑修正）",
    historyTitle: "识别历史",
    exportAllDocx: "全部导出 .docx",
    exportMd: "导出 Markdown",
    clearHistory: "清空历史",
    historyEmpty: "暂无历史记录",
    guideTitle: "如何将公式直接粘贴到 Word / WPS / MathType",
    ready: "就绪",
    loading: "加载模型中...",
    offline: "服务未连接",
    copiedWord: "已复制 Word 公式 (MathML)，请在 Word / WPS / MathType 中按 Ctrl+V",
    copiedOmml: "已复制 Word 富文本公式 (OMML)",
    copiedFallback: "当前为非 HTTPS 环境，已自动降级为 MathML 粘贴格式",
    copiedText: "已复制到剪贴板",
    exportedDocx: "已导出 .docx Word 文档",
    needsModel: "需下载模型",
    modelSetupTitle: "首次启动需下载公式识别模型权重（约 1.2 GB，仅需一次）",
    modelSetupDesc: "模型将保存在本地目录并支持断点续传，下载完成后即可 100% 离线使用：",
    dlMirror: "中国大陆加速下载 (hf-mirror)",
    dlOfficial: "Hugging Face 官方下载",
    dlDone: "模型下载并加载完成，已就绪！",
  },
  en: {
    subtitle: "Open-source formula OCR · One-click paste into Word equations",
    guideBtn: "Word Paste Guide",
    inputTitle: "Screenshot / Upload Image",
    pasteHint: "paste screenshot anywhere",
    dropMain: "Drop image(s) here, click to browse, or press Ctrl+V to paste",
    dropSub: "PNG / JPG / WebP / transparent PNG / auto dark-mode invert · batch upload supported",
    cropTip: "Drag on the image to crop a specific formula",
    applyCrop: "Recognise Crop",
    resetCrop: "Reset Crop",
    reRecognize: "Re-run",
    pickOther: "Change Image",
    optBeams: "High Accuracy (Beam=3)",
    optStyle: "Keep Bold/Italic",
    optAutoWord: "Auto-copy for Word",
    samplesLabel: "Sample formulas (click to test):",
    outputTitle: "Result & Word Export",
    renderEmpty: "Upload or paste a formula image to see the live rendered equation",
    recognizing: "Recognising formula...",
    copyWord: "Copy for Word (Recommended)",
    copyOmmlHtml: "Word Rich Text (OMML)",
    exportDocx: "Export .docx",
    copySvg: "Copy SVG",
    downloadPng: "Download PNG",
    latexSource: "LaTeX Source (live editable)",
    historyTitle: "History",
    exportAllDocx: "Export All .docx",
    exportMd: "Export Markdown",
    clearHistory: "Clear History",
    historyEmpty: "No history yet",
    guideTitle: "How to Paste Native Equations into Word / WPS / MathType",
    ready: "Ready",
    loading: "Loading model...",
    offline: "Disconnected",
    copiedWord: "Copied Word MathML — press Ctrl+V in Word, WPS, or MathType",
    copiedOmml: "Copied Word Rich OMML equation",
    copiedFallback: "Non-HTTPS origin: fell back to MathML text copy (Ctrl+V in Word still works)",
    copiedText: "Copied to clipboard",
    exportedDocx: "Exported .docx document",
    needsModel: "Model Required",
    modelSetupTitle: "First-run setup: download the TexTeller model (~1.2 GB, one-time)",
    modelSetupDesc: "Weights are saved locally with resumable download for 100% offline use:",
    dlMirror: "China Mirror (hf-mirror)",
    dlOfficial: "Hugging Face Official",
    dlDone: "Model downloaded and loaded — ready!",
  },
};

const STORAGE_KEY = "easycopytex_history_v1";
const PREFS_KEY = "easycopytex_prefs_v1";

const state = {
  lang: "zh",
  theme: "light",
  currentBlob: null,
  currentLatex: "",
  cropRect: null, // {x, y, w, h} in display pixels
  history: [],
};

function t(key) {
  return (I18N[state.lang] && I18N[state.lang][key]) || I18N.zh[key] || key;
}

function toast(msg, kind = "ok") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $("toasts").appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    if (p.lang === "en" || p.lang === "zh") state.lang = p.lang;
    if (p.theme === "dark" || p.theme === "light") state.theme = p.theme;
    $("optBeams").checked = !!p.beams;
    $("optStyle").checked = !!p.keepStyle;
    $("optAutoWord").checked = !!p.autoWord;
  } catch {
    // ignore
  }
}

function savePrefs() {
  localStorage.setItem(
    PREFS_KEY,
    JSON.stringify({
      lang: state.lang,
      theme: state.theme,
      beams: $("optBeams").checked,
      keepStyle: $("optStyle").checked,
      autoWord: $("optAutoWord").checked,
    })
  );
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  $("themeBtn").textContent = state.theme === "dark" ? "☀️" : "🌙";
}

function applyLang() {
  document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
  $("langBtn").textContent = state.lang === "zh" ? "EN" : "中文";
  $("guideZh").classList.toggle("hidden", state.lang !== "zh");
  $("guideEn").classList.toggle("hidden", state.lang !== "en");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (I18N[state.lang][key]) el.textContent = I18N[state.lang][key];
  });
}

let dlPoller = null;

async function pollModelDownload() {
  try {
    const res = await fetch("/api/model/status");
    const s = await res.json();
    if (s.model_dir) $("modelDirPath").textContent = s.model_dir;

    if (s.ready && s.loaded) {
      $("modelBanner").classList.add("hidden");
      $("dlProgressWrap").classList.add("hidden");
      if (dlPoller) {
        clearInterval(dlPoller);
        dlPoller = null;
        toast(t("dlDone"));
      }
      pollHealth();
      return;
    }

    if (s.downloading) {
      $("dlProgressWrap").classList.remove("hidden");
      $("dlError").classList.add("hidden");
      $("dlMirrorBtn").disabled = true;
      $("dlOfficialBtn").disabled = true;
      $("dlFill").style.width = `${Math.min(100, s.percent || 0)}%`;
      const idx = s.total_files ? `(${s.file_index}/${s.total_files}) ` : "";
      const spd = s.speed_mb_s ? ` · ${s.speed_mb_s} MB/s` : "";
      $("dlLabel").textContent = `${idx}${s.file || ""} ${s.downloaded_mb || 0}/${s.total_mb || 0} MB (${s.percent || 0}%)${spd}`;
      if (!dlPoller) dlPoller = setInterval(pollModelDownload, 800);
    } else if (s.error) {
      $("dlError").textContent = s.error;
      $("dlError").classList.remove("hidden");
      $("dlMirrorBtn").disabled = false;
      $("dlOfficialBtn").disabled = false;
      if (dlPoller) {
        clearInterval(dlPoller);
        dlPoller = null;
      }
    } else if (s.ready && !s.loaded) {
      $("dlLabel").textContent = t("loading");
      $("dlFill").style.width = "100%";
      if (!dlPoller) dlPoller = setInterval(pollModelDownload, 1000);
    }
  } catch {
    // ignore transient poll error
  }
}

async function startModelDownload(mirror) {
  $("dlError").classList.add("hidden");
  $("dlProgressWrap").classList.remove("hidden");
  $("dlLabel").textContent = "...";
  $("dlMirrorBtn").disabled = true;
  $("dlOfficialBtn").disabled = true;
  try {
    const res = await fetch("/api/model/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mirror }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (dlPoller) clearInterval(dlPoller);
    dlPoller = setInterval(pollModelDownload, 800);
    pollModelDownload();
  } catch (e) {
    $("dlError").textContent = String(e.message || e);
    $("dlError").classList.remove("hidden");
    $("dlMirrorBtn").disabled = false;
    $("dlOfficialBtn").disabled = false;
  }
}

async function pollHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    const dot = $("healthDot");
    const txt = $("healthText");
    if (data.status === "ok") {
      dot.className = "dot ok";
      const prov = data.model?.providers?.[0]?.includes("CUDA") ? "GPU" : "CPU";
      const prec = data.model?.encoder?.includes("int8") ? "INT8" : "FP32";
      txt.textContent = data.model ? `${t("ready")} · ${prec} ${prov}` : t("ready");
      $("modelBanner").classList.add("hidden");
    } else if (data.status === "needs_model") {
      dot.className = "dot";
      txt.textContent = t("needsModel");
      if (data.model_dir) $("modelDirPath").textContent = data.model_dir;
      $("modelBanner").classList.remove("hidden");
      pollModelDownload();
    } else {
      dot.className = "dot";
      txt.textContent = t("loading");
      setTimeout(pollHealth, 1500);
    }
  } catch {
    $("healthDot").className = "dot err";
    $("healthText").textContent = t("offline");
  }
}

function setResultControlsEnabled(enabled) {
  $("copyWordBtn").disabled = !enabled;
  $("copyOmmlHtmlBtn").disabled = !enabled;
  $("exportDocxBtn").disabled = !enabled;
  $("copySvgBtn").disabled = !enabled;
  $("downloadPngBtn").disabled = !enabled;
  document.querySelectorAll("[data-copy]").forEach((b) => {
    b.disabled = !enabled;
  });
}

async function waitForMathJax() {
  if (window.MathJax && typeof window.MathJax.tex2svg === "function") return;
  if (window.MathJax?.startup?.promise) {
    await window.MathJax.startup.promise;
    return;
  }
  await new Promise((resolve) => {
    const iv = setInterval(() => {
      if (window.MathJax && typeof window.MathJax.tex2svg === "function") {
        clearInterval(iv);
        resolve();
      }
    }, 50);
  });
}

async function renderFormula(latex) {
  const clean = (latex || "").trim();
  state.currentLatex = clean;
  setResultControlsEnabled(clean.length > 0);
  if (!clean) {
    $("renderPlaceholder").classList.remove("hidden");
    $("renderSvg").classList.add("hidden");
    $("renderError").classList.add("hidden");
    return;
  }
  try {
    await waitForMathJax();
    const node = window.MathJax.tex2svg(clean, { display: true });
    const err = node.querySelector('[data-mjx-error]');
    $("renderPlaceholder").classList.add("hidden");
    $("renderSvg").innerHTML = "";
    $("renderSvg").appendChild(node);
    $("renderSvg").classList.remove("hidden");
    if (err) {
      $("renderError").textContent = err.getAttribute("data-mjx-error") || "LaTeX syntax warning";
      $("renderError").classList.remove("hidden");
    } else {
      $("renderError").classList.add("hidden");
    }
  } catch (e) {
    $("renderError").textContent = String(e.message || e);
    $("renderError").classList.remove("hidden");
  }
}

async function makeThumbDataUrl(blob) {
  return await new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const maxW = 180;
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    img.src = url;
  });
}

function loadHistory() {
  try {
    state.history = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    state.history = [];
  }
  renderHistory();
}

function saveHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history.slice(0, 50)));
  } catch {
    // ignore storage quota errors
  }
}

function addHistoryItem(item) {
  state.history.unshift(item);
  if (state.history.length > 50) state.history.length = 50;
  saveHistory();
  renderHistory();
}

function renderHistory() {
  const list = $("historyList");
  $("historyCount").textContent = String(state.history.length);
  const has = state.history.length > 0;
  $("historyDocxBtn").disabled = !has;
  $("historyMdBtn").disabled = !has;
  $("clearHistoryBtn").disabled = !has;
  if (!has) {
    list.innerHTML = `<div class="history-empty">${t("historyEmpty")}</div>`;
    return;
  }
  list.innerHTML = "";
  state.history.forEach((item, idx) => {
    const card = document.createElement("div");
    card.className = "history-item";
    const ts = new Date(item.ts || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    card.innerHTML = `
      <div class="history-top">
        ${item.thumb ? `<img class="history-thumb" src="${item.thumb}" alt="" />` : ""}
        <div class="history-code"></div>
      </div>
      <div class="history-foot">
        <span class="history-meta">${ts}${item.conf ? ` · ${(item.conf * 100).toFixed(0)}%` : ""}</span>
        <div class="history-btns">
          <button class="btn btn-xs btn-primary" data-act="word">Word</button>
          <button class="btn btn-xs btn-secondary" data-act="latex">TeX</button>
          <button class="btn btn-xs btn-ghost" data-act="load">↗</button>
          <button class="btn btn-xs btn-ghost" data-act="del">✕</button>
        </div>
      </div>`;
    card.querySelector(".history-code").textContent = item.latex;
    card.querySelector('[data-act="word"]').onclick = async () => {
      try {
        await copyForWordMathML(item.latex);
        toast(t("copiedWord"));
      } catch (e) {
        toast(String(e.message || e), "err");
      }
    };
    card.querySelector('[data-act="latex"]').onclick = async () => {
      await copyPlainText(item.latex);
      toast(t("copiedText"));
    };
    card.querySelector('[data-act="load"]').onclick = async () => {
      $("latexInput").value = item.latex;
      await renderFormula(item.latex);
    };
    card.querySelector('[data-act="del"]').onclick = () => {
      state.history.splice(idx, 1);
      saveHistory();
      renderHistory();
    };
    list.appendChild(card);
  });
}

async function recognizeBlob(blob, { autoCopy = true } = {}) {
  const fd = new FormData();
  fd.append("file", blob, "formula.png");
  fd.append("beams", $("optBeams").checked ? "3" : "1");
  fd.append("keep_style", $("optStyle").checked ? "true" : "false");

  const res = await fetch("/api/recognize", { method: "POST", body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

  $("latexInput").value = data.latex;
  $("metricConf").textContent = `${(data.confidence * 100).toFixed(1)}%`;
  $("metricTime").textContent = `${Math.round(data.elapsed_ms)} ms`;
  $("metricTokens").textContent = `${data.tokens} tok`;
  $("metricConf").classList.remove("hidden");
  $("metricTime").classList.remove("hidden");
  $("metricTokens").classList.remove("hidden");

  await renderFormula(data.latex);
  const thumb = await makeThumbDataUrl(blob);
  addHistoryItem({
    latex: data.latex,
    conf: data.confidence,
    thumb,
    ts: Date.now(),
  });

  if (autoCopy && $("optAutoWord").checked) {
    try {
      await copyForWordMathML(data.latex);
      toast(t("copiedWord"));
    } catch (e) {
      toast(String(e.message || e), "err");
    }
  }
  return data;
}

function showPreviewBlob(blob) {
  state.currentBlob = blob;
  clearCrop();
  const url = URL.createObjectURL(blob);
  const img = $("previewImg");
  img.onload = () => URL.revokeObjectURL(url);
  img.src = url;
  $("dropEmpty").classList.add("hidden");
  $("previewStage").classList.remove("hidden");
}

function clearCrop() {
  state.cropRect = null;
  $("cropBox").classList.add("hidden");
  $("applyCropBtn").classList.add("hidden");
  $("resetCropBtn").classList.add("hidden");
}

async function getCroppedBlob() {
  if (!state.cropRect || !state.currentBlob) return state.currentBlob;
  const img = $("previewImg");
  const rect = state.cropRect;
  const sx = img.naturalWidth / img.clientWidth;
  const sy = img.naturalHeight / img.clientHeight;
  const cw = Math.max(8, Math.round(rect.w * sx));
  const ch = Math.max(8, Math.round(rect.h * sy));
  const cx = Math.max(0, Math.round(rect.x * sx));
  const cy = Math.max(0, Math.round(rect.y * sy));

  const bitmap = await createImageBitmap(state.currentBlob);
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  canvas.getContext("2d").drawImage(bitmap, cx, cy, cw, ch, 0, 0, cw, ch);
  bitmap.close();
  return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

async function handleFiles(files) {
  const imgs = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name));
  if (!imgs.length) return;

  if (imgs.length === 1) {
    showPreviewBlob(imgs[0]);
    $("loadingOverlay").classList.remove("hidden");
    try {
      await recognizeBlob(imgs[0]);
    } catch (e) {
      toast(String(e.message || e), "err");
    } finally {
      $("loadingOverlay").classList.add("hidden");
    }
    return;
  }

  // Batch mode
  $("batchProgress").classList.remove("hidden");
  $("loadingOverlay").classList.remove("hidden");
  try {
    for (let i = 0; i < imgs.length; i++) {
      $("batchFill").style.width = `${((i + 1) / imgs.length) * 100}%`;
      $("batchLabel").textContent = `${i + 1} / ${imgs.length}`;
      showPreviewBlob(imgs[i]);
      await recognizeBlob(imgs[i], { autoCopy: false });
    }
    toast(`${imgs.length} / ${imgs.length} OK`);
  } catch (e) {
    toast(String(e.message || e), "err");
  } finally {
    $("loadingOverlay").classList.add("hidden");
    setTimeout(() => $("batchProgress").classList.add("hidden"), 800);
  }
}

function setupCropper() {
  const container = $("cropContainer");
  const box = $("cropBox");
  let start = null;

  container.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const r = container.getBoundingClientRect();
    start = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    container.setPointerCapture(e.pointerId);
    box.classList.remove("hidden");
    box.style.left = `${start.x}px`;
    box.style.top = `${start.y}px`;
    box.style.width = "0px";
    box.style.height = "0px";
  });

  container.addEventListener("pointermove", (e) => {
    if (!start) return;
    const r = container.getBoundingClientRect();
    const curX = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const curY = Math.max(0, Math.min(r.height, e.clientY - r.top));
    const x = Math.min(start.x, curX);
    const y = Math.min(start.y, curY);
    const w = Math.abs(curX - start.x);
    const h = Math.abs(curY - start.y);
    box.style.left = `${x}px`;
    box.style.top = `${y}px`;
    box.style.width = `${w}px`;
    box.style.height = `${h}px`;
    state.cropRect = { x, y, w, h };
  });

  const endDrag = () => {
    if (!start) return;
    start = null;
    if (!state.cropRect || state.cropRect.w < 12 || state.cropRect.h < 12) {
      clearCrop();
    } else {
      $("applyCropBtn").classList.remove("hidden");
      $("resetCropBtn").classList.remove("hidden");
    }
  };
  container.addEventListener("pointerup", endDrag);
  container.addEventListener("pointercancel", endDrag);
}

function wireEvents() {
  const dz = $("dropzone");
  const fi = $("fileInput");

  $("dropEmpty").addEventListener("click", () => fi.click());
  $("pickOtherBtn").addEventListener("click", () => fi.click());
  fi.addEventListener("change", (e) => {
    if (e.target.files?.length) handleFiles(e.target.files);
    fi.value = "";
  });

  dz.addEventListener("dragover", (e) => {
    e.preventDefault();
    dz.classList.add("dragover");
  });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  // Global screenshot paste
  document.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length) {
      e.preventDefault();
      handleFiles(files);
    }
  });

  // Sample buttons
  $("samplesGrid").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-sample]");
    if (!btn) return;
    const url = btn.getAttribute("data-sample");
    const blob = await (await fetch(url)).blob();
    handleFiles([new File([blob], "sample.png", { type: blob.type || "image/png" })]);
  });

  $("applyCropBtn").addEventListener("click", async () => {
    if (!state.currentBlob) return;
    const cropped = await getCroppedBlob();
    $("loadingOverlay").classList.remove("hidden");
    try {
      await recognizeBlob(cropped);
    } catch (e) {
      toast(String(e.message || e), "err");
    } finally {
      $("loadingOverlay").classList.add("hidden");
    }
  });
  $("resetCropBtn").addEventListener("click", clearCrop);
  $("reRecognizeBtn").addEventListener("click", async () => {
    if (!state.currentBlob) return;
    const blob = state.cropRect ? await getCroppedBlob() : state.currentBlob;
    $("loadingOverlay").classList.remove("hidden");
    try {
      await recognizeBlob(blob);
    } catch (e) {
      toast(String(e.message || e), "err");
    } finally {
      $("loadingOverlay").classList.add("hidden");
    }
  });

  // Word Copy buttons
  $("copyWordBtn").addEventListener("click", async () => {
    if (!state.currentLatex) return;
    try {
      await copyForWordMathML(state.currentLatex);
      toast(t("copiedWord"));
    } catch (e) {
      toast(String(e.message || e), "err");
    }
  });

  $("copyOmmlHtmlBtn").addEventListener("click", async () => {
    if (!state.currentLatex) return;
    try {
      const res = await copyForWordOmmlHtml(state.currentLatex);
      toast(res.mode === "omml-html" ? t("copiedOmml") : t("copiedFallback"));
    } catch (e) {
      toast(String(e.message || e), "err");
    }
  });

  $("exportDocxBtn").addEventListener("click", async () => {
    if (!state.currentLatex) return;
    try {
      await waitForMathJax();
      const omml = latexToOmml(state.currentLatex, true);
      downloadDocx([{ latex: state.currentLatex, omml }], "formula.docx");
      toast(t("exportedDocx"));
    } catch (e) {
      toast(String(e.message || e), "err");
    }
  });

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tex = state.currentLatex;
      if (!tex) return;
      const mode = btn.getAttribute("data-copy");
      let payload = tex;
      if (mode === "inline") payload = `$${tex}$`;
      else if (mode === "display") payload = `$$\n${tex}\n$$`;
      else if (mode === "mathml") {
        await waitForMathJax();
        payload = latexToMathML(tex, true);
      }
      await copyPlainText(payload);
      toast(t("copiedText"));
    });
  });

  $("copySvgBtn").addEventListener("click", async () => {
    const svg = $("renderSvg").querySelector("svg");
    if (!svg) return;
    await copyPlainText(new XMLSerializer().serializeToString(svg));
    toast(t("copiedText"));
  });

  $("downloadPngBtn").addEventListener("click", async () => {
    const svg = $("renderSvg").querySelector("svg");
    if (!svg) return;
    const blob = await svgToPngBlob(svg, 3);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "formula.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Live LaTeX edit
  let editTimer = null;
  $("latexInput").addEventListener("input", () => {
    clearTimeout(editTimer);
    editTimer = setTimeout(() => renderFormula($("latexInput").value), 120);
  });

  // Quick snippets
  $("snippetBar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-snip]");
    if (!btn) return;
    const snip = btn.getAttribute("data-snip");
    const ta = $("latexInput");
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + snip + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + snip.length;
    renderFormula(ta.value);
  });

  // History actions
  $("historyDocxBtn").addEventListener("click", async () => {
    if (!state.history.length) return;
    await waitForMathJax();
    const items = state.history.map((h) => {
      try {
        return { latex: h.latex, omml: latexToOmml(h.latex, true) };
      } catch {
        return { latex: h.latex };
      }
    });
    downloadDocx(items, "easycopytex-formulas.docx");
    toast(t("exportedDocx"));
  });

  $("historyMdBtn").addEventListener("click", () => {
    if (!state.history.length) return;
    const md = state.history.map((h) => `$$\n${h.latex}\n$$`).join("\n\n");
    const blob = new Blob([md + "\n"], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "easycopytex-formulas.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $("clearHistoryBtn").addEventListener("click", () => {
    state.history = [];
    saveHistory();
    renderHistory();
  });

  // Model download buttons
  $("dlMirrorBtn").addEventListener("click", () => startModelDownload(true));
  $("dlOfficialBtn").addEventListener("click", () => startModelDownload(false));

  // Preferences, Theme, Lang, Modal, Keyboard shortcut
  ["optBeams", "optStyle", "optAutoWord"].forEach((id) => $(id).addEventListener("change", savePrefs));
  $("themeBtn").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme();
    savePrefs();
  });
  $("langBtn").addEventListener("click", () => {
    state.lang = state.lang === "zh" ? "en" : "zh";
    applyLang();
    renderHistory();
    pollHealth();
    savePrefs();
  });
  $("guideBtn").addEventListener("click", () => $("guideModal").classList.remove("hidden"));
  $("closeGuideBtn").addEventListener("click", () => $("guideModal").classList.add("hidden"));
  $("guideModal").addEventListener("click", (e) => {
    if (e.target === $("guideModal")) $("guideModal").classList.add("hidden");
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c" && state.currentLatex) {
      e.preventDefault();
      $("copyWordBtn").click();
    } else if (e.key === "Escape") {
      $("guideModal").classList.add("hidden");
    }
  });
}

loadPrefs();
applyTheme();
applyLang();
loadHistory();
setupCropper();
wireEvents();
pollHealth();
