import {
  copyForWordMathML,
  copyForWordOmmlHtml,
  copyPlainText,
  latexToMathML,
  latexToOmml,
  svgToPngBlob,
} from "./word_copy.js";
import { downloadDocx } from "./docx_export.js";
import {
  canCaptureDisplayFrame,
  captureDisplayFrame,
  clearBrowserModelCache,
  downloadBrowserModel,
  getBrowserStatus,
  importBrowserModelFiles,
  recognizeInBrowser,
  recognizeVlmInBrowser,
  selectBrowserModel,
} from "./browser_ocr.js";

const $ = (id) => document.getElementById(id);

const I18N = {
  zh: {
    captureBtn: "截图识别",
    watchOff: "截图自动进 Word",
    watchOn: "监听中 · 自动进 Word",
    historySearchPlaceholder: "搜索公式库...",
    tabAll: "全部",
    tabPinned: "收藏",
    exportAllShort: ".docx",
    copyAllShort: "复制",
    clearShort: "清空",
    historyEmpty: "暂无历史记录",
    historyNoMatch: "没有匹配公式",
    viewSplit: "对照",
    viewFocus: "专注",
    optsTitle: "识别偏好",
    optEnhance: "图像增强 (模糊/深色)",
    optBeams: "高精度 Beam=3",
    optStyle: "保留粗斜体",
    optAutoWord: "识别后自动复制 Word",
    vlmBtn: "配置 VLM 大模型",
    modelsModalTitle: "本地识别模型管理 (100% 离线 ONNX)",
    modelsModalNote: "模型仅保存于本地，支持随时切换引擎，按需下载。",
    vlmModalTitle: "视觉大模型 (VLM) 辅助识别设置",
    vlmModalNote: "支持任何 OpenAI 兼容视觉接口（Ollama 本地 Qwen2.5-VL、阿里云百炼、SiliconFlow、OpenRouter）。密钥仅保存在当前浏览器。",
    vlmKeyHint: "(Ollama 本地可留空)",
    saveVlmBtn: "保存并启用 VLM",
    heroTitle: "拖入或粘贴公式截图",
    heroSub: "离线高精度识别，一键直出可编辑 Word 原生公式",
    pickFile: "选择图片",
    pasteHint: "粘贴",
    samplesLabel: "或点选示例立即体验",
    sourceTitle: "原图预览",
    applyCrop: "识别选区",
    resetCrop: "重置",
    reRecognize: "重跑",
    pickOther: "换一张",
    cropTip: "拖拽可框选局部公式区域",
    compareBtn: "对比",
    origImage: "原图",
    renderEmpty: "上传或粘贴公式图片后，此处实时渲染预览",
    recognizing: "正在识别",
    copyWord: "复制到 Word",
    copyWordDone: "已复制到 Word",
    copyOmmlShort: "OMML",
    copyCodeShort: "复制",
    copyCodeDone: "已复制",
    tidyBtn: "排版清理",
    tidyDone: "已清理多余空格与算子格式",
    lintOk: "语法完整",
    syntaxWarn: "语法提示",
    ready: "就绪",
    loading: "加载中",
    offline: "未连接",
    needsModel: "需下模型",
    modelSetupTitle: "需要下载本地识别模型权重（支持断点续传，仅需一次）",
    modelSetupDesc: "模型将保存在本地目录，下载完成后即可 100% 离线使用：",
    dlMirror: "中国大陆加速 (hf-mirror)",
    dlOfficial: "HF 官方下载",
    dlDirect: "站点直连下载 (~234 MB · 免翻墙)",
    dlDirectShort: "站点直连",
    importLocalShort: "导入本地",
    importLocalModel: "导入本地权重",
    clearAllCache: "清除浏览器缓存",
    clearCache: "清缓存",
    cacheCleared: "已清除浏览器模型缓存",
    captureScreen: "屏幕截帧",
    browserModelTitle: "网页版 · 下载轻量公式识别权重（浏览器本地缓存，零上传）",
    browserModelDesc: "纯浏览器 ONNX 推理（WebGPU / WASM），首次下载后离线可用，随时可一键清除缓存。",
    browserModelsNote: "权重仅保存在当前浏览器 Cache API 中，不经过任何服务器，可按需切换或一键清除。",
    dlDone: "模型下载并加载完成，已就绪",
    captureStarted: "请框选公式区域，完成后自动复制到 Word",
    watchStarted: "已开启监听：截图后切到 Word 直接 Ctrl+V",
    watchStopped: "已关闭剪贴板截图监听",
    watchSynced: "已识别新截图并写入 Word 公式",
    vlmSaved: "VLM 配置已保存并切换",
    vlmNotConfigured: "请先配置 VLM Base URL 和 Model ID",
    modelSwitched: "已切换识别模型",
    copiedWord: "已复制 Word 公式，切到 Word 按 Ctrl+V 即可编辑",
    copiedOmml: "已复制 Word 富文本公式 (OMML)",
    copiedFallback: "当前为非 HTTPS 环境，已自动降级为 MathML 复制",
    copiedText: "已复制到剪贴板",
    copiedAllLatex: "已复制全部历史 LaTeX",
    exportedDocx: "已导出 .docx Word 文档",
    clearedUnpinned: "已清空未收藏记录（保留星标收藏）",
    clearedAll: "已清空全部历史记录",
    guideTitle: "如何将公式直接粘贴到 Word / WPS / MathType",
    globalDropHint: "松开以识别公式图片",
    cmdPlaceholder: "搜索命令、切换引擎或历史公式...",
    cmdNav: "选择",
    cmdExec: "执行",
    cmdEmpty: "没有找到匹配的命令或公式",
    cmdGroupActions: "快捷命令",
    cmdGroupEngines: "切换引擎",
    cmdGroupHistory: "公式库（回车载入并复制 Word）",
    langBtnText: "EN",
  },
  en: {
    captureBtn: "Snip Formula",
    watchOff: "Auto-sync to Word",
    watchOn: "Watching → Word",
    historySearchPlaceholder: "Search library...",
    tabAll: "All",
    tabPinned: "Saved",
    exportAllShort: ".docx",
    copyAllShort: "Copy",
    clearShort: "Clear",
    historyEmpty: "No formulas yet",
    historyNoMatch: "No matches",
    viewSplit: "Split",
    viewFocus: "Focus",
    optsTitle: "Preferences",
    optEnhance: "Enhance Image (Blur/Dark)",
    optBeams: "High Acc (Beam=3)",
    optStyle: "Keep Bold / Italic",
    optAutoWord: "Auto-copy for Word",
    vlmBtn: "Configure VLM API",
    modelsModalTitle: "Local ONNX Models (100% Offline)",
    modelsModalNote: "Weights are stored locally; download on demand and switch anytime.",
    vlmModalTitle: "Vision LLM (VLM) API Settings",
    vlmModalNote: "Supports any OpenAI-compatible Vision API (Ollama Qwen2.5-VL, DashScope, SiliconFlow, OpenRouter). Stored only in your browser.",
    vlmKeyHint: "(optional for local Ollama)",
    saveVlmBtn: "Save & Use VLM",
    heroTitle: "Drop or paste a formula",
    heroSub: "Offline high-accuracy OCR with one-click native Word equations",
    pickFile: "Choose Image",
    pasteHint: "paste",
    samplesLabel: "Or click a sample to try instantly",
    sourceTitle: "Source",
    applyCrop: "Run Crop",
    resetCrop: "Reset",
    reRecognize: "Re-run",
    pickOther: "Replace",
    cropTip: "Drag on image to crop a sub-region",
    compareBtn: "Compare",
    origImage: "Source",
    renderEmpty: "Upload or paste a formula image to preview here",
    recognizing: "Recognizing",
    copyWord: "Copy for Word",
    copyWordDone: "Copied!",
    copyOmmlShort: "OMML",
    copyCodeShort: "Copy",
    copyCodeDone: "Copied",
    tidyBtn: "Tidy",
    tidyDone: "Cleaned LaTeX spacing & operators",
    lintOk: "Valid syntax",
    syntaxWarn: "Syntax hint",
    ready: "Ready",
    loading: "Loading",
    offline: "Offline",
    needsModel: "Model Needed",
    modelSetupTitle: "First-run setup: download local ONNX model weights",
    modelSetupDesc: "Weights save locally with resumable download for 100% offline use:",
    dlMirror: "China Mirror (hf-mirror)",
    dlOfficial: "HF Official",
    dlDirect: "Direct Download (~234 MB)",
    dlDirectShort: "Direct",
    importLocalShort: "Import",
    importLocalModel: "Import Local Weights",
    clearAllCache: "Clear Browser Cache",
    clearCache: "Clear",
    cacheCleared: "Cleared browser model cache",
    captureScreen: "Capture Screen",
    browserModelTitle: "Web Edition · Download lightweight OCR weights (cached locally, zero upload)",
    browserModelDesc: "Pure-browser ONNX inference (WebGPU / WASM). Stored locally in Cache API and clearable anytime.",
    browserModelsNote: "Weights stay solely inside your browser Cache API with zero server uploads. Switch or clear anytime.",
    dlDone: "Model downloaded and loaded — ready",
    captureStarted: "Select a formula region — auto-copies for Word",
    watchStarted: "Watcher ON — snip then Ctrl+V straight into Word",
    watchStopped: "Clipboard watcher stopped",
    watchSynced: "Synced new screenshot & copied for Word",
    vlmSaved: "VLM settings saved",
    vlmNotConfigured: "Configure VLM Base URL and Model ID first",
    modelSwitched: "Switched recognition model",
    copiedWord: "Copied Word MathML — press Ctrl+V in Word",
    copiedOmml: "Copied Word Rich OMML equation",
    copiedFallback: "Non-HTTPS origin: fell back to MathML copy",
    copiedText: "Copied to clipboard",
    copiedAllLatex: "Copied all history LaTeX",
    exportedDocx: "Exported .docx document",
    clearedUnpinned: "Cleared unpinned items (kept favorites)",
    clearedAll: "Cleared all history",
    guideTitle: "How to Paste Native Equations into Word / WPS / MathType",
    globalDropHint: "Release to recognize formula image",
    cmdPlaceholder: "Search commands, engines, or history...",
    cmdNav: "Select",
    cmdExec: "Run",
    cmdEmpty: "No matching commands or formulas",
    cmdGroupActions: "Quick Actions",
    cmdGroupEngines: "Switch Engine",
    cmdGroupHistory: "Library (Enter to load & copy Word)",
    langBtnText: "中",
  },
};

const STORAGE_KEY = "easycopytex_history_v1";
const PREFS_KEY = "easycopytex_prefs_v2";

