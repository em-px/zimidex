"""ZIMidex: Kiwix-Katalog, Download-Manager und Reader unter einem Port."""
import asyncio
import contextlib
import hashlib
import json
import html as html_lib
import logging
import mimetypes
import os
import re
import shutil
import signal
import time
import unicodedata
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

from aiohttp import ClientSession, ClientTimeout, web
from yarl import URL
from archiver import ArchiveEngine, ArchiveError, safe_relpath
from zimsearch import ZimSearchIndex

VERSION = "1.0.0"
log = logging.getLogger("zim")


def env_bool(name, default):
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "ja", "on")


PORT = int(os.environ.get("PORT", 3100))
KIWIX_PORT = int(os.environ.get("KIWIX_PORT", 8099))
ZIM_DIR = Path(os.environ.get("ZIM_DIR", "/zim"))
IMPORT_DIR = Path(os.environ.get("IMPORT_DIR", "/imports"))
ARCHIVER_ENABLED = env_bool("ARCHIVER_ENABLED", False)
DATA_DIR = Path(os.environ.get("DATA_DIR", "/data"))
KIWIX_BIN = Path(os.environ.get("KIWIX_BIN", "/usr/local/bin"))
OPDS = os.environ.get("CATALOG_URL", "https://opds.library.kiwix.org/catalog/v2/entries?count=-1")
AUTO_UPDATE = env_bool("AUTO_UPDATE", True)
UPDATE_HOUR = int(os.environ.get("UPDATE_HOUR", 3))
MAX_DOWNLOADS = max(1, int(os.environ.get("MAX_DOWNLOADS", 2)))
OCR_LANGUAGES = os.environ.get("OCR_LANGUAGES", "deu+eng")
OCR_WORKERS = max(1, min(2, int(os.environ.get("OCR_WORKERS", 1))))
MIN_FREE = int(float(os.environ.get("MIN_FREE_GB", 5)) * 1e9)
DEFAULT_LANGUAGES = os.environ.get("DEFAULT_LANGUAGES", "deu,eng")

KIWIX = f"http://127.0.0.1:{KIWIX_PORT}"
PART_DIR = IMPORT_DIR / ".downloads"
STATIC = Path(__file__).parent / "static"
A = "{http://www.w3.org/2005/Atom}"
DC = "{http://purl.org/dc/terms/}"
CHUNK = 1 << 20
ACTIVE = ("queued", "running", "verifying")


class UserError(Exception):
    """Fehler mit einer Meldung, die direkt angezeigt werden darf."""


def norm(text):
    text = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in text if not unicodedata.combining(c))


def write_atomic(path, data):
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def parse_opds(data, base):
    """Liest einen OPDS-Feed (Online-Katalog oder lokaler kiwix-serve)."""
    result = []
    for e in ET.fromstring(data).findall(A + "entry"):
        def text(tag):
            return (e.findtext(A + tag) or "").strip()
        book = {
            "id": text("id").removeprefix("urn:uuid:"),
            "title": text("title"), "summary": text("summary"),
            "language": text("language"), "name": text("name"),
            "flavour": text("flavour"), "category": text("category"),
            "articles": int(text("articleCount") or 0),
            "issued": (e.findtext(DC + "issued") or text("updated"))[:10],
            "author": (e.findtext(f"{A}author/{A}name") or "").strip(),
            "fulltext": "_ftindex:yes" in text("tags"),
            "url": None, "size": 0, "icon": None, "content": None,
        }
        for link in e.findall(A + "link"):
            rel, typ, href = link.get("rel", ""), link.get("type", ""), link.get("href", "")
            if typ == "application/x-zim":
                book["url"] = urljoin(base, href).removesuffix(".meta4")
                book["size"] = int(link.get("length") or 0)
            elif rel.endswith("/image/thumbnail"):
                book["icon"] = urljoin(base, href)
            elif typ == "text/html":
                book["content"] = unquote(href.rstrip("/").rsplit("/", 1)[-1])
        book["_search"] = norm(" ".join((book["title"], book["summary"], book["name"], book["author"])))
        result.append(book)
    return result


def zim_uuid(path):
    """UUID aus dem ZIM-Header; None, wenn es keine gueltige ZIM-Datei ist."""
    try:
        with open(path, "rb") as f:
            head = f.read(24)
    except OSError:
        return None
    if len(head) < 24 or head[:4] != b"ZIM\x04":
        return None
    return str(uuid.UUID(bytes=head[8:24]))


def file_name(url):
    name = unquote(urlparse(url).path.rsplit("/", 1)[-1])
    if not re.fullmatch(r"[^/\\\x00]+\.zim", name) or name.startswith("."):
        raise UserError("Der Katalog liefert einen ungültigen Dateinamen.")
    return name


def public(book):
    return {k: v for k, v in book.items() if k not in ("_search", "url", "icon")}


