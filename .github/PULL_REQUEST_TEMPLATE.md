## Summary

<!-- Describe what this PR changes and why -->

## Checklist

- [ ] Code follows the existing project structure without extra runtime bloat (no PyTorch / PaddlePaddle / OpenCV runtime dependencies)
- [ ] All tests pass locally (`pytest -v` and `node tests/test_word_export.mjs`)
- [ ] No UTF-8 BOMs or temporary/model artifacts (`models/`, `release/`, `dist/`, `.env`) are included
- [ ] Documentation (`README.md`, `README_EN.md`, `CHANGELOG.md`) updated if user-facing behavior changed
