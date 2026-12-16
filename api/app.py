"""Flowingo dashboard API on Vercel: server.py's /api routes and /img, behind a key.
Open /api/login?key=<DASHBOARD_KEY> once; it sets a cookie. No DASHBOARD_KEY set = every request refused.
"""
import hmac, http.cookies, json, os, sys, urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

COOKIE = 'fg_key'


def ok_key(got):
    want = os.environ.get('DASHBOARD_KEY', '').strip()
    return bool(want) and hmac.compare_digest((got or '').encode(), want.encode())


class handler(BaseHTTPRequestHandler):
    send_body = server.H.send_body

    def cookie(self):
        c = http.cookies.SimpleCookie(self.headers.get('Cookie') or '')
        return c[COOKIE].value if COOKIE in c else ''

    def dispatch(self, method):
        u = urllib.parse.urlparse(self.path)
        if u.path == '/api/login':
            key = urllib.parse.parse_qs(u.query).get('key', [''])[0]
            if not ok_key(key):
                return self.send_body(b'', 'text/plain', 302, extra=[('Location', '/login/')])  # wrong key: back to the form
            return self.send_body(b'', 'text/plain', 302, extra=[
                ('Set-Cookie', f'{COOKIE}={key}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax'), ('Location', '/')])
        if not ok_key(self.cookie()):
            return self.send_body(json.dumps({'error': 'Login first: open /api/login?key=...'}), 'application/json', 401)
        known = u.path in ('/img', '/api/export.csv') or any(m == method and p.match(u.path) for m, p, _ in server.ROUTES)
        if not known:  # H.dispatch would fall back to static files, which this class can't serve
            return self.send_body(json.dumps({'error': 'not found'}), 'application/json', 404)
        return server.H.dispatch(self, method)

    def do_GET(self): self.dispatch('GET')
    def do_POST(self): self.dispatch('POST')
    def do_DELETE(self): self.dispatch('DELETE')


if __name__ == '__main__':  # self-check, no network
    os.environ['DASHBOARD_KEY'] = 'k1'
    assert ok_key('k1') and not ok_key('k2') and not ok_key('')
    os.environ['DASHBOARD_KEY'] = ''
    assert not ok_key('')  # unset key refuses all
    print('api/app self-check OK')