class Library:
    def __init__(self):
        self.http = None
        self.catalog, self.by_id = [], {}
        self.catalog_time, self.catalog_error = 0, None
        self.installed, self.broken, self.signature = {}, [], None
        self.downloads, self.tasks = {}, {}
        self.storage_error, self.last_update = None, 0
        self.auto_update, self.update_frequency = AUTO_UPDATE, "daily"
        self.kiwix = None
        self.scan_lock, self.catalog_lock = asyncio.Lock(), asyncio.Lock()
        self.closing = False
        self.search_index = ZimSearchIndex(DATA_DIR / "zim-search.sqlite3", OCR_LANGUAGES, OCR_WORKERS)

    # ---------------------------------------------------------- Zustand
    def load(self):
        for d in (DATA_DIR / "icons", PART_DIR):
            try:
                d.mkdir(parents=True, exist_ok=True)
            except OSError as e:
                log.error("Ordner %s nicht anlegbar: %s", d, e)
        self.check_storage()
        with contextlib.suppress(FileNotFoundError):
            try:
                state = json.loads((DATA_DIR / "state.json").read_text())
                self.last_update = state.get("last_update", 0)
                self.auto_update = state.get("auto_update", AUTO_UPDATE)
                self.update_frequency = state.get("update_frequency", "daily")
                if self.update_frequency not in ("daily", "weekly", "monthly"):
                    self.update_frequency = "daily"
                for d in state.get("downloads", []):
                    if d["status"] in ACTIVE:
                        d["status"] = "queued"
                    d["speed"] = 0
                    self.downloads[d["id"]] = d
            except (ValueError, KeyError) as e:
                log.error("state.json ist beschädigt und wird neu angelegt: %s", e)

    def save(self):
        data = {"last_update": self.last_update, "auto_update": self.auto_update,
                "update_frequency": self.update_frequency, "downloads": list(self.downloads.values())}
        try:
            write_atomic(DATA_DIR / "state.json", json.dumps(data, ensure_ascii=False).encode())
        except OSError as e:
            log.error("Zustand nicht speicherbar: %s", e)

    def check_storage(self):
        try:
            probe = PART_DIR / ".schreibtest"
            probe.write_bytes(b"ok")
            probe.unlink()
            self.storage_error = None
        except OSError as e:
            self.storage_error = f"Der Speicherordner ist nicht beschreibbar ({e.strerror}). Prüfe Pfad, PUID und PGID in der YAML-Datei."

    # ---------------------------------------------------------- Katalog
    def set_catalog(self, data, stamp):
        books = [b for b in parse_opds(data, OPDS) if b["url"]]
        if not books:
            raise ValueError("Katalog enthält keine Einträge")
        return books, {b["id"]: b for b in books}, stamp

    async def load_cached_catalog(self):
        path = DATA_DIR / "catalog.xml"
        try:
            data = path.read_bytes()
            self.catalog, self.by_id, self.catalog_time = await asyncio.to_thread(
                self.set_catalog, data, path.stat().st_mtime)
        except FileNotFoundError:
            pass
        except Exception as e:
            log.error("Gespeicherter Katalog unlesbar: %s", e)

    async def refresh_catalog(self):
        async with self.catalog_lock:
            try:
                async with self.http.get(OPDS, timeout=ClientTimeout(total=180)) as r:
                    r.raise_for_status()
                    data = await r.read()
                self.catalog, self.by_id, self.catalog_time = await asyncio.to_thread(
                    self.set_catalog, data, time.time())
                write_atomic(DATA_DIR / "catalog.xml", data)
                self.catalog_error = None
                log.info("Katalog geladen: %d Einträge", len(self.catalog))
                return True
            except Exception as e:
                log.warning("Katalog nicht abrufbar: %s", e or type(e).__name__)
                self.catalog_error = "Der Kiwix-Katalog ist gerade nicht erreichbar."
                return False

    # ---------------------------------------------------------- Lokale Dateien
    def list_files(self):
        found = []
        for base in (ZIM_DIR, IMPORT_DIR):
            if not base.exists():
                continue
            for root, dirs, files in os.walk(base):
                dirs[:] = [d for d in dirs if not d.startswith(".")]
                for f in files:
                    if f.endswith(".zim") and not f.startswith("."):
                        p = Path(root) / f
                        with contextlib.suppress(OSError):
                            s = p.stat()
                            found.append((str(p), s.st_size, s.st_mtime_ns))
        return sorted(found)

    async def scan(self, force=False):
        async with self.scan_lock:
            files = await asyncio.to_thread(self.list_files)
            if files == self.signature and not force:
                return
            lib, tmp = DATA_DIR / "library.xml", DATA_DIR / "library.new.xml"
            tmp.write_text('<library version="20110515"></library>')
            paths, broken = {}, []
            for path, size, _ in files:
                uid = await asyncio.to_thread(zim_uuid, path)
                ok = False
                if uid:
                    p = await asyncio.create_subprocess_exec(
                        str(KIWIX_BIN / "kiwix-manage"), str(tmp), "add", path,
                        stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
                    ok = await p.wait() == 0
                if ok:
                    paths[uid] = (path, size)
                else:
                    broken.append(Path(path).name)
            os.replace(tmp, lib)
            if self.kiwix and self.kiwix.returncode is None:
                self.kiwix.send_signal(signal.SIGHUP)
            # Warten, bis der Reader den neuen Bestand wirklich ausliefert.
            books = {}
            for _ in range(60):
                with contextlib.suppress(Exception):
                    async with self.http.get(KIWIX + "/read/catalog/v2/entries?count=-1") as r:
                        books = {b["id"]: b for b in parse_opds(await r.read(), KIWIX)}
                    if set(books) == set(paths):
                        break
                await asyncio.sleep(0.5)
            else:
                log.warning("Reader hat den neuen Bestand noch nicht übernommen")
                files = None  # beim nächsten Durchlauf erneut versuchen
            installed = {}
            for uid, (path, size) in paths.items():
                if uid in books:
                    source = Path(path)
                    base = ZIM_DIR if source.is_relative_to(ZIM_DIR) else IMPORT_DIR
                    installed[uid] = {**books[uid], "path": path, "size": size,
                                      "file": str(source.relative_to(base)), "managed": source.is_relative_to(IMPORT_DIR)}
            self.installed, self.broken, self.signature = installed, broken, files
            log.info("Bestand: %d Dateien, %d unlesbar", len(installed), len(broken))

    def update_for(self, book):
        """Neuere Katalogversion derselben Datei (gleicher Name, gleiche Variante)."""
        if not book["name"]:
            return None
        stem = book["file"].rsplit("/", 1)[-1]
        for c in self.catalog:
            if (c["name"], c["flavour"]) == (book["name"], book["flavour"]) and c["id"] != book["id"]:
                if (c["issued"], file_name(c["url"])) > (book["issued"], stem) and c["id"] not in self.installed:
                    return c
        return None

    def newest_installed(self):
        newest = {}
        for b in self.installed.values():
            key = (b["name"], b["flavour"]) if b["name"] else b["id"]
            if key not in newest or b["issued"] > newest[key]["issued"]:
                newest[key] = b
        return list(newest.values())

    async def delete(self, uid):
        book = self.installed.get(uid)
        if not book:
            raise UserError("Diese Datei ist nicht mehr vorhanden.")
        if not book.get("managed", False):
            raise UserError("Dieses Archiv liegt in der schreibgeschützten Bibliothek und kann von ZIMidex nicht gelöscht werden.")
        for d in list(self.downloads.values()):
            if d.get("replaces") == uid and d["status"] != "done":
                await self.cancel(d["id"])
        try:
            await asyncio.to_thread(os.unlink, book["path"])
        except FileNotFoundError:
            pass
        except OSError as e:
            raise UserError(f"Löschen nicht möglich: {e.strerror}")
        self.downloads.pop(uid, None)
        self.save()
        await self.scan()

    # ---------------------------------------------------------- Downloads
    def add_download(self, uid, replaces=None):
        book = self.by_id.get(uid)
        if not book:
            raise UserError("Dieser Eintrag ist nicht mehr im Katalog.")
        if uid in self.installed:
            raise UserError("Diese Datei ist bereits geladen.")
        old = self.downloads.get(uid)
        if old and old["status"] in (*ACTIVE, "paused"):
            return
        self.downloads[uid] = {
            "id": uid, "title": book["title"], "file": file_name(book["url"]), "url": book["url"],
            "size": book["size"], "done": 0, "speed": 0, "status": "queued", "error": None,
            "replaces": replaces, "added": time.time()}
        self.save()
        self.pump()

    def pump(self):
        if self.closing:
            return
        for d in self.downloads.values():
            if len(self.tasks) >= MAX_DOWNLOADS:
                break
            if d["status"] == "queued" and d["id"] not in self.tasks:
                d["status"] = "running"
                self.tasks[d["id"]] = asyncio.create_task(self.run(d))

    async def stop(self, uid, status):
        d = self.downloads.get(uid)
        if not d:
            raise UserError("Dieser Download existiert nicht mehr.")
        if d["status"] == "done":
            return d
        d["status"] = status
        task = self.tasks.get(uid)
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        d["speed"] = 0
        self.save()
        return d

    async def cancel(self, uid):
        d = await self.stop(uid, "cancelled")
        self.downloads.pop(uid, None)
        if d["status"] != "done":
            (PART_DIR / (d["file"] + ".part")).unlink(missing_ok=True)
        self.save()
        self.pump()

    def resume(self, uid):
        d = self.downloads.get(uid)
        if d and d["status"] in ("paused", "error"):
            d.update(status="queued", error=None)
            self.save()
            self.pump()

    async def run(self, d):
        try:
            for attempt in range(6):
                before = d["done"]
                try:
                    await self.fetch(d)
                    break
                except UserError:
                    raise
                except Exception as e:
                    log.warning("Download %s, Versuch %d: %s", d["file"], attempt + 1, e or type(e).__name__)
                    if isinstance(e, OSError) and e.errno in (28, 122, 30, 13):
                        raise UserError(f"Schreiben nicht möglich: {e.strerror}")
                    if attempt == 5:
                        raise UserError("Die Verbindung ist mehrfach abgebrochen. Du kannst den Download fortsetzen.")
                    d["speed"] = 0
                    await asyncio.sleep(2 if d["done"] > before else min(60, 3 * 2 ** attempt))
            await self.finish(d)
        except asyncio.CancelledError:
            raise
        except UserError as e:
            d.update(status="error", error=str(e), speed=0)
        except Exception:
            log.exception("Unerwarteter Fehler bei %s", d["file"])
            d.update(status="error", error="Unerwarteter Fehler. Details stehen im Container-Log.", speed=0)
        finally:
            self.tasks.pop(d["id"], None)
            if not self.closing:
                self.save()
                self.pump()

    def check_space(self, d):
        others = sum(max(0, x["size"] - x["done"]) for x in self.downloads.values()
                     if x["status"] == "running" and x is not d)
        need = max(0, d["size"] - d["done"])
        free = shutil.disk_usage(IMPORT_DIR).free
        if need + others + MIN_FREE > free:
            raise UserError(f"Zu wenig Speicherplatz: benötigt {need / 1e9:.1f} GB plus {MIN_FREE / 1e9:g} GB Reserve"
                            f"{' und laufende Downloads' if others else ''}, frei sind {free / 1e9:.1f} GB.")

    async def fetch(self, d):
        part = PART_DIR / (d["file"] + ".part")
        PART_DIR.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256()
        d["done"] = part.stat().st_size if part.exists() else 0
        self.check_space(d)
        if d["done"]:
            def rehash():
                with open(part, "rb") as f:
                    while block := f.read(CHUNK * 4):
                        digest.update(block)
                        if d["status"] != "running":
                            return
            await asyncio.to_thread(rehash)

        expected = None
        async with self.http.get(d["url"] + ".sha256") as r:
            if r.status == 200:
                m = re.match(r"\s*([0-9a-fA-F]{64})\b", await r.text())
                expected = m and m[1].lower()
            elif r.status >= 500:
                r.raise_for_status()
        if not expected:
            raise UserError("Kiwix stellt für diese Datei keine Prüfsumme bereit. Der Download wurde nicht gestartet.")

        headers = {"Range": f"bytes={d['done']}-"} if d["done"] else {}
        timeout = ClientTimeout(total=None, sock_connect=30, sock_read=60)
        async with self.http.get(d["url"], headers=headers, timeout=timeout) as r:
            if r.status == 404:
                raise UserError("Diese Version gibt es auf den Kiwix-Servern nicht mehr. Aktualisiere den Katalog.")
            if r.status == 416:
                total = d["done"]  # Teil ist bereits vollständig; die Prüfsumme entscheidet.
            else:
                r.raise_for_status()
                if d["done"] and r.status != 206:
                    d["done"], digest = 0, hashlib.sha256()
                total = d["done"] + int(r.headers.get("Content-Length", 0))
                if r.status == 206:
                    m = re.match(r"bytes (\d+)-\d+/(\d+)", r.headers.get("Content-Range", ""))
                    if not m or int(m[1]) != d["done"]:
                        raise ConnectionError("Unerwarteter Teilbereich vom Spiegelserver")
                    total = int(m[2])
                d["size"] = total or d["size"]
                self.check_space(d)
                out = open(part, "ab" if d["done"] else "wb")
                try:
                    def store(block):
                        out.write(block)
                        digest.update(block)
                    mark, count = time.monotonic(), 0
                    async for block in r.content.iter_chunked(CHUNK):
                        await asyncio.to_thread(store, block)
                        d["done"] += len(block)
                        count += len(block)
                        span = time.monotonic() - mark
                        if span >= 1:
                            rate = count / span
                            d["speed"] = int(rate if not d["speed"] else 0.6 * d["speed"] + 0.4 * rate)
                            mark, count = time.monotonic(), 0
                finally:
                    out.close()
        if total and d["done"] < total:
            raise ConnectionError("Übertragung unvollständig")
        d.update(status="verifying", speed=0)
        if digest.hexdigest() != expected:
            part.unlink(missing_ok=True)
            d["done"] = 0
            raise UserError("Die Prüfsumme stimmt nicht. Die beschädigte Datei wurde verworfen, bitte erneut laden.")

    async def finish(self, d):
        part, target = PART_DIR / (d["file"] + ".part"), IMPORT_DIR / d["file"]
        old = None  # Updates never remove an existing archive, including managed files.
        os.replace(part, target)
        await self.scan()
        if d["id"] not in self.installed:
            raise UserError("Die Datei ist geladen, der Reader konnte sie aber nicht öffnen.")
        await self.search_index.enqueue(d["id"], target)
        # Erst wenn die neue Version nachweislich lesbar ist, wird die alte entfernt.
        if old and Path(old["path"]) != target:
            try:
                await asyncio.to_thread(os.unlink, old["path"])
            except FileNotFoundError:
                pass
            except OSError as e:
                d["error"] = f"Neue Version aktiv, alte Datei nicht löschbar: {e.strerror}"
            await self.scan()
        d.update(status="done", speed=0, finished=time.time())
        log.info("Fertig: %s", d["file"])

    # ---------------------------------------------------------- Updates
    async def run_updates(self):
        if not await self.refresh_catalog():
            raise UserError(self.catalog_error)
        await self.scan()
        count = 0
        for book in self.newest_installed():
            new = self.update_for(book)
            if new:
                d = self.downloads.get(new["id"])
                if not d or d["status"] in ("error", "done"):
                    self.add_download(new["id"], replaces=book["id"])
                    count += 1
        self.last_update = time.time()
        self.save()
        return count

    async def scheduler(self):
        while True:
            try:
                self.check_storage()
                await self.scan()
                for uid, book in self.installed.items():
                    await self.search_index.enqueue(uid, book["path"])
                now = time.time()
                age = now - max(self.last_update, 0)
                interval = {"daily": 24 * 3600, "weekly": 7 * 24 * 3600,
                            "monthly": 30 * 24 * 3600}[self.update_frequency]
                due = age >= interval
                if self.auto_update and due and now - getattr(self, "last_try", 0) > 1800:
                    self.last_try = now
                    await self.run_updates()
                elif now - self.catalog_time > 24 * 3600 and now - getattr(self, "last_try", 0) > 1800:
                    self.last_try = now
                    await self.refresh_catalog()
            except UserError as e:
                log.warning("%s", e)
            except Exception:
                log.exception("Fehler im Zeitplan")
            await asyncio.sleep(60)

    async def supervise_kiwix(self):
        lib = DATA_DIR / "library.xml"
        if not lib.exists():
            lib.write_text('<library version="20110515"></library>')
        while True:
            self.kiwix = await asyncio.create_subprocess_exec(
                str(KIWIX_BIN / "kiwix-serve"), "--library", str(lib), "--monitorLibrary",
                "--address", "127.0.0.1", "--port", str(KIWIX_PORT), "--urlRootLocation", "/read",
                stdout=asyncio.subprocess.DEVNULL)
            code = await self.kiwix.wait()
            log.error("kiwix-serve wurde beendet (Code %s), Neustart", code)
            await asyncio.sleep(2)


L = Library()
ARCHIVER = ArchiveEngine(DATA_DIR)
routes = web.RouteTableDef()


@web.middleware
async def guard(request, handler):
    # Der eigene Header verhindert, dass fremde Webseiten im Browser Aktionen auslösen.
    if request.method not in ("GET", "HEAD") and request.path.startswith("/api/") \
            and request.headers.get("X-ZIM-App") != "1":
        return web.json_response({"error": "Anfrage abgelehnt."}, status=403)
    try:
        response = await handler(request)
    except (UserError, ArchiveError) as e:
        return web.json_response({"error": str(e)}, status=409)
    if request.path.startswith("/api/") and not request.path.startswith("/api/icon"):
        response.headers["Cache-Control"] = "no-store"
    return response


@routes.get("/")
async def index(_):
    return web.FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})


