"""Module 2: competitor tracking per workspace (public Business Discovery data only; Business/Creator accounts).

Each workspace keeps its own list (COMPETITORS_MAX per workspace, default 10). Snapshots are shared by handle, so one
fetch serves every workspace that tracks it; engine.fetch caches raw data and pauses calls near Meta's limit.
Jobs tick `competitors.refresh` (hourly): handles not refreshed in 12 h, at most 15 per tick, 1 call each
(25 newest posts). After each refresh: alerts for post spikes, follower spikes and new collabs/sponsored posts.

GET    /api/competitors?ig=                 list: latest numbers, follower change 7/30 d, unseen alerts; own account first
POST   /api/competitors                     {handles, ig, notes}  add (fetches each now: 1 call per new handle)
DELETE /api/competitors/<username>
GET    /api/competitors/<username>          profile, follower series, format mix, posting times (IST), top posts, collabs, alerts
GET    /api/competitors/benchmark?ig=       own account vs competitors vs Indian benchmarks (config.json audit), ranks
GET    /api/competitors/collabs?days=30     brands/creators competitors tag, sponsored counts
GET    /api/competitors/alerts?unseen=1
POST   /api/competitors/alerts/seen         {ids: [...]} or {all: true}
POST   /api/competitors/refresh             {username?}  refresh now (cache 1 h)
"""
import json, statistics as st, sys
from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from .common import env, row, rows, run