const VLM_PRESETS = {
  ollama: { baseUrl: "http://127.0.0.1:11434/v1", model: "qwen2.5vl:7b" },
  dashscope: { baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-vl-max" },
  siliconflow: { baseUrl: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-VL-72B-Instruct" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", model: "qwen/qwen2.5-vl-72b-instruct" },
};

const TOAST_ICONS = {
  ok: `<svg width="15" height="15"><use href="#ico-check"/></svg>`,
  err: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/></svg>`,
  info: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/></svg>`,
};

const state = {
  lang: "zh",
  theme: "light",
  runtimeMode: "detecting",
  engine: "pp_formulanet",
  hasSavedEngine: false,
  downloadTarget: "pp_formulanet",
  browserStatus: null,
  vlmBaseUrl: "",
  vlmModel: "",
  vlmApiKey: "",
  watchEnabled: false,
  lastWatchTs: null,
  currentBlob: null,
  compareUrl: null,
  compareVisible: false,
  previewZoom: 1.0,
  currentLatex: "",
  activeHistoryTs: null,
  cropRect: null,
  history: [],
  historyFilter: "",
  libTab: "all",
  sidebarCollapsed: false,
  viewMode: "split",
  scanTimerId: null,
  scanStartMs: 0,
  cmdItems: [],
  cmdSelected: 0,
};

function t(key) {
  return (I18N[state.lang] && I18N[state.lang][key]) || I18N.zh[key] || key;
}

function toast(msg, kind = "ok") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.innerHTML = `${TOAST_ICONS[kind] || TOAST_ICONS.info}<span></span>`;
  el.querySelector("span").textContent = msg;
  $("toasts").appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

/* ==================== Universal Spring Sliding Segmented Thumbs ==================== */
function positionSegThumb(containerId, thumbId, activeSelector) {
  const container = $(containerId);
  const thumb = $(thumbId);
  if (!container || !thumb) return;
  const active = container.querySelector(activeSelector) || container.querySelector(".seg-item");
  if (!active || active.offsetWidth === 0) return;
  thumb.style.width = `${active.offsetWidth}px`;
  thumb.style.transform = `translateX(${active.offsetLeft}px)`;
}

function positionAllThumbs() {
  positionSegThumb("engineSegmented", "engineThumb", `.seg-btn[data-engine="${state.engine}"]`);
  positionSegThumb("libTabs", "libThumb", `.lib-tab[data-lib-tab="${state.libTab}"]`);
  positionSegThumb("viewSwitch", "viewThumb", `.vs-btn[data-view="${state.viewMode}"]`);
}

/* ==================== Stage, Sidebar, View Mode & Popover Helpers ==================== */
function setStageActive(active) {
  $("emptyStage").classList.toggle("hidden", active);
  $("activeStage").classList.toggle("hidden", !active);
}

function applySidebarState() {
  $("studioShell").classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
  $("sidebarExpandBtn").classList.toggle("hidden", !state.sidebarCollapsed);
  requestAnimationFrame(positionAllThumbs);
}

function toggleSidebar() {
  state.sidebarCollapsed = !state.sidebarCollapsed;
  applySidebarState();
  savePrefs();
}

function applyViewMode() {
  const isFocus = state.viewMode === "focus";
  $("studioShell").classList.toggle("view-focus", isFocus);
  $("viewModeSplit").classList.toggle("active", !isFocus);
  $("viewModeFocus").classList.toggle("active", isFocus);
  positionSegThumb("viewSwitch", "viewThumb", `.vs-btn[data-view="${state.viewMode}"]`);
  requestAnimationFrame(() => positionSegThumb("viewSwitch", "viewThumb", `.vs-btn[data-view="${state.viewMode}"]`));
}

function setViewMode(mode) {
  state.viewMode = mode === "focus" ? "focus" : "split";
  applyViewMode();
  savePrefs();
}

function updateOptsDot() {
  const active =
    $("optEnhance").checked ||
    ($("engineSelect").value === "texteller" && $("optBeams").checked) ||
    $("optStyle").checked ||
    $("optAutoWord").checked;
  $("optsActiveDot").classList.toggle("hidden", !active);
}

function openModal(id) {
  closeOptsMenu();
  const el = $(id);
  if (!el) return;
  el.classList.add("open");
  el.setAttribute("aria-hidden", "false");
}

function closeModal(id) {
  const el = $(id);
  if (!el) return;
  el.classList.remove("open");
  el.setAttribute("aria-hidden", "true");
}

function closeAllModals() {
  ["cmdModal", "guideModal", "modelsModal", "vlmModal"].forEach(closeModal);
  closeOptsMenu();
}

function isModalOpen(id) {
  return !!$(id)?.classList.contains("open");
}

function toggleOptsMenu() {
  const menu = $("optsMenu");
  const open = !menu.classList.contains("open");
  menu.classList.toggle("open", open);
  menu.setAttribute("aria-hidden", open ? "false" : "true");
  $("optsMenuBtn").setAttribute("aria-expanded", open ? "true" : "false");
}

function closeOptsMenu() {
  const menu = $("optsMenu");
  if (!menu) return;
  menu.classList.remove("open");
  menu.setAttribute("aria-hidden", "true");
  $("optsMenuBtn")?.setAttribute("aria-expanded", "false");
}

/* ==================== Preferences, Theme & Language ==================== */
function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY) || localStorage.getItem("easycopytex_prefs_v1") || "{}";
    const p = JSON.parse(raw);
    if (p.lang === "en" || p.lang === "zh") state.lang = p.lang;
    if (p.theme === "dark" || p.theme === "light") state.theme = p.theme;
    if (["pp_formulanet", "pp_formulanet_s", "pp_formulanet_l", "texteller", "vlm"].includes(p.engine)) {
      state.engine = p.engine;
      state.hasSavedEngine = true;
    }
    if (p.viewMode === "focus" || p.viewMode === "split") state.viewMode = p.viewMode;
    if (typeof p.sidebarCollapsed === "boolean") state.sidebarCollapsed = p.sidebarCollapsed;
    state.vlmBaseUrl = p.vlmBaseUrl || "";
    state.vlmModel = p.vlmModel || "";
    state.vlmApiKey = p.vlmApiKey || "";
    $("optEnhance").checked = !!p.enhance;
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
      engine: state.engine,
      viewMode: state.viewMode,
      sidebarCollapsed: state.sidebarCollapsed,
      vlmBaseUrl: state.vlmBaseUrl,
      vlmModel: state.vlmModel,
      vlmApiKey: state.vlmApiKey,
      enhance: $("optEnhance").checked,
      beams: $("optBeams").checked,
      keepStyle: $("optStyle").checked,
      autoWord: $("optAutoWord").checked,
    })
  );
}

function updateEngineUI() {
  const sel = $("engineSelect");
  if (sel.querySelector(`option[value="${state.engine}"]`)) sel.value = state.engine;
  $("engineSegmented").querySelectorAll(".seg-btn").forEach((b) => {
    const on = b.getAttribute("data-engine") === state.engine;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  $("optBeamsWrap").classList.toggle("hidden", state.runtimeMode === "browser" || state.engine !== "texteller");
  updateOptsDot();
  positionAllThumbs();
  requestAnimationFrame(positionAllThumbs);
}

function configureBrowserModeUI() {
  // Rewrite segmented switcher for lightweight Web Edition models
  const segBtns = $("engineSegmented").querySelectorAll(".seg-btn");
  const webSpecs = [
    { id: "pp_formulanet_s", label: "PP+ S" },
    { id: "pp_formulanet_l", label: "PP+ L" },
    { id: "vlm", label: "VLM" },
  ];
  segBtns.forEach((b, i) => {
    if (webSpecs[i]) {
      b.setAttribute("data-engine", webSpecs[i].id);
      b.textContent = webSpecs[i].label;
    }
  });
  const sel = $("engineSelect");
  sel.innerHTML = `
    <option value="pp_formulanet_s">PP-FormulaNet+ S (Web)</option>
    <option value="pp_formulanet_l">PP-FormulaNet+ L (Web)</option>
    <option value="vlm">VLM</option>`;

  if (!["pp_formulanet_s", "pp_formulanet_l", "vlm"].includes(state.engine)) {
    state.engine = "pp_formulanet_s";
    state.downloadTarget = "pp_formulanet_s";
  }

  $("watchToggleBtn").classList.add("hidden");
  $("importLocalModelBtn").classList.remove("hidden");
  $("browserCacheFooter").classList.remove("hidden");
  $("modelDirPath").classList.add("hidden");

  if (canCaptureDisplayFrame()) {
    $("captureBtn").classList.remove("hidden");
    const capSpan = $("captureBtn").querySelector("[data-i18n='captureBtn']");
    if (capSpan) capSpan.textContent = t("captureScreen");
    const kbd = $("captureBtn").querySelector("kbd");
    if (kbd) kbd.classList.add("hidden");
  } else {
    $("captureBtn").classList.add("hidden");
  }

  const docsLink = $("footerDocsLink");
  if (docsLink) {
    docsLink.setAttribute("href", "https://github.com/xdd77/EasyCopyTex");
    docsLink.setAttribute("title", "GitHub 仓库");
    docsLink.setAttribute("aria-label", "GitHub 仓库");
  }

  $("modelSetupTitle").textContent = t("browserModelTitle");
  const descSpan = $("modelBanner").querySelector("[data-i18n='modelSetupDesc']");
  if (descSpan) descSpan.textContent = t("browserModelDesc");
  $("modelsModalNote").textContent = t("browserModelsNote");
  updateEngineUI();
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  $("themeBtn").setAttribute("title", state.theme === "dark" ? "切换到浅色主题" : "切换到深色主题");
}

function applyLang() {
  document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
  $("langBtn").textContent = t("langBtnText");
  $("guideZh").classList.toggle("hidden", state.lang !== "zh");
  $("guideEn").classList.toggle("hidden", state.lang !== "en");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (I18N[state.lang][key]) el.textContent = I18N[state.lang][key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (I18N[state.lang][key]) el.setAttribute("placeholder", I18N[state.lang][key]);
  });
  if (state.runtimeMode === "browser") {
    const capSpan = $("captureBtn").querySelector("[data-i18n='captureBtn']");
    if (capSpan) capSpan.textContent = t("captureScreen");
    $("modelSetupTitle").textContent = t("browserModelTitle");
    const descSpan = $("modelBanner").querySelector("[data-i18n='modelSetupDesc']");
    if (descSpan) descSpan.textContent = t("browserModelDesc");
    $("modelsModalNote").textContent = t("browserModelsNote");
    updateBrowserBannerButtons();
  }
  requestAnimationFrame(positionAllThumbs);
}

/* ==================== Optical Scan Sweep & Copy Checkmark Morph ==================== */
function setScanning(active) {
  $("cropContainer").classList.toggle("is-scanning", active);
  $("loadingOverlay").classList.toggle("hidden", !active);
  if (state.scanTimerId) {
    clearInterval(state.scanTimerId);
    state.scanTimerId = null;
  }
  if (active) {
    state.scanStartMs = performance.now();
    $("scanTimer").textContent = "0.0s";
    state.scanTimerId = setInterval(() => {
      const s = ((performance.now() - state.scanStartMs) / 1000).toFixed(1);
      $("scanTimer").textContent = `${s}s`;
    }, 100);
  }
}

const _copyTimers = new WeakMap();
function flashCopied(btn, duration = 1500, labelEl = null, doneText = "", resetKey = "") {
  if (!btn) return;
  const prev = _copyTimers.get(btn);
  if (prev) clearTimeout(prev);
  btn.classList.add("copied");
  if (labelEl && doneText) labelEl.textContent = doneText;
  _copyTimers.set(
    btn,
    setTimeout(() => {
      btn.classList.remove("copied");
      if (labelEl && resetKey) labelEl.textContent = t(resetKey);
      _copyTimers.delete(btn);
    }, duration)
  );
}

/* ==================== Client-Side LaTeX Linter & Tidier ==================== */
function lintLatex(tex) {
  const s = (tex || "").trim();
  if (!s) return [];
  const warns = [];
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) { i++; continue; }
    if (s[i] === "{") depth++;
    else if (s[i] === "}") depth--;
    if (depth < 0) { warns.push(state.lang === "zh" ? "多余右花括号 }" : "Extra }"); break; }
  }
  if (depth > 0) warns.push(state.lang === "zh" ? `缺少 ${depth} 个 }` : `Missing ${depth} }`);

  const lefts = (s.match(/\\left(?![a-zA-Z])/g) || []).length;
  const rights = (s.match(/\\right(?![a-zA-Z])/g) || []).length;
  if (lefts !== rights) warns.push(state.lang === "zh" ? "\\left/\\right 不匹配" : "Unmatched \\left/\\right");

  const stack = [];
  const envRe = /\\(begin|end)\s*\{([^}]+)\}/g;
  let m;
  while ((m = envRe.exec(s)) !== null) {
    if (m[1] === "begin") stack.push(m[2].trim());
    else {
      const top = stack.pop();
      if (top !== m[2].trim()) {
        warns.push(state.lang === "zh" ? `环境不匹配: ${m[2].trim()}` : `Env mismatch: ${m[2].trim()}`);
        break;
      }
    }
  }
  if (stack.length) warns.push(state.lang === "zh" ? `未闭合 ${stack[stack.length - 1]}` : `Unclosed ${stack[stack.length - 1]}`);
  return warns;
}

