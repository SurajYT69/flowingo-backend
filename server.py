"""Flowingo web server (Flask): JSON API + /img + the built app (studio/out, else the old web/).
Local:  python server.py  ->  http://127.0.0.1:8787 (127.0.0.1 only).
Vercel: api/app.py imports `app`. Login (Google/Facebook via Supabase, invite-only) is on whenever SUPABASE_URL and
SUPABASE_ANON_KEY are set; modules/ holds the blueprints (auth, connections, webhooks, and the product modules).
"""
import json, os, re
from pathlib import Path
from flask import Flask, abort, g, jsonify, redirect, request, send_file, send_from_directory
import account, engine, images, modules, niche_ai, youtube
from modules import auth

ROOT = Path(__file__).parent
# New app (studio/, Next.js static export) when built; the old web/ app otherwise.
WEB = ROOT / 'studio' / 'out' if (ROOT / 'studio' / 'out' / 'index.html').exists() else ROOT / 'web'

app = Flask(__name__, static_folder=None)
app.json.sort_keys = False      # keep engine's field order
app.json.ensure_ascii = True    # same bytes as the old json.dumps


def q():
    return request.args


def body():
    return request.get_json(silent=True) or {}


def num(k, scale=1):
    v = request.args.get(k)
    return float(v) * scale if v not in (None, '') else None


def not_found():
    return jsonify(error='not found'), 404


# ---------- login: Supabase Auth + invite-only (modules/auth.py) ----------

modules.register(app)


def lock():
    """Kept for api/app.py: login is required whenever Supabase is configured (SUPABASE_URL + SUPABASE_ANON_KEY)."""


@app.before_request
def gate():
    p = request.path
    if not (p.startswith('/api/') or p == '/img') or p.startswith(modules.PUBLIC):
        return None
    if not os.environ.get('VERCEL') and not auth.enabled():  # local without Supabase config: open (127.0.0.1 only)
        return None
    stop = auth.gate()  # Supabase login, or the old DASHBOARD_KEY cookie until the new login page ships
    if stop or request.blueprint or not p.startswith('/api/'):
        return stop
    # Older routes below use global tables: they belong to workspace 1 only, and viewers may only read.
    if g.ws != 1:
        return jsonify(error='This older screen belongs to the original workspace. Use the module screens instead.'), 403
    if request.method not in ('GET', 'HEAD') and g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers can only read.'), 403
    return None


# ---------- API ----------

@app.get('/api/creators')
def r_creators():
    a = q()
    return engine.search(a.get('q', ''), sort=a.get('sort', 'er_median'), list_id=a.get('list') or None,
                         min_followers=num('min_f'), max_followers=num('max_f'), min_er=num('min_er', 0.01),
                         niches=[n for n in a.get('niche', '').split(',') if n], languages=[a['lang']] if a.get('lang') else None,
                         city_tier=a.get('tier') or None, max_risk=a.get('risk') or None)


@app.get('/api/creators/<u>')
def r_creator(u):
    c = engine.creator(u)
    if not c:
        return not_found()
    c['youtube'] = youtube.get(u)
    c['youtube_hint'] = youtube.find_handle(f"{c.get('biography', '')} {c.get('website', '')}")
    c['youtube_enabled'] = bool(youtube.key())
    return c


@app.post('/api/niche/<u>')
def r_niche(u):
    return {'niches': niche_ai.set_override(u, body().get('niches') or [])}


@app.post('/api/youtube/<u>')
def r_youtube(u):
    return youtube.link(u, body().get('handle', ''))


@app.post('/api/fetch')
def r_fetch():
    b = body()
    text = b.get('handles', '')
    if b.get('sheet'):
        try:
            text += '\n' + engine.sheet_csv(b['sheet'].strip())
        except Exception as e:
            return {'error': f'Could not read that sheet: {e}'}, 400
    handles = engine.handles_from_text(text)[:30]  # ponytail: synchronous, 30 per request; add a job queue when batches grow
    return jsonify([{'handle': h, 'ok': ok, 'message': msg} for h, ok, msg in engine.add(handles, delay=0.5)])


@app.get('/api/suggestions')
def r_suggestions():
    return jsonify(engine.suggestions())


@app.get('/api/brands/<h>')
def r_brand(h):
    return jsonify(engine.brand_report(h))


@app.get('/api/lists')
def r_lists():
    return jsonify(engine.lists())


@app.post('/api/lists')
def r_list_new():
    b = body()
    return {'id': engine.create_list(b.get('name', ''), b.get('client', ''))}


