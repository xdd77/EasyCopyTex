# EasyCopyTex

[English README](README_EN.md)

**EasyCopyTex** 是一个面向日常科研写作与工程文档的**开源数学公式识别（Image-to-LaTeX / Word）系统**。  
它基于开源的 [TexTeller](https://github.com/OleehyO/TexTeller)（Apache-2.0）视觉编码器-解码器模型，通过纯 **ONNX Runtime** 引擎实现轻量化高精度推理（无需在生产环境安装 PyTorch / transformers），并提供与 **SimpleTex** 相似的开箱即用 Web 工作台，支持**一键直接复制到 Microsoft Word / WPS Office / MathType 原生可编辑公式**以及**导出 `.docx`**，彻底替代手敲或付费 MathType 流程。

---

## 核心特性

- **高精度公式识别**：支持印刷体、复杂分式/积分/矩阵/多行 `cases`/`aligned`、扫描件与手写公式；内置空白边框裁切、透明 PNG 合成与深色模式截图自动反色。
- **一键直接复制到 Word（替代 MathType）**：
  - **复制到 Word (推荐)**（快捷键 `Ctrl+Shift+C`）：生成干净的标准 Presentation MathML，在 Microsoft Word、WPS Office、MathType 中按 `Ctrl+V` 即可直接变成**可双击编辑的原生公式对象**。
  - **Word 富文本 (OMML)**：基于 `mathml2omml` 在浏览器端本地转换为 Office Math Markup Language，适合 PowerPoint / OneNote / Word 富文本粘贴。
  - **原生 `.docx` 导出**：零外部依赖纯前端打包 `.docx`，内置 `<m:oMathPara>` 原生公式，支持单个或历史记录批量导出。
- **零外部 CDN、100% 本地闭环**：MathJax 3 (`tex-svg-full.js`) 与 `mathml2omml` 均随项目本地托管，内网/离线环境完整可用。
- **高效交互体验**：
  - 全局 `Ctrl+V` 直接粘贴截图（配合 `Win+Shift+S` / `Cmd+Ctrl+Shift+4`）。
  - 图片拖拽框选局部裁切识别、批量多图队列识别、LaTeX 源码实时编辑渲染与常用模板快捷插入。
  - 中英文界面切换、浅色/深色主题、本地历史记录与 Markdown 批量导出。
- **CLI 与剪贴板后台监听 (`watch`)**：终端命令直接识别图片或后台监听系统截图剪贴板，自动识别并回写剪贴板。
- **生产级服务与容器部署**：FastAPI + Swagger API (`/api/docs`)、API Key 鉴权、滑动窗口限流、上传大小保护、CPU 与 NVIDIA GPU Dockerfile。

---

## 与 SimpleTex / MathType 对比

| 特性 | EasyCopyTex (本项目) | SimpleTex | MathType |
| :--- | :--- | :--- | :--- |
| 开源协议 | **Apache-2.0 完全开源** | 闭源免费额度 / 商业版 | 商业付费软件 |
| 部署方式 | **本地 / 内网 / Docker 私有化** | 云端 / 客户端 | 桌面插件 |
| 运行时依赖 | **纯 ONNX Runtime**（无 PyTorch） | 闭源服务端 | 桌面安装包 |
| 复制到 Word 原生公式 | **支持**（MathML / OMML / `.docx`） | 支持 | 原生支持 |
| 手写 / 印刷 / 矩阵识别 | **支持**（TexTeller 端到端模型） | 支持 | 主要依赖手动或基础 OCR |
| 暗黑截图 / 透明图 / 框选裁切 | **内置自动处理** | 部分支持 | — |
| REST API & 鉴权限流 | **开箱即用 (`/api/docs`)** | 付费 API | 无 |

---

## 实测精度与推理性能

在公开基准数据集 [`linxy/LaTeX_OCR`](https://huggingface.co/datasets/linxy/LaTeX_OCR) 上，使用本项目的纯 ONNX Runtime 推理引擎（CPU 实测）结果如下：

| 测试集 | 样本数 | 推理配置 | Exact Match (标准化后) | 1-NED (字符相似度) | 平均耗时 (CPU) |
| :--- | :---: | :--- | :---: | :---: | :---: |
| `printed_full` | 100 | FP32, Greedy (`beams=1`) | 53.0% | **94.1%** | 2683 ms/img |
| `printed_small` | 30 | FP32, Greedy (`beams=1`) | **63.3%** | **93.2%** | 2679 ms/img |
| `printed_small` | 30 | FP32, Beam (`beams=3`) | 56.7% | 93.0% | 6782 ms/img |
| `printed_small` | 30 | INT8 Encoder + Decoder (`beams=1`) | 56.7% | 92.8% | 2549 ms/img |
| `handwritten` | 70 | FP32, Greedy (`beams=1`) | **100.0%** | **100.0%** | 1970 ms/img |

> 注：`printed_full` / `printed_small` 中的部分非 Exact 样本属于等价写法差异（如 `\lbrace` 与 `\{`、`\begin{array}` 与 `\begin{matrix}`、`\bigtriangleup` 与 `\triangle`）。默认采用 **FP32 + `beams=1`** 以兼顾最高精度与最快速度；在支持 CUDA 的 GPU 上运行 `onnxruntime-gpu` 可进一步将单图延迟降至百毫秒级。

---

## 快速开始

### 方式一：直接下载免安装桌面应用（推荐普通用户）

无需配置 Python 环境，从 **GitHub Releases** 下载对应平台的压缩包（例如 `EasyCopyTex-v1.0.0-win64.zip`）：

1. 解压后双击 **`EasyCopyTex.exe`**（后台驻留系统托盘，自动打开独立应用窗口）。
2. 首次打开会提示下载一次 TexTeller 模型权重（约 1.2 GB），点击 **「中国大陆加速下载 (hf-mirror)」** 或 **「Hugging Face 官方下载」**，完成后即可永久离线使用。
3. 截图后 `Ctrl+V` 粘贴识别，点击 **「复制到 Word (推荐)」**，在 Word / WPS / MathType 中按 `Ctrl+V` 即可得到原生公式。

> 自行打包桌面应用可执行：`pip install -e ".[desktop]"` 后运行 `python scripts/build_app.py`（产物输出至 `release/`）。

### 方式二：源码安装运行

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

支持多线程断点续传，并内置国内镜像支持（`--mirror` 使用 `hf-mirror.com`）：

```bash
# 国际网络
easycopytex download

# 中国大陆网络推荐
easycopytex download --mirror
```

可选：生成动态 INT8 量化编码器（`encoder_model.onnx` 从 344 MB 压缩至 89 MB，如需启用可在启动时设置 `ECT_PRECISION=int8`）：

```bash
easycopytex quantize
```

### 3. 启动 Web 服务

```bash
easycopytex serve
```

启动后在浏览器打开 `http://127.0.0.1:8000` 即可使用（API 文档位于 `http://127.0.0.1:8000/api/docs`）。

### 4. 命令行识别与剪贴板监听（可选）

```bash
# 识别单张或多张图片，并直接复制结果到剪贴板
easycopytex recognize formula.png --copy

# 后台监听系统剪贴板：用 Win+Shift+S / 微信 / QQ 截图后自动识别并复制 LaTeX
easycopytex watch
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

先下载模型到 `./models/texteller`，然后直接启动：

```bash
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

```text
EasyCopyTex/
├── easycopytex/
│   ├── cli.py                  # serve / download / quantize / recognize / watch
│   ├── desktop.py              # 桌面应用入口（内嵌服务 + 应用窗口 + 系统托盘）
│   ├── config.py               # 路径解析与环境变量配置
│   ├── download.py             # 多线程断点下载器（支持 hf-mirror）
│   ├── quantize.py             # ONNX 动态 INT8 量化工具
│   ├── engine/
│   │   ├── preprocess.py       # 透明图合成、暗黑反色、裁边与 448x448 归一化
│   │   ├── texteller_onnx.py   # 纯 ONNX Runtime ViT+TrOCR KV-Cache 推理（Greedy / Beam）
│   │   └── postprocess.py      # LaTeX Web 化、样式清理与环境缩进
│   └── server/app.py           # FastAPI 服务（鉴权、限流、批量、模型引导与静态托管）
├── web/                        # 零构建前端：裁切、MathJax 渲染、MathML/OMML 粘贴、.docx 导出
├── packaging/                  # PyInstaller 桌面端打包配置
├── deploy/                     # GPU Dockerfile 与 Nginx HTTPS 反向代理示例
├── tests/                      # pytest 单元测试/集成测试 + Node.js Word 导出校验
├── scripts/                    # build_app.py（构建发布包）与 benchmark.py（精度测试）
├── Dockerfile / docker-compose.yml
└── LICENSE / THIRD_PARTY_NOTICES.md
```

---

## 开源协议与致谢

- 本项目源码以 **Apache License 2.0** 开源（见 [LICENSE](LICENSE)）。
- 第三方组件许可与声明详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，衷心感谢 [TexTeller](https://github.com/OleehyO/TexTeller)（Apache-2.0）、[MathJax](https://github.com/mathjax/MathJax)（Apache-2.0）及 [mathml2omml](https://github.com/fiduswriter/mathml2omml)（LGPL-3.0-or-later）的贡献。
