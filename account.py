"""Insights for a connected Instagram account: the one in .env by default, or a client account (ig_id + token_env,
the name of the env variable holding its token). Read-only: nothing here posts or replies.
overview()          profile + today
profile_insights()  30-day totals, splits (format, followers vs non-followers), daily reach and followers
audience()          follower age, gender, city, country
posts()             your last 25 posts with per-post views, reach, likes, comments, shares, saves, watch time
best_times()        when your posts get the most interactions (IST)
"""
import statistics as st, time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
import engine

IST = timezone(timedelta(hours=5, minutes=30))
POST_METRICS = ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions']
# Checked live 2026-12-23: one name Meta rejects fails the whole request ('ig_reels_skip_rate' is now 'reels_skip_rate').
REEL_METRICS = ['ig_reels_avg_watch_time', 'ig_reels_video_view_total_time', 'reels_skip_rate', 'total_views', 'total_likes', 'total_comments']
# Meta answers these with an error on reels that were not shared to Facebook, so they are asked for on their own.
FACEBOOK_METRICS = ['facebook_views', 'crossposted_views']
TOTALS = ['views', 'reach', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'shares', 'saves', 'replies', 'profile_views', 'website_clicks']
_cache = {}


def cached(ttl=900):
    def deco(fn):
        def wrap(*a, **kw):
            k = (fn.__name__, a, tuple(sorted(kw.items())))
            if k in _cache and time.time() - _cache[k][0] < ttl:
                return _cache[k][1]
            v = fn(*a, **kw)
            _cache[k] = (time.time(), v)
            return v
        return wrap
    return deco


def ig(ig_id=None):
    return ig_id or engine.env()['IG_USER_ID'].strip()


def _insight(metric, ig_id=None, token_env=None, **p):
    r = engine.graph(f'{ig(ig_id)}/insights', token_env, metric=metric, **p)
    return None if 'error' in r else (r.get('data') or [{}])[0]


def overview(ig_id=None, token_env=None):
    prof = engine.graph(ig(ig_id), token_env, fields='username,name,followers_count,follows_count,media_count,profile_picture_url,biography,website')
    return {'profile': prof}


def day_of(end_time):
    """Meta stamps a daily value with the END of its day (next morning, ~08:00 UTC). The day it covers is the date before."""
    return (date.fromisoformat(end_time[:10]) - timedelta(days=1)).isoformat()


@cached()
def profile_insights(days=30, ig_id=None, token_env=None):
    until = int(time.time())
    since = until - (days - 1) * 86400
    rng = dict(period='day', metric_type='total_value', since=since, until=until, ig_id=ig_id, token_env=token_env)
    acct = dict(ig_id=ig_id, token_env=token_env)
    with ThreadPoolExecutor(8) as ex:
        totals = dict(zip(TOTALS, ex.map(lambda m: ((_insight(m, **rng) or {}).get('total_value') or {}).get('value'), TOTALS)))
        by_type, by_follow, reach_s, foll_s = ex.map(lambda f: f(), [
            lambda: _insight('views', **rng, breakdown='media_product_type'),
            lambda: _insight('views', **rng, breakdown='follow_type'),
            lambda: _insight('reach', period='day', since=since, until=until, **acct),
            lambda: _insight('follower_count', period='day', since=since, until=until, **acct)])
    split = lambda d: [{'key': r['dimension_values'][0], 'value': r['value']} for r in
                       ((d or {}).get('total_value') or {}).get('breakdowns', [{}])[0].get('results', [])]
    series = lambda d: [{'date': day_of(v['end_time']), 'value': v['value']} for v in (d or {}).get('values', [])]
    return {'days': days, 'totals': totals, 'views_by_format': split(by_type), 'views_by_audience': split(by_follow),
            'reach_daily': series(reach_s), 'new_followers_daily': series(foll_s)}


@cached()
def previous_insights(days=30, ig_id=None, token_env=None):
    """The same-length window just before the current one: totals (one call for all metrics) + reach per day.
    For 'compared to the previous period' while saved history (account_daily) is still short. {} on error."""
    until = int(time.time()) - days * 86400
    since = until - (days - 1) * 86400
    r = engine.graph(f'{ig(ig_id)}/insights', token_env, metric=','.join(TOTALS), period='day', metric_type='total_value', since=since, until=until)
    if 'error' in r:
        return {}
    totals = {d['name']: (d.get('total_value') or {}).get('value') for d in r.get('data') or []}
    reach_s = _insight('reach', period='day', since=since, until=until, ig_id=ig_id, token_env=token_env)
    return {'totals': totals, 'reach_daily': [{'date': day_of(v['end_time']), 'value': v['value']} for v in (reach_s or {}).get('values', [])]}


@cached()
def audience(ig_id=None, token_env=None):
    def one(b):
        d = _insight('follower_demographics', ig_id, token_env, period='lifetime', metric_type='total_value', breakdown=b, timeframe='this_month')
        rows = ((d or {}).get('total_value') or {}).get('breakdowns', [{}])[0].get('results', [])
        return b, sorted([{'key': r['dimension_values'][0], 'value': r['value']} for r in rows], key=lambda x: -x['value'])[:10]
    with ThreadPoolExecutor(4) as ex:
        return dict(ex.map(one, ('age', 'gender', 'city', 'country')))


def _post_insights(m, token_env=None):
    reel = m.get('media_product_type') == 'REELS'
    for metrics in ([*POST_METRICS, *REEL_METRICS] if reel else POST_METRICS, POST_METRICS, ['reach', 'likes', 'comments', 'saved']):
        r = engine.graph(f"{m['id']}/insights", token_env, metric=','.join(metrics))
        if 'error' not in r:
            out = _values(r)
            if reel:
                out.update(_values(engine.graph(f"{m['id']}/insights", token_env, metric=','.join(FACEBOOK_METRICS))))
            return out
    return {}


