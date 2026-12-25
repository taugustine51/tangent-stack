"""Private loopback server for Tangent Stack. No installed Python packages needed."""

import argparse
import csv
import io
import json
import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
DATA = Path(os.getenv("XDG_DATA_HOME") or Path.home() / ".local/share") / "tangent-stack"
PORT = 43127
# Edge uses the host and path for taskbar grouping. Keep the same origin for study data.
APP_PATH = "/tangent-stack"
EDGE = Path("/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
LIMIT = 32 * 1024 * 1024
FORMAT = "tangent-stack-v1"


def document_text(raw):
    with ZipFile(io.BytesIO(raw)) as z:
        part = z.getinfo("word/document.xml")
        if part.file_size > 8 * 1024 * 1024:
            raise ValueError("This Word document is too large. Paste the relevant section instead.")
        xml = z.read(part)
    if b"<!DOCTYPE" in xml.upper():
        raise ValueError("This document uses unsupported XML.")
    tree = ElementTree.fromstring(xml)
    words = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    parts = []
    for para in tree.iter(words + "p"):
        text = "".join((node.text or "") if node.tag.endswith("}t") else
                       {"br": "\n", "tab": "\t"}.get(node.tag.split("}")[-1], "") for node in para.iter())
        parts.append(text)
    return "\n".join(parts).strip()


def problems(text):
    """Recognize header-based CSV/TSV without splitting commas inside prose."""
    text = text.strip()
    if not text:
        return []
    head = text.splitlines()[0]
    delim = "\t" if "\t" in head else ","
    reader = csv.reader(io.StringIO(text), delimiter=delim, strict=True)
    fields = {"title", "question", "url", "answer", "topic", "difficulty", "hint", "solution"}
    aliases = {"problem": "question", "prompt": "question", "link": "url"}
    first = next(csv.reader([head], delimiter=delim))
    names = [s.strip().lower() for s in first]
    names = [aliases.get(n, n) for n in names]
    rows = []
    if set(names) & {"question", "title", "url"} and (len(names) > 1 or "\n" in text):
        next(reader)
        for row in reader:
            if len(row) > len(names):
                raise ValueError(f"Row {reader.line_num} has extra columns. Wrap fields containing commas in double quotes.")
            item = {key: s.strip() for key, s in zip(names, row) if key in fields}
            if any(item.values()):
                rows.append(item)
    else:
        for line in text.splitlines():
            line = line.strip().removeprefix("- ").strip()
            if line:
                link = line.lower().startswith(("https://", "http://")) and " " not in line
                rows.append({"url" if link else "question": line})
    if len(rows) > 1000:
        raise ValueError("Import up to 1,000 problems at once.")
    for i, item in enumerate(rows, 1):
        url = item.get("url", "")
        if url and (urlsplit(url).scheme not in {"http", "https"} or not urlsplit(url).hostname):
            raise ValueError(f"Problem {i} needs an http or https link.")
        title = item.get("title") or item.get("question") or url
        if not title:
            raise ValueError(f"Problem {i} needs a title, question or link.")
        item["title"] = title[:160]
        item["question"] = item.get("question") or title
    return rows


class Profile:
    def __init__(self, directory):
        self.path = directory / "study.json"
        self.lock = threading.Lock()

    def read(self):
        if not self.path.exists():
            return {"format": FORMAT, "revision": 0, "items": []}
        return json.loads(self.path.read_bytes())

    def save(self, payload):
        if not isinstance(payload, dict) or payload.get("format") != FORMAT:
            raise ValueError("Unrecognized data format.")
        if not isinstance(payload.get("items"), list):
            raise ValueError("Expected a list of study items.")
        with self.lock:
            if payload.get("revision") != self.read()["revision"]:
                return None
            payload["revision"] += 1
            self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            with tempfile.NamedTemporaryFile(dir=self.path.parent, delete=False) as f:
                tmp = Path(f.name)
                try:
                    f.write(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode())
                    f.flush()
                    os.fsync(f.fileno())
                    os.replace(tmp, self.path)
                finally:
                    tmp.unlink(missing_ok=True)
            return payload["revision"]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def authorized(self, writing=False):
        port = self.server.server_port
        host = self.headers.get("Host")
        if host not in {f"localhost:{port}", f"127.0.0.1:{port}"}:
            return False
        origin = self.headers.get("Origin")
        return (origin is None and not writing) or origin == f"http://{host}"

    def send(self, data, status=200, mime="application/json"):
        if mime == "application/json" and not isinstance(data, bytes):
            data = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                         "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.authorized():
            return self.send({"error": "Local requests only."}, 403)
        path = urlsplit(self.path).path
        if path == "/api/health":
            return self.send({"app": "Tangent Stack"})
        if path == "/api/data":
            try:
                return self.send(self.server.profile.read())
            except (OSError, ValueError):
                return self.send({"error": "Could not read study.json. Your saved file was left intact."}, 500)
        if path == APP_PATH:
            path = "/index.html"
        file = (WEB / (path.lstrip("/") or "index.html")).resolve()
        if not file.is_relative_to(WEB) or not file.is_file():
            return self.send({"error": "File not found."}, 404)
        mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        return self.send(file.read_bytes(), mime=mime)

    def do_POST(self):
        if not self.authorized(True):
            return self.send({"error": "Local requests only."}, 403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= LIMIT:
                return self.send({"error": "The file is empty or larger than 32 MB."}, 413)
            raw = self.rfile.read(size)
            if self.path == "/api/reload" and self.headers.get("X-Tangent-Reload") == "local":
                self.send({"reloading": True})
                self.server.reloading = True
                self.server.shutdown()
                return
            if self.path == "/api/save":
                version = self.server.profile.save(json.loads(raw))
                if version is None:
                    return self.send({"error": "Another window saved first. Copy any unsaved work and reload."}, 409)
                return self.send({"revision": version})
            if self.path == "/api/problems":
                return self.send({"rows": problems(raw.decode("utf-8-sig"))})
            if self.path == "/api/docx":
                return self.send({"text": document_text(raw)})
            return self.send({"error": "Unknown request."}, 404)
        except (BadZipFile, KeyError, ElementTree.ParseError, RuntimeError):
            return self.send({"error": "Could not read the Word file. Try a .docx or paste the text."}, 400)
        except (csv.Error, ValueError) as exc:
            return self.send({"error": str(exc)}, 400)
        except OSError:
            return self.send({"error": "Could not access local storage. Check disk space and permissions."}, 500)


def create_server(port, directory):
    http = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    http.profile = Profile(directory)
    http.reloading = False
    return http


def open_app(url, *, reuse_server=False):
    try:
        command = [str(EDGE), "--app=" + url.rstrip("/") + APP_PATH] if EDGE.exists() else ["explorer.exe", url]
        if reuse_server:
            # This WSL launcher has no server loop to keep it alive. Hand off
            # directly so WSL cannot exit before Windows starts the browser.
            os.execvp(command[0], command)
        subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, start_new_session=True)
    except OSError:
        print(f"Open {url} in a browser.", flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=PORT)
    p.add_argument("--data-dir", type=Path, default=DATA)
    p.add_argument("--open", action="store_true", help="Open a Windows app window from WSL")
    p.add_argument("--reload", action="store_true", help="Restart the existing local server in place")
    args = p.parse_args()
    if args.reload:
        origin = f"http://127.0.0.1:{args.port}"
        req = Request(origin + "/api/reload", data=b"{}", headers={"Origin": origin, "X-Tangent-Reload": "local"})
        try:
            with urlopen(req, timeout=3) as res:
                if json.load(res).get("reloading"):
                    print("Reload requested. Refresh the app in a moment.")
                    return
        except (OSError, ValueError):
            pass
        sys.exit("No compatible server responded. Open Tangent Stack from the Start menu.")
    try:
        server = create_server(args.port, args.data_dir)
    except OSError:
        url = f"http://127.0.0.1:{args.port}/"
        if args.open:
            try:
                with urlopen(url + "api/health", timeout=2) as res:
                    if json.load(res) == {"app": "Tangent Stack"}:
                        return open_app(url, reuse_server=True)
            except (OSError, ValueError):
                pass
        sys.exit("Port unavailable. Choose another with --port.")
    url = f"http://127.0.0.1:{server.server_port}/"
    print(url, flush=True)
    if args.open:
        open_app(url)
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    if server.reloading:
        # Reuse the launcher process and profile. Never accept a path or command from the request.
        with server.profile.lock:
            os.execv(sys.executable, [sys.executable, str(ROOT / "server.py"),
                     "--port", str(server.server_port), "--data-dir", str(args.data_dir)])


if __name__ == "__main__":
    main()
