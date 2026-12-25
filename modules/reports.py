"""Monthly client report of a connected account: a private link that expires and can be turned off, plus the same numbers for the PDF.

The numbers are frozen when the report is made, so the client sees the same figures on every visit. Built only from saved data (no Meta calls).

GET    /api/reports?ig=                       saved reports + the account's report name and logo
GET    /api/reports/preview?ig=&month=        numbers for a month, nothing saved
POST   /api/reports                           {ig, month, sections, note, days} save + make the link
GET    /api/reports/<id>                      one saved report
POST   /api/reports/<id>/link                 {days} new link; the old one stops working
POST   /api/reports/<id>/revoke               turn the link off
DELETE /api/reports/<id>
PUT    /api/reports/brand                     {ig, name, logo: data URL or null}
GET    /api/public/client-report/<token>      what the client sees (no login)
GET    /api/public/client-report/<token>/img/<media_id>
"""
import base64, io, json, re, secrets, statistics as st, sys
from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from .common import base_url, by_link_token, env, link_token, refuse, row, rows, run

bp = Blueprint('reports', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
SECTIONS = ('metrics', 'posts', 'plan', 'dms', 'competitors')
DAYS = (7, 30, 90)
EDITORS = ('owner', 'admin', 'member')
TOTALS = ('views', 'reach', 'total_interactions', 'profile_views', 'website_clicks')
P = '/api/reports'


# ---------- numbers ----------

def bounds(month):
    start = datetime.strptime(month + '-01', '%Y-%m-%d').date()
    return start, (start + timedelta(days=32)).replace(day=1)


def last_month(today=None):
    """The last finished month in India, YYYY-MM."""
    return ((today or datetime.now(IST).date()).replace(day=1) - timedelta(days=1)).strftime('%Y-%m')


def ts(d):
    return datetime(d.year, d.month, d.day, tzinfo=IST)


def month_numbers(days, start, end, before=None):
    """Pure. days = account_daily rows of the month, oldest first; before = followers at the end of the day before.
    A number Instagram never gave is None, not zero."""
    out = {k: (sum(v) if (v := [d[k] for d in days if d.get(k) is not None]) else None) for k in TOTALS}
    f = [d['followers'] for d in days if d.get('followers') is not None]
    base = before if before is not None else (f[0] if len(f) > 1 else None)
    return {**out, 'followers': f[-1] if f else None, 'followers_gained': f[-1] - base if f and base is not None else None,
            'days_saved': len(days), 'days_in_month': (end - start).days}


def comparable(cur, prev):
    """Months are compared only when both were recorded nearly in full; otherwise a gap would look like a fall."""
    return all(m['days_saved'] >= 0.9 * m['days_in_month'] for m in (cur, prev))


def post_numbers(ps):
    """Pure. Feed posts of the month -> totals, formats, best posts."""
    rate = lambda p: p['total_interactions'] / p['reach'] if p.get('reach') and p.get('total_interactions') is not None else None
    items = [{'media_id': p['media_id'], 'date': p['posted_at'].astimezone(IST).date().isoformat(), 'kind': p['product_type'], 'url': p['permalink'],
              'caption': ((p['caption'] or '').strip().split('\n')[0])[:120], 'thumb': p['thumbnail'],
              **{k: p.get(k) for k in ('views', 'reach', 'likes', 'comments', 'shares', 'saved')},
              'engagement': round(100 * r, 2) if (r := rate(p)) is not None else None, 'interactions': p.get('total_interactions')} for p in ps]
    med = lambda xs: round(st.median(xs), 2) if xs else None
    kinds = {}
    for i in items:
        kinds.setdefault(i['kind'], []).append(i)
    return {'count': len(items), 'engagement': med([i['engagement'] for i in items if i['engagement'] is not None]),
            'formats': sorted(({'kind': k, 'posts': len(v), 'engagement': med([i['engagement'] for i in v if i['engagement'] is not None]),
                                'views': med([i['views'] for i in v if i['views'] is not None])} for k, v in kinds.items()), key=lambda x: -x['posts']),
            'best': sorted(items, key=lambda i: -(i['interactions'] or 0))[:6], 'days': [{'date': i['date'], 'kind': i['kind'], 'id': i['media_id'], 'url': i['url']} for i in items]}


def plan_numbers(items, today):
    """Pure: same counting as the planner's month summary."""
    live = [i for i in items if i['status'] not in ('idea', 'skipped')]
    posted = [i for i in live if i['status'] == 'posted']
    missed = [i for i in live if i['status'] != 'posted' and i['date'] < today and i['format'] != 'story']
    return {'planned': len(live), 'posted': len(posted), 'missed': len(missed), 'upcoming': sum(i['date'] >= today and i['status'] != 'posted' for i in live),
            'missed_items': [{'date': i['date'].isoformat(), 'format': i['format'], 'title': i['title']} for i in missed[:10]]}


def dm_numbers(ws, ig, start, end):
    a = (ws, ig, ts(start), ts(end))
    sent = {r['kind']: r['n'] for r in rows("select kind, count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and at >= ? and at < ? and status = 'sent' group by kind", a)}
    people = row("select count(distinct recipient_id) as n from dm_log where workspace_id = ? and ig_user_id = ? and at >= ? and at < ? and status = 'sent' "
                 "and kind in ('dm', 'private_reply', 'manual')", a)['n']
    leads = row("select count(*) as n from leads where source = 'dm' and workspace_id = ? and ig_user_id = ? and captured_at >= ? and captured_at < ?", a)['n']
    clicks = row('select count(distinct coalesce(l.recipient_id, l.code)) as n from link_clicks c join links l on l.id = c.link_id '
                 'where l.workspace_id = ? and l.ig_user_id = ? and c.at >= ? and c.at < ?', a)['n']
    return {'messages': sum(sent.get(k, 0) for k in ('dm', 'private_reply', 'manual')), 'people': people, 'public_replies': sent.get('public_reply', 0),
            'leads': leads, 'link_opens': clicks}


def build(ws, a, month, sections, today=None):
    """Everything the report shows, from saved data only."""
    from . import competitors
    start, end = bounds(month)
    today = today or datetime.now(IST).date()
    ps, pe = (start - timedelta(days=1)).replace(day=1), start
    ig = a['ig_user_id']
    days = lambda s, e: rows('select date, followers, ' + ', '.join(TOTALS) + ' from account_daily where workspace_id = ? and ig_user_id = ? and date >= ? and date < ? order by date', (ws, ig, s, e))
    prof = row('select followers from account_daily where workspace_id = ? and ig_user_id = ? and followers is not null and date < ? order by date desc limit 1', (ws, ig, end))
    out = {'month': month, 'username': a['username'], 'name': a.get('name'), 'picture': a.get('picture'), 'followers': prof and prof['followers'],
           'running': start <= today < end, 'through': min(today - timedelta(days=1), end - timedelta(days=1)).isoformat(), 'sections': [s for s in SECTIONS if s in sections]}
    if 'metrics' in sections:
        cur_d, prev_d = days(start, end), days(ps, pe)
        old = [d['followers'] for d in prev_d if d['followers'] is not None and d['date'] >= start - timedelta(days=3)]
        cur, prev = month_numbers(cur_d, start, end, old[-1] if old else None), month_numbers(prev_d, ps, pe)
        out['metrics'] = {**cur, 'previous': {k: prev[k] for k in TOTALS} if comparable(cur, prev) else None,
                          'daily': [{'date': d['date'].isoformat(), 'views': d['views'], 'reach': d['reach']} for d in cur_d]}
    if 'posts' in sections:
        out['posts'] = post_numbers(rows("select * from media_insights where workspace_id = ? and ig_user_id = ? and product_type <> 'STORY' and posted_at >= ? and posted_at < ? "
                                         'order by posted_at', (ws, ig, ts(start), ts(end))))
        out['posts']['stories'] = row("select count(*) as n from media_insights where workspace_id = ? and ig_user_id = ? and product_type = 'STORY' and posted_at >= ? and posted_at < ?",
                                      (ws, ig, ts(start), ts(end)))['n']
    if 'plan' in sections:
        out['plan'] = plan_numbers(rows('select date, format, status, title from plan_items where workspace_id = ? and ig_user_id = ? and date >= ? and date < ? order by date, id',
                                        (ws, ig, start, end)), today)
    if 'dms' in sections:
        out['dms'] = dm_numbers(ws, ig, start, end)
    if 'competitors' in sections:
        out['competitors'] = competitors.voice(ws, a, ts(start), min(ts(end), datetime.now(IST)))
    out['summary'] = summary(out)
    return out


def n_(x):
    """Same writing as the app's compact(): full up to 9,999, then K and M cut (not rounded) to one decimal, so text and tiles agree."""
    if x < 10_000:
        return f'{x:,}'
    d, unit = (10**6, 'M') if x >= 10**6 else (10**3, 'K')
    whole, part = divmod(x * 10 // d, 10)
    return f'{whole}.{part}{unit}' if part else f'{whole}{unit}'


def many(n, one, more=None):
    return f'{n_(n)} {one if n == 1 else more or one + "s"}'


def summary(r):
    """Pure: the month in a few plain sentences. Says only what the numbers say."""
    out, m, p = [], r.get('metrics'), r.get('posts')
    name = datetime.strptime(r['month'], '%Y-%m').strftime('%B')
    if m and m['views'] is not None:
        prev = (m['previous'] or {}).get('views')
        s = f"{many(m['views'], 'view')} in {name}"
        if prev and prev >= 100:
            d = round(100 * (m['views'] - prev) / prev)
            s += ', the same as the month before' if not d else f", {abs(d)}% {'more' if d > 0 else 'fewer'} than the month before"
        out.append(s + '.')
    if m and m['followers_gained'] is not None:
        g_ = m['followers_gained']
        out.append(f"{many(abs(g_), 'follower')} {'gained' if g_ > 0 else 'lost'}, {n_(m['followers'])} in total." if g_ else f"Followers stayed at {n_(m['followers'])}.")
    if p and p['count']:
        b = p['best'][0]
        s = f"{many(p['count'], 'post')} went live"
        if b['interactions'] and p['count'] > 1:
            s += f". The strongest was the {b['kind']} on {date.fromisoformat(b['date']).strftime('%d %B').lstrip('0')}, with {many(b['interactions'], 'interaction')}"
        out.append(s + '.')
    elif p:
        out.append('No posts went live.')
    d = r.get('dms')
    if d and d['messages']:
        out.append(f"{many(d['messages'], 'message')} sent to {many(d['people'], 'person', 'people')}" + (f", {many(d['leads'], 'lead')} collected" if d['leads'] else '') + '.')
    return out


# ---------- link ----------

def token_for(rid, nonce):
    return link_token('client-report', rid, nonce)


def link(r):
    return f"{base_url()}/client-report/?t={token_for(r['id'], r['nonce'])}"


def state(r, now=None):
    return 'off' if r['revoked_at'] else 'expired' if r['expires_at'] <= (now or datetime.now(timezone.utc)) else 'live'


def by_token(tok):
    r = by_link_token('client-report', 'client_reports', tok)
    return r if r and state(r) == 'live' else None


def face(r):
    s = state(r)
    return {'id': r['id'], 'month': r['month'], 'created_at': r['created_at'].isoformat(), 'expires_at': r['expires_at'].isoformat(), 'state': s,
            'opens': r['opens'], 'last_open_at': r['last_open_at'] and r['last_open_at'].isoformat(), 'url': link(r) if s == 'live' else None}


# ---------- pictures ----------

def shrink(raw, size, fmt):
    """Re-draw an image small, the right way up and without its metadata. Anything that is not a plain PNG, JPEG or WebP is refused. -> bytes or None."""
    from PIL import Image, ImageOps
    try:
        im = Image.open(io.BytesIO(raw), formats=('PNG', 'JPEG', 'WEBP'))
        if im.width * im.height > 40_000_000:
            return None
        im = ImageOps.exif_transpose(im)
        im = im.convert('RGBA' if fmt == 'PNG' or im.has_transparency_data else 'RGB')
        im.thumbnail(size)
        if fmt != 'PNG' and im.mode == 'RGBA':  # a JPEG has no see-through parts: put them on white, not on black
            im = Image.alpha_composite(Image.new('RGBA', im.size, 'white'), im).convert('RGB')
        im.info = {}
        buf = io.BytesIO()
        im.save(buf, fmt, **({'optimize': True} if fmt == 'PNG' else {'quality': 80}))
        return buf.getvalue()
    except Exception:
        return None


def data_url(b, kind='png'):
    return f'data:image/{kind};base64,' + base64.b64encode(bytes(b)).decode() if b else None


def brand_of(ws, ig):
    b = row('select name, logo from report_brands where workspace_id = ? and ig_user_id = ?', (ws, ig))
    return {'name': b['name'] if b else '', 'logo': data_url(b['logo']) if b else None}


def keep_pictures(rid, posts):
    """Small copies of the best posts' pictures, because Instagram's links die in about a day. A missing one is just left out."""
    import images
    from concurrent.futures import ThreadPoolExecutor
    def one(p):
        f = images.get(p['thumb']) if p.get('thumb') else None
        return p['media_id'], f and shrink(f.read_bytes(), (360, 640), 'JPEG')
    with ThreadPoolExecutor(3) as ex:
        for mid, b in ex.map(one, posts):
            if b:
                run('insert into report_images (report_id, media_id, jpeg) values (?, ?, ?) on conflict do nothing', (rid, mid, b))


# ---------- endpoints ----------

def account(ig):
    want = str(ig or '').lstrip('@')
    accts = rows('select ig_user_id, username, name, picture from ig_accounts where workspace_id = ? order by connected_at', (g.ws,))
    return next((a for a in accts if want in (a['ig_user_id'], a['username'])), None) if want else (accts[0] if accts else None)


def ask(b):
    """Checks shared by preview and create -> (account, month, sections, error response)."""
    a = account(b.get('ig'))
    if not a:
        return None, None, None, (jsonify(error='Connect the Instagram account in Settings first.', code='no_account'), 404)
    today = datetime.now(IST).date()
    month = str(b.get('month') or last_month(today))
    if not re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])', month) or month > today.strftime('%Y-%m'):
        return None, None, None, (jsonify(error='Pick this month or an earlier one.'), 400)
    s = b.get('sections') or SECTIONS
    s = [x for x in SECTIONS if x in (s.split(',') if isinstance(s, str) else s)]
    if not s:
        return None, None, None, (jsonify(error='Keep at least one section.'), 400)
    return a, month, s, None


