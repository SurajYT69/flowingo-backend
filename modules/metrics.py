"""Module 1: own metrics for connected Instagram accounts (per workspace).

Live numbers come from account.py (Meta insights, cached 15 min) using the account's own token
(engine.graph token_env 'acct:<ws>:<ig>'). History is saved by jobs: account_daily (nightly), media_insights
(every 6 h, posts refreshed until 30 days old), media_daily (one row per post per IST day for its first 30 days), audience_snapshots (weekly).

GET /api/metrics/accounts                      connected accounts + latest saved day
GET /api/metrics/overview?ig=&days=7|14|30|90  totals, change vs previous period, daily series
GET /api/metrics/posts?ig=&sort=               posts with insights + summary + best times
GET /api/metrics/posts/<id>/curve?metric=     one post day by day vs the usual post of the same format
GET /api/metrics/best-times?ig=                best weekday x 3-hour block (IST)
GET /api/metrics/audience?ig=                  age, gender, city, country + saved history dates
GET /api/metrics/growth?ig=&days=              follower curve from saved days, best/worst days
GET /api/metrics/report?ig=&month=YYYY-MM      everything a monthly report needs
"""
import json, statistics as st, sys
from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
import account
from .common import row, rows, run

bp = Blueprint('metrics', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
DAY_METRICS = ['reach', 'views', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'shares', 'saves',
               'profile_views', 'website_clicks']


def acct(ws, ig):
    return f'acct:{ws}:{ig}'


def owned(ig):
    """The ig_accounts row if this account belongs to the current workspace."""
    return row("select ig_user_id, username, name, picture, status from ig_accounts where workspace_id = ? and ig_user_id = ?", (g.ws, ig))


def pick():
    """?ig= (id or username); defaults to the workspace's first connected account. Returns (account row, error)."""
    want = (request.args.get('ig') or '').lstrip('@')
    accts = rows("select ig_user_id, username, name, picture, status from ig_accounts where workspace_id = ? order by connected_at", (g.ws,))
    if not accts:
        return None, (jsonify(error='No Instagram account connected yet. Connect one in Settings.', code='no_account'), 404)
    a = next((x for x in accts if want in (x['ig_user_id'], x['username'])), None) if want else accts[0]
    if not a:
        return None, (jsonify(error='That account is not connected to your team.'), 404)
    if a['status'] != 'active':
        return None, (jsonify(error=f"@{a['username']} needs to be connected again (access {a['status']}).", code='reconnect'), 409)
    return a, None


UNIQUE = ('reach', 'accounts_engaged')  # Instagram counts a person once per window


def previous_window(saved, live):
    """Pure: the period before. Our saved days, or Meta's own totals while the history is short. People always come from Meta:
    adding up 30 days would count a daily visitor 30 times, and the screen would say "Fewer people saw you" next to a true number."""
    if not saved:
        return {k: live.get(k) for k in DAY_METRICS} if live else {}
    return {**saved, **{k: live.get(k) for k in UNIQUE}}


def pct(cur, prev):
    return round((cur - prev) / prev, 4) if cur is not None and prev not in (None, 0) else None


# ---------- endpoints ----------

@bp.get('/api/metrics/accounts')
def accounts():
    out = []
    for a in rows("select ig_user_id, username, name, picture, status, connected_at from ig_accounts where workspace_id = ? order by connected_at", (g.ws,)):
        last = row('select date, followers, reach, views, follower_change from account_daily where workspace_id = ? and ig_user_id = ? '
                   'order by date desc limit 1', (g.ws, a['ig_user_id']))
        out.append({**a, 'latest': last})
    return jsonify(out)


@bp.get('/api/metrics/overview')
def overview():
    a, err = pick()
    if err:
        return err
    days = int(request.args.get('days', 30)) if request.args.get('days') in ('7', '14', '30', '90') else 30
    t = acct(g.ws, a['ig_user_id'])
    prof = account.overview(a['ig_user_id'], t)
    if 'error' in (prof.get('profile') or {}):
        return jsonify(error=prof['profile']['error'].get('message', 'Meta error')), 502
    cur = account.profile_insights(min(days, 30), a['ig_user_id'], t)  # Meta allows 30-day windows
    live_prev = account.previous_insights(days, a['ig_user_id'], t) if days <= 30 else {}
    prev = previous_window(saved_totals(a['ig_user_id'], days, offset=days), live_prev.get('totals') or {})
    # 90 days: Meta's totals cover the last 30 only, so they cannot be compared with the 90 days before.
    change = {k: pct(cur['totals'].get(k), prev.get(k)) for k in DAY_METRICS} if prev and days <= 30 else {}
    return {'account': a, 'profile': prof['profile'], 'days': days, 'insights': cur, 'previous': prev, 'change': change,
            'previous_reach_daily': live_prev.get('reach_daily') or [],
            'history': series(a['ig_user_id'], days)}


def filter_posts(ps, days=None, sort=None, now=None):
    """Pure: filter posts to the last `days` IST days (when given) and optionally sort."""
    out = list(ps)
    if days is not None:
        ref = (now or datetime.now(IST)).astimezone(IST).date()
        cutoff = ref - timedelta(days=days)
        kept = []
        for p in out:
            ts = p.get('timestamp')
            if ts:
                d = datetime.fromisoformat(ts.replace('Z', '+00:00')).astimezone(IST).date()
            elif p.get('date'):
                d = date.fromisoformat(p['date'][:10])
            else:
                continue
            if cutoff < d <= ref:
                kept.append(p)
        out = kept
    if sort in ('views', 'reach', 'likes', 'comments', 'shares', 'saves', 'interactions', 'engagement_on_reach'):
        out = sorted(out, key=lambda p: -(p.get(sort) or 0))
    return out


def posts_payload(all_ps, days=None, sort=None, now=None):
    """Pure: build /api/metrics/posts response payload (minus account)."""
    ps = filter_posts(all_ps, days=days, sort=sort, now=now)
    return {
        'posts': ps,
        'summary': account.summary(ps),
        'best_times': account.best_times(ps),
        'range_days': days,
        'total_posts_all_time': len(all_ps),
    }


@bp.get('/api/metrics/posts')
def posts():
    a, err = pick()
    if err:
        return err
    raw_days = request.args.get('days')
    days = None
    if raw_days not in (None, ''):
        try:
            days = int(raw_days)
        except ValueError:
            return jsonify(error='days must be a positive integer'), 400
        if days < 1 or days > 730:
            return jsonify(error='days must be between 1 and 730'), 400
    all_ps = account.posts(25, a['ig_user_id'], acct(g.ws, a['ig_user_id']))
    save_posts(g.ws, a['ig_user_id'], all_ps)
    return {'account': a, **posts_payload(all_ps, days=days, sort=request.args.get('sort'))}


CURVE_DAYS, CURVE_NEEDS = 30, 8
CURVE_METRICS = {'views': 'views', 'reach': 'reach', 'interactions': 'total_interactions'}


def ist_day(ts):
    d = ts if isinstance(ts, datetime) else datetime.fromisoformat(str(ts).replace('Z', '+00:00'))
    return d.astimezone(IST).date()


def build_curve(media_id, readings, needs=CURVE_NEEDS):
    """Pure. readings: [{media_id, day, value}] for posts of one format (day 0 = the day it went live).
    'usual' = median of the other posts on that same day, only where at least `needs` of them have a reading."""
    mine, others, ids = {}, {}, set()
    for r in readings:
        if r['value'] is None or not 0 <= r['day'] <= CURVE_DAYS:
            continue
        if r['media_id'] == media_id:
            mine[r['day']] = r['value']
        else:
            others.setdefault(r['day'], []).append(r['value'])
            ids.add(r['media_id'])
    usual = {d: st.median(v) for d, v in others.items() if len(v) >= needs}
    last = max([*mine, *usual], default=-1)
    both = [d for d in mine if d in usual]
    d = max(both, default=None)
    return {'days': [{'day': i, 'value': mine.get(i), 'usual': usual.get(i)} for i in range(last + 1)],
            'compared_posts': len(ids), 'needs': needs, 'enough': bool(both),
            'latest': {'day': d, 'value': mine[d], 'usual': usual[d], 'times': round(mine[d] / usual[d], 1) if usual[d] else None} if both else None}


@bp.get('/api/metrics/posts/<media_id>/curve')
def post_curve(media_id):
    a, err = pick()
    if err:
        return err
    metric = request.args.get('metric') or 'views'
    if metric not in CURVE_METRICS:
        return jsonify(error='metric must be views, reach or interactions'), 400
    p = row('select media_id, product_type, posted_at from media_insights where workspace_id = ? and ig_user_id = ? and media_id = ?', (g.ws, a['ig_user_id'], media_id))
    if not p:
        return jsonify(error='post not found'), 404
    rs = rows(f'select d.media_id, d.date, d.{CURVE_METRICS[metric]} as value, m.posted_at from media_daily d join media_insights m '
              'on m.workspace_id = d.workspace_id and m.ig_user_id = d.ig_user_id and m.media_id = d.media_id '
              'where d.workspace_id = ? and d.ig_user_id = ? and m.product_type = ? and (d.media_id = ? or m.posted_at > now() - interval \'180 days\')',
              (g.ws, a['ig_user_id'], p['product_type'], media_id))
    out = build_curve(media_id, [{'media_id': r['media_id'], 'day': (r['date'] - ist_day(r['posted_at'])).days, 'value': r['value']} for r in rs])
    return {'media_id': media_id, 'format': p['product_type'], 'metric': metric, **out}


@bp.get('/api/metrics/best-times')
def best_times():
    a, err = pick()
    if err:
        return err
    return account.best_times(account.posts(25, a['ig_user_id'], acct(g.ws, a['ig_user_id'])))


@bp.get('/api/metrics/audience')
def audience():
    a, err = pick()
    if err:
        return err
    data = account.audience(a['ig_user_id'], acct(g.ws, a['ig_user_id']))
    hist = [r['date'] for r in rows('select date from audience_snapshots where workspace_id = ? and ig_user_id = ? order by date', (g.ws, a['ig_user_id']))]
    note = None if any(data.values()) else 'Meta shows audience data only for accounts with 100+ followers.'
    return {'account': a, 'audience': data, 'snapshots': hist, 'note': note}


@bp.get('/api/metrics/growth')
def growth():
    a, err = pick()
    if err:
        return err
    days = min(max(int(request.args.get('days', 90) or 90), 7), 730)
    s = series(a['ig_user_id'], days)
    ch = [d for d in s if d.get('follower_change') is not None]
    return {'account': a, 'days': days, 'series': s,
            'best_day': max(ch, key=lambda d: d['follower_change'], default=None),
            'worst_day': min(ch, key=lambda d: d['follower_change'], default=None),
            'net': (s[-1]['followers'] - s[0]['followers']) if len(s) > 1 and s[0]['followers'] is not None and s[-1]['followers'] is not None else None}


@bp.get('/api/metrics/stories')
def stories():
    """Archived Story insights saved before Meta's 24 h expiry."""
    a, err = pick()
    if err:
        return err
    days = min(max(int(request.args.get('days', 30) or 30), 1), 365)
    since = datetime.now(timezone.utc) - timedelta(days=days)
    ps = rows("select media_id, posted_at, permalink, thumbnail, views, reach, likes, comments, shares, saved, total_interactions, raw, updated_at "
              "from media_insights where workspace_id = ? and ig_user_id = ? and product_type = 'STORY' and posted_at > ? "
              "order by posted_at desc", (g.ws, a['ig_user_id'], since))
    return {'account': a, 'days': days, 'stories': ps}


@bp.get('/api/metrics/tags')
def tags():
    """Media where other accounts tagged this connected Instagram account (UGC / campaign capture)."""
    import engine
    a, err = pick()
    if err:
        return err
    lim = min(max(int(request.args.get('limit', 25) or 25), 1), 50)
    res = engine.graph(f"{a['ig_user_id']}/tags", acct(g.ws, a['ig_user_id']), limit=lim,
                       fields='id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count,username')
    if 'error' in res:
        return jsonify(error=res['error'].get('message', 'Meta error')), 502
    return {'account': a, 'tagged_media': res.get('data') or []}


def build_weekly_brief(cur, prev, top_post=None, stories_count=0):
    """Deterministic plain-English weekly brief (always works even without Gemini)."""
    lines = []
    for k, label in (('reach', 'Reach'), ('views', 'Views'), ('total_interactions', 'Interactions'), ('profile_views', 'Profile visits')):
        c, p = cur.get(k), prev.get(k)
        ch = pct(c, p)
        if c is not None:
            delta = f" ({'+' if ch >= 0 else ''}{round(ch * 100)}% vs prior 7d)" if ch is not None else ''
            lines.append(f"{label}: {int(c):,}{delta}")
    if top_post:
        lines.append(f"Top post: {top_post.get('product_type') or 'post'} with {top_post.get('reach') or 0:,} reach and {top_post.get('total_interactions') or 0:,} interactions.")
    if stories_count:
        lines.append(f"Archived Stories (last 7d): {stories_count}.")
    if not lines:
        lines.append('Not enough saved daily metrics yet. Daily jobs run automatically after 02:00 IST.')
    return {'summary': ' '.join(lines), 'bullets': lines}


@bp.post('/api/metrics/brief')
@bp.get('/api/metrics/brief')
def weekly_brief():
    """Weekly plain-English brief comparing last 7 days vs prior 7 days (optional Gemini polish)."""
    a, err = pick()
    if err:
        return err
    cur = saved_totals(a['ig_user_id'], 7, offset=0)
    prev = saved_totals(a['ig_user_id'], 7, offset=7)
    since = datetime.now(timezone.utc) - timedelta(days=7)
    top = row("select media_id, product_type, reach, total_interactions, permalink from media_insights "
              "where workspace_id = ? and ig_user_id = ? and product_type <> 'STORY' and posted_at > ? "
              "order by total_interactions desc nulls last limit 1", (g.ws, a['ig_user_id'], since))
    st_n = (row("select count(*) as n from media_insights where workspace_id = ? and ig_user_id = ? "
                "and product_type = 'STORY' and posted_at > ?", (g.ws, a['ig_user_id'], since)) or {}).get('n') or 0
    brief = build_weekly_brief(cur, prev, top, st_n)
    return {'account': a, 'period_days': 7, 'current': cur, 'previous': prev, 'top_post': top, 'stories_7d': st_n, **brief}


@bp.get('/api/metrics/report')
def report():
    a, err = pick()
    if err:
        return err
    m = request.args.get('month') or (datetime.now(IST).date().replace(day=1) - timedelta(days=1)).strftime('%Y-%m')
    try:
        start = datetime.strptime(m + '-01', '%Y-%m-%d').date()
    except ValueError:
        return jsonify(error='month must be YYYY-MM'), 400
    end = (start + timedelta(days=32)).replace(day=1)
    pstart = (start - timedelta(days=1)).replace(day=1)
    return {'account': a, 'month': m, **month_block(g.ws, a['ig_user_id'], start, end),
            'previous': month_block(g.ws, a['ig_user_id'], pstart, start, posts_too=False),
            'audience': (row('select data from audience_snapshots where workspace_id = ? and ig_user_id = ? and date < ? order by date desc limit 1',
                             (g.ws, a['ig_user_id'], end)) or {}).get('data')}


# ---------- history helpers ----------

def series(ig, days):
    since = datetime.now(IST).date() - timedelta(days=days)
    rs = rows('select date, followers, follower_change, reach, views, accounts_engaged, total_interactions, profile_views, website_clicks '
              'from account_daily where workspace_id = ? and ig_user_id = ? and date > ? order by date', (g.ws, ig, since))
    return [{**r, 'date': str(r['date'])[:10]} for r in rs]  # ISO day, not Flask's HTTP-date


def saved_totals(ig, days, offset):
    """Sum of saved daily numbers for the window that ends `offset` days ago (previous period). {} if not enough history."""
    today = datetime.now(IST).date()
    lo, hi = today - timedelta(days=offset + days), today - timedelta(days=offset)
    rs = rows('select ' + ', '.join(DAY_METRICS) + ' from account_daily where workspace_id = ? and ig_user_id = ? and date > ? and date <= ?',
              (g.ws, ig, lo, hi))
    if len(rs) < days * 0.8:
        return {}
    return {k: sum(r[k] or 0 for r in rs) for k in DAY_METRICS}


def month_block(ws, ig, start, end, posts_too=True):
    ds = rows('select * from account_daily where workspace_id = ? and ig_user_id = ? and date >= ? and date < ? order by date', (ws, ig, start, end))
    tot = {k: sum(d[k] or 0 for d in ds) for k in DAY_METRICS} if ds else {}
    f = [d['followers'] for d in ds if d['followers'] is not None]
    out = {'days_saved': len(ds), 'totals': tot, 'followers_start': f[0] if f else None, 'followers_end': f[-1] if f else None,
           'followers_net': (f[-1] - f[0]) if len(f) > 1 else None,
           'daily': [{'date': d['date'], 'followers': d['followers'], 'reach': d['reach'], 'views': d['views']} for d in ds]}
    if posts_too:
        ps = rows('select media_id, posted_at, product_type, media_type, caption, permalink, thumbnail, views, reach, likes, comments, shares, '
                  'saved, total_interactions from media_insights where workspace_id = ? and ig_user_id = ? and posted_at >= ? and posted_at < ? '
                  'order by total_interactions desc nulls last', (ws, ig, *(datetime(d.year, d.month, d.day, tzinfo=IST) for d in (start, end))))  # months are Indian months
        er = [p['total_interactions'] / p['reach'] for p in ps if p['reach'] and p['total_interactions'] is not None]
        out.update(posts=ps, posts_count=len(ps), top_posts=ps[:5], median_engagement_on_reach=round(st.median(er), 4) if er else None)
    return out


# ---------- jobs (called by modules/jobs.py) ----------

def _insight_total(m, ig, t, since, until):
    r = account._insight(m, ig, t, period='day', metric_type='total_value', since=since, until=until)
    return ((r or {}).get('total_value') or {}).get('value')


def snapshot_day(ws, ig, day=None):
    """Save one IST day (default yesterday) for one account into account_daily."""
    import engine
    day = day or (datetime.now(IST).date() - timedelta(days=1))
    t = acct(ws, ig)
    since = int(datetime(day.year, day.month, day.day, tzinfo=IST).timestamp())
    until = since + 86400
    prof = engine.graph(ig, t, fields='followers_count,follows_count,media_count')
    if 'error' in prof:
        return False, prof['error'].get('message')
    vals = {m: _insight_total(m, ig, t, since, until) for m in DAY_METRICS}
    extra = {m: _insight_total(m, ig, t, since, until) for m in EXTRA_DAY_METRICS}
    fc = account._insight('follower_count', ig, t, period='day', since=since, until=until)
    change = sum(v.get('value') or 0 for v in (fc or {}).get('values', [])) if fc else None
    run('insert into account_daily (workspace_id, ig_user_id, date, followers, follows, media_count, ' + ', '.join(DAY_METRICS) +
        ', follower_change, raw) values (?, ?, ?, ?, ?, ?, ' + ', '.join('?' * len(DAY_METRICS)) + ', ?, ?) '
        'on conflict (workspace_id, ig_user_id, date) do update set followers = excluded.followers, follows = excluded.follows, '
        'media_count = excluded.media_count, ' + ', '.join(f'{m} = excluded.{m}' for m in DAY_METRICS) +
        ', follower_change = excluded.follower_change, raw = excluded.raw, at = now()',
        (ws, ig, day, prof.get('followers_count'), prof.get('follows_count'), prof.get('media_count'), *[vals[m] for m in DAY_METRICS],
         change, json.dumps({'profile': prof, 'day': vals, 'extra': extra})))
    return True, None


def save_posts(ws, ig, ps):
    for p in ps:
        run('insert into media_insights (workspace_id, ig_user_id, media_id, posted_at, media_type, product_type, caption, permalink, thumbnail, '
            'views, reach, likes, comments, shares, saved, total_interactions, avg_watch_ms, raw, updated_at) '
            'values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now()) on conflict (workspace_id, ig_user_id, media_id) do update set '
            + ', '.join(f'{k} = coalesce(excluded.{k}, media_insights.{k})' for k in  # a failed insights call must not erase saved numbers
                        ('views', 'reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions', 'avg_watch_ms')) + ', '
            'thumbnail = excluded.thumbnail, caption = excluded.caption, raw = excluded.raw, updated_at = now()',
            (ws, ig, p['id'], p['timestamp'], p['kind'], p['kind'], p['caption'], p['url'], p['thumb'], p['views'], p['reach'], p['likes'],
             p['comments'], p['shares'], p['saves'], p['interactions'], int(p['watch_s'] * 1000) if p.get('watch_s') else None, json.dumps(p)))
    save_daily(ws, ig, ps)


def save_daily(ws, ig, ps, now=None):
    """Today's reading for every post up to 30 days old. History is a bonus: a problem here never breaks the page or the job."""
    today = (now or datetime.now(IST)).astimezone(IST).date()
    vals = [(ws, ig, p['id'], today, p['views'], p['reach'], p['likes'], p['comments'], p['shares'], p['saves'], p['interactions'],
             p.get('total_views'), p.get('facebook_views')) for p in ps
            if 0 <= (today - ist_day(p['timestamp'])).days <= CURVE_DAYS and (p['views'] is not None or p['reach'] is not None)]
    if not vals:
        return 0
    cols = ('views', 'reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions', 'total_views', 'facebook_views')
    try:
        run('insert into media_daily (workspace_id, ig_user_id, media_id, date, ' + ', '.join(cols) + ') values '
            + ', '.join(['(' + ', '.join('?' * 13) + ')'] * len(vals)) + ' on conflict (workspace_id, ig_user_id, media_id, date) do update set '
            + ', '.join(f'{c} = coalesce(excluded.{c}, media_daily.{c})' for c in cols) + ', updated_at = now()', tuple(x for v in vals for x in v))
    except Exception as e:
        print('post history not saved:', type(e).__name__, flush=True)
        return 0
    return len(vals)


def refresh_posts(ws, ig):
    today = datetime.now(IST).date()
    young = lambda p: (today - ist_day(p['timestamp'])).days <= CURVE_DAYS
    ps = account.posts(25, ig, acct(ws, ig))
    if len(ps) == 25 and young(ps[-1]):  # posts more than 25 times a month
        ps = account.posts(50, ig, acct(ws, ig)) or ps
    fresh = [p for p in ps if young(p)]
    known = {r['media_id'] for r in rows('select media_id from media_insights where workspace_id = ? and ig_user_id = ?', (ws, ig))}
    save_posts(ws, ig, [p for p in ps if p in fresh or p['id'] not in known])  # older posts are frozen once saved
    return len(ps)


EXTRA_DAY_METRICS = ('replies', 'follows_and_unfollows', 'profile_links_taps')
STORY_METRICS = ('views', 'reach', 'replies', 'shares', 'total_interactions', 'navigation', 'profile_visits', 'follows')


def story_insights(story_id, t):
    """Read insights for one live Story (must be called before 24 h expiry)."""
    import engine
    for metrics in (STORY_METRICS, ('views', 'reach', 'replies', 'shares', 'total_interactions'), ('reach', 'replies')):
        r = engine.graph(f'{story_id}/insights', t, metric=','.join(metrics))
        if 'error' not in r:
            out = {}
            for item in r.get('data') or []:
                vals = item.get('values') or []
                out[item.get('name')] = vals[0].get('value') if vals else (item.get('total_value') or {}).get('value')
            return out
    return {}


def refresh_stories(ws, ig):
    """Fetch currently live Stories and save/update their insights in media_insights before they expire."""
    import engine
    t = acct(ws, ig)
    res = engine.graph(f'{ig}/stories', t, fields='id,media_type,timestamp,permalink,thumbnail_url,media_url')
    if 'error' in res:
        return 0
    items = res.get('data') or []
    for s in items:
        sid = s.get('id')
        if not sid:
            continue
        ins = story_insights(sid, t)
        thumb = s.get('thumbnail_url') or s.get('media_url')
        raw = {**s, 'insights': ins}
        run('insert into media_insights (workspace_id, ig_user_id, media_id, posted_at, media_type, product_type, caption, permalink, thumbnail, '
            'views, reach, likes, comments, shares, saved, total_interactions, avg_watch_ms, raw, updated_at) '
            "values (?, ?, ?, ?, 'STORY', 'STORY', null, ?, ?, ?, ?, null, ?, ?, null, ?, null, ?, now()) "
            'on conflict (workspace_id, ig_user_id, media_id) do update set '
            'permalink = excluded.permalink, thumbnail = excluded.thumbnail, views = excluded.views, reach = excluded.reach, '
            'comments = excluded.comments, shares = excluded.shares, total_interactions = excluded.total_interactions, '
            'raw = excluded.raw, updated_at = now()',
            (ws, ig, sid, s.get('timestamp'), s.get('permalink'), thumb, ins.get('views'), ins.get('reach'),
             ins.get('replies'), ins.get('shares'), ins.get('total_interactions'), json.dumps(raw)))
    return len(items)


def snapshot_audience(ws, ig):
    data = account.audience(ig, acct(ws, ig))
    if any(data.values()):
        run('insert into audience_snapshots (workspace_id, ig_user_id, date, data) values (?, ?, ?, ?) '
            'on conflict (workspace_id, ig_user_id, date) do update set data = excluded.data', (ws, ig, datetime.now(IST).date(), json.dumps(data)))
    return bool(any(data.values()))


if __name__ == '__main__':  # self-check, no network
    assert pct(120, 100) == 0.2 and pct(5, 0) is None and pct(None, 3) is None
    days_summed = {**dict.fromkeys(DAY_METRICS, 0), 'reach': 300, 'accounts_engaged': 90, 'views': 900}
    assert previous_window({}, {}) == {} and previous_window({}, {'reach': 40, 'views': 800})['reach'] == 40
    assert {k: previous_window(days_summed, {'reach': 40, 'accounts_engaged': 9, 'views': 800})[k] for k in ('reach', 'accounts_engaged', 'views')} == {'reach': 40, 'accounts_engaged': 9, 'views': 900}
    assert previous_window(days_summed, {})['reach'] is None  # no true number of people: no comparison, never a summed one
    now = datetime(2026, 12, 21, 10, 0, tzinfo=IST)
    sample = [
        {'id': '1', 'timestamp': '2026-09-29T10:00:00+0000', 'reach': 186, 'views': 250, 'likes': 7, 'comments': 2, 'interactions': 9, 'engagement_on_reach': round(9 / 186, 4), 'watch_s': None},
        {'id': '2', 'timestamp': '2026-09-30T10:00:00+0000', 'reach': 288, 'views': 400, 'likes': 20, 'comments': 6, 'interactions': 26, 'engagement_on_reach': round(26 / 288, 4), 'watch_s': None},
    ]
    p_all = posts_payload(sample, now=now)
    assert p_all['range_days'] is None and p_all['total_posts_all_time'] == 2 and len(p_all['posts']) == 2
    assert not p_all['best_times']['enough'] and p_all['best_times']['posts_used'] == 2
    p_30 = posts_payload(sample, days=30, now=now)
    assert p_30['range_days'] == 30 and p_30['total_posts_all_time'] == 2 and p_30['posts'] == []
    assert p_30['summary']['posts'] == 0 and p_30['summary']['median_reach'] is None
    assert not p_30['best_times']['enough'] and p_30['best_times']['posts_used'] == 0
    recent = [{'id': str(i), 'timestamp': f'2026-12-{10+i:02d}T12:00:00+0000', 'reach': 100 + i * 10, 'views': 200, 'interactions': 10 + i, 'engagement_on_reach': 0.1, 'watch_s': 4.0} for i in range(8)]
    p_8 = posts_payload(sample + recent, days=30, now=now)
    assert len(p_8['posts']) == 8 and p_8['total_posts_all_time'] == 10
    assert p_8['best_times']['enough'] is True and p_8['best_times']['posts_used'] == 8
    rd = [{'media_id': f'o{i}', 'day': d, 'value': 100 * (d + 1) + i} for i in range(8) for d in (0, 1)] + [{'media_id': 'o0', 'day': 2, 'value': 900}]
    cv = build_curve('me', rd + [{'media_id': 'me', 'day': 1, 'value': 407}, {'media_id': 'me', 'day': 2, 'value': 500}, {'media_id': 'me', 'day': 40, 'value': 9}])
    assert cv['enough'] and cv['compared_posts'] == 8 and [x['value'] for x in cv['days']] == [None, 407, 500], cv
    assert cv['days'][1]['usual'] == 203.5 and cv['days'][2]['usual'] is None and cv['latest'] == {'day': 1, 'value': 407, 'usual': 203.5, 'times': 2.0}, cv
    assert not build_curve('me', rd[:14] + [{'media_id': 'me', 'day': 1, 'value': 5}])['enough'] and build_curve('x', [])['days'] == []
    assert ist_day('2026-12-20T19:00:00+0000') == date(2026, 12, 21)
    print('metrics self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.metrics test')
