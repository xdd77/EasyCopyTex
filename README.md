<div align="center">

<img src="assets/icon.png" width="76" alt="EasyCopyTex Logo" />

<h1>EasyCopyTex</h1>

<p><strong>开源高精度公式识别与「截图即进 Word」工作台 · 替代 SimpleTex & MathType</strong></p>

<p>
  <a href="https://xdd77.github.io/EasyCopyTex/"><img src="https://img.shields.io/badge/在线网页版-立即体验-0A84FF?style=for-the-badge" alt="在线网页版" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/badge/桌面版下载-v2.5.2-16a34a?style=for-the-badge" alt="桌面版下载" /></a>
</p>

<p>
  <a href="https://github.com/xdd77/EasyCopyTex/actions/workflows/ci.yml"><img src="https://github.com/xdd77/EasyCopyTex/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/actions/workflows/pages.yml"><img src="https://github.com/xdd77/EasyCopyTex/actions/workflows/pages.yml/badge.svg" alt="Web Pages" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/github/v/release/xdd77/EasyCopyTex?color=2563eb" alt="Release" /></a>
  <a href="https://github.com/xdd77/EasyCopyTex/releases"><img src="https://img.shields.io/github/downloads/xdd77/EasyCopyTex/total?color=16a34a" alt="Downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xdd77/EasyCopyTex?color=blue" alt="License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/Inference-ONNX%20Runtime-005CED" alt="ONNX Runtime" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-64748b" alt="Platforms" />
</p>

<p>
  <a href="https://xdd77.github.io/EasyCopyTex/"><b>在线网页版</b></a> ·
  <a href="#核心特性">核心特性</a> ·
  <a href="#界面预览">界面预览</a> ·
  <a href="#实测精度与推理性能">实测性能</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#如何直接粘贴到-word--wps--mathtype">截图进 Word</a> ·
  <a href="#项目架构">系统架构</a> ·
  <a href="README_EN.md">English</a>
</p>

<br/>

![EasyCopyTex v2.5 实机演示](assets/showcase/demo-v25-zh.gif)

</div>

