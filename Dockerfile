FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ECT_MODELS_ROOT=/models \
    ECT_DEFAULT_ENGINE=pp_formulanet \
    ECT_HOST=0.0.0.0 \
    ECT_PORT=8000

WORKDIR /app

COPY pyproject.toml README.md LICENSE ./
COPY easycopytex ./easycopytex
COPY web ./web
COPY third_party_licenses ./third_party_licenses

RUN pip install --no-cache-dir . \
    && useradd -m -u 1000 appuser \
    && mkdir -p /models \
    && chown -R appuser:appuser /app /models

USER appuser
VOLUME ["/models"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:8000/api/health', timeout=4)"

CMD ["easycopytex", "serve"]