def mine(rid):
    return row('select * from client_reports where workspace_id = ? and id = ?', (g.ws, rid))


def expiry(b):
    d = b.get('days')
    return datetime.now(timezone.utc) + timedelta(days=int(d) if str(d) in map(str, DAYS) else 30)


def deny():
    return None if g.role in EDITORS else refuse()


@bp.get(P)
def list_reports():
    a = account(request.args.get('ig'))
    if not a:
        return jsonify(error='Connect the Instagram account in Settings first.', code='no_account'), 404
    rs = rows('select id, month, nonce, created_at, expires_at, revoked_at, opens, last_open_at from client_reports where workspace_id = ? and ig_user_id = ? order by created_at desc limit 100',
              (g.ws, a['ig_user_id']))
    return {'account': a, 'reports': [face(r) for r in rs], 'brand': brand_of(g.ws, a['ig_user_id'])}


@bp.get(P + '/preview')
def preview():
    a, month, s, err = ask(request.args)
    return err or build(g.ws, a, month, s)


@bp.post(P)
def create():
    if (stop := deny()):
        return stop
    b = request.get_json(silent=True) or {}
    a, month, s, err = ask(b)
    if err:
        return err
    if not env('TOKEN_KEY'):
        return jsonify(error='TOKEN_KEY is not set on the server, so links cannot be signed.'), 500
    data = build(g.ws, a, month, s)
    rid = row('insert into client_reports (workspace_id, ig_user_id, month, sections, note, data, nonce, created_by, expires_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?) returning id as x',
              (g.ws, a['ig_user_id'], month, s, str(b.get('note') or '').strip()[:2000], json.dumps(data), secrets.token_hex(16), (g.get('user') or {}).get('name') or '', expiry(b)))['x']
    keep_pictures(rid, (data.get('posts') or {}).get('best') or [])
    return face(mine(rid)), 201


