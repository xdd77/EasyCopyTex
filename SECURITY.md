# Security Policy

## Architecture Privacy & Security Guarantees

- **100% Offline Local Inference**: Default ONNX models (`PP-FormulaNet+ L` and `TexTeller`) run completely locally on CPU or GPU; no formula images leave your machine unless you explicitly configure an external VLM endpoint.
- **Browser-Only VLM Credentials**: When using an OpenAI-compatible VLM API in the Web UI, API keys are stored solely in your browser's `localStorage` and forwarded only during recognition requests.
- **Localhost Clipboard Guard**: Background clipboard monitoring endpoints (`/api/watch/status`, `/api/watch/toggle`) enforce a strict localhost check and return `HTTP 403` for non-local / proxied remote clients.

## Reporting a Vulnerability

If you discover a security issue in EasyCopyTex (such as a path traversal, SSRF, XSS, or authentication bypass), please **do not** open a public GitHub issue with exploit details.

Instead, report it privately via [GitHub Security Advisories](https://github.com/xdd77/EasyCopyTex/security/advisories/new) or contact the maintainer directly via GitHub. We will acknowledge receipt and release a patched version as quickly as possible.
