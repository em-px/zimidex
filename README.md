# ZIMidex

💻 **ZIMidex** is a self-hosted web application for managing and searching local [ZIM](https://openzim.org/) archives. It runs as a Docker Compose service and is designed for a home server or private LAN.

## 🖥️ Screenshots

These are real captures of the current application. Screens are arranged in two columns on desktop.

| Library / Dashboard | Archive Catalog |
| --- | --- |
| ![ZIMidex library home view showing the empty-state prompt and catalog action](screenshots/library.png) | ![Archive catalog with search and filters above a grid of available ZIM archives](screenshots/catalog.png) |
| **Web Archiver** | **Downloads** |
| ![Web Archiver form showing website capture and crawl configuration options](screenshots/archiver.png) | ![Downloads page showing the current empty state and catalog action](screenshots/downloads.png) |

| Settings |
| --- |
| ![Settings page with language, appearance, accent color, and storage options](screenshots/settings.png) |

**More screenshots pending:** Global Search, ZIM Reader, and OCR / Indexing. The current library has no downloaded ZIM archives, so there is no genuine reader or OCR/indexing content to capture yet.

## ✨ Features

- 📚 Browse the Kiwix catalog and manage ZIM downloads.
- 📖 Read locally available ZIM content in a browser.
- 🔎 Search across installed archives, including an incremental local text/OCR index.
- 🔤 Run local OCR with Tesseract (German and English language data included in the image).
- 🌐 Optionally archive websites locally with the web archiver.
- 💾 Keep application state, the search index, and downloads in persistent Docker volumes.
- 🌍 English is the default interface language; German, Russian, Spanish, French, Chinese, and Hebrew are also available. Hebrew uses a right-to-left layout.

## ⚙️ Requirements

- 🐳 Docker Engine and Docker Compose v2.
- 🖥️ A home server or other host with enough storage for the ZIM archives you choose to manage.
- 🌐 Internet access during the initial image build and when using the online catalog or web archiver. Reading local archives and searching their indexed content are local operations.

## 🚀 Quick start

Clone the repository, then create the two external volumes expected by the supplied Compose file:

```sh
git clone <repository-url> zimidex
cd zimidex
docker volume create zim-bibliothek-files
docker volume create zim-bibliothek-data
docker compose build
docker compose up -d --no-build
```

Open `http://<server-ip>:3100` in a browser. The first build downloads the pinned Kiwix tools and installs the application dependencies, Chromium, and OCR packages; `--no-build` is intended for subsequent starts after an image has already been built.

The default Compose file mounts the archive volume read-only at `/zim`, the writable import volume at `/imports`, and persistent application state at `/data`. To use a host directory for existing ZIM files instead, replace the `zim-bibliothek-files:/zim:ro` entry in `docker-compose.yml` with a host bind mount, for example:

```yaml
- /path/to/your/zim-files:/zim:ro
```

⚠️ Do not mount the original archive directory writable. ZIMidex does not need write access to scan or read it.

## 🛠️ Development: live source files

`docker-compose.override.yml` mounts `./app` read-only into the container. After the image has been built once, start or recreate the service without rebuilding:

```sh
docker compose up -d --no-build
```

Frontend changes under `app/static/` are served from the mounted source and appear after refreshing the browser. Restart the service after changing Python files:

```sh
docker compose restart zim-bibliothek
```

## 🔧 Configuration

The primary configuration is in `docker-compose.yml`:

| Setting | Purpose |
| --- | --- |
| `3100:3100` | Host and container HTTP port (change the left side to use another host port). |
| `PUID` / `PGID` | User and group IDs used for writable application/import data. |
| `AUTO_UPDATE` / `UPDATE_HOUR` | Enable catalog update checks and choose the daily check hour (0–23). |
| `MAX_DOWNLOADS` | Maximum number of concurrent ZIM downloads. |
| `MIN_FREE_GB` | Free-space reserve used by download management. |
| `DEFAULT_LANGUAGES` | Default Kiwix catalog language codes. |
| `ARCHIVER_ENABLED` | Enable or disable the optional web archiver. |
| `OCR_LANGUAGES` | Tesseract language codes; the image includes `deu` and `eng`. |

After changing Compose settings, apply them with `docker compose up -d --no-build` when the image already exists. View service logs with `docker compose logs -f zim-bibliothek`.

## 💾 Data and security

- 📂 `/zim` is read-only. Original archives are not modified or deleted by the application.
- 📥 `/imports` is writable and holds managed catalog downloads.
- 🗄️ `/data` stores persistent application state and the local search index.
- 🔒 The service has no user login. Keep it on a trusted LAN and do not expose its port directly to the public internet. Anyone who can reach the app can use its management functions.
- 🛡️ Back up the persistent `/data` volume and any separately managed ZIM/import volumes according to your needs.

## 📁 Project layout

```text
app/                         Backend, search/indexing code, and static web UI
Dockerfile                   Container image and runtime dependencies
docker-compose.yml           Primary service and volume configuration
docker-compose.override.yml  Read-only live source mount for local development
entrypoint.sh                Container startup and non-root runtime setup
requirements.txt             Python dependencies
```

## 🔗 Third-party components

- [kiwix-tools](https://github.com/kiwix/kiwix-tools) — GPL-3.0
- [aiohttp](https://github.com/aio-libs/aiohttp) — Apache-2.0
- [Instrument Sans](https://github.com/Instrument/instrument-sans) — SIL Open Font License 1.1

📜 Review the license terms of these components and their dependencies when redistributing the project or its container image.