@app.post('/api/lists/<int:i>/items')
def r_list_item(i):
    b = body()
    engine.list_set(i, b['username'], b.get('on', True), b.get('note', ''))
    return {'ok': True}


@app.delete('/api/lists/<int:i>')
def r_list_del(i):
    engine.delete_list(i)
    return {'ok': True}


@app.get('/api/campaigns')
def r_camps():
    return jsonify(engine.campaigns())


@app.post('/api/campaigns')
def r_camp_new():
    b = body()
    return {'id': engine.create_campaign(b.get('name', ''), b.get('client', ''), b.get('brand', ''), b.get('budget') or None)}


@app.get('/api/campaigns/<int:i>')
def r_camp(i):
    return engine.campaign_report(i) or not_found()


@app.post('/api/campaigns/<int:i>/posts')
def r_camp_post(i):
    b = body()
    ok, msg = engine.add_campaign_post(i, b.get('url', ''), b.get('username', ''), b.get('cost') or None)
    return {'ok': ok, 'message': msg}


@app.post('/api/campaigns/<int:i>/refresh')
def r_camp_refresh(i):
    engine.refresh_campaign(i)
    return jsonify(engine.campaign_report(i))


@app.get('/api/utm')
def r_utm():
    a = q()
    return {'url': engine.utm(a.get('url', ''), a.get('campaign', ''), a.get('creator', ''))}


@app.get('/api/pipeline')
def r_pipe():
    return {'stages': engine.STAGES, 'items': engine.pipeline()}


@app.post('/api/pipeline/<u>')
def r_pipe_set(u):
    return jsonify(engine.set_pipeline(u, **body()))


@app.delete('/api/pipeline/<u>')
def r_pipe_del(u):
    engine.remove_pipeline(u)
    return {'ok': True}


@app.get('/api/account')
def r_account():
    d = request.args.get('days')
    days = int(d) if d in ('7', '14', '30') else 30
    return {**account.overview(), 'insights': account.profile_insights(days), 'audience': account.audience()}


@app.get('/api/account/posts')
def r_account_posts():
    ps = account.posts()
    return {'posts': ps, 'summary': account.summary(ps), 'best_times': account.best_times(ps)}


@app.get('/api/config')
def r_config():
    return json.loads((ROOT / 'config.json').read_text())


@app.get('/api/export.csv')
def r_export():
    a = q()
    rows = engine.search(a.get('q', ''), list_id=a.get('list') or None)['results']
    name = re.sub(r'\W+', '-', a.get('name', 'flowingo-creators')).strip('-') or 'flowingo-creators'
    return engine.to_csv(rows), 200, {'Content-Type': 'text/csv; charset=utf-8',
                                      'Content-Disposition': f'attachment; filename="{name}.csv"'}


@app.get('/img')
def r_img():
    f = images.get(request.args.get('u', ''))
    if not f:
        return b'', 404, {'Content-Type': 'image/gif'}
    r = send_file(f, mimetype='image/jpeg', conditional=False)
    r.headers['Cache-Control'] = 'max-age=604800'
    return r


@app.route('/api/<path:_>', methods=['GET', 'POST', 'DELETE'])
def r_api_missing(_):
    return not_found()


# ---------- the built app (local only; on Vercel the static files are served by Vercel) ----------

@app.get('/')
@app.get('/<path:p>')
def static_app(p=''):
    f = WEB / p
    if p.endswith('.__PAGE__.txt') and not f.exists():
        # Next.js prefetch files: /x/__next.x.__PAGE__.txt lives at /x/__next.x/__PAGE__.txt in the export
        p = re.sub(r'\.(__PAGE__\.txt)$', r'/\1', p)
        f = WEB / p
    if f.is_dir():
        if not (f / 'index.html').exists():
            abort(404)
        if p and not p.endswith('/'):
            return redirect('/' + p + '/')
        p = (p + 'index.html') if p else 'index.html'
        f = WEB / p
    if not f.is_file():
        abort(404)
    r = send_from_directory(WEB, p)
    if p.startswith('_next/static/'):
        r.headers['Cache-Control'] = 'public, max-age=31536000, immutable'
    return r


@app.errorhandler(404)
def page_404(_):
    if request.path.startswith('/api/') or request.path == '/img':
        return not_found()
    if (WEB / '404.html').exists():
        return send_file(WEB / '404.html', mimetype='text/html'), 404
    return 'Not found', 404


if __name__ == '__main__':
    print('Flowingo on http://127.0.0.1:8787')
    app.run('127.0.0.1', 8787, threaded=True)
