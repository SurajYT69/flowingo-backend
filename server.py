"""Local Flowingo server: serves web/ and a JSON API. Binds to 127.0.0.1 only.
Run: python server.py  ->  http://127.0.0.1:8787
"""
import json, re, urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import account, engine, images, niche_ai, youtube

ROOT = Path(__file__).parent
# New app (studio/, Next.js static export) when built; the old web/ app otherwise.
WEB = ROOT / 'studio' / 'out' if (ROOT / 'studio' / 'out' / 'index.html').exists() else ROOT / 'web'
ROUTES = []


def route(method, pattern):
    def deco(fn):
        ROUTES.append((method, re.compile(pattern + '$'), fn))
        return fn
    return deco


def num(q, k, scale=1):
    return float(q[k]) * scale if q.get(k) not in (None, '') else None


@route('GET', r'/api/creators')
def r_creators(q, b):
    return engine.search(q.get('q', ''), sort=q.get('sort', 'er_median'), list_id=q.get('list') or None,
                         min_followers=num(q, 'min_f'), max_followers=num(q, 'max_f'), min_er=num(q, 'min_er', 0.01),
                         niches=[n for n in q.get('niche', '').split(',') if n], languages=[q['lang']] if q.get('lang') else None,
                         city_tier=q.get('tier') or None, max_risk=q.get('risk') or None)


@route('GET', r'/api/creators/(?P<u>[\w.]+)')
def r_creator(q, b, u):
    c = engine.creator(u)
    if not c:
        return {'error': 'not found'}, 404
    c['youtube'] = youtube.get(u)
    c['youtube_hint'] = youtube.find_handle(f"{c.get('biography', '')} {c.get('website', '')}")
    c['youtube_enabled'] = bool(youtube.key())
    return c


@route('POST', r'/api/niche/(?P<u>[\w.]+)')
def r_niche(q, b, u):
    return {'niches': niche_ai.set_override(u, b.get('niches') or [])}


@route('POST', r'/api/youtube/(?P<u>[\w.]+)')
def r_youtube(q, b, u):
    return youtube.link(u, b.get('handle', ''))


@route('POST', r'/api/fetch')
def r_fetch(q, b):
    text = b.get('handles', '')
    if b.get('sheet'):
        try:
            text += '\n' + engine.sheet_csv(b['sheet'].strip())
        except Exception as e:
            return {'error': f'Could not read that sheet: {e}'}, 400
    handles = engine.handles_from_text(text)[:30]  # ponytail: synchronous, 30 per request; add a job queue when batches grow
    return [{'handle': h, 'ok': ok, 'message': msg} for h, ok, msg in engine.add(handles, delay=0.5)]


@route('GET', r'/api/suggestions')
def r_suggestions(q, b):
    return engine.suggestions()


@route('GET', r'/api/brands/(?P<h>[\w.]+)')
def r_brand(q, b, h):
    return engine.brand_report(h)


@route('GET', r'/api/lists')
def r_lists(q, b):
    return engine.lists()


@route('POST', r'/api/lists')
def r_list_new(q, b):
    return {'id': engine.create_list(b.get('name', ''), b.get('client', ''))}


@route('POST', r'/api/lists/(?P<i>\d+)/items')
def r_list_item(q, b, i):
    engine.list_set(int(i), b['username'], b.get('on', True), b.get('note', ''))
    return {'ok': True}


@route('DELETE', r'/api/lists/(?P<i>\d+)')
def r_list_del(q, b, i):
    engine.delete_list(int(i))
    return {'ok': True}


@route('GET', r'/api/campaigns')
def r_camps(q, b):
    return engine.campaigns()


@route('POST', r'/api/campaigns')
def r_camp_new(q, b):
    return {'id': engine.create_campaign(b.get('name', ''), b.get('client', ''), b.get('brand', ''), b.get('budget') or None)}


@route('GET', r'/api/campaigns/(?P<i>\d+)')
def r_camp(q, b, i):
    return engine.campaign_report(int(i)) or ({'error': 'not found'}, 404)