function updateLintPill(tex) {
  const pill = $("editorLint");
  const s = (tex || "").trim();
  if (!s) { pill.classList.add("hidden"); return; }
  const warns = lintLatex(s);
  pill.classList.remove("hidden", "ok", "warn");
  if (warns.length) {
    pill.classList.add("warn");
    pill.textContent = warns[0];
    pill.title = warns.join(" · ");
  } else {
    pill.classList.add("ok");
    pill.textContent = t("lintOk");
    pill.title = "";
  }
}

function tidyClientLatex(tex) {
  if (!tex) return "";
  const saved = [];
  let s = tex.replace(/\\text\s*\{([^}]*)\}/g, (_, inner) => {
    saved.push(`\\text{${inner}}`);
    return `__ECT_TXT_${saved.length - 1}__`;
  });
  s = s
    .replace(/\s*_\s*\{\s*/g, "_{")
    .replace(/\s*\^\s*\{\s*/g, "^{")
    .replace(/\{\s*=\s*\}/g, " = ")
    .replace(/\{\s*\\frac\s*\{/g, "{\\frac{")
    .replace(/\\frac\s*\{/g, "\\frac{")
    .replace(/\\sqrt\s*\{/g, "\\sqrt{")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s+\}/g, "}")
    .replace(/\{\s+/g, "{")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return s.replace(/__ECT_TXT_(\d+)__/g, (_, i) => saved[Number(i)]);
}

/* ==================== Preview Zoom & Compare ==================== */
function applyPreviewZoom() {
  const z = Math.max(0.75, Math.min(1.8, state.previewZoom));
  state.previewZoom = Math.round(z * 100) / 100;
  const base = state.viewMode === "focus" ? 1.85 : 1.48;
  $("renderSvg").style.fontSize = `${(base * state.previewZoom).toFixed(3)}em`;
  $("zoomLabel").textContent = `${Math.round(state.previewZoom * 100)}%`;
}

function updateCompareImage(blob) {
  if (state.compareUrl) { URL.revokeObjectURL(state.compareUrl); state.compareUrl = null; }
  if (blob) { state.compareUrl = URL.createObjectURL(blob); $("compareImg").src = state.compareUrl; }
  else { $("compareImg").removeAttribute("src"); }
  applyCompareVisibility();
}

function applyCompareVisibility() {
  const show = state.compareVisible && !!state.compareUrl && !!state.currentLatex;
  $("compareStrip").classList.toggle("hidden", !show);
  $("compareToggleBtn").classList.toggle("active", state.compareVisible);
}

/* ==================== Model Download & Health ==================== */
let dlPoller = null;

async function pollModelDownload() {
  if (state.runtimeMode === "browser") { await pollHealth(); return; }
  try {
    const res = await fetch("./api/model/status");
    const s = await res.json();
    if (s.model_dir) $("modelDirPath").textContent = s.model_dir;

    if (s.ready && s.loaded && !s.downloading) {
      $("modelBanner").classList.add("hidden");
      $("dlProgressWrap").classList.add("hidden");
      $("dlMirrorBtn").disabled = false;
      $("dlOfficialBtn").disabled = false;
      if (dlPoller) { clearInterval(dlPoller); dlPoller = null; toast(t("dlDone")); }
      pollHealth();
      if (isModalOpen("modelsModal")) loadModelsModal();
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
      const mPrefix = s.model ? `[${s.model}] ` : "";
      $("dlLabel").textContent = `${mPrefix}${idx}${s.file || ""} ${s.downloaded_mb || 0}/${s.total_mb || 0} MB (${s.percent || 0}%)${spd}`;
      if (!dlPoller) dlPoller = setInterval(pollModelDownload, 800);
    } else if (s.error) {
      $("dlError").textContent = s.error;
      $("dlError").classList.remove("hidden");
      $("dlMirrorBtn").disabled = false;
      $("dlOfficialBtn").disabled = false;
      if (dlPoller) { clearInterval(dlPoller); dlPoller = null; }
    } else if (s.ready && !s.loaded) {
      $("dlLabel").textContent = t("loading");
      $("dlFill").style.width = "100%";
      if (!dlPoller) dlPoller = setInterval(pollModelDownload, 1000);
    }
  } catch { /* ignore */ }
}

function showBrowserProgress(p) {
  if (!p) return;
  $("dlProgressWrap").classList.remove("hidden");
  $("dlError").classList.add("hidden");
  $("dlFill").style.width = `${Math.min(100, p.percent || 0)}%`;
  if (p.stage === "loading") {
    $("dlLabel").textContent = `${t("loading")} ${p.file || ""} (${p.percent || 0}%)`;
    return;
  }
  if (p.stage === "ready") {
    $("dlLabel").textContent = t("ready");
    return;
  }
  const idx = p.total_files ? `(${p.file_index}/${p.total_files}) ` : "";
  const spd = p.speed_mb_s ? ` · ${p.speed_mb_s} MB/s` : "";
  const sz = p.total_mb ? `${p.downloaded_mb || 0}/${p.total_mb} MB ` : "";
  $("dlLabel").textContent = `${idx}${p.file || ""} ${sz}(${p.percent || 0}%)${spd}`;
}

function updateBrowserBannerButtons() {
  if (state.runtimeMode !== "browser") return;
  const target = state.engine === "pp_formulanet_l" ? "pp_formulanet_l" : "pp_formulanet_s";
  const btn = $("dlMirrorBtn");
  if (target === "pp_formulanet_s") {
    btn.classList.remove("hidden");
    btn.textContent = t("dlDirect");
  } else {
    btn.classList.add("hidden");
  }
}

function syncBrowserHealthUI(status) {
  state.browserStatus = status;
  const dot = $("healthDot");
  const txt = $("healthText");
  const active = (status?.models || []).find((m) => m.id === (state.engine === "vlm" ? status.active_model : state.engine))
    || (status?.models || []).find((m) => m.id === status.active_model);
  updateBrowserBannerButtons();
  if (state.engine === "vlm" && state.vlmBaseUrl && state.vlmModel) {
    dot.className = "dot ok";
    txt.textContent = `${t("ready")} · VLM`;
    $("modelBanner").classList.add("hidden");
    return;
  }
  if (active?.ready) {
    dot.className = "dot ok";
    const prov = status?.provider?.replace("?", "") || "WASM";
    const shortTag = active.id === "pp_formulanet_s" ? "PP+ S" : "PP+ L";
    txt.textContent = `${t("ready")} · ${shortTag} ${prov}`;
    $("healthPill").title = `${active.name} · ${prov} · ${active.cached_mb || active.size_mb} MB`;
    $("modelBanner").classList.add("hidden");
  } else {
    dot.className = "dot";
    txt.textContent = t("needsModel");
    if (state.engine !== "vlm") {
      state.downloadTarget = state.engine === "pp_formulanet_l" ? "pp_formulanet_l" : "pp_formulanet_s";
      $("modelBanner").classList.remove("hidden");
    }
  }
}

async function startModelDownload(sourceOrMirror, modelId = null) {
  if (state.runtimeMode === "browser") {
    const targetModel = modelId || (state.engine === "pp_formulanet_l" ? "pp_formulanet_l" : "pp_formulanet_s");
    state.downloadTarget = targetModel;
    const source = typeof sourceOrMirror === "string"
      ? sourceOrMirror
      : (sourceOrMirror && targetModel === "pp_formulanet_s" ? "site" : "hf");
    $("modelBanner").classList.remove("hidden");
    $("dlError").classList.add("hidden");
    $("dlProgressWrap").classList.remove("hidden");
    $("dlLabel").textContent = `[${targetModel}] ...`;
    $("dlMirrorBtn").disabled = true;
    $("dlOfficialBtn").disabled = true;
    $("importLocalModelBtn").disabled = true;
    try {
      const status = await downloadBrowserModel(targetModel, source, showBrowserProgress);
      state.engine = targetModel;
      updateEngineUI();
      savePrefs();
      syncBrowserHealthUI(status);
      $("dlProgressWrap").classList.add("hidden");
      toast(t("dlDone"));
      if (isModalOpen("modelsModal")) await loadModelsModal();
    } catch (e) {
      $("dlError").textContent = String(e.message || e);
      $("dlError").classList.remove("hidden");
    } finally {
      $("dlMirrorBtn").disabled = false;
      $("dlOfficialBtn").disabled = false;
      $("importLocalModelBtn").disabled = false;
    }
    return;
  }

  const mirror = sourceOrMirror === true || sourceOrMirror === "mirror" || sourceOrMirror === "site";
  const targetModel = modelId || state.downloadTarget || (state.engine === "texteller" ? "texteller" : "pp_formulanet");
  state.downloadTarget = targetModel;
  $("modelBanner").classList.remove("hidden");
  $("dlError").classList.add("hidden");
  $("dlProgressWrap").classList.remove("hidden");
  $("dlLabel").textContent = `[${targetModel}] ...`;
  $("dlMirrorBtn").disabled = true;
  $("dlOfficialBtn").disabled = true;
  try {
    const res = await fetch("./api/model/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mirror, model: targetModel }),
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

async function handleLocalModelImport(fileList) {
  if (!fileList?.length) return;
  const targetModel = state.downloadTarget || (state.engine === "pp_formulanet_l" ? "pp_formulanet_l" : "pp_formulanet_s");
  $("modelBanner").classList.remove("hidden");
  $("dlError").classList.add("hidden");
  $("dlProgressWrap").classList.remove("hidden");
  $("dlMirrorBtn").disabled = true;
  $("dlOfficialBtn").disabled = true;
  $("importLocalModelBtn").disabled = true;
  try {
    const status = await importBrowserModelFiles(targetModel, fileList, showBrowserProgress);
    state.engine = targetModel;
    updateEngineUI();
    savePrefs();
    syncBrowserHealthUI(status);
    $("dlProgressWrap").classList.add("hidden");
    toast(t("dlDone"));
    if (isModalOpen("modelsModal")) await loadModelsModal();
  } catch (e) {
    $("dlError").textContent = String(e.message || e);
    $("dlError").classList.remove("hidden");
  } finally {
    $("dlMirrorBtn").disabled = false;
    $("dlOfficialBtn").disabled = false;
    $("importLocalModelBtn").disabled = false;
  }
}

async function selectLocalModel(modelId) {
  if (state.runtimeMode === "browser") {
    try {
      const status = await selectBrowserModel(modelId, showBrowserProgress);
      syncBrowserHealthUI(status);
      toast(`${t("modelSwitched")}: ${modelId === "pp_formulanet_s" ? "PP-FormulaNet+ S" : "PP-FormulaNet+ L"}`);
      return true;
    } catch (e) {
      if (e.needsDownload) {
        state.downloadTarget = modelId;
        $("modelBanner").classList.remove("hidden");
        if (e.status) syncBrowserHealthUI(e.status);
        return false;
      }
      toast(String(e.message || e), "err");
      return false;
    }
  }
  try {
    const res = await fetch("./api/model/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: modelId }),
    });
    if (res.status === 503) {
      state.downloadTarget = modelId;
      $("modelBanner").classList.remove("hidden");
      pollModelDownload();
      return false;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    toast(`${t("modelSwitched")}: ${modelId === "pp_formulanet" ? "PP-FormulaNet+ L" : "TexTeller"}`);
    pollHealth();
    return true;
  } catch (e) { toast(String(e.message || e), "err"); return false; }
}

async function switchEngine(next) {
  const valid = state.runtimeMode === "browser"
    ? ["pp_formulanet_s", "pp_formulanet_l", "vlm"]
    : ["pp_formulanet", "texteller", "vlm"];
  if (!valid.includes(next)) return;
  state.engine = next;
  state.hasSavedEngine = true;
  updateEngineUI();
  savePrefs();
  if (next === "vlm") {
    if (!state.vlmBaseUrl || !state.vlmModel) openVlmModal();
    else if (state.runtimeMode === "browser" && state.browserStatus) syncBrowserHealthUI(state.browserStatus);
    return;
  }
  await selectLocalModel(next);
}

async function loadModelsModal() {
  if (state.runtimeMode === "browser") {
    try {
      const data = await getBrowserStatus();
      syncBrowserHealthUI(data);
      const wrap = $("modelsList");
      wrap.innerHTML = "";
      let totalCached = 0;
      (data.models || []).forEach((m) => {
        totalCached += Number(m.cached_mb || 0);
        const card = document.createElement("div");
        card.className = `model-card${m.active && state.engine !== "vlm" ? " active" : ""}`;
        const badge = m.ready
          ? (m.active && state.engine !== "vlm"
              ? (state.lang === "zh" ? `使用中 · ${m.cached_mb} MB` : `Active · ${m.cached_mb} MB`)
              : (state.lang === "zh" ? `已缓存 · ${m.cached_mb} MB` : `Cached · ${m.cached_mb} MB`))
          : `${state.lang === "zh" ? "未下载" : "Not cached"} (~${m.size_mb} MB)`;
        card.innerHTML = `<div><div class="model-card-title"></div><div class="model-card-desc"></div></div><div class="model-card-actions"></div>`;
        card.querySelector(".model-card-title").textContent = `${m.name} (${m.license})`;
        const desc = card.querySelector(".model-card-desc");
        desc.textContent = `${state.lang === "zh" ? m.description_zh : m.description_en} · `;
        const st = document.createElement("strong");
        st.textContent = badge;
        desc.appendChild(st);
        const actions = card.querySelector(".model-card-actions");
        if (m.ready) {
          if (!m.active || state.engine === "vlm") {
            const useBtn = document.createElement("button");
            useBtn.type = "button"; useBtn.className = "btn btn-xs btn-primary";
            useBtn.textContent = state.lang === "zh" ? "切换使用" : "Use";
            useBtn.onclick = async () => { if (await switchEngine(m.id)) closeModal("modelsModal"); };
            actions.appendChild(useBtn);
          }
          const clrBtn = document.createElement("button");
          clrBtn.type = "button"; clrBtn.className = "btn btn-xs btn-danger-soft";
          clrBtn.textContent = t("clearCache");
          clrBtn.onclick = async () => {
            syncBrowserHealthUI(await clearBrowserModelCache(m.id));
            toast(t("cacheCleared"), "info");
            await loadModelsModal();
          };
          actions.appendChild(clrBtn);
        } else {
          if (m.id === "pp_formulanet_s") {
            const dBtn = document.createElement("button");
            dBtn.type = "button"; dBtn.className = "btn btn-xs btn-primary";
            dBtn.textContent = t("dlDirectShort");
            dBtn.onclick = () => { closeModal("modelsModal"); startModelDownload("site", m.id); };
            const oBtn = document.createElement("button");
            oBtn.type = "button"; oBtn.className = "btn btn-xs btn-secondary";
            oBtn.textContent = state.lang === "zh" ? "HF 官方" : "HF";
            oBtn.onclick = () => { closeModal("modelsModal"); startModelDownload("hf", m.id); };
            actions.append(dBtn, oBtn);
          } else {
            const oBtn = document.createElement("button");
            oBtn.type = "button"; oBtn.className = "btn btn-xs btn-secondary";
            oBtn.textContent = state.lang === "zh" ? "HF 官方" : "HF";
            oBtn.onclick = () => { closeModal("modelsModal"); startModelDownload("hf", m.id); };
            const iBtn = document.createElement("button");
            iBtn.type = "button"; iBtn.className = "btn btn-xs btn-primary";
            iBtn.textContent = t("importLocalShort");
            iBtn.onclick = () => {
              state.downloadTarget = m.id;
              closeModal("modelsModal");
              $("localModelInput").click();
            };
            actions.append(oBtn, iBtn);
          }
        }
        wrap.appendChild(card);
      });
      $("browserCacheSummary").textContent = state.lang === "zh"
        ? `浏览器本地缓存: ${totalCached.toFixed(1)} MB`
        : `Browser cache: ${totalCached.toFixed(1)} MB`;
      $("clearAllCacheBtn").disabled = totalCached <= 0;
    } catch (e) { toast(String(e.message || e), "err"); }
    return;
  }

  try {
    const res = await fetch("./api/models");
    const data = await res.json();
    const wrap = $("modelsList");
    wrap.innerHTML = "";
    (data.models || []).forEach((m) => {
      const card = document.createElement("div");
      card.className = `model-card${m.active ? " active" : ""}`;
      const badge = m.ready
        ? (m.active ? (state.lang === "zh" ? "使用中" : "Active") : (state.lang === "zh" ? "已就绪" : "Ready"))
        : `${state.lang === "zh" ? "未下载" : "Missing"} (~${m.size_mb} MB)`;
      card.innerHTML = `<div><div class="model-card-title"></div><div class="model-card-desc"></div></div><div class="model-card-actions"></div>`;
      card.querySelector(".model-card-title").textContent = `${m.name} (${m.license})`;
      const desc = card.querySelector(".model-card-desc");
      desc.textContent = `${m.description} · `;
      const st = document.createElement("strong");
      st.textContent = badge;
      desc.appendChild(st);
      const actions = card.querySelector(".model-card-actions");
      if (m.ready) {
        if (!m.active) {
          const useBtn = document.createElement("button");
          useBtn.type = "button";
          useBtn.className = "btn btn-xs btn-primary";
          useBtn.textContent = state.lang === "zh" ? "切换使用" : "Use";
          useBtn.onclick = async () => { if (await switchEngine(m.id)) closeModal("modelsModal"); };
          actions.appendChild(useBtn);
        }
      } else {
        const mBtn = document.createElement("button");
        mBtn.type = "button"; mBtn.className = "btn btn-xs btn-primary";
        mBtn.textContent = state.lang === "zh" ? "镜像下载" : "Mirror";
        mBtn.onclick = () => { closeModal("modelsModal"); startModelDownload(true, m.id); };
        const oBtn = document.createElement("button");
        oBtn.type = "button"; oBtn.className = "btn btn-xs btn-secondary";
        oBtn.textContent = state.lang === "zh" ? "HF 官方" : "HF";
        oBtn.onclick = () => { closeModal("modelsModal"); startModelDownload(false, m.id); };
        actions.append(mBtn, oBtn);
      }
      wrap.appendChild(card);
    });
  } catch (e) { toast(String(e.message || e), "err"); }
}

async function pollHealth() {
  if (state.runtimeMode === "browser") {
    try {
      const status = await getBrowserStatus();
      syncBrowserHealthUI(status);
    } catch {
      $("healthDot").className = "dot";
      $("healthText").textContent = t("needsModel");
    }
    return;
  }
  try {
    const res = await fetch("./api/health");
    const data = await res.json();
    const dot = $("healthDot");
    const txt = $("healthText");
    if (data.status === "ok") {
      dot.className = "dot ok";
      if (!state.hasSavedEngine && ["pp_formulanet", "texteller"].includes(data.active_model)) {
        state.engine = data.active_model;
        updateEngineUI();
      }
      const prov = data.model?.providers?.[0]?.includes("CUDA") ? "GPU" : "CPU";
      const prec = data.model?.encoder?.includes("int8") ? "INT8" : "FP32";
      const label = data.active_model === "pp_formulanet" ? "PP+" : "TT";
      txt.textContent = data.model ? `${t("ready")} · ${prec} ${prov}` : t("ready");
      $("healthPill").title = `${label} · ${prec} · ${prov}`;
      if (state.engine === "vlm" || data.model_ready) $("modelBanner").classList.add("hidden");
    } else if (data.status === "needs_model") {
      dot.className = "dot";
      txt.textContent = t("needsModel");
      if (data.model_dir) $("modelDirPath").textContent = data.model_dir;
      if (state.engine !== "vlm") {
        state.downloadTarget = data.active_model || "pp_formulanet";
        $("modelBanner").classList.remove("hidden");
        pollModelDownload();
      }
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

/* ==================== MathJax Rendering ==================== */
function setResultControlsEnabled(enabled) {
  $("copyWordBtn").disabled = !enabled;
  $("copyOmmlHtmlBtn").disabled = !enabled;
  $("exportDocxBtn").disabled = !enabled;
  $("copySvgBtn").disabled = !enabled;
  $("downloadPngBtn").disabled = !enabled;
  $("previewControls").classList.toggle("hidden", !enabled);
  document.querySelectorAll("[data-copy]").forEach((b) => { b.disabled = !enabled; });
}

async function waitForMathJax() {
  if (window.MathJax && typeof window.MathJax.tex2svg === "function") return;
  if (window.MathJax?.startup?.promise) { await window.MathJax.startup.promise; return; }
  await new Promise((resolve) => {
    const iv = setInterval(() => {
      if (window.MathJax && typeof window.MathJax.tex2svg === "function") { clearInterval(iv); resolve(); }
    }, 50);
  });
}

async function renderFormula(latex, { animate = true } = {}) {
  const clean = (latex || "").trim();
  state.currentLatex = clean;
  setResultControlsEnabled(clean.length > 0);
  updateLintPill(clean);
  if (!clean) {
    $("renderPlaceholder").classList.remove("hidden");
    $("renderSvg").classList.add("hidden");
    $("renderError").classList.add("hidden");
    $("compareStrip").classList.add("hidden");
    return;
  }
  try {
    await waitForMathJax();
    const node = window.MathJax.tex2svg(clean, { display: true });
    const err = node.querySelector("[data-mjx-error]");
    const svgWrap = $("renderSvg");
    $("renderPlaceholder").classList.add("hidden");
    svgWrap.innerHTML = "";
    svgWrap.appendChild(node);
    svgWrap.classList.remove("hidden");
    applyPreviewZoom();
    applyCompareVisibility();
    if (animate) { svgWrap.classList.remove("reveal"); void svgWrap.offsetWidth; svgWrap.classList.add("reveal"); }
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

/* ==================== Sidebar Formula Library ==================== */
async function makeThumbDataUrl(blob) {
  return await new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const maxW = 160;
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
    img.onerror = () => { URL.revokeObjectURL(url); resolve(""); };
    img.src = url;
  });
}

function loadHistory() {
  try { state.history = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
  catch { state.history = []; }
  renderHistory();
}

function saveHistory() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.history.slice(0, 80))); }
  catch { /* ignore */ }
}

function addHistoryItem(item) {
  const rec = { ...item, pinned: !!item.pinned };
  state.history.unshift(rec);
  state.activeHistoryTs = rec.ts;
  if (state.history.length > 80) state.history.length = 80;
  saveHistory();
  renderHistory();
}

function engShortTag(eng) {
  if (eng === "pp_formulanet_s") return "PP+ S";
  if (eng === "pp_formulanet" || eng === "pp_formulanet_l") return "PP+ L";
  if (eng === "texteller") return "TT";
  if (eng === "vlm" || String(eng || "").startsWith("vlm:")) return "VLM";
  return "";
}

function renderHistory() {
  const list = $("historyList");
  const total = state.history.length;
  const pinnedTotal = state.history.filter((h) => h.pinned).length;
  $("historyCount").textContent = String(total);
  $("pinnedCount").textContent = String(pinnedTotal);
  positionSegThumb("libTabs", "libThumb", `.lib-tab[data-lib-tab="${state.libTab}"]`);
  requestAnimationFrame(() => positionSegThumb("libTabs", "libThumb", `.lib-tab[data-lib-tab="${state.libTab}"]`));

  const has = total > 0;
  $("historyCopyAllBtn").disabled = !has;
  $("historyDocxBtn").disabled = !has;
  $("historyMdBtn").disabled = !has;
  $("clearHistoryBtn").disabled = !has;

  if (!has) { list.innerHTML = `<div class="history-empty">${t("historyEmpty")}</div>`; return; }

  const q = state.historyFilter.trim().toLowerCase();
  const entries = state.history
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => {
      if (state.libTab === "pinned" && !item.pinned) return false;
      if (q && !(item.latex || "").toLowerCase().includes(q) && !(item.engine || "").toLowerCase().includes(q)) return false;
      return true;
    });
  entries.sort((a, b) => Number(!!b.item.pinned) - Number(!!a.item.pinned));

  if (!entries.length) { list.innerHTML = `<div class="history-empty">${t("historyNoMatch")}</div>`; return; }

  list.innerHTML = "";
  entries.forEach(({ item, idx }) => {
    const card = document.createElement("div");
    const isActive = item.ts && item.ts === state.activeHistoryTs;
    card.className = `history-item${item.pinned ? " pinned" : ""}${isActive ? " active" : ""}`;
    const ts = new Date(item.ts || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const eTag = engShortTag(item.engine);
    card.innerHTML = `
      <div class="history-top">
        ${item.thumb ? `<img class="history-thumb" src="${item.thumb}" alt="" />` : ""}
        <div class="history-code"></div>
      </div>
      <div class="history-foot">
        <span class="history-meta">${eTag ? `<span class="history-eng">${eTag}</span>` : ""}<span>${ts}</span></span>
        <div class="history-btns">
          <button type="button" class="lib-act pin-btn${item.pinned ? " active" : ""}" data-act="pin" title="${state.lang === "zh" ? "收藏置顶" : "Pin"}">
            <svg width="12" height="12"><use href="#ico-star"/></svg>
          </button>
          <button type="button" class="lib-act lib-act-word" data-act="word">Word</button>
          <button type="button" class="lib-act" data-act="tex">TeX</button>
          <button type="button" class="lib-act lib-act-del" data-act="del" title="${state.lang === "zh" ? "删除" : "Delete"}">
            <svg width="11" height="11"><use href="#ico-close"/></svg>
          </button>
        </div>
      </div>`;
    card.querySelector(".history-code").textContent = item.latex;
    card.addEventListener("click", async (e) => {
      if (e.target.closest("[data-act]")) return;
      state.activeHistoryTs = item.ts;
      setStageActive(true);
      $("latexInput").value = item.latex;
      if (item.thumb) { $("previewImg").src = item.thumb; $("compareImg").src = item.thumb; }
      await renderFormula(item.latex, { animate: true });
      renderHistory();
    });
    card.querySelector('[data-act="pin"]').onclick = (e) => {
      e.stopPropagation();
      state.history[idx].pinned = !state.history[idx].pinned;
      saveHistory();
      renderHistory();
    };
    const wBtn = card.querySelector('[data-act="word"]');
    wBtn.onclick = async (e) => {
      e.stopPropagation();
      try {
        await copyForWordMathML(item.latex);
        wBtn.classList.add("copied");
        wBtn.textContent = "✓";
        setTimeout(() => { wBtn.classList.remove("copied"); wBtn.textContent = "Word"; }, 1100);
        toast(t("copiedWord"));
      } catch (err) { toast(String(err.message || err), "err"); }
    };
    const tBtn = card.querySelector('[data-act="tex"]');
    tBtn.onclick = async (e) => {
      e.stopPropagation();
      await copyPlainText(item.latex);
      tBtn.classList.add("copied");
      tBtn.textContent = "✓";
      setTimeout(() => { tBtn.classList.remove("copied"); tBtn.textContent = "TeX"; }, 1100);
      toast(t("copiedText"));
    };
    card.querySelector('[data-act="del"]').onclick = (e) => {
      e.stopPropagation();
      const removed = state.history.splice(idx, 1)[0];
      if (removed?.ts === state.activeHistoryTs) state.activeHistoryTs = null;
      saveHistory();
      renderHistory();
    };
    list.appendChild(card);
  });
}

/* ==================== Recognition & Metrics ==================== */
function applyMetrics(data) {
  const engNames = {
    pp_formulanet: "PP-FormulaNet+ L",
    pp_formulanet_s: "PP-FormulaNet+ S",
    pp_formulanet_l: "PP-FormulaNet+ L",
    texteller: "TexTeller",
    vlm: "VLM",
  };
  $("metricEngine").textContent = engNames[data.engine] || data.engine || "";
  $("metricEngine").classList.toggle("hidden", !data.engine);
  $("metricTime").textContent = typeof data.elapsed_ms === "number" ? `${Math.round(data.elapsed_ms)} ms` : "";
  $("metricTime").classList.toggle("hidden", typeof data.elapsed_ms !== "number");
  $("metricTokens").textContent = typeof data.tokens === "number" ? `${data.tokens} tok` : "";
  $("metricTokens").classList.toggle("hidden", typeof data.tokens !== "number");
  $("metricConf").textContent = typeof data.confidence === "number" ? `${(data.confidence * 100).toFixed(1)}%` : "";
  $("metricConf").classList.toggle("hidden", typeof data.confidence !== "number");
  const warns = Array.isArray(data.warnings) ? data.warnings : [];
  $("metricWarn").textContent = warns.length ? t("syntaxWarn") : "";
  $("metricWarn").title = warns.join("; ");
  $("metricWarn").classList.toggle("hidden", !warns.length);
}

async function recognizeBlob(blob, { autoCopy = true } = {}) {
  if (state.engine === "vlm" && (!state.vlmBaseUrl || !state.vlmModel)) {
    toast(t("vlmNotConfigured"), "err");
    openVlmModal();
    throw new Error(t("vlmNotConfigured"));
  }
  updateCompareImage(blob);

  let data;
  if (state.runtimeMode === "browser") {
    if (state.engine === "vlm") {
      data = await recognizeVlmInBrowser(blob, {
        baseUrl: state.vlmBaseUrl,
        apiKey: state.vlmApiKey,
        model: state.vlmModel,
        keepStyle: $("optStyle").checked,
      });
    } else {
      const targetId = state.engine === "pp_formulanet_l" ? "pp_formulanet_l" : "pp_formulanet_s";
      const info = (state.browserStatus?.models || []).find((m) => m.id === targetId);
      if (!info?.ready) {
        state.downloadTarget = targetId;
        $("modelBanner").classList.remove("hidden");
        throw new Error(state.lang === "zh" ? "请先下载或导入浏览器模型权重" : "Please download or import model weights first");
      }
      data = await recognizeInBrowser(blob, {
        modelId: targetId,
        enhance: $("optEnhance").checked,
        keepStyle: $("optStyle").checked,
      });
    }
  } else {
    const fd = new FormData();
    fd.append("file", blob, "formula.png");
    fd.append("engine", state.engine);
    fd.append("enhance", $("optEnhance").checked ? "true" : "false");
    fd.append("beams", state.engine === "texteller" && $("optBeams").checked ? "3" : "1");
    fd.append("keep_style", $("optStyle").checked ? "true" : "false");
    if (state.engine === "vlm") {
      fd.append("vlm_base_url", state.vlmBaseUrl);
      fd.append("vlm_api_key", state.vlmApiKey);
      fd.append("vlm_model", state.vlmModel);
    }

    const res = await fetch("./api/recognize", { method: "POST", body: fd });
    data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  }

  $("latexInput").value = data.latex;
  applyMetrics(data);
  await renderFormula(data.latex, { animate: true });

  const thumb = await makeThumbDataUrl(blob);
  addHistoryItem({ latex: data.latex, conf: data.confidence, engine: data.engine, thumb, ts: Date.now(), pinned: false });

  if (autoCopy && $("optAutoWord").checked) {
    try {
      await copyForWordMathML(data.latex);
      flashCopied($("copyWordBtn"), 1600, $("copyWordLabel"), t("copyWordDone"), "copyWord");
      toast(t("copiedWord"));
    } catch (e) { toast(String(e.message || e), "err"); }
  }
  return data;
}

function showPreviewBlob(blob) {
  state.currentBlob = blob;
  clearCrop();
  setStageActive(true);
  const url = URL.createObjectURL(blob);
  const img = $("previewImg");
  img.onload = () => URL.revokeObjectURL(url);
  img.src = url;
  updateCompareImage(blob);
}

function clearCrop() {
  state.cropRect = null;
  $("cropBox").classList.add("hidden");
  $("cropDimBadge").classList.add("hidden");
  $("applyCropBtn").classList.add("hidden");
  $("resetCropBtn").classList.add("hidden");
}

async function getCroppedBlob() {
  if (!state.cropRect || !state.currentBlob) return state.currentBlob;
  const img = $("previewImg");
  const rect = state.cropRect;
  const sx = img.naturalWidth / Math.max(1, img.clientWidth);
  const sy = img.naturalHeight / Math.max(1, img.clientHeight);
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
    setScanning(true);
    try { await recognizeBlob(imgs[0]); } catch (e) { toast(String(e.message || e), "err"); } finally { setScanning(false); }
    return;
  }
  $("batchProgress").classList.remove("hidden");
  setScanning(true);
  try {
    for (let i = 0; i < imgs.length; i++) {
      $("batchFill").style.width = `${((i + 1) / imgs.length) * 100}%`;
      $("batchLabel").textContent = `${i + 1} / ${imgs.length}`;
      showPreviewBlob(imgs[i]);
      await recognizeBlob(imgs[i], { autoCopy: false });
    }
    toast(`${imgs.length} / ${imgs.length} OK`);
  } catch (e) { toast(String(e.message || e), "err"); } finally {
    setScanning(false);
    setTimeout(() => $("batchProgress").classList.add("hidden"), 900);
  }
}

function setupCropper() {
  const container = $("cropContainer");
  const box = $("cropBox");
  const dim = $("cropDimBadge");
  const img = $("previewImg");
  let start = null;

  container.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || container.classList.contains("is-scanning")) return;
    const r = container.getBoundingClientRect();
    start = { x: e.clientX - r.left, y: e.clientY - r.top };
    container.setPointerCapture(e.pointerId);
    box.classList.remove("hidden"); dim.classList.add("hidden");
    box.style.left = `${start.x}px`; box.style.top = `${start.y}px`;
    box.style.width = "0px"; box.style.height = "0px";
  });
  container.addEventListener("pointermove", (e) => {
    if (!start) return;
    const r = container.getBoundingClientRect();
    const curX = Math.max(0, Math.min(r.width, e.clientX - r.left));
    const curY = Math.max(0, Math.min(r.height, e.clientY - r.top));
    const x = Math.min(start.x, curX), y = Math.min(start.y, curY);
    const w = Math.abs(curX - start.x), h = Math.abs(curY - start.y);
    box.style.left = `${x}px`; box.style.top = `${y}px`;
    box.style.width = `${w}px`; box.style.height = `${h}px`;
    state.cropRect = { x, y, w, h };
    if (w >= 12 && h >= 12 && img.clientWidth > 0) {
      dim.textContent = `${Math.round(w * (img.naturalWidth / img.clientWidth))} × ${Math.round(h * (img.naturalHeight / img.clientHeight))}`;
      dim.classList.remove("hidden");
    }
  });
  const endDrag = () => {
    if (!start) return;
    start = null;
    if (!state.cropRect || state.cropRect.w < 12 || state.cropRect.h < 12) clearCrop();
    else { $("applyCropBtn").classList.remove("hidden"); $("resetCropBtn").classList.remove("hidden"); }
  };
  container.addEventListener("pointerup", endDrag);
  container.addEventListener("pointercancel", endDrag);
}

/* ==================== VLM & Clipboard Watcher ==================== */
function openVlmModal() {
  $("vlmBaseUrl").value = state.vlmBaseUrl;
  $("vlmModel").value = state.vlmModel;
  $("vlmApiKey").value = state.vlmApiKey;
  openModal("vlmModal");
}

let watchPoller = null;
function applyWatchUI(enabled) {
  state.watchEnabled = !!enabled;
  $("watchToggleBtn").classList.toggle("active", state.watchEnabled);
  $("watchToggleBtn").setAttribute("aria-pressed", state.watchEnabled ? "true" : "false");
  $("watchToggleText").textContent = state.watchEnabled ? t("watchOn") : t("watchOff");
  if (state.watchEnabled && !watchPoller) watchPoller = setInterval(pollWatchStatus, 1200);
  else if (!state.watchEnabled && watchPoller) { clearInterval(watchPoller); watchPoller = null; }
}

async function handleWatchLatest(latest) {
  if (!latest || !latest.ts || latest.ts === state.lastWatchTs) return;
  state.lastWatchTs = latest.ts;
  if (latest.error) { toast(latest.error, "err"); return; }
  if (latest.image_b64) {
    const s = String(latest.image_b64);
    const comma = s.indexOf(",");
    const bin = atob(comma >= 0 ? s.slice(comma + 1) : s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: "image/png" });
    showPreviewBlob(blob);
    const thumb = await makeThumbDataUrl(blob);
    addHistoryItem({ latex: latest.latex, conf: latest.confidence, engine: latest.engine, thumb, ts: Date.now(), pinned: false });
  }
  setStageActive(true);
  $("latexInput").value = latest.latex || "";
  applyMetrics(latest);
  await renderFormula(latest.latex || "", { animate: true });
  flashCopied($("copyWordBtn"), 1600, $("copyWordLabel"), t("copyWordDone"), "copyWord");
  toast(t("watchSynced"));
}

async function pollWatchStatus() {
  if (state.runtimeMode === "browser") return;
  try {
    const res = await fetch("./api/watch/status");
    if (res.status === 403) { $("watchToggleBtn").classList.add("hidden"); $("captureBtn").classList.add("hidden"); applyWatchUI(false); return; }
    if (!res.ok) return;
    const data = await res.json();
    if (!data.supported) { $("watchToggleBtn").classList.add("hidden"); return; }
    applyWatchUI(data.enabled);
    if (data.latest) await handleWatchLatest(data.latest);
  } catch { /* ignore */ }
}

async function toggleWatch() {
  if (state.runtimeMode === "browser") return;
  try {
    const res = await fetch("./api/watch/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enabled: !state.watchEnabled, format: "word", engine: state.engine, enhance: $("optEnhance").checked,
        vlm_base_url: state.vlmBaseUrl, vlm_api_key: state.vlmApiKey, vlm_model: state.vlmModel,
      }),
    });
    if (res.status === 403) { $("watchToggleBtn").classList.add("hidden"); return; }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    applyWatchUI(data.enabled);
    toast(data.enabled ? t("watchStarted") : t("watchStopped"), data.enabled ? "ok" : "info");
  } catch (e) { toast(String(e.message || e), "err"); }
}

