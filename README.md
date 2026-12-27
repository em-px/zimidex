# ZIMidex

ZIMidex is a self-hosted web application for managing, reading, and searching local [ZIM archives](https://openzim.org/). It runs in Docker and is intended for a home server or private network. The production image is published at `ghcr.io/em-px/zimidex`; installing it does not require cloning this repository or building an image locally.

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



## Features

- Browse the Kiwix catalog and manage ZIM downloads.
- Read locally available ZIM content in a browser.
- Search installed archives, including an incremental local full-text/OCR index.
- Run local OCR with Tesseract. German and English data are included in the image.
- Optionally archive websites locally with the web archiver.
- Persist application state, the search index, and downloaded archives in Docker volumes.
- English is the default interface language; German, Russian, Spanish, French, Chinese, and Hebrew are also available. Hebrew uses a right-to-left layout.

## Install on ZimaOS

1. Open the custom application / Compose installation screen in ZimaOS.
2. Paste the production Compose YAML below (or import `docker-compose.production.yml` from this repository).
3. If you want host folders instead of Docker-managed volumes, replace the three volume source names with your ZimaOS paths. Use a read-only mount for the ZIM archive folder. Example:

   ```yaml
   volumes:
     - /DATA/zimidex/zim:/zim:ro
     - /DATA/zimidex/imports:/imports
     - /DATA/zimidex/data:/data
   ```

4. Deploy the application and open `http://<server-ip>:3100`.

The named volumes in the supplied production file are automatically created if absent. For bind mounts, create the host folders first and ensure the configured `PUID`/`PGID` can access them. **Never mount the original archive directory writable.**

## Install with Docker Compose

Download the single production YAML file (no Git installation or repository clone is needed):

```sh
curl -fsSL https://raw.githubusercontent.com/em-px/zimidex/main/docker-compose.production.yml -o docker-compose.production.yml
docker compose -f docker-compose.production.yml pull
docker compose -f docker-compose.production.yml up -d
```

Open `http://<server-ip>:3100`. This uses the prebuilt GHCR image; no source checkout or local build is needed. The image contains Python dependencies, Kiwix tools, Chromium/Playwright, Tesseract with German and English language data, and Poppler.

### Storage paths and volumes

The production file uses Docker-managed volumes by default:

| Container path | Purpose | Access |
| --- | --- | --- |
| `/zim` | Existing original ZIM archives | Read-only |
| `/imports` | Catalog downloads and managed imports | Read-write |
| `/data` | Settings, catalog state, archive metadata, and search index | Read-write |

Compose creates missing volumes automatically. To use host directories, replace the volume source on the matching service line with an absolute host path, as shown in the ZimaOS example. Keep `/zim:ro` read-only. Do not mount the same path as both an archive source and an import target.

### Configuration

The production Compose file supports these environment variables. Set them in the Compose UI or add a `.env` file next to the Compose file.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT_PUBLISH` | `3100` | Host-side web port; container port remains `3100`. |
| `TZ` | `Europe/Berlin` | Container timezone. |
| `PUID` / `PGID` | `1000` / `1000` | Owner IDs for writable state and imports. |
| `AUTO_UPDATE` | `true` | Enable automatic catalog/update checks. |
| `ARCHIVER_ENABLED` | `true` | Enable the optional local web archiver. |
| `UPDATE_HOUR` | `3` | Preferred daily update-check hour, local time. |
| `MAX_DOWNLOADS` | `2` | Concurrent ZIM downloads. |
| `MIN_FREE_GB` | `5` | Free-space reserve for downloads. |
| `DEFAULT_LANGUAGES` | `deu,eng` | Default catalog language filters (comma-separated ZIM language codes). |
| `OCR_LANGUAGES` | `deu+eng` | Tesseract OCR languages, joined with `+`. |
| `OCR_WORKERS` | `1` | OCR/index worker count; the application limits this to 1–2. |

Only `deu` and `eng` are installed in the published image by default. Other Tesseract language codes require a corresponding language-data package in the image.

## Unraid and Portainer

**Unraid:** Add a Docker container using `ghcr.io/em-px/zimidex:latest`, or deploy the production Compose file through a Compose-capable plugin. Map `/zim` to the host folder containing archives as read-only, `/imports` to a writable folder, and `/data` to a persistent app-data folder. Map host port `3100` to container port `3100` and set `PUID`, `PGID`, and `TZ` to match the server.

**CasaOS:** Import the production Compose YAML as a custom app. Keep `/zim` read-only and use persistent paths for `/data` and `/imports`.

**Portainer:** Choose *Stacks → Add stack*, paste or upload the production Compose file, adjust host paths if desired, and deploy. Leave `build:` out; the stack pulls the published image.

## Development: live source files

The base `docker-compose.yml` uses the published GHCR image and does not build locally. In a repository checkout, Docker Compose also loads `docker-compose.override.yml`, which mounts `./app` read-only for live development. Start or refresh the development container without rebuilding:

```sh
docker compose up -d --no-build
```

Frontend changes under `app/static/` appear after refreshing the browser. Restart the service after changing Python files:

```sh
docker compose restart zim-bibliothek
```

For a regular production install, use `docker-compose.production.yml` (or `docker-compose.yml` if you have downloaded that file by itself); neither requires a local build. The production file has no source-code mount. When invoking Compose with `-f docker-compose.production.yml`, do not add the development override file.

## Update

For the production Compose file:

```sh
docker compose -f docker-compose.production.yml pull
docker compose -f docker-compose.production.yml up -d
```

The workflow publishes `latest` on pushes to `main` and version tags, version tags such as `1.0.0` and `1.0` for Git tags like `v1.0.0`, and an immutable short commit tag such as `sha-abc1234` for every build. Pin a specific release with a version tag, or pin an exact build with its `sha-` tag.

## Existing local installation migration

The production Compose file explicitly reuses these volume names from the existing setup:

- `zim-bibliothek-files` → `/zim`
- `zim-bibliothek-data` → `/data`
- `zim-bibliothek_zim-bibliothek-imports` → `/imports`

This avoids silently creating empty replacement volumes. Before migrating:

1. Back up `/data` and any non-empty import/archive storage.
2. Stop the development service without deleting volumes: `docker compose down` (do **not** add `-v`).
3. Start the production file: `docker compose -f docker-compose.production.yml pull` followed by `docker compose -f docker-compose.production.yml up -d`.
4. Confirm the library, downloads, settings, and index status. If the existing volumes have different names, edit the `name:` values under `volumes:` to the names reported by `docker volume ls` before starting.

The original `/zim` volume is mounted read-only. ZIMidex does not automatically move or delete original archives during migration.

## Backup and restore

Back up all persistent volumes while the application is stopped for a consistent copy. At minimum, preserve `/data`; also back up `/imports` if it contains managed downloads you want to keep. Preserve `/zim` separately according to your archive backup policy. Never use `docker compose down -v` as an update or backup step.

Example backup of the application-data volume to a host folder:

```sh
docker compose -f docker-compose.production.yml down
mkdir -p ./backup
docker run --rm -v zim-bibliothek-data:/source:ro -v "$PWD/backup:/backup" alpine \
  sh -c 'tar -C /source -czf /backup/zimidex-data.tar.gz .'
docker compose -f docker-compose.production.yml up -d
```

Restore only into the intended volume after stopping ZIMidex. Keep a copy of the current volume before replacing any files. For custom volume names, substitute the actual name in the command.

## Health, logs, and troubleshooting

- Health endpoint: `http://<server-ip>:3100/api/health`.
- Compose health status: `docker compose -f docker-compose.production.yml ps`.
- Follow logs: `docker compose -f docker-compose.production.yml logs -f`.
- If the app cannot write state, check host-folder ownership and adjust `PUID`/`PGID`; the container runs the application as those IDs.
- If Chromium-based archiving fails, keep the configured shared memory (`shm_size: 1gb`) and check available RAM.
- If OCR reports a missing language, confirm the language code and that its trained data is installed in the image. Defaults are German and English.
- If old data appears missing after a Compose change, stop the container and verify the volume names before starting again. Do not remove any volumes while diagnosing.
- The application has no built-in user login. Keep it on a trusted network; do not expose port `3100` directly to the public internet.

## Architecture and licensing

The container uses the existing `aiohttp` web application, Kiwix tools, SQLite/FTS5 search index, Playwright/Chromium, Tesseract, and Poppler. `/zim` is read-only, while app state and imports are persistent. Image publication is performed by GitHub Actions to `ghcr.io/em-px/zimidex`.

Third-party components include [kiwix-tools](https://github.com/kiwix/kiwix-tools) (GPL-3.0), [aiohttp](https://github.com/aio-libs/aiohttp) (Apache-2.0), and [Instrument Sans](https://github.com/Instrument/instrument-sans) (SIL Open Font License 1.1). Review all applicable licenses before redistribution.
