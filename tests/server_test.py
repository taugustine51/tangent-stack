import io
import json
from http.client import HTTPConnection
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
import zipfile

try:
    import server
except ModuleNotFoundError as error:
    if error.name != "server":
        raise
    server = None


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(server, "A local study server is required")
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.start()

    def start(self):
        self.http = server.create_server(0, self.folder)
        threading.Thread(target=self.http.serve_forever, args=(0.01,), daemon=True).start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)
        self.host = "127.0.0.1:%s" % self.http.server_port

    def request(self, path, data=None, **headers):
        c = HTTPConnection(self.host, timeout=3)
        headers.setdefault("Origin", "http://" + self.host)
        headers.setdefault("Content-Type", "application/json")
        c.request("GET" if data is None else "POST", path, data, headers)
        res = c.getresponse()
        result = (res.status, res.read(), res.headers)
        c.close()
        return result

    def test_fresh_restart_and_stale_write(self):
        status, data, headers = self.request("/api/data")
        self.assertEqual(status, 200)
        self.assertIn("no-store", headers["Cache-Control"])
        record = json.loads(data)
        self.assertEqual(record["items"], [])
        record["items"] = [dict(id="p", kind="note", course=1, title="Integration", text="u", week="draft", updated=1)]
        body = json.dumps(record)
        self.assertEqual(self.request("/api/save", body)[0], 200)
        self.http.shutdown()
        self.start()
        self.assertEqual(self.request("/api/save", body)[0], 409)
        self.assertEqual(json.loads(self.request("/api/data")[1])["items"], record["items"])

    def test_reopen_waits_for_browser_handoff(self):
        # Use a real child process so returning before the handoff is observable.
        browser = self.folder / 'browser'
        opened = self.folder / 'browser.opened'
        browser.write_text('#!/bin/sh\nsleep 0.2\nprintf "%s" "$1" > "$0.opened"\n')
        browser.chmod(0o700)
        launcher = (
            'import server, sys\n'
            'from pathlib import Path\n'
            'server.EDGE = Path(sys.argv.pop(1))\n'
            'server.main()\n'
        )
        subprocess.run([sys.executable, '-c', launcher, str(browser), '--open',
                        '--port', str(self.http.server_port)], check=True, timeout=5)
        self.assertTrue(opened.is_file(), 'Launcher exited before the browser received the URL')
        self.assertEqual(opened.read_text(), f'--app=http://{self.host}/tangent-stack')

    def test_taskbar_launch_address_serves_the_study_desk(self):
        status, page, headers = self.request('/tangent-stack')
        self.assertEqual(status, 200)
        self.assertEqual(headers.get_content_type(), 'text/html')
        self.assertEqual(page, self.request('/')[1])
        self.assertEqual(self.request('/tangent-stack/other')[0], 404)

    def test_request_boundaries(self):
        self.assertEqual(self.http.server_address[0], "127.0.0.1")
        self.assertEqual(self.request("/api/data", Host="example.org")[0], 403)
        self.assertEqual(self.request("/api/save", "{}", Origin="http://example.org")[0], 403)
        self.assertEqual(self.request("/api/save", "this is text")[0], 400)
        self.assertEqual(self.request("/server.py")[0], 404)
        self.assertEqual(self.request("/../server.py")[0], 404)

    def test_docx(self):
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            z.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>one</w:t><w:t> two</w:t></w:r></w:p><w:p><w:r><w:t>three</w:t></w:r></w:p></w:body></w:document>')
        self.assertEqual(json.loads(self.request("/api/docx", b.getvalue())[1])["text"], "one two\nthree")
        self.assertEqual(self.request("/api/docx", b"not a word file")[0], 400)

    def test_quoted_fields_and_plain_links(self):
        text = 'title,question,answer,topic,difficulty\n"Point (2,3)",Compute x+y,5,Planes,Easy'
        result = json.loads(self.request("/api/problems", text)[1])["rows"]
        self.assertEqual(result[0]["title"], "Point (2,3)")
        self.assertEqual(result[0]["answer"], "5")
        plain = 'Integrate x, y and z\nhttps://example.org/hw'
        rows = json.loads(self.request("/api/problems", plain)[1])["rows"]
        self.assertEqual(rows[0]["question"], "Integrate x, y and z")
        self.assertEqual(rows[1]["url"], "https://example.org/hw")
        tsv = 'title\turl\ttopic\tdifficulty\nHW\thttps://example.org/hw\tPolar\tHard'
        self.assertEqual(json.loads(self.request("/api/problems", tsv)[1])["rows"][0]["topic"], "Polar")

    def test_csv_does_not_drop_extra_columns(self):
        status, body, _ = self.request('/api/problems', 'title,question,answer\nSlope,Find f(1,2),3')
        self.assertEqual(status,400)
        self.assertIn('2',json.loads(body)['error'])
