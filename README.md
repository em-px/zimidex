<p align="center">
  <img src="app/static/zimidex-logo.png" alt="ZIMidex logo" width="180">
</p>

# 💻 ZIMidex
**Your personal library for ZIM archives.**

ZIMidex is a self-hosted web application for managing, downloading, reading, and searching local [ZIM archives](https://openzim.org/). Run it on your own server with Docker Compose and access your archive library through a modern web interface.

🌐 **Web Interface:** `http://your-server-ip:3100`
🐳 **Docker Image:** `ghcr.io/em-px/zimidex:latest`

## ✨ Features

- 📚 **Archive Library** – Manage and organize your local ZIM archives.
- 🌍 **Online Catalog** – Browse the Kiwix catalog and download ZIM archives.
- 📖 **Built-in Reader** – Read your archives directly in your browser.
- 🔎 **Full-Text Search** – Search installed archives with a local incremental search index.
- 🔤 **OCR Support** – Extract searchable text from scanned content using Tesseract.
- 🌐 **Web Archiver** – Optionally capture websites and save them as local archives.
- 💾 **Persistent Storage** – Keep settings, downloads, and the search index across container updates.
- 🌎 **Multilingual Interface** – English, German, Russian, Spanish, French, Chinese, and Hebrew.
- 🔒 **Self-Hosted** – Your archive library and application data stay on your own server.

## 🖥️ Screenshots

| Library / Dashboard | Archive Catalog |
| --- | --- |
| ![ZIMidex library dashboard](screenshots/library.png) | ![Archive catalog with search and filters](screenshots/catalog.png) |

| Web Archiver | Downloads |
| --- | --- |
| ![Web Archiver configuration](screenshots/archiver.png) | ![Archive downloads view](screenshots/downloads.png) |

| Settings |
| --- |
| ![ZIMidex settings](screenshots/settings.png) |

## ⚙️ Requirements

- 🐳 Docker Engine
- 🧩 Docker Compose v2
- 💻 Linux, Windows, macOS, or another Docker-compatible host
- 💾 Sufficient storage for your ZIM archives
- 🌐 Internet access for catalog browsing, downloads, and web archiving

**Supported image architectures:** `linux/amd64` and `linux/arm64`.

## 🚀 Installation

### Option 1: Docker Compose (recommended)

Download the production Compose file:

```sh
curl -fsSL https://raw.githubusercontent.com/em-px/zimidex/main/docker-compose.production.yml -o docker-compose.yml
```

Start ZIMidex:

```sh
docker compose pull
docker compose up -d
```

Open `http://your-server-ip:3100` in your browser. No local build or source checkout is required. Docker pulls the matching image for your system architecture.

### Option 2: Manual Docker Compose setup

Create a `docker-compose.yml`:

```yaml
services:
  zimidex:
    image: ghcr.io/em-px/zimidex:latest
    container_name: zimidex
    restart: unless-stopped
    ports:
      - "3100:3100"
    shm_size: 1gb
    environment:
      TZ: Europe/Berlin
      PUID: 1000
      PGID: 1000
    volumes:
      - ./zim:/zim:ro
      - ./imports:/imports
      - ./data:/data
```

Start the container:

```sh
docker compose up -d
```

## 📂 Storage & Volumes

| Container path | Purpose | Access |
| --- | --- | --- |
| `/zim` | Existing ZIM archives | Read-only |
| `/imports` | Downloaded and imported archives | Read/write |
| `/data` | Settings, metadata, and search index | Read/write |

Docker-managed volumes are used by default in the supplied production Compose file. You can use regular host directories instead by changing the volume mappings.

⚠️ **Important:** Always mount your original ZIM archive directory as read-only (`/zim:ro`). ZIMidex does not need write access to original archives.

## 🔧 Configuration

The following environment variables can be configured in Docker Compose:

| Variable | Default | Description |
| --- | --- | --- |
| `TZ` | `Europe/Berlin` | Container timezone |
| `PUID` | `1000` | User ID for file permissions |
| `PGID` | `1000` | Group ID for file permissions |
| `AUTO_UPDATE` | `true` | Default for automatic installed-archive updates (overridden by Settings) |
| `ARCHIVER_ENABLED` | `true` | Enable the web archiver |
| `UPDATE_HOUR` | `3` | Legacy setting; update frequency is configured in Settings |
| `MAX_DOWNLOADS` | `2` | Maximum concurrent downloads |
| `MIN_FREE_GB` | `5` | Minimum reserved free disk space |
| `DEFAULT_LANGUAGES` | `deu,eng` | Default catalog languages |
| `OCR_LANGUAGES` | `deu+eng` | OCR language configuration |
| `OCR_WORKERS` | `1` | Number of OCR workers |
| `PORT_PUBLISH` | `3100` | Host-side web interface port |

German and English OCR language data are included in the Docker image by default.

## 🔄 Updating

Update ZIMidex to the latest image:

```sh
docker compose pull
docker compose up -d
```

Persistent data and downloaded archives remain intact. To use a specific release, replace `latest` with the desired version tag, for example `ghcr.io/em-px/zimidex:1.0.0`.

The GitHub Actions workflow publishes `latest` for pushes to `main` and version tags, version tags such as `1.0.0` and `1.0` for Git tags like `v1.0.0`, and a short commit tag such as `sha-abc1234` for each build.

## 💾 Backup & Restore

We recommend backing up:

- 🗄️ `/data` – Application settings, metadata, and search index.
- 📥 `/imports` – Downloaded archives you want to keep.
- 📚 `/zim` – Your original ZIM archive collection.

Always stop the application before creating a consistent volume backup. ⚠️ Never use `docker compose down -v` for regular updates or backups, because it removes Compose-managed volumes.

The production Compose file reuses the established volume names `zim-bibliothek-data`, `zim-bibliothek_zim-bibliothek-imports`, and `zim-bibliothek-files` to avoid silently switching an existing installation to empty volumes.

## 🛠️ Troubleshooting

**Container does not start**

```sh
docker compose logs -f
```

**Permission problems**

- Check the ownership of mounted directories.
- Adjust `PUID` and `PGID` to match your host user.

**Web Archiver issues**

- Ensure sufficient shared memory is available. The recommended configuration uses `shm_size: 1gb`.

**OCR language errors**

- The default image includes German (`deu`) and English (`eng`) language data.

**Missing archives or settings after an update**

- Check that persistent volumes are still correctly mounted.
- Avoid deleting volumes when recreating containers.

## 🔒 Security

ZIMidex currently does not include built-in user authentication.

- Only expose the application to trusted networks.
- Do not expose port `3100` directly to the public internet.
- Use a VPN or an appropriately secured reverse proxy for remote access.
- Keep your Docker installation and images up to date.

## 👨‍💻 Development

Clone the repository:

```sh
git clone https://github.com/em-px/zimidex.git
cd zimidex
```

The default `docker-compose.yml` uses the published GHCR image. In a repository checkout, Compose automatically loads `docker-compose.override.yml`, which mounts `./app` read-only into the container. Start without a local build:

```sh
docker compose up -d --no-build
```

- Frontend changes under `app/static/` become visible after refreshing the browser.
- Restart the container after changing Python files:

```sh
docker compose restart zim-bibliothek
```

For a production deployment without a source-code mount, use `docker-compose.production.yml` explicitly.

## 🧩 Technologies

- 🐍 Python and aiohttp
- 📚 Kiwix Tools
- 🔎 SQLite with FTS5
- 🌐 Playwright and Chromium
- 🔤 Tesseract OCR
- 📄 Poppler
- 🐳 Docker and Docker Compose

## 📜 Third-Party Licenses

- [kiwix-tools](https://github.com/kiwix/kiwix-tools) – GPL-3.0
- [aiohttp](https://github.com/aio-libs/aiohttp) – Apache-2.0
- [Instrument Sans](https://github.com/Instrument/instrument-sans) – SIL Open Font License 1.1

Please review the applicable licenses before redistributing the project or its container image.

---

<p align="center">💚 <strong>ZIMidex – Your knowledge. Your server. Your library.</strong></p>