async function triggerCapture() {
  if (state.runtimeMode === "browser") {
    try {
      const blob = await captureDisplayFrame();
      showPreviewBlob(blob);
      toast(state.lang === "zh" ? "已截取画面，请在原图上框选公式后点击「识别选区」" : "Frame captured — drag to crop a formula and click Run Crop", "info");
    } catch (e) {
      if (e?.name !== "NotAllowedError") toast(String(e.message || e), "err");
    }
    return;
  }
  try {
    const res = await fetch("./api/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        format: "word", engine: state.engine, enhance: $("optEnhance").checked,
        vlm_base_url: state.vlmBaseUrl, vlm_api_key: state.vlmApiKey, vlm_model: state.vlmModel,
      }),
    });
    if (res.status === 403 || res.status === 501) { $("captureBtn").classList.add("hidden"); return; }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (data.watch) applyWatchUI(data.watch.enabled);
    toast(t("captureStarted"), "info");
  } catch (e) { toast(String(e.message || e), "err"); }
}

async function detectRuntimeMode() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch("./api/health", { cache: "no-store", signal: ctrl.signal });
    if (res.ok) {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const data = await res.json();
        if (data && typeof data.version === "string") return "server";
      }
    }
  } catch { /* static hosting or offline backend */ }
  finally { clearTimeout(timer); }
  return "browser";
}

