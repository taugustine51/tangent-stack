"""Verify the actual update contract using a running copy and throwaway data."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.request import urlopen, Request


class UpdateTest(unittest.TestCase):
    def test_change_files_while_running_and_keep_study_data(self):
        with tempfile.TemporaryDirectory() as folder:
            project = Path(folder) / 'app'
            web = project / 'web'
            web.mkdir(parents=True)
            shutil.copy('server.py', project)
            page = web / 'index.html'
            page.write_text('original')
            proc = subprocess.Popen([sys.executable, 'server.py', '--port', '0',
                '--data-dir', str(Path(folder) / 'data')], cwd=project, stdout=subprocess.PIPE, text=True)
            try:
                base = proc.stdout.readline().strip()
                def get(path=''):
                    with urlopen(base + path, timeout=3) as res:
                        self.assertIn('no-store', res.headers['Cache-Control'])
                        return res.read()
                self.assertEqual(get(), b'original')
                profile = json.loads(get('api/data'))
                profile['items'] = [dict(kind='note',id='n',course=1,week='draft',title='A',text='Keep me',updated=7)]
                with urlopen(Request(base+'api/save', data=json.dumps(profile).encode(),
                             headers={'Origin':base.rstrip('/')}), timeout=3) as res:
                    self.assertEqual(res.status, 200)
                page.write_text('updated')
                self.assertEqual(get(), b'updated')
                self.assertEqual(json.loads(get('api/data'))['items'],profile['items'])
                backend = project / 'server.py'
                backend.write_text(backend.read_text().replace('"app": "Tangent Stack"', '"app": "Updated"'))
                cmd = [sys.executable, 'server.py', '--port',base.split(':')[-1].strip('/'),'--reload']
                reload = subprocess.run(cmd,cwd=project,capture_output=True,text=True,timeout=8)
                self.assertEqual(reload.returncode,0,reload.stderr)
                for _ in range(60):
                    try:
                        if json.loads(get('api/health'))['app']=='Updated':
                            break
                    except OSError:
                        pass
                    time.sleep(.05)
                self.assertEqual(json.loads(get('api/health'))['app'],'Updated')
                self.assertEqual(json.loads(get('api/data'))['items'],profile['items'])
            finally:
                proc.terminate()
                proc.wait(timeout=5)
                proc.stdout.close()