@bp.get(P + '/<int:rid>')
def one(rid):
    r = mine(rid)
    if not r:
        return jsonify(error='No such report.'), 404
    return {**face(r), 'note': r['note'], 'brand': brand_of(g.ws, r['ig_user_id']), 'report': with_pictures(r, lambda m: data_url(m['jpeg'], 'jpeg'))}


@bp.post(P + '/<int:rid>/link')
def renew(rid):
    if (stop := deny()):
        return stop
    if not mine(rid):
        return jsonify(error='No such report.'), 404
    run('update client_reports set nonce = ?, expires_at = ?, revoked_at = null where workspace_id = ? and id = ?',
        (secrets.token_hex(16), expiry(request.get_json(silent=True) or {}), g.ws, rid))
    return face(mine(rid))


@bp.post(P + '/<int:rid>/revoke')
def revoke(rid):
    if (stop := deny()):
        return stop
    if not mine(rid):
        return jsonify(error='No such report.'), 404
    run('update client_reports set revoked_at = now() where workspace_id = ? and id = ?', (g.ws, rid))
    return face(mine(rid))


@bp.delete(P + '/<int:rid>')
def delete(rid):
    if (stop := deny()):
        return stop
    run('delete from client_reports where workspace_id = ? and id = ?', (g.ws, rid))
    return {'ok': True}


