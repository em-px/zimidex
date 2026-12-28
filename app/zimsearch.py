"""Incremental text/OCR index for local ZIM archives."""
import asyncio
import contextlib
import html
import logging
import re
import sqlite3
import subprocess
import tempfile
import threading
from html.parser import HTMLParser
from pathlib import Path

from libzim.reader import Archive

log = logging.getLogger("zim.search")
MAX_ENTRY_BYTES = 32 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/tiff", "image/gif"}


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.title = []
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        self.in_title = tag.lower() == "title"
        if tag.lower() in ("script", "style", "noscript", "svg"):
            self.parts.append(" ")
        if tag.lower() == "img":
            alt = dict(attrs).get("alt", "")
            if alt:
                self.parts.append(" " + alt + " ")

    def handle_endtag(self, tag):
        if tag.lower() == "title":
            self.in_title = False
        if tag.lower() in ("p", "div", "br", "li", "h1", "h2", "h3", "tr"):
            self.parts.append(" ")

    def handle_data(self, data):
        if self.in_title:
            self.title.append(data)
        self.parts.append(data)


class ZimSearchIndex:
    def __init__(self, path, languages="deu+eng", workers=1):
        self.path = Path(path)
        self.languages = languages
        self.worker_count = max(1, min(2, int(workers)))
        self.queue = asyncio.Queue(maxsize=32)
        self.pending = set()
        self.tasks = []
        self.lock = threading.Lock()
        self._init_db()

    def db(self):
        conn = sqlite3.connect(self.path, timeout=30)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=30000")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    db = contextlib.contextmanager(db)

    def _init_db(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.db() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("""CREATE TABLE IF NOT EXISTS archive_index(
              id TEXT PRIMARY KEY, path TEXT NOT NULL, size INTEGER NOT NULL, mtime_ns INTEGER NOT NULL,
              status TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0,
              error TEXT, updated REAL NOT NULL DEFAULT (unixepoch()))""")
            db.execute("""CREATE TABLE IF NOT EXISTS document(
              id INTEGER PRIMARY KEY, archive_id TEXT NOT NULL, entry_path TEXT NOT NULL,
              title TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL, source TEXT NOT NULL,
              status TEXT NOT NULL, text TEXT NOT NULL, UNIQUE(archive_id,entry_path,source))""")
            db.execute("CREATE VIRTUAL TABLE IF NOT EXISTS document_fts USING fts5(title, text, archive_id UNINDEXED, entry_path UNINDEXED, source UNINDEXED, content='document', content_rowid='id', tokenize='unicode61')")
            db.executescript("""CREATE TRIGGER IF NOT EXISTS document_ai AFTER INSERT ON document BEGIN
              INSERT INTO document_fts(rowid,title,text,archive_id,entry_path,source) VALUES(new.id,new.title,new.text,new.archive_id,new.entry_path,new.source); END;
              CREATE TRIGGER IF NOT EXISTS document_ad AFTER DELETE ON document BEGIN
              INSERT INTO document_fts(document_fts,rowid,title,text,archive_id,entry_path,source) VALUES('delete',old.id,old.title,old.text,old.archive_id,old.entry_path,old.source); END;
              CREATE TRIGGER IF NOT EXISTS document_au AFTER UPDATE ON document BEGIN
              INSERT INTO document_fts(document_fts,rowid,title,text,archive_id,entry_path,source) VALUES('delete',old.id,old.title,old.text,old.archive_id,old.entry_path,old.source);
              INSERT INTO document_fts(rowid,title,text,archive_id,entry_path,source) VALUES(new.id,new.title,new.text,new.archive_id,new.entry_path,new.source); END;""")

    def start(self):
        if not self.tasks:
            self.tasks = [asyncio.create_task(self._worker()) for _ in range(self.worker_count)]

    async def close(self):
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks.clear()

    async def enqueue(self, archive_id, path):
        if archive_id in self.pending:
            return False
        try:
            self.queue.put_nowait((archive_id, str(path)))
            self.pending.add(archive_id)
            return True
        except asyncio.QueueFull:
            return False

    async def _worker(self):
        while True:
            archive_id, path = await self.queue.get()
            try:
                await asyncio.to_thread(self.index_archive, archive_id, path)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                log.exception("Indexierung fehlgeschlagen: %s", path)
                with self.db() as db:
                    db.execute("UPDATE archive_index SET status='failed',error=?,updated=unixepoch() WHERE id=?", (str(exc)[:1000], archive_id))
            finally:
                self.pending.discard(archive_id)
                self.queue.task_done()

    def _ocr_image(self, data, suffix):
        with tempfile.TemporaryDirectory(prefix="zim-ocr-") as temp:
            image = Path(temp) / ("source" + suffix)
            image.write_bytes(data)
            proc = subprocess.run(["tesseract", str(image), "stdout", "-l", self.languages],
                                  capture_output=True, text=True, timeout=90, check=False)
            if proc.returncode:
                raise RuntimeError(proc.stderr[-1000:] or "Tesseract fehlgeschlagen")
            return proc.stdout.strip()

    def _pdf_text(self, data):
        with tempfile.TemporaryDirectory(prefix="zim-pdf-") as temp:
            pdf = Path(temp) / "source.pdf"
            pdf.write_bytes(data)
            text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True,
                                  text=True, timeout=60, check=False)
            found = text.stdout.strip() if text.returncode == 0 else ""
            if len(found.split()) >= 20:
                return found, "pdf_text"
            render = subprocess.run(["pdftoppm", "-f", "1", "-l", "20", "-scale-to", "1800", "-png", str(pdf), str(Path(temp) / "page")],
                                    capture_output=True, timeout=90, check=False)
            if render.returncode:
                raise RuntimeError(render.stderr.decode("utf-8", "replace")[-1000:] or "PDF-Rasterisierung fehlgeschlagen")
            pages = []
            for image in sorted(Path(temp).glob("page-*.png")):
                pages.append(self._ocr_image(image.read_bytes(), ".png"))
            return "\n".join(x for x in pages if x), "ocr"

    def index_archive(self, archive_id, path):
        stat = Path(path).stat()
        with self.db() as db:
            row = db.execute("SELECT size,mtime_ns,status FROM archive_index WHERE id=?", (archive_id,)).fetchone()
            if row and row["size"] == stat.st_size and row["mtime_ns"] == stat.st_mtime_ns and row["status"] == "completed":
                return
            db.execute("INSERT INTO archive_index(id,path,size,mtime_ns,status,total,done,error,updated) VALUES(?,?,?,?, 'running',0,0,NULL,unixepoch()) ON CONFLICT(id) DO UPDATE SET path=excluded.path,size=excluded.size,mtime_ns=excluded.mtime_ns,status='running',total=0,done=0,error=NULL,updated=unixepoch()", (archive_id, str(path), stat.st_size, stat.st_mtime_ns))
        zim = Archive(str(path))
        total, done = zim.entry_count, 0
        with self.db() as db:
            db.execute("UPDATE archive_index SET total=? WHERE id=?", (total, archive_id))
        iterator = getattr(zim, "iter_efficient", None)
        if iterator:
            entries = iterator()
        else:
            # libzim 3.x exposes entry lookup by numeric id but is not iterable.
            # Newer releases provide iter_efficient(); keep compatibility with
            # the project's pinned libzim 3.13.x using its existing id lookup.
            entries = (zim._get_entry_by_id(entry_id) for entry_id in range(zim.entry_count))
        with self.lock:
            for entry in entries:
                done += 1
                try:
                    item = entry.get_item()
                    mime = item.mimetype or "application/octet-stream"
                    if item.size > MAX_ENTRY_BYTES:
                        continue
                    with self.db() as db:
                        if db.execute("SELECT 1 FROM document WHERE archive_id=? AND entry_path=? AND status='done' LIMIT 1", (archive_id, entry.path)).fetchone():
                            continue
                    raw = bytes(item.content)
                    title = entry.title or entry.path
                    if mime == "text/html":
                        parser = TextExtractor()
                        parser.feed(raw.decode("utf-8", "replace"))
                        text = html.unescape(re.sub(r"\s+", " ", " ".join(parser.parts))).strip()
                        title = " ".join(parser.title).strip() or title
                        source = "html"
                    elif mime.startswith("text/"):
                        text = raw.decode("utf-8", "replace")
                        source = "text"
                    elif mime == "application/pdf":
                        text, source = self._pdf_text(raw)
                    elif mime in IMAGE_TYPES:
                        text = self._ocr_image(raw, Path(entry.path).suffix.lower() or ".img")
                        source = "ocr"
                    else:
                        continue
                    if text:
                        with self.db() as db:
                            db.execute("INSERT INTO document(archive_id,entry_path,title,mime,source,status,text) VALUES(?,?,?,?,?,'done',?) ON CONFLICT(archive_id,entry_path,source) DO UPDATE SET title=excluded.title,mime=excluded.mime,status='done',text=excluded.text", (archive_id, entry.path, title, mime, source, text))
                except Exception as exc:
                    log.warning("Eintrag übersprungen %s:%s: %s", archive_id, entry.path, exc)
                if done % 100 == 0:
                    with self.db() as db:
                        db.execute("UPDATE archive_index SET done=?,updated=unixepoch() WHERE id=?", (done, archive_id))
        with self.db() as db:
            db.execute("UPDATE archive_index SET status='completed',done=?,updated=unixepoch() WHERE id=?", (done, archive_id))

    def search(self, query, archive=None, source=None, limit=25, offset=0):
        # FTS5 treats punctuation and operators in MATCH expressions as syntax.
        # Search-box input is plain text, so turn it into quoted tokens instead
        # of letting characters such as '+', ':', or quotes break the request.
        tokens = re.findall(r"\w+", query, flags=re.UNICODE)
        if not tokens:
            return {"total": 0, "items": []}
        terms = " AND ".join(f'"{token}"' for token in tokens)
        clauses, params = ["document_fts MATCH ?"], [terms]
        if archive:
            clauses.append("document_fts.archive_id=?"); params.append(archive)
        if source:
            clauses.append("document_fts.source=?"); params.append(source)
        where = " AND ".join(clauses)
        with self.db() as db:
            total = db.execute(f"SELECT count(*) FROM document_fts WHERE {where}", params).fetchone()[0]
            rows = db.execute(f"SELECT document_fts.archive_id,document_fts.entry_path,document_fts.source,document.title,document.mime,snippet(document_fts,1,'<mark>','</mark>',' … ',18) AS snippet,bm25(document_fts) AS rank FROM document_fts JOIN document ON document.id=document_fts.rowid WHERE {where} ORDER BY rank LIMIT ? OFFSET ?", (*params, min(100, max(1, limit)), max(0, offset))).fetchall()
            return {"total": total, "items": [dict(row) for row in rows]}