bp = Blueprint('competitors', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
EDITORS = ('owner', 'admin', 'member')
STALE_H = 12          # job refresh interval per handle
PER_TICK = 15         # max handles refreshed per jobs tick (API budget)
SPIKE_ER, SPIKE_VIEWS, MIN_BASE = 2.5, 3.0, 8


def cap():
    return int(env('COMPETITORS_MAX', '10') or 10)


def plain(r):
    return {k: v.isoformat() if isinstance(v, (date, datetime)) else v for k, v in r.items()} if r else r


def clean(h):
    import audit
    return audit.clean(h)


def family(h, u):
    """h is the account's own handle family: greylongg.com for greylongg, snitch_offline for snitch.co.in."""
    import features, re
    base = re.split(r'[._]', u)[0]
    return features.same_account(h, u) or features.same_account(u, h) or (len(base) >= 5 and re.sub(r'[._]', '', h).startswith(base))


def tracked(u):
    return row('select * from competitors where workspace_id = ? and username = ?', (g.ws, u))


def own_account(ig):
    want = str(ig or '').lstrip('@')
    accts = rows("select ig_user_id, username from ig_accounts where workspace_id = ? order by connected_at", (g.ws,))
    return next((a for a in accts if want in (a['ig_user_id'], a['username'])), None) if want else (accts[0] if accts else None)


# ---------- fetching + saving ----------

def refresh_handle(u, max_age_h=STALE_H):
    """1 call (or cache) -> saved daily snapshot + posts. Returns (raw, metrics) or (error dict, None)."""
    import engine
    if row('select 1 as x from blocked_creators where username = ?', (u,)):
        return {'error': {'message': 'This account asked to be removed from Flowingo.'}}, None
    raw = engine.fetch(u, max_age_h)
    if 'error' in raw:
        return raw, None
    m = engine.metrics(raw)
    n = len(m['posts']) or 1
    run('insert into competitor_daily (username, date, followers, follows, media_count, er_median, views_median, posts_per_week, reel_share, '
        'sponsored_share, name, biography, picture, at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now()) on conflict (username, date) do update set '
        'followers = excluded.followers, follows = excluded.follows, media_count = excluded.media_count, er_median = excluded.er_median, '
        'views_median = excluded.views_median, posts_per_week = excluded.posts_per_week, reel_share = excluded.reel_share, '
        'sponsored_share = excluded.sponsored_share, name = excluded.name, biography = excluded.biography, picture = excluded.picture, at = now()',
        (u, datetime.now(IST).date(), m['followers'], m['following'], m['total_posts'], m['er_median'], m['views_median'], m['posts_per_week'],
         round(sum(p['kind'] == 'reel' for p in m['posts']) / n, 2), m['sponsored_share'], raw.get('name'), raw.get('biography'),
         raw.get('profile_picture_url')))
    for p in m['posts']:
        run('insert into competitor_posts (username, media_id, posted_at, kind, likes, comments, views, er, sponsored, mentions, caption, url, thumb) '
            'values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (username, media_id) do update set likes = excluded.likes, '
            'comments = excluded.comments, views = excluded.views, er = excluded.er, thumb = excluded.thumb, updated_at = now()',
            (u, p['id'], p['ts'], p['kind'], p['likes'], p['comments'], p['views'], p['er'], p['sponsored'], json.dumps(p['mentions']),
             p['caption'], p['url'], p['thumb']))
    return raw, m


# ---------- spike / collab detection (pure) ----------

def post_spikes(posts):
    """Settled posts (48 h+) from the last 7 days that beat the account's median: ER x2.5 or reel views x3."""
    import engine
    settled = [p for p in posts if p['age_h'] >= engine.FRESH_HOURS]
    ers = [p['er'] for p in settled if p.get('er')]
    views = [p['views'] for p in settled if p.get('views')]
    if len(ers) < MIN_BASE:
        return []
    me, mv = st.median(ers), (st.median(views) if len(views) >= MIN_BASE // 2 else None)
    out = []
    for p in settled:
        if p['age_h'] > 24 * 7:
            continue
        why = []
        if p.get('er') and me and p['er'] >= SPIKE_ER * me:
            why.append(f"engagement {p['er'] / me:.1f}x their usual")
        if mv and p.get('views') and p['views'] >= SPIKE_VIEWS * mv and p['views'] >= 1000:
            why.append(f"views {p['views'] / mv:.1f}x their usual ({p['views']:,})")
        if why:
            out.append((p, ', '.join(why)))
    return out


def follower_spike(series):
    """series: [{date, followers}] oldest first. Spike = last day's gain >= 3x the average daily move of the 14 days before,
    and at least 1% of followers or 100. -> (gain, days) or None."""
    s = [r for r in series if r.get('followers') is not None]
    if len(s) < 5:
        return None
    gain = s[-1]['followers'] - s[-2]['followers']
    days = max((s[-1]['date'] - s[-2]['date']).days, 1)
    prior = s[-16:-1]
    moves = [abs(b['followers'] - a['followers']) / max((b['date'] - a['date']).days, 1) for a, b in zip(prior, prior[1:])]
    avg = st.mean(moves) if moves else 0
    if gain / days >= max(3 * avg, 0.01 * s[-2]['followers'], 100):
        return gain, days
    return None


def raise_alerts(u, m):
    """Insert alerts for every workspace tracking u (one per post/day, never repeated)."""
    wss = [r['workspace_id'] for r in rows('select workspace_id from competitors where username = ?', (u,))]
    if not wss:
        return 0
    found = []
    for p, why in post_spikes(m['posts']):
        found.append(('post_spike', p['id'], f"@{u}: a {p['kind']} is taking off", f"Posted {p['date']}: {why}. {p['url']}",
                      {'url': p['url'], 'er': p['er'], 'views': p['views'], 'caption': (p['caption'] or '')[:200]}))
    import features
    for p in m['posts']:
        others = [h for h in p['mentions'] if not family(h, u)]
        if p['age_h'] <= 24 * 7 and (p['sponsored'] or others):
            who = ', '.join('@' + h for h in others[:5]) or 'a partner'
            found.append(('collab', p['id'], f"@{u}: {'paid partnership' if p['sponsored'] else 'collab'} with {who}",
                          f"Posted {p['date']}. {p['url']}", {'url': p['url'], 'mentions': p['mentions'], 'sponsored': p['sponsored']}))
    ser = rows('select date, followers from competitor_daily where username = ? and date > ? order by date', (u, datetime.now(IST).date() - timedelta(days=20)))
    if (fs := follower_spike(ser)):
        found.append(('follower_spike', f"{u}:{ser[-1]['date']}", f"@{u} gained {fs[0]:,} followers in {fs[1]} day(s)",
                      'Much faster than their usual pace: check their latest posts, collabs or ads.', {'gain': fs[0], 'days': fs[1]}))
    n = 0
    for ws in wss:
        for kind, ref, title, body, data in found:
            r = row('insert into alerts (workspace_id, module, kind, subject, ref, title, body, data) values (?, ?, ?, ?, ?, ?, ?, ?) '
                    'on conflict (workspace_id, kind, ref) do nothing returning id as x', (ws, 'competitors', kind, u, ref, title, body, json.dumps(data)))
            n += bool(r)
    return n


def refresh_due():
    """Jobs tick: handles tracked by any workspace whose snapshot is older than STALE_H, oldest first."""
    import engine
    due = rows('select c.username, max(d.at) as last from (select distinct username from competitors) c left join competitor_daily d '
               'on d.username = c.username group by c.username order by max(d.at) nulls first')
    cutoff = datetime.now(timezone.utc) - timedelta(hours=STALE_H)
    out = []
    for r in [r for r in due if not r['last'] or r['last'] < cutoff][:PER_TICK]:
        if engine.busy():
            out.append('stopped: Meta usage high, rest next tick')
            break
        raw, m = refresh_handle(r['username'])
        out.append(f"{r['username']}:{'err ' + str(raw['error'].get('message'))[:60] if m is None else raise_alerts(r['username'], m)}")
    return out


# ---------- endpoints ----------

def change(u, days):
    now = row('select date, followers from competitor_daily where username = ? order by date desc limit 1', (u,))
    then = row('select date, followers from competitor_daily where username = ? and date <= ? order by date desc limit 1',
               (u, datetime.now(IST).date() - timedelta(days=days)))
    if not now or not then or now['followers'] is None or then['followers'] is None or now['date'] == then['date']:
        return None
    return now['followers'] - then['followers']


def card(u):
    import engine
    d = row('select * from competitor_daily where username = ? order by date desc limit 1', (u,))
    ps = rows('select posted_at from competitor_posts where username = ? order by posted_at desc limit 100', (u,))
    if ps:
        ppw, days_ago = engine.posting_rate([p['posted_at'] for p in ps])
    elif d:
        ppw, days_ago = 0.0, None
    else:
        ppw, days_ago = None, None
    return {'username': u, **(plain(d) or {}), 'posts_per_week': ppw, 'last_post_days_ago': days_ago,
            'followers_7d': change(u, 7), 'followers_30d': change(u, 30),
            'er_median_pct': round(d['er_median'] * 100, 2) if d and d['er_median'] is not None else None}


@bp.get('/api/competitors')
def list_competitors():
    cs = rows('select username, ig_user_id, notes, added_at from competitors where workspace_id = ? order by added_at', (g.ws,))
    unseen = {r['subject']: r['n'] for r in rows('select subject, count(*) as n from alerts where workspace_id = ? and module = ? and seen_at is null '
                                                  'group by subject', (g.ws, 'competitors'))}
    out = [{**card(c['username']), 'notes': c['notes'], 'added_at': c['added_at'].isoformat(), 'unseen_alerts': unseen.get(c['username'], 0)} for c in cs]
    return {'competitors': out, 'limit': cap(), 'note': None if out else 'Add competitor handles (Business or Creator accounts) to start tracking.'}


@bp.post('/api/competitors')
def add_competitors():
    if g.role not in EDITORS:
        return jsonify(error='Viewers cannot change the competitor list.'), 403
    import audit
    b = request.get_json(silent=True) or {}
    hs = [clean(h) for h in audit.names(b.get('handles') or '')]
    a = own_account(b.get('ig')) if b.get('ig') else None
    mine = {r['username'] for r in rows('select username from ig_accounts where workspace_id = ?', (g.ws,))}
    have = {r['username'] for r in rows('select username from competitors where workspace_id = ?', (g.ws,))}
    added, errors = [], []
    for u in hs:
        if u in have or u in mine:
            errors.append({'username': u, 'error': 'already tracked' if u in have else 'that is your own connected account'})
            continue
        if len(have) >= cap():
            errors.append({'username': u, 'error': f'limit of {cap()} competitors per workspace reached'})
            continue
        raw, m = refresh_handle(u)
        if m is None:
            errors.append({'username': u, 'error': raw['error'].get('message')})
            continue
        run('insert into competitors (workspace_id, username, ig_user_id, notes, added_by) values (?, ?, ?, ?, ?) on conflict do nothing',
            (g.ws, u, a and a['ig_user_id'], str(b.get('notes') or '')[:500], (g.get('user') or {}).get('email') or ''))
        have.add(u)
        added.append(card(u))
    return {'added': added, 'errors': errors}, 201 if added else 200


@bp.delete('/api/competitors/<username>')
def remove_competitor(username):
    if g.role not in EDITORS:
        return jsonify(error='Viewers cannot change the competitor list.'), 403
    run('delete from competitors where workspace_id = ? and username = ?', (g.ws, clean(username)))
    return {'ok': True}


@bp.get('/api/competitors/<username>')
def detail(username):
    import features
    u = clean(username)
    if not tracked(u):
        return jsonify(error=f'@{u} is not on this workspace\'s competitor list.'), 404
    since = datetime.now(timezone.utc) - timedelta(days=90)
    ps = rows('select media_id, posted_at, kind, likes, comments, views, er, sponsored, mentions, caption, url, thumb from competitor_posts '
              'where username = ? and posted_at > ? order by posted_at desc', (u, since))
    settled = [p for p in ps if p['posted_at'] < datetime.now(timezone.utc) - timedelta(hours=48) and p['er'] is not None]
    fmt = {}
    for p in ps:
        f = fmt.setdefault(p['kind'], {'format': p['kind'], 'posts': 0, 'ers': [], 'views': []})
        f['posts'] += 1
        if p in settled:
            f['ers'].append(p['er'])
        if p['views']:
            f['views'].append(p['views'])
    mix = [{'format': f['format'], 'posts': f['posts'], 'share': round(f['posts'] / len(ps), 2),
            'er_median_pct': round(st.median(f['ers']) * 100, 2) if f['ers'] else None,
            'views_median': int(st.median(f['views'])) if f['views'] else None} for f in fmt.values()]
    times = {}
    for p in ps:
        t = p['posted_at'].astimezone(IST)
        k = (t.strftime('%a'), f'{t.hour // 3 * 3:02d}-{t.hour // 3 * 3 + 3:02d}')
        times[k] = times.get(k, 0) + 1
    posts_m = [{'date': p['posted_at'].astimezone(IST).date().isoformat(), 'caption': p['caption'], 'sponsored': p['sponsored'],
                'mentions': p['mentions'] or []} for p in ps]
    return {'profile': card(u),
            'series': [plain(r) for r in rows('select date, followers, er_median, views_median, posts_per_week from competitor_daily where username = ? '
                                               'order by date', (u,))],
            'posts_90d': len(ps), 'format_mix': mix,
            'posting_times_ist': sorted([{'day': d, 'block_ist': b, 'posts': n} for (d, b), n in times.items()], key=lambda x: -x['posts'])[:8],
            'top_posts': [plain({**p, 'er_pct': round(p['er'] * 100, 2)}) for p in sorted(settled, key=lambda p: -p['er'])[:6]],
            'collabs': features.collabs({'posts': posts_m}, u),
            'alerts': [plain(a) for a in rows('select * from alerts where workspace_id = ? and subject = ? order by id desc limit 20', (g.ws, u))],
            'note': 'From public data: the newest 25 posts per refresh, kept from the day tracking started. Reach, saves and stories are private.'}


@bp.get('/api/competitors/benchmark')
def benchmark():
    import audit, engine, features
    a = own_account(request.args.get('ig'))
    rows_ = []
    if a:
        raw = engine.fetch(a['username'], 6)
        if 'error' not in raw:
            m = engine.metrics(raw)
            n = len(m['posts']) or 1
            rows_.append({'username': a['username'], 'own': True, 'picture': raw.get('profile_picture_url'), 'followers': m['followers'], 'er_median_pct': audit.pct(m['er_median']),
                          'views_median': m['views_median'], 'posts_per_week': m['posts_per_week'], 'last_post_days_ago': m.get('last_post_days_ago'),
                          'reel_share': round(sum(p['kind'] == 'reel' for p in m['posts']) / n, 2), 'brand': audit.is_brand(raw)})
    for c in rows('select username from competitors where workspace_id = ? order by added_at', (g.ws,)):
        d = card(c['username'])
        if d.get('followers') is not None:
            rows_.append({'username': c['username'], 'own': False, 'picture': d.get('picture'), 'followers': d['followers'], 'er_median_pct': d['er_median_pct'],
                          'views_median': d.get('views_median'), 'posts_per_week': d.get('posts_per_week'),
                          'last_post_days_ago': d.get('last_post_days_ago'), 'reel_share': d.get('reel_share')})
    A = audit.A
    own = next((r for r in rows_ if r['own']), None)
    tier = features.tier(own['followers']) if own else None
    bench = {'er_pct': round(100 * (A['er_brand'] if own and own.get('brand') else A['er_creator_by_tier'].get(tier, A['er_brand'])), 2),
             'er_basis': 'Indian brand accounts' if own and own.get('brand') else f'{tier or "nano"} creators',
             'posts_per_week': A['posts_per_week'], 'reel_share': A['reel_share'], 'sources': A.get('sources')}
    ranks = {}
    for k in ('followers', 'er_median_pct', 'views_median', 'posts_per_week'):
        vals = sorted([r for r in rows_ if r.get(k) is not None], key=lambda r: -r[k])
        if own and own.get(k) is not None:
            ranks[k] = f"{[r['username'] for r in vals].index(own['username']) + 1} of {len(vals)}"
    return {'account': a, 'rows': rows_, 'benchmark': bench, 'own_rank': ranks,
            'chart': {'id': 'competitor_benchmark', 'title': 'Engagement and posting vs competitors',
                      'rows': [{k: r.get(k) for k in ('username', 'er_median_pct', 'views_median', 'posts_per_week')} for r in rows_]},
            'note': None if a else 'Connect an Instagram account to see your own row.'}


@bp.get('/api/competitors/collabs')
def collabs():
    days = min(max(int(request.args.get('days', 30) or 30), 1), 365)
    ps = rows('select p.username, p.posted_at, p.sponsored, p.mentions, p.url from competitor_posts p join competitors c on c.username = p.username '
              'and c.workspace_id = ? where p.posted_at > ? and (p.sponsored or jsonb_array_length(p.mentions) > 0)',
              (g.ws, datetime.now(timezone.utc) - timedelta(days=days)))
    agg = {}
    import features
    for p in ps:
        for h in p['mentions'] or []:
            if family(h, p['username']):
                continue
            a = agg.setdefault(h, {'handle': h, 'posts': 0, 'sponsored': 0, 'competitors': set(), 'last': None, 'examples': []})
            a['posts'] += 1
            a['sponsored'] += bool(p['sponsored'])
            a['competitors'].add(p['username'])
            d = p['posted_at'].astimezone(IST).date().isoformat()
            a['last'] = max(a['last'] or d, d)
            if len(a['examples']) < 3:
                a['examples'].append(p['url'])
    out = sorted(({**a, 'competitors': sorted(a['competitors'])} for a in agg.values()),
                 key=lambda a: (-len(a['competitors']), -a['sponsored'], -a['posts']))
    return {'days': days, 'partners': out[:50], 'sponsored_posts': sum(p['sponsored'] for p in ps),
            'note': 'Handles are read from captions (Instagram strips the @), so a few may be guesses. Paid partnership labels are not in the API; '
                    'sponsored = #ad / paid partnership words in the caption.'}


@bp.get('/api/competitors/alerts')
def alerts():
    q = 'select * from alerts where workspace_id = ? and module = ?' + (' and seen_at is null' if request.args.get('unseen') else '')
    return {'alerts': [plain(a) for a in rows(q + ' order by id desc limit 200', (g.ws, 'competitors'))]}


@bp.post('/api/competitors/alerts/seen')
def alerts_seen():
    b = request.get_json(silent=True) or {}
    if b.get('all'):
        run('update alerts set seen_at = now() where workspace_id = ? and seen_at is null', (g.ws,))
    else:
        ids = [int(i) for i in b.get('ids') or [] if str(i).isdigit()][:500]
        if ids:
            run(f"update alerts set seen_at = now() where workspace_id = ? and id in ({', '.join('?' * len(ids))})", (g.ws, *ids))
    return {'ok': True}


@bp.post('/api/competitors/refresh')
def refresh_now():
    if g.role not in EDITORS:
        return jsonify(error='Viewers cannot refresh.'), 403
    b = request.get_json(silent=True) or {}
    us = [clean(b['username'])] if b.get('username') else [r['username'] for r in rows('select username from competitors where workspace_id = ?', (g.ws,))]
    out = {}
    for u in us:
        if not tracked(u):
            out[u] = 'not tracked'
            continue
        raw, m = refresh_handle(u, max_age_h=1)
        out[u] = raw['error'].get('message') if m is None else {'alerts_new': raise_alerts(u, m), 'cached_hours': raw.get('cached_hours', 0)}
    return {'refreshed': out}


def _test():
    def p(i, er, age=60, views=None, kind='reel'):
        return {'id': str(i), 'er': er, 'age_h': age, 'views': views, 'kind': kind, 'date': '2026-12-10', 'url': f'u{i}'}
    base = [p(i, 0.02, 200 + i, 1000) for i in range(10)]
    assert post_spikes(base) == []
    assert family('greylongg.com', 'greylongg') and family('snitch_offline', 'snitch.co.in') and not family('farmley', 'snitch.co.in')
    hits = post_spikes(base + [p(99, 0.06, 72, 5000)])
    assert len(hits) == 1 and hits[0][0]['id'] == '99' and 'engagement' in hits[0][1] and 'views' in hits[0][1], hits
    assert post_spikes(base + [p(98, 0.06, 24 * 9)]) == []      # older than a week
    assert post_spikes(base + [p(97, 0.06, 10)]) == []          # still fresh
    assert post_spikes(base[:5] + [p(96, 0.09)]) == []          # not enough baseline
    d0 = date(2026, 12, 1)
    s = [{'date': d0 + timedelta(days=i), 'followers': 10000 + 20 * i} for i in range(10)]
    assert follower_spike(s) is None
    assert follower_spike(s + [{'date': d0 + timedelta(days=10), 'followers': 10180 + 400}]) == (400, 1)
    assert follower_spike(s + [{'date': d0 + timedelta(days=10), 'followers': 10180 + 90}]) is None
    import engine
    assert engine.posting_rate(['2026-09-29', '2026-09-30'], today='2026-12-21') == (0.0, 82)
    assert engine.posting_rate(['2026-12-20', '2026-12-15', '2026-12-08', '2026-12-01'], today='2026-12-21') == (1.0, 1)
    print('competitors self-check OK')


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else print('usage: python -m modules.competitors test')