def _values(r):
    return {d['name']: (d.get('values') or [{}])[0].get('value') for d in r.get('data') or []}


def split_views(total, facebook):
    """(instagram, facebook) views, or (None, None) when Meta gave no usable pair. Never guessed."""
    return (total - facebook, facebook) if total is not None and facebook is not None and 0 <= facebook <= total else (None, None)


@cached()
def posts(limit=25, ig_id=None, token_env=None):
    media = engine.graph(f'{ig(ig_id)}/media', token_env, limit=limit,
                         fields='id,caption,media_type,media_product_type,timestamp,permalink,thumbnail_url,media_url,like_count,comments_count')
    media = media.get('data', []) if 'error' not in media else []
    with ThreadPoolExecutor(4) as ex:  # Meta: spread calls
        ins = list(ex.map(lambda m: _post_insights(m, token_env), media))
    out = []
    for m, i in zip(media, ins):
        reach, inter = i.get('reach') or 0, i.get('total_interactions')
        ig_views, fb_views = split_views(i.get('total_views'), i.get('facebook_views'))
        out.append({
            'id': m['id'], 'url': m.get('permalink'), 'thumb': m.get('thumbnail_url') or m.get('media_url'),
            'kind': 'reel' if m.get('media_product_type') == 'REELS' else {'CAROUSEL_ALBUM': 'carousel', 'IMAGE': 'photo'}.get(m.get('media_type'), 'post'),
            'date': m['timestamp'][:10], 'timestamp': m['timestamp'], 'caption': (m.get('caption') or '')[:160],
            'views': i.get('views'), 'reach': i.get('reach'), 'likes': i.get('likes', m.get('like_count')),
            'comments': i.get('comments', m.get('comments_count')), 'shares': i.get('shares'), 'saves': i.get('saved'),
            'interactions': inter, 'watch_s': round(i['ig_reels_avg_watch_time'] / 1000, 1) if i.get('ig_reels_avg_watch_time') else None,
            'watch_total_s': round(i['ig_reels_video_view_total_time'] / 1000, 1) if i.get('ig_reels_video_view_total_time') else None,
            'skip_rate': i.get('reels_skip_rate'),
            'crossposted_views': i.get('crossposted_views'),
            'facebook_views': fb_views, 'instagram_views': ig_views,
            'total_views': i.get('total_views'),
            'total_likes': i.get('total_likes'),
            'total_comments': i.get('total_comments'),
            'engagement_on_reach': round(inter / reach, 4) if inter is not None and reach else None,
            'save_rate': round((i.get('saved') or 0) / reach, 4) if reach else None,
        })
    return out


def summary(ps):
    settled = [p for p in ps if (p['reach'] or 0) >= 50]  # tiny reach makes rates meaningless
    med = lambda k: st.median([p[k] for p in settled if p[k] is not None]) if any(p[k] is not None for p in settled) else None
    best = max(settled, key=lambda p: p['interactions'] or 0, default=None)
    return {'posts': len(ps), 'median_views': med('views'), 'median_reach': med('reach'), 'median_engagement_on_reach': med('engagement_on_reach'),
            'median_watch_s': med('watch_s'), 'best_post': best and best['id']}


def best_times(ps=None):
    """Median interactions by weekday and 3-hour block in IST, from your own posts. Needs at least 8 posts."""
    ps = posts() if ps is None else ps
    slots = {}
    for p in ps:
        t = datetime.strptime(p['timestamp'], '%Y-%m-%dT%H:%M:%S%z').astimezone(IST)
        slots.setdefault((t.weekday(), t.hour // 3), []).append(p.get('interactions') if p.get('interactions') is not None else (p.get('likes') or 0) + (p.get('comments') or 0))
    ranked = sorted(({'weekday': w, 'block': b, 'posts': len(v), 'median_engagement': st.median(v)} for (w, b), v in slots.items()),
                    key=lambda s: -s['median_engagement'])
    n = len(ps)
    return {'posts_analysed': n, 'posts_used': n, 'enough': n >= 8, 'slots': ranked[:6]}


if __name__ == '__main__':
    assert split_views(57081, 53675) == (3406, 53675) and split_views(417, None) == (None, None) == split_views(10, 20) and split_views(5, 0) == (5, 0)
    mk = lambda ts, n: {'timestamp': ts, 'interactions': n}
    bt = best_times([mk('2026-11-02T13:00:00+0000', 100), mk('2026-11-09T13:30:00+0000', 120), mk('2026-11-03T04:00:00+0000', 10)])
    assert bt['slots'][0]['weekday'] == 0 and bt['slots'][0]['block'] == 6 and not bt['enough'] and bt['posts_used'] == 3, bt  # Mon 18:30-19:00 IST
    bt7 = best_times([mk(f'2026-11-0{i+1}T13:00:00+0000', 10) for i in range(7)])
    bt8 = best_times([mk(f'2026-11-0{i+1}T13:00:00+0000', 10) for i in range(8)])
    assert not bt7['enough'] and bt7['posts_used'] == 7 and bt8['enough'] and bt8['posts_used'] == 8
    s = summary([{'id': 'a', 'reach': 100, 'views': 200, 'interactions': 10, 'engagement_on_reach': 0.1, 'watch_s': 5},
                 {'id': 'b', 'reach': 60, 'views': 60, 'interactions': 20, 'engagement_on_reach': 0.4, 'watch_s': None},
                 {'id': 'c', 'reach': 0, 'views': 0, 'interactions': 0, 'engagement_on_reach': None, 'watch_s': None}])
    assert s['best_post'] == 'b' and s['median_reach'] == 80 and s['median_watch_s'] == 5, s
    print('account self-check OK')
