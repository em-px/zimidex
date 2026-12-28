"""Local, bounded website archiving with rendered HTML and WARC capture."""
import asyncio
import hashlib
import ipaddress
import json
import logging
import re
import shutil
import socket
import sqlite3
import time
import uuid
import zipfile
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urldefrag, urljoin, urlparse
from urllib.robotparser import RobotFileParser

from aiohttp import ClientSession, ClientTimeout
from playwright.async_api import async_playwright
from warcio.statusandheaders import StatusAndHeaders
from warcio.warcwriter import WARCWriter

log = logging.getLogger("zim.archiver")

DEFAULTS = {
    "include": {"html": True, "css": True, "javascript": True, "images": True, "videos": True,
                "audio": True, "fonts": True, "svg": True, "pdf": True, "iframes": True,
                "metadata": True, "favicon_logo": True},
    "js_mode": "render", "depth_mode": "resources", "max_depth": 2, "max_pages": 100,
    "max_file_mb": 25, "max_total_mb": 1024, "retry_attempts": 2, "wait_ms": 1000, "network_idle": True,
    "lazy_loading": True, "infinite_scroll": False, "screenshot": True, "pdf_export": False,
    "warc_export": True, "respect_robots": True, "allow_paths": "", "exclude_paths": "",
    "exclude_extensions": "", "subdomains": "", "tags": "", "category": "",
}

RESOURCE_EXT = {
    "text/html": ".html", "text/css": ".css", "application/javascript": ".js", "text/javascript": ".js",
    "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
    "image/avif": ".avif", "image/svg+xml": ".svg", "image/x-icon": ".ico", "image/vnd.microsoft.icon": ".ico",
    "application/pdf": ".pdf", "font/woff": ".woff", "font/woff2": ".woff2", "application/font-woff": ".woff",
    "application/octet-stream": ".bin", "video/mp4": ".mp4", "audio/mpeg": ".mp3",
}


class ArchiveError(Exception):
    pass


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def clean_options(raw):
    raw = raw if isinstance(raw, dict) else {}
    opts = {**DEFAULTS, **raw}
    include = raw.get("include")
    include = include if isinstance(include, dict) else {}
    opts["include"] = {**DEFAULTS["include"], **include}
    opts["js_mode"] = opts["js_mode"] if opts["js_mode"] in ("off", "render", "source") else "render"
    opts["depth_mode"] = opts["depth_mode"] if opts["depth_mode"] in ("url", "resources", "internal", "domain", "subdomains") else "resources"
    for key in (
        "network_idle", "lazy_loading", "infinite_scroll", "screenshot", "pdf_export",
        "warc_export", "respect_robots",
    ):
        value = opts.get(key)
        if isinstance(value, str):
            opts[key] = value.strip().lower() in ("1", "true", "yes", "on")
        else:
            opts[key] = bool(value)
    for key in opts["include"]:
        value = opts["include"][key]
        if isinstance(value, str):
            opts["include"][key] = value.strip().lower() in ("1", "true", "yes", "on")
        else:
            opts["include"][key] = bool(value)
    for key in ("allow_paths", "exclude_paths", "exclude_extensions", "subdomains", "tags", "category"):
        value = opts.get(key)
        opts[key] = value if isinstance(value, str) else DEFAULTS[key]
    for key, low, high in (("max_depth", 0, 10), ("max_pages", 1, 2000), ("max_file_mb", 1, 512),
                           ("max_total_mb", 10, 10240), ("retry_attempts", 0, 5), ("wait_ms", 0, 30000)):
        try:
            opts[key] = max(low, min(high, int(opts[key])))
        except (TypeError, ValueError):
            opts[key] = DEFAULTS[key]
    return opts


def safe_relpath(value):
    path = Path(value)
    if path.is_absolute() or ".." in path.parts or not path.parts:
        raise ArchiveError("Ungültiger Archivpfad.")
    return path


