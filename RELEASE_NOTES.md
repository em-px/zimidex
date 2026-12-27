# ZIMidex 1.0.0

First public production release of ZIMidex.

## Highlights

- Self-hosted Docker application for managing and reading local ZIM archives.
- Kiwix-powered archive serving and catalog/download management.
- SQLite FTS5 global search with local text extraction and Tesseract OCR.
- Optional local web archiver powered by Playwright and Chromium.
- Persistent application state, import storage, and read-only original archive storage.
- English, German, Russian, Spanish, French, Chinese, and Hebrew UI languages.
- Published multi-architecture container image for `linux/amd64` and `linux/arm64`.

## Install

Use the ready-to-run [`docker-compose.production.yml`](https://github.com/em-px/zimidex/blob/v1.0.0/docker-compose.production.yml) with Docker Compose, ZimaOS, Unraid, CasaOS, or Portainer. The prebuilt image is `ghcr.io/em-px/zimidex:latest`; no local build or repository clone is required.

```sh
docker compose -f docker-compose.production.yml pull
docker compose -f docker-compose.production.yml up -d
```

The service is available at `http://<server-ip>:3100`. Keep `/zim` read-only and preserve the declared Docker volumes when updating.