@route('POST', r'/api/campaigns/(?P<i>\d+)/posts')
def r_camp_post(q, b, i):
    ok, msg = engine.add_campaign_post(int(i), b.get('url', ''), b.get('username', ''), b.get('cost') or None)
    return {'ok': ok, 'message': msg}


@route('POST', r'/api/campaigns/(?P<i>\d+)/refresh')
def r_camp_refresh(q, b, i):
    engine.refresh_campaign(int(i))
    return engine.campaign_report(int(i))


@route('GET', r'/api/utm')
def r_utm(q, b):
    return {'url': engine.utm(q.get('url', ''), q.get('campaign', ''), q.get('creator', ''))}


@route('GET', r'/api/pipeline')
def r_pipe(q, b):
    return {'stages': engine.STAGES, 'items': engine.pipeline()}


@route('POST', r'/api/pipeline/(?P<u>[\w.]+)')
def r_pipe_set(q, b, u):
    return engine.set_pipeline(u, **b)


@route('DELETE', r'/api/pipeline/(?P<u>[\w.]+)')
def r_pipe_del(q, b, u):
    engine.remove_pipeline(u)
    return {'ok': True}


@route('GET', r'/api/account')
def r_account(q, b):
    days = int(q.get('days', 30)) if q.get('days') in ('7', '14', '30') else 30
    return {**account.overview(), 'insights': account.profile_insights(days), 'audience': account.audience()}


@route('GET', r'/api/account/posts')
def r_account_posts(q, b):
    ps = account.posts()
    return {'posts': ps, 'summary': account.summary(ps), 'best_times': account.best_times(ps)}


@route('GET', r'/api/config')
def r_config(q, b):
    return json.loads((Path(__file__).parent / 'config.json').read_text())


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(WEB), **k)

    def send_body(self, body, ctype, code=200, extra=()):
        b = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(b)))
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(b)

    def dispatch(self, method):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if u.path == '/img':
            f = images.get(q.get('u', ''))
            if not f:
                return self.send_body(b'', 'image/gif', 404)
            return self.send_body(f.read_bytes(), 'image/jpeg', extra=[('Cache-Control', 'max-age=604800')])
        if u.path == '/api/export.csv':
            rows = engine.search(q.get('q', ''), list_id=q.get('list') or None)['results']
            name = re.sub(r'\W+', '-', q.get('name', 'flowingo-creators')).strip('-') or 'flowingo-creators'
            return self.send_body(engine.to_csv(rows), 'text/csv; charset=utf-8', extra=[('Content-Disposition', f'attachment; filename="{name}.csv"')])
        for m, pat, fn in ROUTES:
            if m == method and (mt := pat.match(u.path)):
                body = {}
                if method in ('POST', 'DELETE') and int(self.headers.get('Content-Length', 0) or 0):
                    body = json.loads(self.rfile.read(int(self.headers['Content-Length'])) or b'{}')
                res = fn(q, body, **mt.groupdict())
                res, code = res if isinstance(res, tuple) else (res, 200)
                return self.send_body(json.dumps(res), 'application/json', code)
        if method == 'GET':
            # Next.js prefetch files: /x/__next.x.__PAGE__.txt lives at /x/__next.x/__PAGE__.txt in the export
            if u.path.endswith('.__PAGE__.txt') and not Path(self.translate_path(u.path)).exists():
                self.path = re.sub(r'\.(__PAGE__\.txt)$', r'/\1', u.path) + ('?' + u.query if u.query else '')
            elif not Path(self.translate_path(u.path)).exists() and (WEB / '404.html').exists():
                return self.send_body((WEB / '404.html').read_bytes(), 'text/html; charset=utf-8', 404)
            return super().do_GET()
        self.send_body(json.dumps({'error': 'not found'}), 'application/json', 404)

    def do_GET(self): self.dispatch('GET')
    def do_POST(self): self.dispatch('POST')
    def do_DELETE(self): self.dispatch('DELETE')

    def end_headers(self):
        if self.path.startswith('/_next/static/'):
            self.send_header('Cache-Control', 'public, max-age=31536000, immutable')
        super().end_headers()

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    print('Flowingo on http://127.0.0.1:8787')
    ThreadingHTTPServer(('127.0.0.1', 8787), H).serve_forever()