@routes.get("/api/health")
async def health(_):
    ok = L.kiwix is not None and L.kiwix.returncode is None
    return web.json_response({"ok": ok}, status=200 if ok else 503)


@routes.get("/api/status")
async def status(_):
    try:
        disk = shutil.disk_usage(ZIM_DIR)
        disk = {"used": disk.used, "free": disk.free, "total": disk.total}
    except OSError:
        disk = None
    return web.json_response({
        "version": VERSION, "disk": disk, "storage_error": L.storage_error,
        "catalog": {"count": len(L.catalog), "time": L.catalog_time, "error": L.catalog_error,
                    "loading": L.catalog_lock.locked()},
        "auto_update": L.auto_update, "update_frequency": L.update_frequency, "last_update": L.last_update,
        "default_languages": DEFAULT_LANGUAGES, "archiver_enabled": ARCHIVER_ENABLED,
        "installed": {uid: b["content"] for uid, b in L.installed.items()},
        "zim_bytes": sum(b["size"] for b in L.installed.values()),
        "downloads": sorted(({k: v for k, v in d.items() if k != "url"} for d in L.downloads.values()),
                            key=lambda d: -d["added"])})


@routes.post("/api/settings/updates")
async def update_settings(request):
    try:
        data = await request.json()
        enabled = data["enabled"]
        frequency = data["frequency"]
    except (ValueError, KeyError, TypeError):
        raise UserError("Ungültige Einstellungen.")
    if not isinstance(enabled, bool) or frequency not in ("daily", "weekly", "monthly"):
        raise UserError("Ungültige Einstellungen.")
    L.auto_update, L.update_frequency = enabled, frequency
    L.save()
    return web.json_response({"ok": True, "auto_update": enabled, "update_frequency": frequency})


