"""Flowingo dashboard on Vercel: server.py's Flask app (/api routes + /img) behind DASHBOARD_KEY.
Open /api/login?key=<DASHBOARD_KEY> once; it sets a cookie. No DASHBOARD_KEY set = every request refused.
"""
import os, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

server.lock()
app = server.app  # Vercel serves this WSGI app


if __name__ == '__main__':  # self-check, no network
    c = app.test_client()
    os.environ['DASHBOARD_KEY'] = 'k1'
    assert server.ok_key('k1') and not server.ok_key('k2') and not server.ok_key('')
    assert c.get('/api/config').status_code == 401
    r = c.get('/api/login?key=k2'); assert r.status_code == 302 and r.headers['Location'].endswith('/login/')
    r = c.get('/api/login?key=k1'); assert r.status_code == 302 and 'fg_key=k1' in r.headers['Set-Cookie']
    assert c.get('/api/config').status_code == 200   # cookie now set
    assert c.get('/api/nope').status_code == 404
    os.environ['DASHBOARD_KEY'] = ''
    assert not server.ok_key('') and c.get('/api/config').status_code == 401  # unset key refuses all
    print('api/app self-check OK')
