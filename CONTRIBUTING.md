# Contributing to EasyCopyTex

Thank you for your interest in contributing to EasyCopyTex!

## Development Setup

```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux / macOS: source .venv/bin/activate
pip install -e ".[dev,desktop]"
easycopytex download --mirror   # or without --mirror outside mainland China
```

## Running Tests

```bash
pytest -v
node tests/test_word_export.mjs
```

## Packaging Desktop App

```bash
python scripts/build_app.py
```

## Pull Request Guidelines
- Keep changes focused and include tests for new backend or Word-export behavior.
- Avoid introducing external CDN dependencies in `web/` — keep the frontend 100% self-hosted.
- Ensure `pytest -v` and `node tests/test_word_export.mjs` pass before opening a PR.