@routes.get("/api/library")
async def library(_):
    books = []
    for b in L.installed.values():
        new = L.update_for(b)
        item = {k: v for k, v in public(b).items() if k != "path"}
        item["update"] = {"id": new["id"], "issued": new["issued"], "size": new["size"]} if new else None
        books.append(item)
    books.sort(key=lambda b: norm(b["title"]))
    return web.json_response({"books": books, "broken": L.broken})


@routes.delete("/api/library/{id}")
async def library_delete(request):
    await L.delete(request.match_info["id"])
    return web.json_response({"ok": True})


@routes.get("/api/archiver/archives")
async def archive_list(_):
    return web.json_response({"archives": ARCHIVER.list()})


@routes.post("/api/archiver/inspect")
async def archive_inspect(request):
    try:
        payload = await request.json()
    except (ValueError, TypeError):
        raise UserError("Ungültige Archiver-Einstellungen.")
    return web.json_response(await ARCHIVER.inspect(payload.get("url", ""), payload.get("options", {})))


@routes.post("/api/archiver/archives")
async def archive_create(request):
    try:
        payload = await request.json()
    except (ValueError, TypeError):
        raise UserError("Ungültige Archiver-Einstellungen.")
    return web.json_response(await ARCHIVER.add(payload.get("url", ""), payload.get("options", {})), status=202)


