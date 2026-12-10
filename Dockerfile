FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TABLENS_HOST=127.0.0.1 \
    TABLENS_PORT=38471

WORKDIR /app

COPY pyproject.toml README.md LICENSE ./
COPY server ./server

RUN pip install --no-cache-dir . \
    && useradd --create-home --shell /usr/sbin/nologin tablens

USER tablens

ENTRYPOINT ["tablens-mcp"]