async function initServerCapabilities() {
  if (state.runtimeMode === "browser") return;
  try {
    const res = await fetch("./api/info");
    if (!res.ok) return;
    const info = await res.json();
    if (!info.capture_supported) $("captureBtn").classList.add("hidden");
    if (!info.clipboard_supported) $("watchToggleBtn").classList.add("hidden");
    else pollWatchStatus();
  } catch { /* ignore */ }
}

/* ==================== Spotlight Command Palette ==================== */
function buildCommandList(query) {
  const q = (query || "").trim().toLowerCase();
  const zh = state.lang === "zh";
  const actions = [
    { group: t("cmdGroupActions"), title: zh ? "复制到 Word 原生公式 (MathML)" : "Copy for Word (MathML)", keys: "word copy mathml 复制", kbd: "⌃⇧C", run: () => $("copyWordBtn").click(), enabled: !!state.currentLatex },
    { group: t("cmdGroupActions"), title: zh ? "截图识别并自动复制到 Word" : "Snip Screen → Word", keys: "capture snip screenshot 截图", kbd: "Alt+Shift+S", run: () => triggerCapture(), enabled: !$("captureBtn").classList.contains("hidden") },
    { group: t("cmdGroupActions"), title: state.watchEnabled ? (zh ? "关闭后台截图监听" : "Stop Watcher") : (zh ? "开启后台截图监听" : "Start Watcher"), keys: "watch clipboard 监听 自动", run: () => toggleWatch(), enabled: !$("watchToggleBtn").classList.contains("hidden") },
    { group: t("cmdGroupActions"), title: zh ? "切换侧边栏显示 / 隐藏" : "Toggle Sidebar", keys: "sidebar library 侧栏 历史", kbd: "Ctrl+B", run: () => toggleSidebar(), enabled: true },
    { group: t("cmdGroupActions"), title: state.viewMode === "focus" ? (zh ? "切换到对照视图" : "Switch to Split View") : (zh ? "切换到专注视图" : "Switch to Focus View"), keys: "view focus split 对照 专注", kbd: "Ctrl+/", run: () => setViewMode(state.viewMode === "focus" ? "split" : "focus"), enabled: true },
    { group: t("cmdGroupActions"), title: zh ? "复制纯 LaTeX 源码" : "Copy Raw LaTeX", keys: "latex tex copy 复制", run: () => $("copyCodeBtn").click(), enabled: !!$("latexInput").value.trim() },
    { group: t("cmdGroupActions"), title: zh ? "导出当前公式为 .docx" : "Export Current as .docx", keys: "docx word export 导出", run: () => $("exportDocxBtn").click(), enabled: !!state.currentLatex },
    { group: t("cmdGroupActions"), title: zh ? "清理 LaTeX 多余空格" : "Tidy LaTeX Spacing", keys: "tidy format clean 清理 排版", run: () => $("tidyBtn").click(), enabled: !!$("latexInput").value.trim() },
    { group: t("cmdGroupActions"), title: zh ? "切换原图对比" : "Toggle Source Compare", keys: "compare original 对比 原图", run: () => $("compareToggleBtn").click(), enabled: !!state.currentLatex },
    { group: t("cmdGroupActions"), title: zh ? "切换图像增强 (模糊/深色图)" : "Toggle Image Enhancement", keys: "enhance blur dark 增强", run: () => { $("optEnhance").checked = !$("optEnhance").checked; updateOptsDot(); savePrefs(); }, enabled: true },
    { group: t("cmdGroupActions"), title: zh ? "切换深色 / 浅色主题" : "Toggle Dark / Light Theme", keys: "theme dark light 主题 深色 浅色", run: () => $("themeBtn").click(), enabled: true },
    { group: t("cmdGroupActions"), title: zh ? "切换界面语言 (中文 / English)" : "Switch Language", keys: "language lang english chinese 语言", run: () => $("langBtn").click(), enabled: true },
    { group: t("cmdGroupActions"), title: zh ? "打开本地模型管理" : "Open Models Manager", keys: "models download onnx 模型", run: () => { openModal("modelsModal"); loadModelsModal(); }, enabled: true },
    { group: t("cmdGroupActions"), title: zh ? "打开 VLM 大模型设置" : "Open VLM Settings", keys: "vlm ollama qwen api 大模型", run: () => openVlmModal(), enabled: true },
    { group: t("cmdGroupActions"), title: zh ? "查看 Word 粘贴说明" : "Open Word Paste Guide", keys: "guide help word 说明", run: () => openModal("guideModal"), enabled: true },
    ...(state.runtimeMode === "browser"
      ? [
          { group: t("cmdGroupEngines"), title: "PP-FormulaNet+ S (384px · Web)", keys: "engine pp small fast 轻量", kbd: state.engine === "pp_formulanet_s" ? (zh ? "当前" : "Active") : "", run: () => switchEngine("pp_formulanet_s"), enabled: true },
          { group: t("cmdGroupEngines"), title: "PP-FormulaNet+ L (768px · Web)", keys: "engine pp large high 高精度", kbd: state.engine === "pp_formulanet_l" ? (zh ? "当前" : "Active") : "", run: () => switchEngine("pp_formulanet_l"), enabled: true },
        ]
      : [
          { group: t("cmdGroupEngines"), title: "PP-FormulaNet+ L (768px)", keys: "engine pp formulanet 印刷", kbd: state.engine === "pp_formulanet" ? (zh ? "当前" : "Active") : "", run: () => switchEngine("pp_formulanet"), enabled: true },
          { group: t("cmdGroupEngines"), title: "TexTeller (Handwritten / Beam)", keys: "engine texteller handwritten 手写", kbd: state.engine === "texteller" ? (zh ? "当前" : "Active") : "", run: () => switchEngine("texteller"), enabled: true },
        ]),
    { group: t("cmdGroupEngines"), title: "Vision LLM (VLM API)", keys: "engine vlm ollama qwen 视觉", kbd: state.engine === "vlm" ? (zh ? "当前" : "Active") : "", run: () => switchEngine("vlm"), enabled: true },
  ];
  const matchedActions = actions.filter((a) => a.enabled && (!q || `${a.title} ${a.keys}`.toLowerCase().includes(q)));
  const matchedHistory = state.history
    .filter((h) => !q || (h.latex || "").toLowerCase().includes(q))
    .slice(0, q ? 8 : 4)
    .map((h) => ({
      group: t("cmdGroupHistory"),
      title: (h.latex || "").slice(0, 72),
      sub: h.pinned ? `★ ${engShortTag(h.engine)}` : engShortTag(h.engine),
      isMono: true,
      run: async () => {
        state.activeHistoryTs = h.ts;
        setStageActive(true);
        $("latexInput").value = h.latex;
        await renderFormula(h.latex, { animate: true });
        renderHistory();
        try {
          await copyForWordMathML(h.latex);
          flashCopied($("copyWordBtn"), 1600, $("copyWordLabel"), t("copyWordDone"), "copyWord");
          toast(t("copiedWord"));
        } catch (e) { toast(String(e.message || e), "err"); }
      },
    }));
  return [...matchedActions, ...matchedHistory];
}