class ArchiveEngine:
    def __init__(self, data_dir):
        self.root = Path(data_dir) / "archives"
        self.root.mkdir(parents=True, exist_ok=True)
        self.db_path = self.root / "archives.sqlite3"
        self.queue = asyncio.Queue()
        self.jobs = {}
        self.worker_task = None
        self._init_db()

    def _db(self):
        db = sqlite3.connect(self.db_path)
        db.row_factory = sqlite3.Row
        return db

    def _init_db(self):
        with self._db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS archives(
              id TEXT PRIMARY KEY, created TEXT NOT NULL, updated TEXT NOT NULL, status TEXT NOT NULL,
              url TEXT NOT NULL, payload TEXT NOT NULL)""")
            rows = db.execute("SELECT id,payload,status FROM archives WHERE status IN ('queued','running','paused')").fetchall()
            for row in rows:
                data = json.loads(row["payload"])
                data["status"] = "interrupted"
                data["error"] = "Der Vorgang wurde durch einen Neustart unterbrochen."
                data["updated"] = now()
                db.execute("UPDATE archives SET status=?,updated=?,payload=? WHERE id=?",
                           (data["status"], data["updated"], json.dumps(data, ensure_ascii=False), row["id"]))

    def start(self):
        if not self.worker_task or self.worker_task.done():
            self.worker_task = asyncio.create_task(self._worker())

    async def close(self):
        if self.worker_task:
            self.worker_task.cancel()
            await asyncio.gather(self.worker_task, return_exceptions=True)

    def _save(self, item):
        item["updated"] = now()
        with self._db() as db:
            db.execute("INSERT INTO archives(id,created,updated,status,url,payload) VALUES(?,?,?,?,?,?) "
                       "ON CONFLICT(id) DO UPDATE SET updated=excluded.updated,status=excluded.status,payload=excluded.payload",
                       (item["id"], item["created"], item["updated"], item["status"], item["url"],
                        json.dumps(item, ensure_ascii=False)))

    def list(self):
        with self._db() as db:
            return [json.loads(row[0]) for row in db.execute("SELECT payload FROM archives ORDER BY created DESC")]

    def get(self, uid):
        with self._db() as db:
            row = db.execute("SELECT payload FROM archives WHERE id=?", (uid,)).fetchone()
        return json.loads(row[0]) if row else None

    async def add(self, url, options):
        url = url.strip()
        await self.check_url(url)
        opts = clean_options(options)
        uid, stamp = uuid.uuid4().hex, now()
        item = {"id": uid, "created": stamp, "updated": stamp, "status": "queued", "url": url,
                "title": url, "options": opts, "progress": {"pages_done": 0, "pages_total": opts["max_pages"],
                "resources": 0, "bytes": 0}, "report": {"pages": [], "failed": [], "missing": [], "js_actions": [],
                "media": [], "warnings": []}, "error": None, "tags": opts["tags"], "category": opts["category"]}
        (self.root / uid).mkdir(parents=True, exist_ok=False)
        self._save(item)
        control = {"resume": asyncio.Event(), "cancel": asyncio.Event(), "done": asyncio.Event()}
        control["resume"].set()
        self.jobs[uid] = control
        self.start()
        await self.queue.put(uid)
        return item

    async def control(self, uid, action):
        item = self.get(uid)
        if not item:
            raise ArchiveError("Archiv nicht gefunden.")
        ctl = self.jobs.get(uid)
        if action == "cancel":
            if ctl:
                ctl["cancel"].set(); ctl["resume"].set()
            if item["status"] in ("queued", "running", "paused"):
                item["status"] = "cancelled"; self._save(item)
        elif action == "pause" and ctl and item["status"] in ("queued", "running"):
            ctl["resume"].clear(); item["status"] = "paused"; self._save(item)
        elif action == "resume" and ctl and item["status"] == "paused":
            ctl["resume"].set(); item["status"] = "queued"; self._save(item)
        else:
            raise ArchiveError("Diese Aktion ist für den aktuellen Status nicht verfügbar.")
        return self.get(uid)

    async def delete(self, uid):
        item = self.get(uid)
        if not item:
            raise ArchiveError("Archiv nicht gefunden.")
        if item["status"] in ("queued", "running", "paused"):
            control = self.jobs.get(uid)
            if control:
                await self.control(uid, "cancel")
                try:
                    await asyncio.wait_for(control["done"].wait(), timeout=30)
                except asyncio.TimeoutError as error:
                    raise ArchiveError("Der Archivierungsvorgang konnte nicht rechtzeitig beendet werden.") from error
        shutil.rmtree(self.root / uid, ignore_errors=True)
        with self._db() as db:
            db.execute("DELETE FROM archives WHERE id=?", (uid,))

    async def check_url(self, url):
        try:
            parsed = urlparse(url)
            if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password:
                raise ArchiveError("Bitte eine öffentliche HTTP- oder HTTPS-Adresse ohne Zugangsdaten eingeben.")
            if parsed.port and parsed.port not in (80, 443):
                raise ArchiveError("Aus Sicherheitsgründen sind nur HTTP- und HTTPS-Standardports erlaubt.")
            infos = await asyncio.to_thread(socket.getaddrinfo, parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80), 0, socket.SOCK_STREAM)
            addresses = {info[4][0] for info in infos}
            if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
                raise ArchiveError("Lokale und private Netzwerkziele sind für den Archiver gesperrt.")
            return parsed
        except ArchiveError:
            raise
        except Exception as error:
            raise ArchiveError(f"URL oder DNS-Auflösung ungültig: {error}") from error

    async def _worker(self):
        while True:
            uid = await self.queue.get()
            try:
                await self._run(uid)
            except asyncio.CancelledError:
                raise
            except Exception as error:
                log.exception("Archiver job %s failed", uid)
                item = self.get(uid)
                if item:
                    item["status"] = "error"; item["error"] = str(error); self._save(item)
            finally:
                control = self.jobs.pop(uid, None)
                if control:
                    control["done"].set()
                self.queue.task_done()

    async def _wait(self, uid, item):
        ctl = self.jobs[uid]
        await ctl["resume"].wait()
        if ctl["cancel"].is_set():
            raise asyncio.CancelledError
        item["status"] = "running"; self._save(item)

    async def _run(self, uid):
        started = time.monotonic()
        item = self.get(uid)
        if not item or item["status"] == "cancelled":
            return
        opts = item["options"]
        control = self.jobs[uid]
        root = self.root / uid
        (root / "pages").mkdir(exist_ok=True)
        (root / "resources").mkdir(exist_ok=True)
        (root / "screenshots").mkdir(exist_ok=True)
        parsed_start = await self.check_url(item["url"])
        start_host = (parsed_start.hostname or "").lower().rstrip(".")
        resources, pages, response_tasks = {}, [], []
        total_bytes, failed = 0, set()
        total_limit = opts["max_total_mb"] * 1024 * 1024
        file_limit = opts["max_file_mb"] * 1024 * 1024
        warc = open(root / "archive.warc.gz", "wb") if opts["warc_export"] else None
        writer = WARCWriter(warc, gzip=True) if warc else None
        item["status"] = "running"; self._save(item)

        async def capture(response, page):
            nonlocal total_bytes
            url = response.url
            try:
                await self.check_url(url)
                headers = await response.all_headers()
                status = response.status
                if status < 200 or status >= 400:
                    failed.add(url); return
                content_type = headers.get("content-type", "application/octet-stream").split(";", 1)[0].strip().lower()
                if response.frame != page.main_frame and not opts["include"]["iframes"]:
                    return
                resource_kind = self._kind(url, content_type, headers)
                if not self._enabled(resource_kind, opts):
                    return
                length = int(headers.get("content-length", 0) or 0)
                if length > file_limit or total_bytes + length > total_limit:
                    item["report"]["missing"].append({"url": url, "reason": "Größenlimit"}); return
                body = await response.body()
                if len(body) > file_limit or total_bytes + len(body) > total_limit:
                    item["report"]["missing"].append({"url": url, "reason": "Größenlimit"}); return
                ext = self._extension(url, content_type)
                name = hashlib.sha256(url.encode()).hexdigest()[:28] + ext
                rel = f"resources/{name}"
                path = root / rel
                if not path.exists():
                    path.write_bytes(body); total_bytes += len(body)
                    resources[url] = {"path": rel, "type": content_type, "bytes": len(body), "status": status}
                    item["report"]["media"].append({"url": url, "type": resource_kind, "bytes": len(body)})
                    item["progress"]["resources"] = len(resources); item["progress"]["bytes"] = total_bytes
                if writer:
                    http_headers = StatusAndHeaders(f"{status} {response.status_text}", list(headers.items()), protocol="HTTP/1.1")
                    record = writer.create_warc_record(url, "response", payload=__import__("io").BytesIO(body), http_headers=http_headers)
                    writer.write_record(record)
            except asyncio.CancelledError:
                raise
            except Exception as error:
                failed.add(url)
                item["report"]["missing"].append({"url": url, "reason": str(error)[:300]})

        try:
            if opts["respect_robots"]:
                await self._check_robots(item["url"], opts)
            depth_enabled = opts["depth_mode"] in ("internal", "domain", "subdomains")
            pending = deque([(item["url"], 0)])
            seen = set()
            async with async_playwright() as playwright:
                browser = await playwright.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
                context = await browser.new_context(java_script_enabled=opts["js_mode"] != "off", accept_downloads=False,
                                                    service_workers="block", ignore_https_errors=False)
                async def guard(route):
                    req_url = route.request.url
                    if urlparse(req_url).scheme in ("data", "blob", "about"):
                        await route.continue_(); return
                    try:
                        await self.check_url(req_url)
                        await route.continue_()
                    except Exception:
                        failed.add(req_url)
                        await route.abort("blockedbyclient")
                await context.route("**/*", guard)
                while pending and len(pages) < opts["max_pages"]:
                    await self._wait(uid, item)
                    url, depth = pending.popleft()
                    page_url = urldefrag(url)[0]
                    if page_url in seen or not self._path_allowed(page_url, opts):
                        continue
                    seen.add(page_url)
                    page = await context.new_page()
                    response_tasks = []
                    page.on("response", lambda response, p=page: response_tasks.append(asyncio.create_task(capture(response, p))))
                    try:
                        response = None
                        navigation_error = None
                        for attempt in range(opts["retry_attempts"] + 1):
                            try:
                                response = await page.goto(page_url, wait_until="domcontentloaded", timeout=45000)
                                navigation_error = None
                                break
                            except Exception as error:
                                navigation_error = error
                                if attempt < opts["retry_attempts"]:
                                    await asyncio.sleep(min(2 ** attempt, 8))
                        if navigation_error:
                            raise navigation_error
                        if response is None:
                            raise ArchiveError("Keine HTTP-Antwort erhalten.")
                        if opts["network_idle"]:
                            try: await page.wait_for_load_state("networkidle", timeout=12000)
                            except Exception: pass
                        if opts["wait_ms"]:
                            await page.wait_for_timeout(opts["wait_ms"])
                        if opts["lazy_loading"] or opts["infinite_scroll"]:
                            await self._scroll_page(page, opts)
                        await asyncio.gather(*response_tasks, return_exceptions=True)
                        title = await page.title()
                        final_url = urldefrag(page.url)[0]
                        html = await page.content()
                        if not opts["include"]["metadata"]:
                            html = re.sub(r"<meta\b[^>]*>", "", html, flags=re.I)
                        page_hash = hashlib.sha256(page_url.encode()).hexdigest()[:24]
                        rel_page = "pages/index.html" if not pages else f"pages/{page_hash}.html"
                        screenshot_rel = f"screenshots/{page_hash}.png" if opts["screenshot"] else None
                        pages.append({"url": page_url, "final_url": final_url, "path": rel_page, "title": title, "depth": depth,
                                      "screenshot": screenshot_rel})
                        if opts["include"]["html"]:
                            (root / rel_page).write_text(html, encoding="utf-8")
                        if opts["screenshot"]:
                            await page.screenshot(path=str(root / "screenshots" / f"{page_hash}.png"), full_page=True, animations="disabled")
                        if opts["pdf_export"]:
                            try: await page.pdf(path=str(root / "pages" / f"{page_hash}.pdf"), print_background=True)
                            except Exception as error: item["report"]["warnings"].append(f"PDF {page_url}: {error}")
                        if depth_enabled and depth < opts["max_depth"]:
                            hrefs = await page.locator("a[href]").evaluate_all("els => els.map(a => a.href)")
                            for href in hrefs:
                                href = urldefrag(href)[0]
                                if self._same_scope(item["url"], href, opts) and self._path_allowed(href, opts) and href not in seen:
                                    pending.append((href, depth + 1))
                        item["title"] = title if len(pages) == 1 else item["title"]
                        item["progress"].update(pages_done=len(pages), bytes=total_bytes, resources=len(resources))
                        item["report"]["pages"] = pages[:]
                        self._save(item)
                        if control["cancel"].is_set():
                            raise asyncio.CancelledError
                    except Exception as error:
                        failed.add(page_url)
                        item["report"]["failed"].append({"url": page_url, "error": str(error)[:500]})
                    finally:
                        await page.close()
                await asyncio.gather(*response_tasks, return_exceptions=True)
                await browser.close()
            if not pages:
                raise ArchiveError("Keine Seite konnte erfolgreich archiviert werden.")
            page_map = {}
            for page in pages:
                page_map[page["url"]] = page["path"]
                if page.get("final_url"):
                    page_map[urldefrag(page["final_url"])[0]] = page["path"]
            rewritten_html = set()
            for page in pages:
                path = root / page["path"]
                if path.exists():
                    html = path.read_text(encoding="utf-8", errors="replace")
                    rewrite_url = urldefrag(page.get("final_url") or page["url"])[0]
                    path.write_text(self._rewrite_html(html, rewrite_url, uid, resources, page_map, opts), encoding="utf-8")
                    rewritten_html.add(path.resolve())
            for original_url, resource in resources.items():
                if "html" not in resource.get("type", ""):
                    continue
                path = root / resource["path"]
                if path.exists() and path.resolve() not in rewritten_html:
                    html = path.read_text(encoding="utf-8", errors="replace")
                    path.write_text(self._rewrite_html(html, original_url, uid, resources, page_map, opts), encoding="utf-8")
            # CSS is stored under a local resource path, so rewrite its references
            # against the original stylesheet URL before the archive is replayed.
            for original_url, resource in resources.items():
                if "css" not in resource.get("type", ""):
                    continue
                css_path = root / resource["path"]
                try:
                    css = css_path.read_text(encoding="utf-8", errors="replace")
                    def css_url(match):
                        value = match.group(2).strip()
                        if not value or value.startswith(("data:", "blob:", "#")):
                            return match.group(0)
                        absolute = urldefrag(urljoin(original_url, value))[0]
                        local = resources.get(absolute)
                        if not local:
                            return match.group(0)
                        return f"url(\"/archive-file/{uid}/{local['path']}\")"
                    css = re.sub(r"url\(\s*(['\"]?)(.*?)\1\s*\)", css_url, css, flags=re.I)
                    def css_import(match):
                        absolute = urldefrag(urljoin(original_url, match.group(2)))[0]
                        local = resources.get(absolute)
                        return f'@import "/archive-file/{uid}/{local["path"]}"' if local else match.group(0)
                    css = re.sub(r"@import\s+(['\"])(.*?)\1", css_import, css, flags=re.I)
                    css_path.write_text(css, encoding="utf-8")
                except OSError as error:
                    item["report"]["warnings"].append(f"CSS rewrite {original_url}: {error}")
            if warc:
                warc.close()
                warc = None
            stored_bytes = sum(path.stat().st_size for path in root.rglob("*") if path.is_file())
            item["report"].update(pages=pages, missing=item["report"]["missing"][:500], failed=item["report"]["failed"][:500],
                                  resources=len(resources), bytes=stored_bytes, js_actions=[opts["js_mode"]],
                                  duration_seconds=round(time.monotonic() - started, 1))
            item["resources"] = len(resources); item["page_count"] = len(pages); item["bytes"] = stored_bytes
            item["metadata"] = {"title": item["title"], "original_url": item["url"], "archived_at": item["created"],
                                "resources": list(resources.values()), "options": opts}
            (root / "metadata.json").write_text(json.dumps(item["metadata"], ensure_ascii=False, indent=2), encoding="utf-8")
            (root / "report.json").write_text(json.dumps(item["report"], ensure_ascii=False, indent=2), encoding="utf-8")
            item["status"] = "done"; item["error"] = None; self._save(item)
        except asyncio.CancelledError:
            item["status"] = "cancelled"; item["report"]["resources"] = len(resources); item["report"]["bytes"] = total_bytes
            self._save(item)
        except Exception as error:
            item["status"] = "error"; item["error"] = str(error); self._save(item)
        finally:
            if warc:
                warc.close()

    async def _check_robots(self, url, opts):
        parts = urlparse(url)
        robots_url = f"{parts.scheme}://{parts.netloc}/robots.txt"
        try:
            await self.check_url(robots_url)
            async with ClientSession(timeout=ClientTimeout(total=5)) as session:
                async with session.get(robots_url, allow_redirects=False) as response:
                    if response.status == 200:
                        parser = RobotFileParser(robots_url)
                        parser.parse((await response.text(errors="ignore")).splitlines())
                        if not parser.can_fetch("ZIMidex-Archiver", url):
                            raise ArchiveError("Die Zieladresse ist laut robots.txt nicht erlaubt.")
        except ArchiveError:
            raise
        except Exception:
            return

    async def inspect(self, url, raw_options):
        await self.check_url(url.strip())
        opts = clean_options(raw_options)
        awaitable_browser = async_playwright()
        async with awaitable_browser as playwright:
            browser = await playwright.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
            context = await browser.new_context(java_script_enabled=opts["js_mode"] != "off", service_workers="block")
            async def guard(route):
                target = route.request.url
                if urlparse(target).scheme in ("data", "blob", "about"):
                    await route.continue_(); return
                try:
                    await self.check_url(target); await route.continue_()
                except Exception:
                    await route.abort("blockedbyclient")
            await context.route("**/*", guard)
            page = await context.new_page()
            try:
                await page.goto(url.strip(), wait_until="domcontentloaded", timeout=45000)
                if opts["network_idle"]:
                    try: await page.wait_for_load_state("networkidle", timeout=10000)
                    except Exception: pass
                if opts["wait_ms"]:
                    await page.wait_for_timeout(opts["wait_ms"])
                if opts["lazy_loading"]:
                    await self._scroll_page(page, opts)
                found = await page.evaluate("""() => {
                  const rows = new Map();
                  const add = (url, kind, bytes=0) => { if (!url || /^(data:|blob:|javascript:|#)/i.test(url)) return;
                    const old=rows.get(url); rows.set(url,{url,kind:old?.kind||kind,bytes:Math.max(old?.bytes||0,bytes||0)}); };
                  for (const e of performance.getEntriesByType('resource')) add(e.name,'resource',e.encodedBodySize||e.transferSize||0);
                  for (const e of document.querySelectorAll('img,video,audio,source,iframe,script,link[rel=stylesheet],link[rel=icon],object,embed')) {
                    const url=e.currentSrc||e.src||e.href||e.data;
                    add(url,e.tagName.toLowerCase(),0);
                    if(e.tagName==='VIDEO'&&e.poster)add(e.poster,'poster',0);
                  }
                  return {title:document.title,items:[...rows.values()]};
                }""")
                media = []
                for resource in found["items"][:1000]:
                    try:
                        await self.check_url(resource["url"])
                    except ArchiveError:
                        continue
                    kind = self._kind(resource["url"], "", {})
                    if kind == "other":
                        kind = resource["kind"]
                    media.append({"url": resource["url"], "type": kind, "bytes": resource["bytes"]})
                return {"title": found["title"], "resources": media, "count": len(media)}
            finally:
                await page.close(); await browser.close()

    @staticmethod
    def _kind(url, mime, headers):
        path = urlparse(url).path.lower()
        if "svg" in mime or path.endswith(".svg"): return "svg"
        if "text/html" in mime: return "html"
        if "text/css" in mime: return "css"
        if "javascript" in mime or path.endswith((".js", ".mjs")): return "javascript"
        if "pdf" in mime or path.endswith(".pdf"): return "pdf"
        if mime.startswith("video/"): return "videos"
        if mime.startswith("audio/"): return "audio"
        if mime.startswith("font/") or "font" in mime or path.endswith((".woff", ".woff2", ".ttf", ".otf")): return "fonts"
        if mime.startswith("image/"):
            return "favicon_logo" if "icon" in mime or "favicon" in path else "images"
        if path.endswith((".ico", ".png", ".jpg", ".jpeg")) and ("favicon" in path or "logo" in path): return "favicon_logo"
        return "other"

    @staticmethod
    def _enabled(kind, opts):
        if opts["depth_mode"] == "url" and kind != "html":
            return False
        if kind == "html": return opts["include"]["html"] or opts["include"]["iframes"]
        if kind == "javascript": return opts["js_mode"] == "source" and opts["include"]["javascript"]
        if kind == "favicon_logo": return opts["include"]["favicon_logo"] or opts["include"]["images"]
        if kind == "other": return False
        return bool(opts["include"].get(kind, False))

    @staticmethod
    def _extension(url, mime):
        path_ext = Path(urlparse(url).path).suffix.lower()
        if path_ext and re.fullmatch(r"\.[a-z0-9]{1,8}", path_ext): return path_ext
        return RESOURCE_EXT.get(mime, ".bin")

    @staticmethod
    def _path_allowed(url, opts):
        path = urlparse(url).path or "/"
        allow = [x.strip() for x in opts["allow_paths"].splitlines() if x.strip()]
        exclude = [x.strip() for x in opts["exclude_paths"].splitlines() if x.strip()]
        extensions = [x.strip().lower().lstrip(".") for x in opts["exclude_extensions"].split(",") if x.strip()]
        return (not allow or any(path.startswith(x) for x in allow)) and not any(path.startswith(x) for x in exclude) \
            and Path(path).suffix.lower().lstrip(".") not in extensions

    @staticmethod
    def _same_scope(start, candidate, opts):
        a, b = urlparse(start), urlparse(candidate)
        if b.scheme not in ("http", "https"):
            return False
        ah, bh = (a.hostname or "").lower(), (b.hostname or "").lower()
        if opts["depth_mode"] == "subdomains":
            root = ah[4:] if ah.startswith("www.") else ah
            allowed = {x.strip().lower() for x in opts["subdomains"].split(",") if x.strip()}
            return bh == root or bh in allowed
        if opts["depth_mode"] == "domain":
            return ah == bh
        return a.netloc.lower() == b.netloc.lower()

    @staticmethod
    async def _scroll_page(page, opts):
        steps = 20 if opts["infinite_scroll"] else 8
        previous, stable = 0, 0
        for _ in range(steps):
            height = await page.evaluate("document.documentElement.scrollHeight")
            await page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
            await page.wait_for_timeout(250)
            height2 = await page.evaluate("document.documentElement.scrollHeight")
            stable = stable + 1 if height2 <= previous else 0
            previous = height2
            if stable >= 3:
                break
        await page.evaluate("window.scrollTo(0, 0)")

    @staticmethod
    def _rewrite_html(html, base, uid, resources, pages, opts):
        def local_url(value):
            absolute = urljoin(base, value)
            plain = urldefrag(absolute)[0]
            fragment = "#" + absolute.split("#", 1)[1] if "#" in absolute else ""
            if plain in resources:
                return f"/archive-file/{uid}/{resources[plain]['path']}{fragment}"
            if plain in pages:
                return f"/archive-file/{uid}/{pages[plain]}{fragment}"
            return value
        def attr(match):
            quote, value = match.group(2), match.group(3)
            return f"{match.group(1)}{quote}{local_url(value)}{quote}"
        html = re.sub(r"(\b(?:src|href|poster|data-src|data-original)=)(['\"])(.*?)\2", attr, html, flags=re.I)
        html = re.sub(r"url\((['\"]?)(.*?)\1\)", lambda m: f"url({m.group(1)}{local_url(m.group(2))}{m.group(1)})", html, flags=re.I)
        html = re.sub(r"srcset=(['\"])(.*?)\1", lambda m: "srcset=" + m.group(1) + ", ".join(
            local_url(part.strip().split()[0]) + (" " + " ".join(part.strip().split()[1:]) if len(part.strip().split()) > 1 else "")
            for part in m.group(2).split(",")) + m.group(1), html, flags=re.I)
        if opts["js_mode"] == "off":
            html = re.sub(r"<script\b[^>]*>.*?</script\s*>", "", html, flags=re.I | re.S)
        return html