**EasyCopyTex v2.5** 是一个面向日常科研写作与工程文档的**开源数学公式识别（Image-to-LaTeX / Word）双模工作台**，同时提供 **免安装桌面端（Windows / macOS / Linux）** 与 **零服务器纯浏览器在线网页版（[xdd77.github.io/EasyCopyTex](https://xdd77.github.io/EasyCopyTex/)）**。  
采用 **极简高效分栏工作台** 架构（左侧公式库侧栏 + 点阵画布 + 悬浮玻璃操作坞 + 深色 LaTeX 代码抽屉）与全新 **光学取景框 `Σ` 品牌标识**；桌面端默认使用高精度 **`768×768` `PP-FormulaNet_plus-L`**（Apache-2.0）并支持热切 **`TexTeller`** / **VLM API**，网页端默认提供轻量 **`PP-FormulaNet+ S`（~234 MB，WebGPU / WASM）** 并在浏览器本地缓存运行，图片全程零上传。

---

## 界面预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="assets/showcase/web-edition-v25.png" alt="零服务器纯浏览器在线网页版 (v2.5)" />
      <br/>
      <sub><b>在线网页版 (v2.5)</b> · 零服务器免安装，浏览器下载轻量权重（~234 MB）即用，支持本地导入与清缓存</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/showcase/preview-v25-light.png" alt="浅色对照工作台 (v2.5)" />
      <br/>
      <sub><b>浅色对照视图 (v2.5)</b> · 全新取景框 Σ 图标 + 公式库侧栏 + 悬浮玻璃操作坞 + 源码一键复制</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/showcase/preview-v25-dark.png" alt="OLED 深色模式与侧栏收藏 (v2.5)" />
      <br/>
      <sub><b>OLED 深色模式 (v2.5)</b> · 侧栏 Word/TeX/星标快捷操作 &amp; 批量导出 .docx / Markdown</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/showcase/focus-v25-light.png" alt="专注大画布视图 (v2.5)" />
      <br/>
      <sub><b>专注视图 (Ctrl+/)</b> · 滑动切换对照/专注，沉浸校对大幅渲染公式与源码</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/showcase/command-palette-v25.png" width="76%" alt="命令面板 (Ctrl+K / ⌘K)" />
  <br/>
  <sub><b>命令面板 (Ctrl+K / ⌘K)</b> · 键盘极速执行全量命令、切换侧栏/视图/引擎或直达历史公式</sub>
</p>

---

## 核心特性

- **双模运行：桌面免安装 + 零服务器在线网页版（v2.5）**：
  - **在线网页版（[立即打开](https://xdd77.github.io/EasyCopyTex/)）**：纯静态托管于 GitHub Pages，自动切换 `ONNX Runtime Web`（优先 WebGPU，自动回退 WASM SIMD）。**同源直连提供双模型选择**：轻量 **`PP-FormulaNet+ S`（~234 MB）** 与 **`768px` 高精度旗舰 `PP-FormulaNet+ L` INT8（~294 MB）**，支持 **4 路并发断点续下**、浏览器 Cache API 离线复用、**本地导入 `.onnx` 权重**、**0 MB VLM API**、**屏幕截帧框选** 与 **一键清除浏览器缓存**。
  - **桌面客户端（Windows / macOS / Linux）**：内置轻量化服务与托盘图标，支持 `Alt+Shift+S` 全局截图直出 Word；Windows 发行包仅 **`44.76 MiB`**（较 `v2.3.0` 瘦身 `12.3%`）。
- **极简高效分栏工作台与精细化交互**：
  - 全屏 `100vh` 分栏布局：左侧毛玻璃公式库侧栏（`Ctrl+B` 折叠、滑动切换「全部 / 收藏」、内嵌监听开关、卡片级 `Word` / `TeX` / `★` / `×` 微按钮与导出坞），右侧点阵画布 + 悬浮玻璃操作坞 + 深色 LaTeX 代码抽屉（带一键 **复制源码** 与语法检测）。
  - 全站按钮统一微高光渐变、顶沿高光描边、按压回弹与聚焦光环；三组分段控件共享同步丝滑滑动滑块；支持光学扫描光束、`Ctrl+K` / `⌘K` 命令面板、原图对比缩放及 `prefers-reduced-motion` 无障碍支持。
- **双本地 SOTA 引擎 + VLM 大模型**：
  - **PP-FormulaNet+ L（默认推荐，~697 MB）**：`768×768` 高分辨率输入，擅长复杂公式、多行 `cases`/`aligned`、大型矩阵、微积分与中文文本混合公式。
  - **TexTeller（热切换备选）**：448px 通用/手写公式引擎，支持 Beam Search（`beams=3`）与 token 置信度输出。
  - **VLM 视觉大模型辅助**：支持任意 OpenAI 兼容视觉接口（如 Ollama 本地 `qwen2.5vl`、Qwen-VL-Max、SiliconFlow、OpenRouter），密钥仅存本地浏览器或服务端环境变量。
- **截图即进 Word（零操作成本替代 MathType）**：
  - **全局快捷键 & 一键截图直出**：支持在任意界面按桌面全局快捷键 **`Alt+Shift+S`**、在系统托盘选择 **「截图识别 → Word」**，或在 Web UI 顶栏点击 **「✂ 截图识别」** 直接呼出系统框选；截图完成即自动识别、写回标准 Word 公式并弹出桌面通知，切到 Word 直接 **`Ctrl+V`** 即可编辑（也可开启后台持续监听 `Win+Shift+S` / `easycopytex watch`）。
  - **复制到 Word (推荐)**（快捷键 `Ctrl+Shift+C`）：输出规范化的标准 Presentation MathML，在 Microsoft Word、WPS Office、MathType 中按 `Ctrl+V` 直接生成可双击编辑的原生公式，积分、求和、矩阵等复杂排版完整还原。
  - **Word 富文本 (OMML) & `.docx` 导出**：本地转换 OMML 兼容 PowerPoint / OneNote，支持单个或历史记录批量导出原生 `.docx`。
- **智能图像增强 & 排版级 LaTeX 自动清理**：内置模糊/低对比度图像 `2x` 超分二值化增强（`--enhance` / 页面勾选）、暗黑截图自动反色、出版级 LaTeX 语法规范化（自动清理多余空格与算子写法）以及错误语法自动重试。
- **零外部 CDN、100% 本地闭环**：MathJax 3 (`tex-svg-full.js`) 与 `mathml2omml` 均随项目本地托管，内网/离线环境完整可用。
- **全形态开箱即用**：桌面端 (`EasyCopyTex.exe` + 托盘)、Web UI (`/`)、CLI (`serve` / `download` / `recognize` / `watch` / `quantize`)、FastAPI REST API (`/api/docs`) 及 CPU / GPU Docker。

---

## 与 SimpleTex / MathType 对比

| 特性 | EasyCopyTex v2.5 (本项目) | SimpleTex | MathType |
| :--- | :--- | :--- | :--- |
| 开源协议 | **Apache-2.0 完全开源** | 闭源免费额度 / 商业版 | 商业付费软件 |
| 部署方式 | **本地 / 内网 / Docker 私有化** | 云端 / 客户端 | 桌面插件 |
| 识别引擎 | **PP-FormulaNet+ L + TexTeller + VLM** | 闭源服务端 | 手动 / 基础 OCR |
| 截图即进 Word | **原生支持（后台自动写 Word MathML）** | 客户端截图 | 手动弹窗编辑 |
| 复制到 Word 原生公式 | **支持**（原生 MathML / OMML / `.docx`） | 支持 | 原生支持 |
| 暗黑截图 / 增强 / 纠错 | **自动反色 + 增强二值化 + 语法修复重试** | 部分支持 | — |
| REST API & 鉴权限流 | **开箱即用 (`/api/docs`)** | 付费 API | 无 |

---

## 实测精度与推理性能

在公开基准数据集 [`linxy/LaTeX_OCR`](https://huggingface.co/datasets/linxy/LaTeX_OCR) 上，使用本项目的纯 ONNX Runtime 推理引擎（CPU 实测）对比两代默认引擎结果如下：

| 引擎 | 测试集 | 样本数 | 推理配置 | Exact Match (标准化后) | 1-NED (字符相似度) | 平均耗时 (CPU) |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: |
| **`PP-FormulaNet+ L` (v2 默认)** | `printed_full` | 100 | FP32 (`768×768`) | **71.0%** (+18.0%) | **96.8%** | 5067 ms/img |
| **`PP-FormulaNet+ L` (v2 默认)** | `printed_small` | 30 | FP32 (`768×768`) | **66.7%** (+3.4%) | **96.8%** | 5498 ms/img |
| **`PP-FormulaNet+ L` (v2 默认)** | `handwritten` | 70 | FP32 (`768×768`) | 82.9% | 97.4% | 4184 ms/img |
| `TexTeller` (v1 / 备选) | `printed_full` | 100 | FP32, Greedy (`beams=1`) | 53.0% | 94.1% | 2683 ms/img |
| `TexTeller` (v1 / 备选) | `printed_small` | 30 | FP32, Greedy (`beams=1`) | 63.3% | 93.2% | 2679 ms/img |
| `TexTeller` (v1 / 备选) | `printed_small` | 30 | INT8 (`beams=1`) | 56.7% | 92.8% | 2549 ms/img |
| `TexTeller` (v1 / 备选) | `handwritten` | 70 | FP32, Greedy (`beams=1`) | **100.0%** | **100.0%** | 1970 ms/img |

> 注：`printed_full` 复杂印刷公式的精确匹配率由 v1 的 53.0% 大幅跃升至 **71.0%**（1-NED **96.8%**）；手写场景可在页面右上角一键切换至 `TexTeller` 备选引擎。GPU 环境下启用 `onnxruntime-gpu` 可将单图延迟降至百毫秒级。

---

## 快速开始

### 方式一：打开在线网页版（临时使用 · 零服务器免安装）

直接访问 **[https://xdd77.github.io/EasyCopyTex/](https://xdd77.github.io/EasyCopyTex/)** ：

- 无需安装 Python 或任何客户端，图片全程在**你的浏览器本地推理（WebGPU / WASM）**，零上传、零并发限制。
- 首次打开可**站点同源直连**下载轻量 **`PP-FormulaNet+ S`（~234 MB）** 或 **`768px` 高精度旗舰 `PP-FormulaNet+ L` INT8（~294 MB，4 路并发断点续下）** 离线缓存复用（也支持 **导入本地 `.onnx` 权重** 或 **0 MB VLM API**），用完可在「模型管理」一键清除浏览器缓存。

### 方式二：下载免安装桌面应用（重度写作推荐，支持全局截图快捷键）

无需配置 Python 环境，从 **GitHub Releases** 下载对应平台的压缩包（例如 `EasyCopyTex-v2.5.0-win64.zip`，约 44.8 MiB）：

1. **完整解压到一个固定文件夹**后双击 **`EasyCopyTex.exe`**（内置压缩包临时目录防误点保护与系统托盘图标）。
2. 首次打开会提示下载默认的 **`PP-FormulaNet+ L`** 高精度权重（约 697 MB），点击 **「中国大陆加速下载 (hf-mirror)」** 或 **「Hugging Face 官方下载」**，完成后即可 100% 离线使用；也可在顶栏 **「模型」** 中按需下载切换 `TexTeller`。
3. 随时按全局快捷键 **`Alt+Shift+S`**（或点击顶栏 **「截图识别」**）框选屏幕公式，识别完成后系统会弹出提示，直接在 Word / WPS / MathType 中按 `Ctrl+V` 粘贴原生可编辑公式！

> 自行打包桌面应用可执行：`pip install -e ".[desktop]"` 后运行 `python scripts/build_app.py`（产物输出至 `release/`）。

### 方式三：源码安装运行

#### 1. 安装依赖

```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -e .
# 如需使用 NVIDIA GPU 加速:
# pip install -e ".[gpu]"
```

### 2. 下载模型权重

支持多线程断点续传与国内镜像（`--mirror` 使用 `hf-mirror.com`），默认下载 `pp_formulanet`（~697 MB）：

```bash
# 下载默认高精度模型 PP-FormulaNet+ L（中国大陆加 --mirror）
easycopytex download --mirror

# 按需下载备选模型 TexTeller，或一次下载全部模型
easycopytex download --model texteller --mirror
easycopytex download --model all --mirror
```

可选：对 `PP-FormulaNet+ L` 或 `TexTeller` 生成动态 INT8 量化编码器（可在启动时设置 `ECT_PRECISION=int8` 启用）：

```bash
easycopytex quantize --model-dir models/pp_formulanet
# 或: easycopytex quantize --model-dir models/texteller
```

### 3. 启动 Web 服务

```bash
easycopytex serve
# 或指定启动引擎: easycopytex serve --engine texteller
```

启动后在浏览器打开 `http://127.0.0.1:8000` 即可使用（API 文档位于 `http://127.0.0.1:8000/api/docs`）。

### 4. 命令行识别与「截图即进 Word」监听

```bash
# 识别图片，开启清晰度增强，并复制结果到剪贴板
easycopytex recognize formula.png --enhance --copy

# 使用 Word 原生 MathML 格式直接复制
easycopytex recognize formula.png --format word --copy

# 后台监听系统剪贴板：截图后自动识别并将 Word 原生 MathML 写入剪贴板
easycopytex watch --format word
```

### 5. 视觉大模型 VLM（可选）

可在 Web UI 顶栏点击 **「VLM 设置」**（支持 Ollama 本地 `qwen2.5vl:7b`、阿里云百炼、SiliconFlow、OpenRouter 一键预设），或通过环境变量配置服务端默认 VLM：

```bash
ECT_VLM_BASE_URL=http://127.0.0.1:11434/v1
ECT_VLM_MODEL=qwen2.5vl:7b
ECT_VLM_API_KEY=
```

---

## 如何直接粘贴到 Word / WPS / MathType

1. 在页面中上传或 `Ctrl+V` 粘贴公式截图，等待识别与实时预览完成。
2. 点击主按钮 **「复制到 Word (推荐)」**（或按快捷键 `Ctrl+Shift+C`）。
3. 切换到 **Microsoft Word**、**WPS Office** 或 **MathType**，直接按 `Ctrl+V` 粘贴即可生成**可编辑的原生公式对象**。
   - **如果 Word 粘贴成了纯文本代码**：在 Word「文件 → 选项 → 高级 → 剪切、复制和粘贴」中确认「从其他程序粘贴」为「保留源格式」或「合并格式」，或在粘贴浮标中选择「只保留文本」（Word 会自动将剪贴板中的 MathML 解析为公式）。
   - **向 PowerPoint / OneNote 粘贴**：可使用 **「Word 富文本 (OMML)」**（在 `localhost` 或 HTTPS 域名下支持写入富文本剪贴板）。
   - **批量整理公式**：点击 **「导出 .docx」** 或历史面板 **「全部导出 .docx」**，直接下载包含所有原生公式的 Word 文档。

---

## Docker 部署

先将模型下载到 `./models/pp_formulanet`（或 `./models/texteller`），容器中通过 `ECT_MODELS_ROOT=/models` 自动加载：

```bash
easycopytex download --model pp_formulanet --mirror
docker compose up -d --build
```

如需在公网域名启用 HTTPS（推荐，浏览器允许完整 `ClipboardItem` 富文本 OMML 写入），可参考 [deploy/nginx.conf.example](deploy/nginx.conf.example) 配置反向代理，并参考 [.env.example](.env.example) 设置 `ECT_API_KEYS`、`ECT_RATE_LIMIT` 等参数；GPU 容器构建见 [deploy/Dockerfile.gpu](deploy/Dockerfile.gpu)。

---

## REST API 示例

### `curl` 上传图片识别

```bash
curl -X POST http://127.0.0.1:8000/api/recognize \
  -F "file=@web/samples/gaussian.png" \
  -F "beams=1"
```

返回示例：

```json
{
  "latex": "\\int_{0}^{\\infty} e^{-x^{2}} dx= \\frac{ \\sqrt{ \\pi}}{2}",
  "confidence": 0.9273,
  "tokens": 27,
  "elapsed_ms": 1420.5
}
```

### Python 调用

```python
import requests

with open("web/samples/gaussian.png", "rb") as f:
    r = requests.post("http://127.0.0.1:8000/api/recognize", files={"file": f})
print(r.json()["latex"])
```

---

## 项目架构

```mermaid
flowchart LR
    In["截图 / 剪贴板 / 拖拽上传"] --> Pre["智能预处理: 暗黑反色 / 裁边 / 2x 二值化增强"]
    Pre --> Mgr["EngineManager 多引擎调度"]
    Mgr --> PP["PP-FormulaNet+ L 768px (ONNX)"]
    Mgr --> TT["TexTeller 448px (ONNX)"]
    Mgr --> VLM["OpenAI 兼容 VLM API"]
    PP --> Post["LaTeX 语法校验 & 自动增强重试"]
    TT --> Post
    VLM --> Post
    Post --> Out["Word 原生 MathML / OMML / .docx / LaTeX"]
```

```text
EasyCopyTex/
├── easycopytex/
│   ├── cli.py                  # serve / download / quantize / recognize / watch
│   ├── desktop.py              # 桌面应用入口（内嵌服务 + 应用窗口 + 托盘截图监听）
│   ├── config.py               # 多模型路径 (ECT_MODELS_ROOT) 与环境变量配置
│   ├── download.py             # 多模型目录 + 多线程断点下载器（支持 hf-mirror）
│   ├── mathml.py               # Python 端 LaTeX → Word 原生 MathML 规范化 (<mrow>)
│   ├── watcher.py              # OS 剪贴板截图后台监听器 + 自动写 Word 公式
│   ├── quantize.py             # ONNX 动态 INT8 量化工具
│   ├── engine/
│   │   ├── base.py             # 统一引擎协议与 Prediction 数据结构
│   │   ├── preprocess.py       # 透明图合成、暗黑反色、2x 二值化增强与双规格归一化
│   │   ├── pp_formulanet.py    # 默认 PP-FormulaNet+ L (768x768) 纯 ONNX 引擎
│   │   ├── texteller_onnx.py   # TexTeller (448x448) ViT+TrOCR KV-Cache ONNX 引擎
│   │   ├── vlm.py              # OpenAI 兼容视觉大模型客户端 (Ollama/Qwen-VL 等)
│   │   ├── registry.py         # EngineManager 多模型热切换与语法自愈自动重试
│   │   └── postprocess.py      # LaTeX 语法检查/修复、样式清理与 Web 化
│   └── server/app.py           # FastAPI 服务（多模型/VLM/本地剪贴板监听 API + 静态托管）
├── web/                        # 零构建前端：引擎切换、截图同步、MathJax、Word/OMML/.docx
├── packaging/                  # PyInstaller 桌面端打包配置
├── deploy/                     # GPU Dockerfile 与 Nginx HTTPS 反向代理示例
├── tests/                      # pytest 单元测试/集成测试 + Node.js Word 导出校验
├── scripts/                    # build_app.py（构建发布包）与 benchmark.py（精度测试）
├── Dockerfile / docker-compose.yml
└── LICENSE / THIRD_PARTY_NOTICES.md
```

---

## 版本迭代历程

完整更新记录见 [CHANGELOG.md](CHANGELOG.md) 与 [GitHub Releases](https://github.com/xdd77/EasyCopyTex/releases)。

| 版本 | 日期 | 核心迭代内容 |
| :--- | :---: | :--- |
| **`v2.5.2`** | 2027-01-01 | 网页版新增 **高精度旗舰 `PP-FormulaNet+ L`（768px INT8，~294 MB）同源直连下载**，并升级 **4 路并发分片 + 断点续下** |
| **`v2.5.1`** | 2027-01-01 | 修复大陆地区网页版权重 `Failed to fetch` / CORS 拦截（改为 GitHub Pages 同源分片直连 + WebGPU 异步张量读取） |
| **`v2.5.0`** | 2026-12-31 | 新增 **零服务器纯浏览器在线网页版**（GitHub Pages，`ONNX Runtime Web` + `PP-FormulaNet+ S` 234 MB 默认 / `PP-FormulaNet+ L` / 本地导入权重 / 0 MB VLM / Cache API 一键清缓存），升级统一取景框 `Σ` 品牌 Logo，切换相对路径并优化滑动滑块同步响应 |
| **`v2.4.0`** | 2026-12-31 | 全站按钮与图标精细化（内联 SVG 精灵、微高光质感、三组统一滑动分段控件、内嵌监听开关、代码抽屉一键复制与侧栏快捷 `TeX` 按钮）；桌面发行包瘦身 `-12.6%`（`53.51 MB` → `46.79 MB`），演示 GIF 瘦身 `-85.2%`（`353 KB`） |
| **`v2.3.0`** | 2026-12-31 | 极简高效分栏工作台重构（左侧毛玻璃侧栏 + 点阵画布 + 悬浮玻璃操作坞 + 深色代码抽屉 + 对照/专注视图），修复托盘通知回调与 data-URL 解码 |
| **`v2.2.0`** | 2026-12-30 | 极简 UI 重塑、磨砂玻璃与弹簧微动效、扫描光束反馈、`Ctrl+K` 命令面板、原图对比/缩放、实时 LaTeX 校验与排版清理、历史搜索与星标置顶 |
| **`v2.1.0`** | 2026-12-18 | 全局截图快捷键 `Alt+Shift+S`、桌面通知、`tidy_latex` 排版清理、通用 INT8 量化、压缩包临时目录防误点保护 |
| **`v2.0.0`** | 2026-12-17 | 默认升级 `PP-FormulaNet+ L (768px)`，新增多引擎管理、VLM 大模型、后台「截图自动进 Word」、图像 `2x` 增强与语法自愈重试 |
| **`v1.0.1`** | 2026-12-17 | 规范 Word 积分/求和号 MathML `<mrow>` 结构，消除 n-ary 符号后的空位虚框（`⬚`） |
| **`v1.0.0`** | 2026-12-10 | 首个开源正式版：纯 ONNX `TexTeller` 引擎、Web UI、FastAPI、CLI、Docker 与三平台免安装桌面端 |

---

## 开源协议与致谢

- 本项目源码以 **Apache License 2.0** 开源（见 [LICENSE](LICENSE)）。
- 第三方组件许可与声明详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，衷心感谢 [PaddleOCR PP-FormulaNet](https://github.com/PaddlePaddle/PaddleOCR)（Apache-2.0）、[TexTeller](https://github.com/OleehyO/TexTeller)（Apache-2.0）、[MathJax](https://github.com/mathjax/MathJax)（Apache-2.0）、[mathml2omml](https://github.com/fiduswriter/mathml2omml)（LGPL-3.0-or-later）及 [latex2mathml](https://github.com/roniemartinez/latex2mathml)（MIT）的贡献。