@bp.put(P + '/brand')
def save_brand():
    if (stop := deny()):
        return stop
    b = request.get_json(silent=True) or {}
    a = account(b.get('ig'))
    if not a:
        return jsonify(error='Connect the Instagram account in Settings first.'), 404
    k = (g.ws, a['ig_user_id'])
    if b.get('logo'):
        m = re.fullmatch(r'data:image/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)', str(b['logo'])[:3_000_000])
        png = shrink(base64.b64decode(m[1]), (480, 160), 'PNG') if m else None
        if not png:
            return jsonify(error='Use a PNG, JPG or WebP logo under 2 MB.'), 400
        run('insert into report_brands (workspace_id, ig_user_id, logo) values (?, ?, ?) on conflict (workspace_id, ig_user_id) do update set logo = excluded.logo, updated_at = now()', (*k, png))
    elif 'logo' in b:
        run('update report_brands set logo = null, updated_at = now() where workspace_id = ? and ig_user_id = ?', k)
    if 'name' in b:
        run('insert into report_brands (workspace_id, ig_user_id, name) values (?, ?, ?) on conflict (workspace_id, ig_user_id) do update set name = excluded.name, updated_at = now()',
            (*k, str(b['name'] or '').strip()[:80]))
    return brand_of(*k)


def with_pictures(r, src):
    """The saved report with each best post's picture replaced by our own copy (or nothing)."""
    pics = {m['media_id']: src(m) for m in rows('select media_id, jpeg from report_images where report_id = ?', (r['id'],))}
    d = r['data']
    for p in (d.get('posts') or {}).get('best') or []:
        p['thumb'] = pics.get(p['media_id'])
    return d