@routes.get("/api/archiver/archives/{id}")
async def archive_detail(request):
    item = ARCHIVER.get(request.match_info["id"])
    if not item:
        raise web.HTTPNotFound()
    return web.json_response(item)


@routes.post("/api/archiver/archives/{id}/{action}")
async def archive_control(request):
    return web.json_response(await ARCHIVER.control(request.match_info["id"], request.match_info["action"]))


@routes.delete("/api/archiver/archives/{id}")
async def archive_delete(request):
    await ARCHIVER.delete(request.match_info["id"])
    return web.json_response({"ok": True})


@routes.get("/api/archiver/archives/{id}/export")
async def archive_export(request):
    uid = request.match_info["id"]
    item = ARCHIVER.get(uid)
    if not item or item["status"] != "done":
        raise web.HTTPNotFound()
    root = ARCHIVER.root / uid
    output = root / "export.zip"
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for path in root.rglob("*"):
            if path.is_file() and path != output:
                archive.write(path, path.relative_to(root))
    response = web.FileResponse(output)
    response.headers["Content-Disposition"] = f'attachment; filename="zimidex-{uid}.zip"'
    return response


@routes.get("/archive/{id}")
async def archive_viewer(request):
    uid = request.match_info["id"]
    item = ARCHIVER.get(uid)
    if not item or item["status"] != "done":
        raise web.HTTPNotFound()
    pages = item.get("report", {}).get("pages", [])
    first = pages[0]["path"] if pages and item.get("options", {}).get("include", {}).get("html", True) else ""
    title = html_lib.escape(item.get("title") or item["url"])
    iframe = f'<iframe title="Archived website" sandbox="allow-scripts" src="/archive-file/{uid}/{first}"></iframe>' if first else '<p>Dieses Archiv enthält keine HTML-Seite. Screenshot und Export stehen in der Archivübersicht bereit.</p>'
    body = ("<!doctype html><html lang=\"de\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            "<title>Archiv – " + title + "</title><style>body{margin:0;font:14px system-ui;background:#f4f6f5;color:#18221c}header{height:42px;padding:0 12px;display:flex;align-items:center;gap:12px;background:white;border-bottom:1px solid #ddd}header a{color:inherit}iframe{display:block;width:100%;height:calc(100vh - 43px);border:0}</style>"
            f"<header><a href=\"/#/web-archiver\">← Archivübersicht</a><strong>{title}</strong></header>{iframe}</html>")
    return web.Response(text=body, content_type="text/html", headers={"Content-Security-Policy": "default-src 'self'; style-src 'unsafe-inline'; frame-src 'self'; object-src 'none'; base-uri 'none'"})


@routes.get("/archive-file/{id}/{path:.*}")
async def archive_file(request):
    uid = request.match_info["id"]
    if not ARCHIVER.get(uid):
        raise web.HTTPNotFound()
    try:
        rel = safe_relpath(request.match_info["path"])
        root = (ARCHIVER.root / uid).resolve()
        path = (root / rel).resolve()
        if root not in path.parents or not path.is_file():
            raise web.HTTPNotFound()
    except ArchiveError:
        raise web.HTTPNotFound()
    mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    origin = f"{request.scheme}://{request.host}"
    csp = ("sandbox allow-scripts; default-src 'none'; script-src " + origin + " 'unsafe-inline'; style-src " + origin +
           " 'unsafe-inline'; img-src " + origin + " data: blob:; media-src " + origin + " data: blob:; font-src " + origin +
           " data:; frame-src " + origin + "; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
    response = web.FileResponse(path, headers={"Content-Security-Policy": csp, "X-Content-Type-Options": "nosniff"})
    response.content_type = mime
    return response


@routes.get("/api/facets")
async def facets(_):
    langs, cats = {}, {}
    for b in L.catalog:
        for code in filter(None, b["language"].split(",")):
            langs[code] = langs.get(code, 0) + 1
        key = b["category"] or "none"
        cats[key] = cats.get(key, 0) + 1
    return web.json_response({"languages": langs, "categories": cats})


@routes.get("/api/catalog")
async def catalog(request):
    q = request.query
    words = norm(q.get("q", "")).split()
    langs = set(filter(None, q.get("lang", "").split(",")))
    cat = q.get("category", "")
    try:
        start = max(0, int(q.get("start", 0)))
    except ValueError:
        raise UserError("Ungültige Seitenangabe.")
    groups = {}
    for b in L.catalog:
        if langs and not langs & set(b["language"].split(",")):
            continue
        if cat and (b["category"] or "none") != cat:
            continue
        if words and not all(w in b["_search"] for w in words):
            continue
        groups.setdefault(b["name"] or b["id"], []).append(b)
    items = list(groups.values())
    for g in items:
        g.sort(key=lambda b: -b["size"])
    sort = q.get("sort", "new")
    if sort == "title":
        items.sort(key=lambda g: norm(g[0]["title"]))
    elif sort == "small":
        items.sort(key=lambda g: g[-1]["size"])
    elif sort == "large":
        items.sort(key=lambda g: -g[0]["size"])
    else:
        items.sort(key=lambda g: max(b["issued"] for b in g), reverse=True)
    if words:  # Treffer im Titel zuerst, innerhalb davon gilt die Sortierung
        items.sort(key=lambda g: not all(w in norm(g[0]["title"]) for w in words))
    return web.json_response({"total": len(items), "items": [
        [public(b) for b in g] for g in items[start:start + 48]]})


@routes.get("/api/icon/{id}")
async def icon(request):
    uid = request.match_info["id"]
    book = L.by_id.get(uid)
    if not book or not book["icon"] or not re.fullmatch(r"[0-9a-f-]{36}", uid):
        raise web.HTTPNotFound()
    path = DATA_DIR / "icons" / uid
    if not path.exists():
        try:
            async with L.http.get(book["icon"], timeout=ClientTimeout(total=20)) as r:
                r.raise_for_status()
                data = await r.content.read(500_000)
            write_atomic(path, data)
        except Exception:
            raise web.HTTPNotFound()
    return web.FileResponse(path, headers={"Content-Type": "image/png", "Cache-Control": "max-age=604800",
                                           "X-Content-Type-Options": "nosniff"})


@routes.get("/api/search")
async def search(request):
    book = next((b for b in L.installed.values() if b["content"] == request.query.get("book")), None)
    term = request.query.get("q", "").strip()
    if not book:
        raise UserError("Diese Datei ist nicht mehr vorhanden.")
    if not term:
        raise UserError("Gib einen Suchbegriff ein.")
    try:
        start = max(0, int(request.query.get("start", 0)))
    except ValueError:
        raise UserError("Ungültige Seitenangabe.")
    name = book["content"]
    if book["fulltext"]:
        async with L.http.get(KIWIX + "/read/search", params={
                "books.name": name, "pattern": term, "format": "xml", "start": start, "pageLength": 25}) as r:
            data = await r.read()
            if r.status != 200:
                raise UserError("Die Suche in dieser Datei ist fehlgeschlagen.")
        channel = ET.fromstring(data).find("channel")
        total = int(channel.findtext("{http://a9.com/-/spec/opensearch/1.1/}totalResults") or 0)
        items = []
        for i in channel.findall("item"):
            desc, bits = i.find("description"), []
            if desc is not None:
                bits.append([desc.text or "", False])
                for b in desc:
                    bits += [["".join(b.itertext()), True], [b.tail or "", False]]
            path = unquote(i.findtext("link") or "").split(f"/content/{name}/", 1)[-1]
            items.append({"title": i.findtext("title"), "path": path, "snippet": bits})
        if total or start:
            return web.json_response({"mode": "fulltext", "total": total, "items": items})
    # Ohne Volltextindex oder ohne Treffer: Artikeltitel durchsuchen
    async with L.http.get(KIWIX + "/read/suggest", params={"content": name, "term": term, "count": 50}) as r:
        found = json.loads(await r.text()) if r.status == 200 else []
    items = [{"title": f["value"], "path": f["path"], "snippet": []} for f in found if f.get("kind") == "path"]
    return web.json_response({"mode": "title", "fulltext": book["fulltext"], "total": len(items), "items": items})


@routes.get("/api/global-search")
async def global_search(request):
    term = request.query.get("q", "").strip()
    if not term:
        return web.json_response({"total": 0, "items": []})
    try:
        start = max(0, int(request.query.get("start", 0)))
        limit = min(100, max(1, int(request.query.get("limit", 25))))
    except ValueError:
        raise UserError("Ungültige Seitenangabe.")
    return web.json_response(await asyncio.to_thread(
        L.search_index.search, term, request.query.get("archive"), request.query.get("source"), limit, start))


@routes.get("/api/index/status")
async def index_status(_):
    with L.search_index.db() as db:
        rows = db.execute("SELECT id,path,status,total,done,error,updated FROM archive_index ORDER BY path").fetchall()
    return web.json_response({"archives": [dict(row) for row in rows], "queued": L.search_index.queue.qsize()})


@routes.post("/api/downloads")
async def download_add(request):
    try:
        uid = (await request.json())["id"]
    except (ValueError, KeyError, TypeError):
        raise UserError("Ungültige Anfrage.")
    if L.storage_error:
        raise UserError(L.storage_error)
    book = L.by_id.get(uid)
    old = None
    if book:
        old = next((b for b in L.newest_installed() if (L.update_for(b) or {}).get("id") == uid), None)
    L.add_download(uid, replaces=old and old["id"])
    return web.json_response({"ok": True})


@routes.post("/api/downloads/{id}/{action}")
async def download_action(request):
    uid, action = request.match_info["id"], request.match_info["action"]
    if action == "pause":
        await L.stop(uid, "paused")
        L.pump()
    elif action == "resume":
        L.resume(uid)
    elif action == "cancel":
        await L.cancel(uid)
    else:
        raise web.HTTPNotFound()
    return web.json_response({"ok": True})


@routes.post("/api/updates")
async def updates(_):
    return web.json_response({"count": await L.run_updates()})


@routes.get("/read")
@routes.get("/read/")
async def reader_home(_):
    raise web.HTTPFound("/#/library")


HOP = {"connection", "keep-alive", "transfer-encoding", "te", "trailer", "upgrade", "host",
       "proxy-authorization", "proxy-authenticate"}


@routes.get("/read/{tail:.*}")
async def reader(request):
    """Reicht den Reader durch, damit alles unter einem Port erreichbar ist."""
    headers = {k: v for k, v in request.headers.items() if k.lower() not in HOP}
    try:
        upstream = await L.reader_http.request(
            request.method, URL(KIWIX + request.raw_path, encoded=True), headers=headers, allow_redirects=False)
    except Exception:
        return web.Response(status=502, text="Der Reader startet gerade neu. Bitte lade die Seite gleich noch einmal.")
    async with upstream:
        response = web.StreamResponse(status=upstream.status)
        for k, v in upstream.headers.items():
            if k.lower() not in HOP:
                response.headers.add(k, v)
        await response.prepare(request)
        if request.method != "HEAD":
            async for block in upstream.content.iter_chunked(65536):
                await response.write(block)
        await response.write_eof()
        return response


async def lifecycle(_):
    L.load()
    if ARCHIVER_ENABLED:
        ARCHIVER.start()
    L.search_index.start()
    agent = {"User-Agent": f"ZIMidex/{VERSION}"}
    L.http = ClientSession(headers=agent, timeout=ClientTimeout(total=60))
    L.reader_http = ClientSession(auto_decompress=False, timeout=ClientTimeout(total=None, sock_connect=10))
    await L.load_cached_catalog()
    jobs = [asyncio.create_task(L.supervise_kiwix()), asyncio.create_task(L.scheduler())]
    L.pump()
    yield
    L.closing = True
    L.save()
    for t in [*jobs, *L.tasks.values()]:
        t.cancel()
    await asyncio.gather(*jobs, *L.tasks.values(), return_exceptions=True)
    await ARCHIVER.close()
    await L.search_index.close()
    if L.kiwix and L.kiwix.returncode is None:
        L.kiwix.terminate()
        await L.kiwix.wait()
    await L.http.close()
    await L.reader_http.close()


def make_app():
    app = web.Application(middlewares=[guard])
    app.add_routes(routes)
    app.router.add_static("/static", STATIC)
    app.cleanup_ctx.append(lifecycle)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    web.run_app(make_app(), port=PORT, access_log=None, shutdown_timeout=5)