function renderCommandList() {
  const wrap = $("cmdList");
  const items = buildCommandList($("cmdInput").value);
  state.cmdItems = items;
  if (state.cmdSelected >= items.length) state.cmdSelected = Math.max(0, items.length - 1);
  if (!items.length) { wrap.innerHTML = `<div class="cmd-empty">${t("cmdEmpty")}</div>`; return; }
  wrap.innerHTML = "";
  let lastGroup = "";
  items.forEach((it, idx) => {
    if (it.group !== lastGroup) {
      lastGroup = it.group;
      const g = document.createElement("div");
      g.className = "cmd-group-label";
      g.textContent = lastGroup;
      wrap.appendChild(g);
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cmd-item${idx === state.cmdSelected ? " selected" : ""}`;
    btn.setAttribute("role", "option");
    const left = document.createElement("div");
    left.className = "cmd-item-left";
    const title = document.createElement("span");
    title.className = it.isMono ? "cmd-item-sub" : "cmd-item-title";
    title.textContent = it.title;
    left.appendChild(title);
    btn.appendChild(left);
    if (it.kbd || it.sub) {
      const right = document.createElement(it.kbd ? "kbd" : "span");
      if (!it.kbd) right.className = "cmd-item-sub";
      right.textContent = it.kbd || it.sub;
      btn.appendChild(right);
    }
    btn.addEventListener("mouseenter", () => {
      state.cmdSelected = idx;
      wrap.querySelectorAll(".cmd-item").forEach((el, i) => el.classList.toggle("selected", i === idx));
    });
    btn.addEventListener("click", () => runSelectedCommand(idx));
    wrap.appendChild(btn);
  });
}

function runSelectedCommand(idx = state.cmdSelected) {
  const it = state.cmdItems[idx];
  if (!it) return;
  closeModal("cmdModal");
  it.run();
}

function openCommandPalette() {
  state.cmdSelected = 0;
  $("cmdInput").value = "";
  renderCommandList();
  openModal("cmdModal");
  setTimeout(() => $("cmdInput").focus(), 20);
}

/* ==================== Smart Cursor Snippet Insertion ==================== */
function insertSmartSnippet(rawSnip) {
  const ta = $("latexInput");
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;
  const selected = ta.value.slice(start, end);
  const marker = rawSnip.indexOf("|");
  let insertText = rawSnip;
  let caretPos = start + rawSnip.length;
  if (marker !== -1) {
    insertText = rawSnip.slice(0, marker) + selected + rawSnip.slice(marker + 1);
    caretPos = start + marker + selected.length;
  }
  ta.value = ta.value.slice(0, start) + insertText + ta.value.slice(end);
  ta.focus();
  ta.selectionStart = ta.selectionEnd = caretPos;
  renderFormula(ta.value, { animate: false });
}

/* ==================== Wire Events ==================== */
function wireEvents() {
  const dz = $("dropzone");
  const fi = $("fileInput");

  dz.addEventListener("click", (e) => { if (!e.target.closest("#pickFileHeroBtn")) fi.click(); });
  $("pickFileHeroBtn").addEventListener("click", () => fi.click());
  $("pickOtherBtn").addEventListener("click", () => fi.click());
  fi.addEventListener("change", (e) => { if (e.target.files?.length) handleFiles(e.target.files); fi.value = ""; });

  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("dragover"); if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files); });

  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => {
    if (Array.from(e.dataTransfer?.types || []).includes("Files")) { dragDepth++; $("globalDropOverlay").classList.add("visible"); }
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) $("globalDropOverlay").classList.remove("visible");
  });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    $("globalDropOverlay").classList.remove("visible");
    if (e.target !== dz && !dz.contains(e.target) && e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  document.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) { const f = item.getAsFile(); if (f) files.push(f); }
    }
    if (files.length) { e.preventDefault(); handleFiles(files); }
  });

  $("samplesGrid").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-sample]");
    if (!btn) return;
    const blob = await (await fetch(btn.getAttribute("data-sample"))).blob();
    handleFiles([new File([blob], "sample.png", { type: blob.type || "image/png" })]);
  });

  $("sidebarToggleBtn").addEventListener("click", toggleSidebar);
  $("sidebarExpandBtn").addEventListener("click", toggleSidebar);
  $("viewModeSplit").addEventListener("click", () => setViewMode("split"));
  $("viewModeFocus").addEventListener("click", () => setViewMode("focus"));

  document.querySelectorAll("[data-lib-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.libTab = btn.getAttribute("data-lib-tab") || "all";
      document.querySelectorAll("[data-lib-tab]").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", on ? "true" : "false");
      });
      renderHistory();
    });
  });

  $("applyCropBtn").addEventListener("click", async () => {
    if (!state.currentBlob) return;
    const cropped = await getCroppedBlob();
    setScanning(true);
    try { await recognizeBlob(cropped); } catch (e) { toast(String(e.message || e), "err"); } finally { setScanning(false); }
  });
  $("resetCropBtn").addEventListener("click", clearCrop);
  $("reRecognizeBtn").addEventListener("click", async () => {
    if (!state.currentBlob) return;
    const blob = state.cropRect ? await getCroppedBlob() : state.currentBlob;
    setScanning(true);
    try { await recognizeBlob(blob); } catch (e) { toast(String(e.message || e), "err"); } finally { setScanning(false); }
  });

  $("zoomOutBtn").addEventListener("click", () => { state.previewZoom -= 0.15; applyPreviewZoom(); });
  $("zoomInBtn").addEventListener("click", () => { state.previewZoom += 0.15; applyPreviewZoom(); });
  $("zoomResetBtn").addEventListener("click", () => { state.previewZoom = 1.0; applyPreviewZoom(); });
  $("compareToggleBtn").addEventListener("click", () => { state.compareVisible = !state.compareVisible; applyCompareVisibility(); });

  $("copyWordBtn").addEventListener("click", async () => {
    if (!state.currentLatex) return;
    try {
      await copyForWordMathML(state.currentLatex);
      flashCopied($("copyWordBtn"), 1600, $("copyWordLabel"), t("copyWordDone"), "copyWord");
      toast(t("copiedWord"));
    } catch (e) { toast(String(e.message || e), "err"); }
  });
  $("copyOmmlHtmlBtn").addEventListener("click", async () => {
    if (!state.currentLatex) return;
    try {
      const res = await copyForWordOmmlHtml(state.currentLatex);
      flashCopied($("copyOmmlHtmlBtn"), 1200);
      toast(res.mode === "omml-html" ? t("copiedOmml") : t("copiedFallback"));
    } catch (e) { toast(String(e.message || e), "err"); }
  });
  $("exportDocxBtn").addEventListener("click", async () => {
    if (!state.currentLatex) return;
    try {
      await waitForMathJax();
      downloadDocx([{ latex: state.currentLatex, omml: latexToOmml(state.currentLatex, true) }], "formula.docx");
      toast(t("exportedDocx"));
    } catch (e) { toast(String(e.message || e), "err"); }
  });
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const tex = state.currentLatex;
      if (!tex) return;
      const mode = btn.getAttribute("data-copy");
      let payload = tex;
      if (mode === "inline") payload = `$${tex}$`;
      else if (mode === "display") payload = `$$\n${tex}\n$$`;
      else if (mode === "mathml") { await waitForMathJax(); payload = latexToMathML(tex, true); }
      await copyPlainText(payload);
      flashCopied(btn, 1200);
      toast(t("copiedText"));
    });
  });
  $("copySvgBtn").addEventListener("click", async () => {
    const svg = $("renderSvg").querySelector("svg");
    if (!svg) return;
    await copyPlainText(new XMLSerializer().serializeToString(svg));
    flashCopied($("copySvgBtn"), 1200);
    toast(t("copiedText"));
  });
  $("downloadPngBtn").addEventListener("click", async () => {
    const svg = $("renderSvg").querySelector("svg");
    if (!svg) return;
    const blob = await svgToPngBlob(svg, 3);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "formula.png";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Code Drawer Copy + Tidy + Snippets
  let editTimer = null;
  $("latexInput").addEventListener("input", () => {
    clearTimeout(editTimer);
    editTimer = setTimeout(() => renderFormula($("latexInput").value, { animate: false }), 120);
  });
  $("copyCodeBtn").addEventListener("click", async () => {
    const tex = $("latexInput").value;
    if (!tex.trim()) return;
    await copyPlainText(tex);
    flashCopied($("copyCodeBtn"), 1400, $("copyCodeLabel"), t("copyCodeDone"), "copyCodeShort");
    toast(t("copiedText"));
  });
  $("tidyBtn").addEventListener("click", () => {
    const ta = $("latexInput");
    const cleaned = tidyClientLatex(ta.value);
    if (cleaned !== ta.value) { ta.value = cleaned; renderFormula(cleaned, { animate: false }); }
    toast(t("tidyDone"), "info");
  });
  $("snippetBar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-snip]");
    if (btn) insertSmartSnippet(btn.getAttribute("data-snip"));
  });

  // History Actions
  $("historySearch").addEventListener("input", (e) => { state.historyFilter = e.target.value || ""; renderHistory(); });
  $("historyCopyAllBtn").addEventListener("click", async () => {
    if (!state.history.length) return;
    await copyPlainText(state.history.map((h) => `$$\n${h.latex}\n$$`).join("\n\n"));
    toast(t("copiedAllLatex"));
  });
  $("historyDocxBtn").addEventListener("click", async () => {
    if (!state.history.length) return;
    await waitForMathJax();
    const items = state.history.map((h) => { try { return { latex: h.latex, omml: latexToOmml(h.latex, true) }; } catch { return { latex: h.latex }; } });
    downloadDocx(items, "easycopytex-formulas.docx");
    toast(t("exportedDocx"));
  });
  $("historyMdBtn").addEventListener("click", () => {
    if (!state.history.length) return;
    const blob = new Blob([state.history.map((h) => `$$\n${h.latex}\n$$`).join("\n\n") + "\n"], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "easycopytex-formulas.md";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $("clearHistoryBtn").addEventListener("click", () => {
    const hasUnpinned = state.history.some((h) => !h.pinned);
    if (hasUnpinned) {
      state.history = state.history.filter((h) => h.pinned);
      toast(state.history.length ? t("clearedUnpinned") : t("clearedAll"), "info");
    } else {
      state.history = [];
      toast(t("clearedAll"), "info");
    }
    if (!state.history.some((h) => h.ts === state.activeHistoryTs)) state.activeHistoryTs = null;
    saveHistory();
    renderHistory();
  });

  $("dlMirrorBtn").addEventListener("click", () => startModelDownload(state.runtimeMode === "browser" ? "site" : true));
  $("dlOfficialBtn").addEventListener("click", () => startModelDownload(state.runtimeMode === "browser" ? "hf" : false));
  $("importLocalModelBtn").addEventListener("click", () => $("localModelInput").click());
  $("localModelInput").addEventListener("change", (e) => {
    if (e.target.files?.length) handleLocalModelImport(e.target.files);
    e.target.value = "";
  });
  $("clearAllCacheBtn").addEventListener("click", async () => {
    if (state.runtimeMode !== "browser") return;
    syncBrowserHealthUI(await clearBrowserModelCache(null));
    toast(t("cacheCleared"), "info");
    await loadModelsModal();
  });
  $("engineSegmented").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-engine]");
    if (btn) switchEngine(btn.getAttribute("data-engine"));
  });
  $("engineSelect").addEventListener("change", (e) => switchEngine(e.target.value));
  $("vlmQuickBtn").addEventListener("click", openVlmModal);
  $("healthPill").addEventListener("click", () => { openModal("modelsModal"); loadModelsModal(); });
  $("modelsBtn").addEventListener("click", () => { openModal("modelsModal"); loadModelsModal(); });
  $("closeModelsBtn").addEventListener("click", () => closeModal("modelsModal"));
  $("modelsModal").addEventListener("click", (e) => { if (e.target === $("modelsModal")) closeModal("modelsModal"); });

  $("optsMenuBtn").addEventListener("click", (e) => { e.stopPropagation(); toggleOptsMenu(); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".menu-wrap")) closeOptsMenu(); });

  $("vlmBtn").addEventListener("click", openVlmModal);
  $("closeVlmBtn").addEventListener("click", () => closeModal("vlmModal"));
  $("vlmModal").addEventListener("click", (e) => { if (e.target === $("vlmModal")) closeModal("vlmModal"); });
  $("vlmPresets").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    const p = btn ? VLM_PRESETS[btn.getAttribute("data-preset")] : null;
    if (p) { $("vlmBaseUrl").value = p.baseUrl; $("vlmModel").value = p.model; }
  });
  $("saveVlmBtn").addEventListener("click", () => {
    state.vlmBaseUrl = $("vlmBaseUrl").value.trim();
    state.vlmModel = $("vlmModel").value.trim();
    state.vlmApiKey = $("vlmApiKey").value.trim();
    state.engine = "vlm"; state.hasSavedEngine = true;
    updateEngineUI(); savePrefs(); closeModal("vlmModal");
    if (state.runtimeMode === "browser") syncBrowserHealthUI(state.browserStatus);
    toast(t("vlmSaved"));
  });

  $("guideBtn").addEventListener("click", () => openModal("guideModal"));
  $("closeGuideBtn").addEventListener("click", () => closeModal("guideModal"));
  $("guideModal").addEventListener("click", (e) => { if (e.target === $("guideModal")) closeModal("guideModal"); });

  $("cmdPaletteBtn").addEventListener("click", openCommandPalette);
  $("cmdModal").addEventListener("click", (e) => { if (e.target === $("cmdModal")) closeModal("cmdModal"); });
  $("cmdInput").addEventListener("input", () => { state.cmdSelected = 0; renderCommandList(); });
  $("cmdInput").addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (state.cmdItems.length) { state.cmdSelected = (state.cmdSelected + 1) % state.cmdItems.length; renderCommandList(); } }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (state.cmdItems.length) { state.cmdSelected = (state.cmdSelected - 1 + state.cmdItems.length) % state.cmdItems.length; renderCommandList(); } }
    else if (e.key === "Enter") { e.preventDefault(); runSelectedCommand(); }
  });

  $("captureBtn").addEventListener("click", triggerCapture);
  $("watchToggleBtn").addEventListener("click", toggleWatch);

  ["optEnhance", "optBeams", "optStyle", "optAutoWord"].forEach((id) =>
    $(id).addEventListener("change", () => { updateOptsDot(); savePrefs(); })
  );
  $("themeBtn").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme(); savePrefs();
    requestAnimationFrame(positionAllThumbs);
  });
  $("langBtn").addEventListener("click", () => {
    state.lang = state.lang === "zh" ? "en" : "zh";
    applyLang(); applyWatchUI(state.watchEnabled); renderHistory(); updateLintPill(state.currentLatex); pollHealth(); savePrefs();
  });

  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (isModalOpen("cmdModal")) closeModal("cmdModal");
      else openCommandPalette();
    } else if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); toggleSidebar(); }
    else if (mod && e.key === "/") { e.preventDefault(); setViewMode(state.viewMode === "focus" ? "split" : "focus"); }
    else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c" && state.currentLatex) { e.preventDefault(); $("copyWordBtn").click(); }
    else if (e.key === "Escape") closeAllModals();
  });

  window.addEventListener("resize", () => requestAnimationFrame(positionAllThumbs));
  if (document.fonts?.ready) document.fonts.ready.then(() => requestAnimationFrame(positionAllThumbs));
}

loadPrefs();
applyTheme();
applyLang();
applySidebarState();
applyViewMode();
updateEngineUI();
loadHistory();
setupCropper();
wireEvents();

(async () => {
  state.runtimeMode = await detectRuntimeMode();
  if (state.runtimeMode === "browser") {
    configureBrowserModeUI();
    await pollHealth();
  } else {
    await pollHealth();
    await initServerCapabilities();
  }
})();