GONE = 'This report link has expired or was turned off. Ask for a new one.'


@bp.get('/api/public/client-report/<token>')
def public_report(token):
    r = by_token(token)
    if not r:
        return jsonify(error=GONE), 404
    run('update client_reports set opens = opens + 1, last_open_at = now() where id = ?', (r['id'],))
    d = with_pictures(r, lambda m: f"/api/public/client-report/{token}/img/{m['media_id']}")
    d.pop('picture', None)  # Instagram's own link: dead within a day, and it needs a login here
    return {'report': d, 'note': r['note'], 'brand': brand_of(r['workspace_id'], r['ig_user_id']), 'expires_at': r['expires_at'].isoformat(),
            'made_at': r['created_at'].isoformat()}, 200, {'Cache-Control': 'private, no-store'}


@bp.get('/api/public/client-report/<token>/img/<media_id>')
def public_image(token, media_id):
    r = by_token(token)
    m = r and row('select jpeg from report_images where report_id = ? and media_id = ?', (r['id'], media_id))
    if not m:
        return b'', 404
    return bytes(m['jpeg']), 200, {'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff'}


def _test():
    s, e = bounds('2026-12')
    assert (s, e) == (date(2026, 12, 1), date(2027, 1, 1))
    day = lambda i, f=None, v=None: {'date': date(2026, 12, i), 'followers': f, 'views': v, **{k: None for k in TOTALS if k != 'views'}}
    m = month_numbers([day(1, 100, 10), day(2, 104, 5)], s, e, 98)
    assert (m['views'], m['reach'], m['followers'], m['followers_gained'], m['days_saved']) == (15, None, 104, 6, 2), m
    assert month_numbers([day(1, 100)], s, e)['followers_gained'] is None and month_numbers([], s, e)['views'] is None
    full = {'days_saved': 31, 'days_in_month': 31}
    assert comparable(full, {'days_saved': 29, 'days_in_month': 30}) and not comparable(full, {'days_saved': 12, 'days_in_month': 30})
    post = lambda i, k, n, r: {'media_id': str(i), 'posted_at': datetime(2026, 12, i, 20, tzinfo=timezone.utc), 'product_type': k, 'permalink': 'u', 'caption': 'Hook\nrest', 'thumbnail': None,
                               'views': None, 'reach': r, 'likes': 1, 'comments': 1, 'shares': 0, 'saved': 0, 'total_interactions': n}
    p = post_numbers([post(2, 'reel', 50, 1000), post(3, 'photo', 5, 0), post(4, 'reel', 10, 1000)])
    assert p['count'] == 3 and p['engagement'] == 3.0 and p['best'][0]['media_id'] == '2' and p['best'][0]['date'] == '2026-12-03', p  # 20:00 UTC = next day in India
    assert p['formats'][0] == {'kind': 'reel', 'posts': 2, 'engagement': 3.0, 'views': None} and post_numbers([])['engagement'] is None
    it = lambda d, s_, f='reel': {'date': date(2026, 12, d), 'status': s_, 'format': f, 'title': 't'}
    pl = plan_numbers([it(1, 'posted'), it(2, 'approved'), it(2, 'approved', 'story'), it(3, 'idea'), it(30, 'draft')], date(2026, 12, 20))
    assert (pl['planned'], pl['posted'], pl['missed'], pl['upcoming']) == (4, 1, 1, 1), pl
    txt = summary({'month': '2026-12', 'metrics': {'views': 1200, 'previous': {'views': 1000}, 'followers_gained': -1, 'followers': 99}, 'posts': p,
                   'dms': {'messages': 3, 'people': 1, 'leads': 0}})
    assert txt == ['1,200 views in December, 20% more than the month before.', '1 follower lost, 99 in total.',
                   '3 posts went live. The strongest was the reel on 3 December, with 50 interactions.', '3 messages sent to 1 person.'], txt
    assert (n_(9999), n_(89_690), n_(999_960), n_(2_000_000)) == ('9,999', '89.6K', '999.9K', '2M')
    now = datetime.now(timezone.utc)
    assert state({'revoked_at': None, 'expires_at': now + timedelta(1)}) == 'live' and state({'revoked_at': None, 'expires_at': now - timedelta(1)}) == 'expired'
    assert shrink(b'<svg onload="x"/>', (10, 10), 'PNG') is None
    from PIL import Image
    buf = io.BytesIO(); Image.new('RGB', (2000, 1000), 'red').save(buf, 'PNG')
    assert Image.open(io.BytesIO(shrink(buf.getvalue(), (480, 160), 'PNG'))).size == (320, 160)
    print('reports self-check OK')


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else print('usage: python -m modules.reports test')
