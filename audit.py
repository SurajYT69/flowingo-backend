"""Instagram account audit: public data for any Business/Creator handle (level 1) plus private insights for
connected client accounts (level 2). Benchmarks + sources live in config.json "audit". Read-only on Instagram:
nothing here posts, replies, messages or edits a profile (the API can't edit profiles; changes are planned and verified).

CLI:
  python audit.py test                         self-check, no network
  python audit.py run <handle> [competitor..]  audit and print the summary
  python audit.py refresh                      daily follower snapshot for every client (1 call each)
"""
import json, re, statistics as st, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import account, engine, features as fx

A = fx.CFG['audit']
SRC = A['sources']
DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
BLOCKS = ['00-03', '03-06', '06-09', '09-12', '12-15', '15-18', '18-21', '21-24']
CTA = ('dm', 'order', 'shop', 'book', 'call', 'whatsapp', 'link', 'click', 'buy', 'visit', 'contact', 'enquir', 'inquir', 'join', 'download', 'subscribe', 'tap')
BRANDY = ('shop', 'store', 'official', 'agency', 'pvt', 'ltd', 'llp', 'solutions', 'brand', 'clothing', 'boutique', 'studio', 'cafe',
          'restaurant', 'clinic', 'services', 'company', 'labs', 'technologies', 'enterprises', 'order', 'delivery')
STOP = set('''the and for you your with this that from are was have has will our not but all can its it's just get got out about
more what when how who why which their there they them then than into over also been were being here very only some any one
two new now day today time make made like love best good great each every much many most own same such these those back
want need know see look let use using via http https www com amp ive dont cant youre were thats'''.split()) | fx.HINGLISH
HOW_TO_CONNECT = ('Level 2 (private insights) needs access: the client opens Meta Business Suite > Settings > Partners and adds '
                  'business portfolio "Suraj Pandit" as a partner with Instagram account access; or gives a token, saved in .env/Vercel '
                  'as IG_TOKEN_<NAME> and passed as token_env. Then run add_client again.')


def clean(h):
    return h.strip().lstrip('@').lower()


def names(s):
    return [clean(x) for x in (s if isinstance(s, list) else re.split(r'[\s,]+', s or '')) if x.strip()]


def pct(x):
    return None if x is None else round(x * 100, 2)


def score_ratio(value, target):
    """value/target -> 0-100: 1.0 (at benchmark) = 70, 1.5x+ = 100, 0 = 0."""
    if value is None or not target:
        return None
    r = value / target
    return round(min(100, 70 * r if r <= 1 else 70 + 60 * (r - 1)))


def in_range(value, lo, hi):
    if value is None:
        return None
    if lo <= value <= hi:
        return 100
    return round(max(0, 100 - 100 * ((lo - value) / lo if value < lo else (value - hi) / hi)))


# ---------- clients (per workspace; ws 1 = the original workspace) ----------
def _rows(sql, params=()):
    from modules.common import rows  # late import: modules import audit
    return rows(sql, params)


def clients(ws=1):
    return [{'username': r['username'], 'ig_id': r['ig_id'], 'token_env': r['token_env'], 'competitors': names(r['competitors']), 'notes': r['notes'],
             'plan': r['plan'], 'added': r['added_at'].isoformat(timespec='seconds')}
            for r in _rows('select * from audit_clients where workspace_id = ? order by added_at, username', (ws,))]


def client(handle, ws=1):
    return next((c for c in clients(ws) if c['username'] == clean(handle)), None)


def has_insights(ig_id, token_env=None):
    r = engine.graph(f'{ig_id}/insights', token_env, metric='reach', period='day')
    return 'error' not in r, (r.get('error') or {}).get('message')


def insight_source(u, ws=1, cl=None):
    """Whose token may read this account's private numbers: the workspace's own connection first. Host tokens (the system user or a
    client's token variable) belong to workspace 1, so no other workspace can reach private numbers through them."""
    own = _rows("select ig_user_id from ig_accounts where workspace_id = ? and username = ? and status = 'active'", (ws, u))
    if own:
        return {'ig_id': own[0]['ig_user_id'], 'token_env': f"acct:{ws}:{own[0]['ig_user_id']}"}
    return {'ig_id': cl['ig_id'], 'token_env': cl['token_env']} if cl and ws == 1 else None


def add_client(handle, competitors='', token_env='', notes='', ws=1):
    h = clean(handle)
    if token_env and ws != 1:
        return {'error': 'Connect the account in Settings instead of naming a token.'}
    if is_blocked(h):
        return {'error': BLOCKED}
    raw = engine.fetch(h, 6)
    if 'error' in raw:
        return {'error': f"@{h}: {raw['error'].get('message')} (must be a Business/Creator account, exact handle)"}
    old = client(h, ws) or {}
    comps = names(competitors) or old.get('competitors') or []
    token_env = token_env or old.get('token_env')
    c = engine.db()
    c.execute('insert into audit_clients (workspace_id, username, ig_id, token_env, competitors, notes) values (?, ?, ?, ?, ?, ?) on conflict (workspace_id, username) '
              'do update set ig_id = excluded.ig_id, token_env = excluded.token_env, competitors = excluded.competitors, notes = excluded.notes',
              (ws, h, raw['id'], token_env, ','.join(comps), notes or old.get('notes') or ''))
    snapshot(c, h, raw)
    c.commit()
    src = insight_source(h, ws, {'ig_id': raw['id'], 'token_env': token_env})
    ok, why = has_insights(src['ig_id'], src['token_env']) if src else (False, None)
    return {'username': h, 'name': raw.get('name'), 'followers': raw.get('followers_count'), 'competitors': comps,
            'level': 2 if ok else 1, 'insights': ok, 'insights_error': None if ok else why, 'how_to_connect': None if ok else HOW_TO_CONNECT}


def remove_client(handle, ws=1):
    c = engine.db()
    c.execute('delete from audit_clients where workspace_id = ? and username = ?', (ws, clean(handle)))
    c.commit()
    return {'removed': clean(handle), 'note': 'Past audits are kept.'}


BLOCKED = 'This account asked to be removed from Flowingo.'


def is_blocked(u):
    return bool(_rows('select 1 as x from blocked_creators where username = ?', (u,)))


def snapshot(c, u, raw, er=None):
    c.execute('insert or replace into history values (?,?,?,?)', (u, datetime.now(timezone.utc).date().isoformat(), raw.get('followers_count'), er))


def refresh():
    """Nightly: update every client's history (1 small call when cached) and competitors, so daytime audits read cache.
    Public data only, so a handle shared by several workspaces is read once."""
    out, c, todo = [], engine.db(), {}
    for r in _rows('select username, competitors from audit_clients order by added_at'):
        todo.setdefault(r['username'], []).extend(names(r['competitors']))
    done = set()
    for u, comps in todo.items():
        raw = engine.fetch_all(u, A['max_posts'])
        if 'error' in raw:
            out.append((u, False, raw['error'].get('message')))
            continue
        snapshot(c, u, raw, engine.metrics({**raw, 'media': {'data': raw['media']['data'][:engine.POSTS]}})['er_median'])
        out.append((u, True, f"{raw.get('followers_count')} followers, {len(raw['media']['data'])} posts"))
        for comp in [x for x in dict.fromkeys(comps) if x not in done]:
            done.add(comp)
            r = engine.fetch(comp)
            out.append((comp, 'error' not in r, (r.get('error') or {}).get('message') or 'competitor updated'))
            if 'error' not in r:
                snapshot(c, comp, r)
        if engine.busy():
            out.append(('-', False, f'stopped: Meta usage above {engine.BUDGET_PCT}%, rest tomorrow'))
            break
    c.commit()
    return out


def plan_profile(handle, name='', bio='', website='', note='', ws=1):
    """Save the profile change you recommended; later audits check whether the live profile matches it."""
    cl = client(handle, ws)
    if not cl:
        return {'error': f'@{clean(handle)} is not a client. Use add_client first.'}
    plan = {k: v for k, v in {'name': name, 'biography': bio, 'website': website, 'note': note}.items() if v}
    if not plan:
        return {'username': cl['username'], 'plan': cl['plan']}
    if len(bio) > A['bio_max']:
        return {'error': f'bio is {len(bio)} chars, Instagram allows {A["bio_max"]}'}
    errs = [f'name is {len(name)} chars, keep within {A["name_max"]}'] if len(name) > A['name_max'] else []
    plan['planned_at'] = engine.now_iso()
    c = engine.db()
    c.execute('update audit_clients set plan = ? where workspace_id = ? and username = ?', (json.dumps(plan), ws, cl['username']))
    c.commit()
    return {'username': cl['username'], 'plan': plan, 'warnings': errs,
            'note': f'Apply it on Instagram yourself (the API cannot edit profiles). Name can change {A["name_changes_per_14_days"]}x per 14 days.'}


# ---------- analysis ----------
def text_terms(posts, k=15):
    words, tags = Counter(), Counter()
    for p in posts:
        cap = (p.get('caption') or '').lower()
        tags.update(re.findall(r'#(\w+)', cap))
        body = re.sub(r'#\w+|https?://\S+', ' ', cap)
        words.update(w for w in re.findall(r"[a-z][a-z']{3,}", body) if w not in STOP)
    return [w for w, n in words.most_common(k) if n >= 2], [t for t, _ in tags.most_common(k)]


def is_brand(raw):
    t = f"{raw.get('name') or ''} {raw.get('biography') or ''} {raw.get('username') or ''}".lower()
    return any(w in t for w in BRANDY)


def ist(ts):
    return datetime.strptime(ts, '%Y-%m-%dT%H:%M:%S%z').astimezone(account.IST)


def check(key, ok, detail, area, weight=1):
    return {'check': key, 'ok': bool(ok), 'detail': detail, 'area': area, 'weight': weight}


def profile_section(raw, m, terms, tags):
    name, bio, user = raw.get('name') or '', raw.get('biography') or '', raw.get('username') or ''
    kw = set(terms[:10]) | set(tags[:5]) | {w for n in m.get('niches', []) for w in engine.NICHES.get(n, [])[:4]} | set(m.get('niches', []))
    in_name = sorted(w for w in kw if w in name.lower())
    in_bio = sorted(w for w in kw if w in bio.lower())
    city = m.get('cities') or []
    checks = [
        check('name_set', name.strip(), f'"{name}"' if name else 'Name field empty', 'profile'),
        check('name_keyword', in_name, f'keywords in name: {in_name}' if in_name else 'Name field has no niche/search keyword', 'profile', 2),
        check('name_length', 0 < len(name) <= A['name_max'], f'Name is {len(name)} chars (keep within {A["name_max"]})', 'profile'),
        check('username_clean', not re.search(r'\d{3,}|__|\.\.|_\.|\._', user), f'Username @{user}' + ('' if not re.search(r'\d{3,}|__|\.\.|_\.|\._', user) else ' has digits/repeated symbols: hard to search and remember'), 'profile'),
        check('bio_length', A['bio_min_useful'] <= len(bio) <= A['bio_max'], f'Bio uses {len(bio)}/{A["bio_max"]} chars', 'profile'),
        check('bio_keyword', in_bio, f'keywords in bio: {in_bio}' if in_bio else 'Bio has no search keyword', 'profile', 2),
        check('bio_cta', any(re.search(rf'\b{c}', bio.lower()) for c in CTA), 'call to action in bio' if any(re.search(rf'\b{c}', bio.lower()) for c in CTA) else 'No call to action in bio', 'profile'),
        check('bio_contact', m.get('contact_email') or m.get('contact_phone'), 'email/phone in bio' if m.get('contact_email') or m.get('contact_phone') else 'No email/phone in bio (contact buttons not visible via API: check manually)', 'profile'),
        check('location', city, f'city: {city}' if city else 'No city in bio (matters for local search/brands)', 'profile'),
        check('website', raw.get('website'), raw.get('website') or 'No link in bio', 'profile', 2),
        check('profile_picture', raw.get('profile_picture_url'), 'set' if raw.get('profile_picture_url') else 'No profile picture', 'profile'),
    ]
    missing = [w for w in terms[:10] if w not in name.lower() and w not in bio.lower()]
    return checks, {'name': name, 'name_chars': len(name), 'username': user, 'biography': bio, 'bio_chars': len(bio),
                    'website': raw.get('website'), 'keywords_from_captions': terms, 'top_hashtags': tags,
                    'keywords_missing_from_name_bio': missing,
                    'not_visible_via_api': ['category', 'contact buttons', 'extra links (up to 5)', 'highlights', 'pinned posts', 'alt text', 'stories']}


def content_section(m, brand):
    posts = m['posts']
    n = len(posts) or 1
    mix = Counter(p['kind'] for p in posts)
    reel_share = round(mix.get('reel', 0) / n, 2)
    caps = [len(p.get('caption') or '') for p in posts]
    tags = [len(re.findall(r'#\w+', p.get('caption') or '')) for p in posts]
    over = sum(t > A['hashtag_max'] for t in tags)
    dates = sorted(datetime.fromisoformat(p['date']) for p in posts)
    gaps = [(b - a).days for a, b in zip(dates, dates[1:])]
    since_last = (datetime.now(timezone.utc).date() - dates[-1].date()).days if dates else None
    by_kind = m.get('by_kind') or {}
    best = max(by_kind, key=lambda k: by_kind[k]['er'] or 0, default=None)
    lo, hi = A['posts_per_week']
    checks = [
        check('posting_frequency', m.get('posts_per_week') and m['posts_per_week'] >= lo, f"Posting {m.get('posts_per_week')} times/week (benchmark {lo}-{hi})", 'content', 2),
        check('active', since_last is not None and since_last <= 7, f'Last post {since_last} days ago', 'content', 2),
        check('consistency', gaps and max(gaps) <= 14, f'Longest gap between recent posts {max(gaps) if gaps else None} days (median {st.median(gaps) if gaps else None})', 'content'),
        check('reel_share', A['reel_share'][0] <= reel_share, f'{pct(reel_share)}% reels (benchmark {pct(A["reel_share"][0])}-{pct(A["reel_share"][1])}%)', 'content'),
        check('format_variety', len(mix) >= 2, f'Formats used recently: {dict(mix)}', 'content'),
        check('hashtag_cap', over == 0, f'{over} of {len(posts)} posts use more than {A["hashtag_max"]} hashtags (Instagram cap is {A["hashtag_max"]})', 'content'),
        check('captions_written', caps and st.median(caps) >= 40, f'Median caption {st.median(caps) if caps else 0} chars (keywords in captions help search)', 'content'),
    ]
    data = {'format_mix': dict(mix), 'reel_share': reel_share, 'best_format': best, 'by_format': by_kind,
            'posts_per_week': m.get('posts_per_week'), 'days_since_last_post': since_last, 'gap_days_median': st.median(gaps) if gaps else None,
            'gap_days_max': max(gaps) if gaps else None, 'caption_chars_median': st.median(caps) if caps else None,
            'hashtags_per_post_median': st.median(tags) if tags else None, 'posts_over_hashtag_cap': over,
            'sponsored_share': m.get('sponsored_share'), 'collabs': [c['handle'] for c in (m.get('collabs') or [])[:10]]}
    return checks, data


def engagement_section(m, brand):
    target = A['er_brand'] if brand else A['er_creator_by_tier'].get(m.get('tier'), A['er_creator_by_tier']['micro'])
    settled = [p for p in m['posts'] if p['age_h'] >= engine.FRESH_HOURS and p['er'] is not None]
    cl = [p['comments'] / p['likes'] for p in settled if p['likes']]
    views_ratio = m['views_median'] / m['followers'] if m.get('views_median') and m.get('followers') else None
    rank = sorted(settled, key=lambda p: -p['er'])
    slim = lambda p: {k: p.get(k) for k in ('date', 'kind', 'er', 'likes', 'comments', 'views', 'url')} | {'caption': (p.get('caption') or '')[:120]}
    data = {'er_median': m.get('er_median'), 'er_median_pct': pct(m.get('er_median')), 'benchmark_er_pct': pct(target),
            'benchmark_basis': 'brand accounts (Socialinsider)' if brand else f"creator tier {m.get('tier')} (rough)",
            'vs_benchmark': round(m['er_median'] / target, 2) if m.get('er_median') else None,
            'likes_median': m.get('likes_median'), 'comments_per_like_median': round(st.median(cl), 3) if cl else None,
            'reel_views_median': m.get('views_median'), 'reel_views_per_follower': round(views_ratio, 3) if views_ratio else None,
            'benchmark_reel_views_per_follower': A['reel_view_ratio'], 'likes_hidden': m.get('likes_hidden'),
            'top_posts': [slim(p) for p in rank[:5]], 'bottom_posts': [slim(p) for p in rank[-5:][::-1]] if len(rank) > 5 else []}
    scores = [s for s in (score_ratio(m.get('er_median'), target), score_ratio(views_ratio, A['reel_view_ratio'])) if s is not None]
    return (round(st.mean(scores)) if scores else None), data


def lifetime(mf, full):
    """Whole-account history from every post. ER uses today's follower count, so old months read low on a growing account."""
    ps = mf['posts']
    months = {}
    for p in ps:
        months.setdefault(p['date'][:7], []).append(p)
    med = lambda xs: st.median(xs) if xs else None
    monthly = [{'month': k, 'posts': len(v), 'reels': sum(p['kind'] == 'reel' for p in v), 'er_pct': pct(med([p['er'] for p in v if p['er'] is not None])),
                'likes_median': med([p['likes'] for p in v if p['likes'] is not None]), 'views_median': med([p['views'] for p in v if p['views']])}
               for k, v in sorted(months.items())]
    settled = [p for p in ps if p['er'] is not None and p['age_h'] >= engine.FRESH_HOURS]
    slim = lambda p: {k: p.get(k) for k in ('date', 'kind', 'er', 'likes', 'comments', 'views', 'url')} | {'caption': (p.get('caption') or '')[:120]}
    active = [r for r in monthly if r['posts']]
    yearly = {}
    for r in monthly:
        y = yearly.setdefault(r['month'][:4], {'year': r['month'][:4], 'posts': 0, 'reels': 0})
        y['posts'] += r['posts']; y['reels'] += r['reels']
    return {'posts_analysed': len(ps), 'posts_on_account': full.get('media_count'), 'partial': full.get('partial'),
            'first_post': ps[-1]['date'] if ps else None, 'months_active': len(active),
            'best_month': max(active, key=lambda r: r['er_pct'] or 0)['month'] if active else None,
            'most_active_month': max(active, key=lambda r: r['posts'])['month'] if active else None,
            'yearly': list(yearly.values()), 'monthly': monthly, 'format_mix_all_time': dict(Counter(p['kind'] for p in ps)),
            'top_posts_all_time': [slim(p) for p in sorted(settled, key=lambda p: -p['er'])[:10]],
            'top_reels_by_views': [slim(p) for p in sorted([p for p in ps if p['views']], key=lambda p: -p['views'])[:10]],
            'sponsored_posts': sum(p['sponsored'] for p in ps), 'note': "ER per month uses today's followers, so older months read low if the account grew."}


def timing(posts):
    cells = {}
    for p in posts:
        if p.get('er') is None or p['age_h'] < engine.FRESH_HOURS or not p.get('ts'):
            continue
        t = ist(p['ts'])
        cells.setdefault((t.weekday(), t.hour // 3), []).append(p['er'])
    rows = [{'weekday': DAYS[d], 'block_ist': BLOCKS[b], 'posts': len(v), 'er_pct': pct(st.median(v))} for (d, b), v in sorted(cells.items())]
    best = sorted(rows, key=lambda r: -(r['er_pct'] or 0))[:3]
    return rows, best


def peers(m, brand, me, ws=1):
    """Same-tier saved creators as a benchmark (brands are compared to their competitors instead)."""
    rows = []
    for u, mm in engine.db().execute('select username, m from creators where username in (select username from inf_lookups where workspace_id = ?)', (ws,)):
        mm = json.loads(mm)
        if u != me and mm.get('tier') == m.get('tier') and mm.get('er_median') is not None:
            rows.append((u, mm))
    same = [r for r in rows if set(r[1].get('niches', [])) & set(m.get('niches', []))]
    pool = same if len(same) >= 5 else rows
    if brand or len(pool) < 3:
        return None
    ers = sorted(r[1]['er_median'] for r in pool)
    below = sum(e < (m.get('er_median') or 0) for e in ers)
    return {'basis': f"{len(pool)} saved {m.get('tier')} creators" + (' in the same niche' if pool is same else ''),
            'peer_er_median_pct': pct(st.median(ers)), 'percentile': round(100 * below / len(ers)),
            'peer_views_median': st.median([r[1]['views_median'] for r in pool if r[1].get('views_median')] or [0]),
            'peer_posts_per_week': st.median([r[1]['posts_per_week'] for r in pool if r[1].get('posts_per_week')] or [0])}


def light(raw):
    """Metrics for an account that is not saved: competitors, compare_accounts."""
    m = engine.metrics(raw)
    engine.enrich(raw['username'].lower(), raw, m)
    terms, tags = text_terms(m['posts'])
    pchecks, _ = profile_section(raw, m, terms, tags)
    n = len(m['posts']) or 1
    return {'username': raw['username'].lower(), 'name': raw.get('name'), 'followers': m['followers'], 'er_median_pct': pct(m['er_median']),
            'reel_views_median': m.get('views_median'), 'posts_per_week': m.get('posts_per_week'), 'last_post': m.get('last_post'),
            'reel_share': round(sum(p['kind'] == 'reel' for p in m['posts']) / n, 2), 'top_hashtags': tags[:5], 'keywords': terms[:8],
            'by_format_er_pct': {k: pct(v['er']) for k, v in (m.get('by_kind') or {}).items()}, 'risk': (m.get('risk') or {}).get('band'),
            'profile_score': round(100 * sum(c['ok'] * c['weight'] for c in pchecks) / sum(c['weight'] for c in pchecks)),
            'bio': raw.get('biography'), 'website': raw.get('website')}


def compare(handles):
    hs = names(handles)[:6]
    with ThreadPoolExecutor(2) as ex:  # Meta: spread calls, avoid spikes
        raws = list(ex.map(lambda h: engine.fetch(h, 6), hs))
    rows = [light(r) if 'error' not in r else {'username': h, 'error': r['error'].get('message')} for h, r in zip(hs, raws)]
    ok = [r for r in rows if 'error' not in r]
    return {'accounts': rows, 'chart': {'id': 'compare', 'title': 'Engagement, reel views and posting per account',
            'rows': [{k: r[k] for k in ('username', 'followers', 'er_median_pct', 'reel_views_median', 'posts_per_week', 'reel_share')} for r in ok]}}


def insights_section(acct):  # acct = insight_source()
    with ThreadPoolExecutor(3) as ex:
        f_tot, f_aud, f_posts = ex.submit(account.profile_insights, 30, **acct), ex.submit(account.audience, **acct), ex.submit(account.posts, 25, **acct)
        tot, aud, ps = f_tot.result(), f_aud.result(), f_posts.result()
    summ = account.summary(ps)
    t = tot['totals']
    rates = lambda k: [p[k] for p in ps if p.get(k) is not None]
    share_rate = [p['shares'] / p['reach'] for p in ps if p.get('shares') is not None and p.get('reach')]
    nonfollow = next((r['value'] for r in tot['views_by_audience'] if 'NON' in r['key'].upper()), None)
    allv = sum(r['value'] for r in tot['views_by_audience']) or None
    data = {'last_30_days': t, 'views_by_format': tot['views_by_format'],
            'non_follower_view_share': round(nonfollow / allv, 3) if nonfollow is not None and allv else None,
            'posts_summary': summ, 'save_rate_median': round(st.median(rates('save_rate')), 4) if rates('save_rate') else None,
            'share_rate_median': round(st.median(share_rate), 4) if share_rate else None,
            'audience': aud, 'best_times_ist': account.best_times(ps),
            'posts': [{k: p.get(k) for k in ('date', 'kind', 'views', 'reach', 'likes', 'comments', 'shares', 'saves', 'watch_s', 'engagement_on_reach', 'url')} for p in ps]}
    charts = [
        {'id': 'reach_daily', 'title': 'Daily reach, last 30 days', 'rows': tot['reach_daily']},
        {'id': 'new_followers_daily', 'title': 'New followers per day, last 30 days', 'rows': tot['new_followers_daily']},
        {'id': 'views_by_format', 'title': 'Views by format, last 30 days', 'rows': tot['views_by_format']},
        {'id': 'views_by_audience', 'title': 'Views from followers vs non-followers', 'rows': tot['views_by_audience']},
        *[{'id': f'audience_{k}', 'title': f'Followers by {k}', 'rows': v} for k, v in aud.items() if v],
        {'id': 'post_reach', 'title': 'Reach, saves and shares per post', 'rows': [{k: p.get(k) for k in ('date', 'kind', 'reach', 'saves', 'shares', 'views')} for p in ps]},
    ]
    # ponytail: reach score = engagement on reach vs a soft 3% anchor (Dash Social 1.9-3.1% engagement per view); swap when a real benchmark exists
    sc = score_ratio(summ.get('median_engagement_on_reach'), 0.03)
    return sc, data, charts


def changes(u, raw, m, ws=1):
    prev = next(iter(_rows('select at, data from audit_runs where workspace_id = ? and username = ? order by at desc limit 1', (ws, u))), None)
    if not prev:
        return None, []
    old = prev['data'].get('profile') or {}
    now = {'name': raw.get('name'), 'username': raw.get('username'), 'biography': raw.get('biography'), 'website': raw.get('website')}
    diff = [{'field': k, 'before': old.get(k), 'after': v} for k, v in now.items() if old.get(k) != v]
    return prev['at'].isoformat(timespec='seconds'), diff


def plan_status(cl, raw):
    if not cl or not cl.get('plan'):
        return None
    fields = [k for k in ('name', 'biography', 'website') if k in cl['plan']]
    return {'planned_at': cl['plan'].get('planned_at'), 'note': cl['plan'].get('note'),
            'fields': {k: {'planned': cl['plan'][k], 'live': raw.get(k), 'applied': (raw.get(k) or '').strip() == cl['plan'][k].strip()} for k in fields}}


def findings(checks, eng, cont, ins):
    out = []
    why = {'name_keyword': SRC['seo'], 'bio_keyword': SRC['seo'], 'name_length': SRC['bio'], 'bio_length': SRC['bio'], 'website': SRC['bio'],
           'posting_frequency': SRC['posts_per_week'], 'reel_share': SRC['reel_share'], 'hashtag_cap': SRC['hashtag_max'],
           'active': SRC['algorithm'], 'consistency': SRC['posts_per_week']}
    for c in checks:
        if not c['ok']:
            out.append({'key': c['check'], 'area': c['area'], 'issue': c['detail'], 'impact': 'high' if c['weight'] > 1 else 'medium', 'basis': why.get(c['check'])})
    if eng.get('vs_benchmark') is not None and eng['vs_benchmark'] < 1:
        out.append({'key': 'er_benchmark', 'area': 'engagement', 'issue': f"ER {eng['er_median_pct']}% is below the {eng['benchmark_er_pct']}% benchmark ({eng['benchmark_basis']})",
                    'impact': 'high', 'basis': SRC['er_brand'] if 'brand' in eng['benchmark_basis'] else SRC['er_creator_by_tier']})
    if eng.get('reel_views_per_follower') is not None and eng['reel_views_per_follower'] < A['reel_view_ratio']:
        out.append({'key': 'reel_views', 'area': 'reach', 'issue': f"Reels get {eng['reel_views_per_follower']} views per follower (benchmark ~{A['reel_view_ratio']})", 'impact': 'high', 'basis': SRC['reel_view_ratio']})
    if cont.get('best_format'):
        out.append({'key': 'best_format', 'area': 'content', 'issue': f"Best format by engagement: {cont['best_format']}. Do more of it.", 'impact': 'opportunity', 'basis': None})
    if ins and ins.get('non_follower_view_share') is not None and ins['non_follower_view_share'] < 0.3:
        out.append({'key': 'non_followers', 'area': 'reach', 'issue': f"Only {pct(ins['non_follower_view_share'])}% of views come from non-followers: content isn't being shared/discovered", 'impact': 'high', 'basis': SRC['algorithm']})
    order = {'high': 0, 'medium': 1, 'opportunity': 2}
    return sorted(out, key=lambda f: order[f['impact']])


def research_tasks(raw, m, terms, comps, brand):
    """What Claude (in claude.ai, with web search) should research itself before writing the report."""
    niche = ', '.join(m.get('niches') or terms[:3]) or 'this niche'
    city = (m.get('cities') or ['India'])[0]
    month = datetime.now(timezone.utc).strftime('%B %Y')
    tasks = [
        f'Instagram search keywords people use for {niche} in {city}/India: pick 3-5 for the name field, bio and first caption line',
        f'What top {niche} accounts in India post on Instagram right now ({month}): formats, hooks, trending audio, content series',
        f'Instagram algorithm or feature changes announced in the last 60 days (Adam Mosseri, @creators, Meta newsroom) as of {month}',
        f'Upcoming festivals, sales and cultural moments in India over the next 6 weeks relevant to {niche}',
        f'Check the brand website {raw.get("website")} and Google results for "{raw.get("name") or raw.get("username")}": offer, USP, reviews' if raw.get('website') else
        f'Google "{raw.get("name") or raw.get("username")}": offer, USP, reviews',
    ]
    if comps:
        tasks.append(f'Look up recent campaigns, offers or press for competitors: {", ".join("@" + c for c in comps)}')
    if not brand:
        tasks.append(f'Typical 2026 India rate-card range for a {m.get("tier")} {niche} creator, to sanity-check cost estimates')
    return tasks


REPORT_OUTLINE = ['Summary: overall score, 3 biggest wins, 3 biggest fixes', 'Score by section (chart)', 'Profile & Instagram SEO: current vs recommended name, bio, link (write 2-3 options each)',
                  'Content: format mix, best format, posting rhythm, hashtag use', 'Engagement & reach vs benchmark (charts: per-post ER, reel views)',
                  'Best posting times (heatmap)', 'Growth (follower trend)', 'Audience & insights (level 2 only)', 'Competitors (chart + what they do better)',
                  'Live research findings (cite links)', 'Changes since last audit / plan applied?', '30-day action plan with weekly content ideas',
                  'Profile setup checklist']


# Meta's public view count adds Facebook views on crossposted reels; public likes and comments don't. So a crossposted reel shows
# far more views per like than the account's others. Limits set 2026-12-23 on 4 reels confirmed by the client's own Insights.
CROSS_MIN, CROSS_X, CROSS_SURE = 200, 3, 1000


def crossposts(posts, splits=()):
    """Pure: reels that look crossposted (or advertised: the public data can't tell them apart) + the client's own numbers."""
    given = {s['shortcode']: s for s in splits or ()}
    ratio = {p['id']: p['views'] / p['likes'] for p in posts if p['kind'] == 'reel' and p.get('views') and p.get('likes')}
    med = st.median(ratio.values()) if ratio else None
    out = []
    for p in posts:
        r, s = ratio.get(p['id']), given.get(p.get('shortcode'))
        odd = r is not None and r >= CROSS_MIN and (r >= CROSS_X * med or r >= CROSS_SURE)
        if s or odd:
            out.append({'shortcode': p.get('shortcode'), 'url': p.get('url'), 'date': p['date'], 'kind': p['kind'], 'public_views': p.get('views'),
                        'views_per_like': round(r) if r is not None else None, 'label': 'Client-supplied split' if s else 'Possible crosspost',
                        'split': {k: s.get(k) for k in ('ig_views', 'fb_views', 'ig_likes', 'fb_likes', 'ig_comments', 'fb_comments')} if s else None})
    return {'posts': out, 'possible': sum(not x['split'] for x in out), 'client_supplied': sum(bool(x['split']) for x in out),
            'usual_views_per_like': round(med) if med else None,
            'note': 'Possible crosspost = far more views per like than usual. Facebook views, ads or bought views can all cause it, so never state it as a fact. '
                    'Ask the client for an Insights screenshot, then save it with post_split_set. Works on reels only: Meta shows no public views for photos and carousels.'}


def with_splits(full, splits):
    """Copy of the raw account data where the client's Instagram-only views replace the public total."""
    ig = {s['shortcode']: s['ig_views'] for s in splits or () if s.get('ig_views') is not None}
    if not ig:
        return full
    data = [{**p, 'view_count': ig[c]} if (c := engine.shortcode(p.get('permalink'))) in ig and p.get('view_count') is not None else p for p in full['media']['data']]
    return {**full, 'media': {**full['media'], 'data': data}}


def audit(handle, competitors='', save=True, splits=(), ws=1):
    u = clean(handle)
    if is_blocked(u):
        return {'error': BLOCKED}
    cl = client(u, ws)
    comps = [c for c in (names(competitors) or (cl or {}).get('competitors') or []) if c != u and not is_blocked(c)][:4]
    with ThreadPoolExecutor(2) as ex:  # Meta: spread calls, avoid spikes
        f_full = ex.submit(engine.fetch_all, u, A['max_posts'], 30, 6)
        raws = [None] + list(ex.map(lambda h: engine.fetch(h, 12), comps))
        full = f_full.result()
    if 'error' in full:
        return {'error': f"@{u}: {full['error'].get('message')} (Business/Creator accounts only, exact handle)"}
    cross = crossposts(engine.metrics({**full, 'media': {'data': full['media']['data'][:engine.POSTS]}})['posts'], splits)
    full = with_splits(full, splits)
    raw = {**full, 'media': {'data': full['media']['data'][:engine.POSTS]}}  # scores use the recent 25: current form, comparable to benchmarks
    m = engine.metrics(raw)
    mf = engine.metrics(full)  # every post: lifetime history, timing, keywords
    c = engine.db()
    hist = engine.history_of(c, u)
    engine.enrich(u, raw, m, hist)
    brand = is_brand(raw)
    terms, tags = text_terms(mf['posts'])
    life = lifetime(mf, full)

    pchecks, prof = profile_section(raw, m, terms, tags)
    cchecks, cont = content_section(m, brand)
    eng_score, eng = engagement_section(m, brand)
    heat, best_slots = timing(mf['posts'])
    risk = m.get('risk') or {}
    growth = {'followers_now': m['followers'], 'growth_7d': engine.growth(hist, 7), 'growth_30d': engine.growth(hist, 30),
              'snapshots': len(hist), 'note': None if len(hist) >= 2 else 'First snapshot today; growth appears after daily refresh (python audit.py refresh).'}
    ins_score, ins, ins_charts = (None, None, [])
    level = 1
    src = insight_source(u, ws, cl)
    if src and engine.busy('buc'):
        ins = {'skipped': engine.BUC_MSG.format('a few'), 'paused_until': engine.paused_until('buc')}
    elif src and has_insights(src['ig_id'], src['token_env'])[0]:
        ins_score, ins, ins_charts = insights_section(src)
        level = 2
    pscore = lambda cs: round(100 * sum(x['ok'] * x['weight'] for x in cs) / sum(x['weight'] for x in cs))
    sections = {'profile': pscore(pchecks), 'content': pscore(cchecks), 'engagement': eng_score,
                'growth': None if growth['growth_30d'] is None else max(0, min(100, round(50 + growth['growth_30d'] * 1000))),
                'authenticity': {'low': 100, 'medium': 60, 'high': 25}.get(risk.get('band')), 'reach': ins_score}
    w = {k: A['weights'][k] for k, v in sections.items() if v is not None}
    overall = round(sum(sections[k] * w[k] for k in w) / sum(w.values())) if w else None
    comp_rows = [light(r) if 'error' not in r else {'username': h, 'error': r['error'].get('message')} for h, r in zip(comps, raws[1:])]
    since, diff = changes(u, raw, m, ws)

    posts_rows = [{'date': p['date'], 'kind': p['kind'], 'er_pct': pct(p['er']), 'likes': p['likes'], 'comments': p['comments'], 'views': p['views']} for p in reversed(m['posts'])]
    me_row = {'username': u, 'followers': m['followers'], 'er_median_pct': pct(m['er_median']), 'reel_views_median': m.get('views_median'),
              'posts_per_week': m.get('posts_per_week'), 'reel_share': cont['reel_share']}
    charts = [
        {'id': 'section_scores', 'title': f'Audit score {overall}/100 by section', 'rows': [{'section': k, 'score': v} for k, v in sections.items() if v is not None]},
        {'id': 'post_engagement', 'title': 'Engagement rate per post (oldest to newest)', 'rows': posts_rows, 'reference': {'benchmark_er_pct': eng['benchmark_er_pct']}},
        {'id': 'format_mix', 'title': 'Posts and median engagement by format', 'rows': [{'format': k, 'posts': v['posts'], 'er_pct': pct(v['er']), 'views_median': v['views']} for k, v in (m.get('by_kind') or {}).items()]},
        {'id': 'monthly_history', 'title': f"Posts and median engagement per month, all {life['posts_analysed']} posts", 'rows': life['monthly']},
        {'id': 'timing_heatmap', 'title': 'Median engagement by weekday and time (IST)', 'rows': heat},
        {'id': 'followers_trend', 'title': 'Followers over time', 'rows': [{'date': h['date'], 'followers': h['followers']} for h in hist]},
    ]
    if comp_rows:
        charts.append({'id': 'competitors', 'title': 'You vs competitors', 'rows': [me_row] + [{k: r.get(k) for k in me_row} for r in comp_rows if 'error' not in r]})
    charts += ins_charts

    out = {'username': u, 'audited_at': engine.now_iso(), 'level': level, 'account_type_guess': 'brand' if brand else 'creator',
           'is_client': bool(cl), 'overall_score': overall, 'section_scores': sections,
           'profile': prof, 'profile_checks': pchecks, 'content': cont, 'content_checks': cchecks, 'engagement': eng,
           'crossposts': cross, 'lifetime': life, 'best_times_ist': best_slots, 'growth': growth,
           'authenticity': {'band': risk.get('band'), 'reasons': risk.get('reasons')},
           'benchmark_peers': peers(m, brand, u, ws), 'competitors': comp_rows, 'insights': ins,
           'changes_since_last_audit': {'since': since, 'changes': diff} if since else None, 'profile_plan': plan_status(cl, raw),
           'findings': findings(pchecks + cchecks, eng, cont, ins), 'charts': charts, 'winning_formula': formula_of(u, mf),
           'research_tasks': research_tasks(raw, m, terms, comps, brand), 'report_outline': REPORT_OUTLINE,
           'profile_setup_checklist': A['profile_setup'], 'benchmark_sources': SRC,
           'data_freshness': {'cached_hours': full.get('cached_hours'), 'stale_hours': full.get('stale_hours'), 'note': full.get('note')},
           'meta_api': engine.api_usage(),
           'how_to_connect': None if level == 2 else (HOW_TO_CONNECT if cl else 'Not a client yet: add_client to track it and unlock level 2.')}
    if save:
        keep = {k: out[k] for k in ('overall_score', 'section_scores', 'level', 'account_type_guess')}
        keep['profile'] = {'name': raw.get('name'), 'username': raw.get('username'), 'biography': raw.get('biography'), 'website': raw.get('website')}
        keep['metrics'] = {k: m.get(k) for k in ('followers', 'er_median', 'views_median', 'posts_per_week', 'total_posts')}
        keep['findings'] = [f['issue'] for f in out['findings']]
        keep['finding_keys'] = {f['key']: f['issue'] for f in out['findings'] if f['impact'] != 'opportunity'}
        full_ = {k: v for k, v in out.items() if k not in NOT_SAVED}
        full_['name'], full_['picture'] = raw.get('name'), raw.get('profile_picture_url')
        full_['posts'] = [{k: p.get(k) for k in ('id', 'date', 'kind', 'url', 'thumb', 'likes', 'comments', 'views')} | {'er_pct': pct(p['er'])} for p in m['posts']]
        out['audit_id'] = _rows('insert into audit_runs (workspace_id, username, at, data, result) values (?, ?, ?, ?, ?) on conflict (workspace_id, username, at) '
                                'do update set data = excluded.data, result = excluded.result returning id as x',
                                (ws, u, out['audited_at'], json.dumps(keep, ensure_ascii=False), json.dumps(full_, ensure_ascii=False)))[0]['x']
        c.execute('update audit_runs set result = null where workspace_id = ? and username = ? and result is not null and id not in '
                  '(select id from audit_runs where workspace_id = ? and username = ? order by at desc limit 12)', (ws, u, ws, u))
        snapshot(c, u, raw, m['er_median'])
        c.commit()
    return out


# For Claude or the moment only: not worth storing with every audit.
NOT_SAVED = ('meta_api', 'how_to_connect', 'research_tasks', 'report_outline', 'profile_setup_checklist', 'benchmark_sources')


def formula_of(u, mf):
    import planner  # late import: planner imports audit
    f = planner.formula(u, mf)
    return {k: f.get(k) for k in ('recipe', 'avoid', 'numbers', 'best_times_ist_top_posts', 'top_examples', 'method', 'error') if f.get(k) is not None}


def history(handle, ws=1):
    u = clean(handle)
    rows = [(r['at'].isoformat(timespec='seconds'), r['data']) for r in _rows('select at, data from audit_runs where workspace_id = ? and username = ? order by at', (ws, u))]
    if not rows:
        return {'error': f'No saved audits for @{u}. Run audit_account first.'}
    trend = [{'date': at[:10], 'overall': d['overall_score'], **{k: v for k, v in d['section_scores'].items()},
              'followers': d['metrics']['followers'], 'er_pct': pct(d['metrics']['er_median'])} for at, d in rows]
    profile_changes = []
    for (a1, d1), (a2, d2) in zip(rows, rows[1:]):
        for k, v in d2['profile'].items():
            if d1['profile'].get(k) != v:
                profile_changes.append({'date': a2[:10], 'field': k, 'before': d1['profile'].get(k), 'after': v})
    first, last = rows[0][1], rows[-1][1]
    return {'username': u, 'audits': len(rows), 'first': rows[0][0], 'last': rows[-1][0],
            'score_change': (last['overall_score'] or 0) - (first['overall_score'] or 0),
            'followers_change': (last['metrics']['followers'] or 0) - (first['metrics']['followers'] or 0),
            'profile_changes': profile_changes, 'latest_findings': last['findings'],
            'fixed_since_first': [f for f in first['findings'] if f not in last['findings']],
            'since_last': moved(rows[-2][1], last) if len(rows) > 1 else None,
            'charts': [{'id': 'score_trend', 'title': 'Audit score over time', 'rows': trend},
                       {'id': 'followers_trend', 'title': 'Followers over time', 'rows': [{'date': h['date'], 'followers': h['followers']} for h in engine.history_of(engine.db(), u)]}]}


def moved(before, after):
    """Pure: which problems went away and which are new, by check. None when the older audit was saved before checks had names."""
    a, b = before.get('finding_keys'), after.get('finding_keys')
    if a is None or b is None:
        return None
    return {'fixed': [t for k, t in a.items() if k not in b], 'new': [t for k, t in b.items() if k not in a]}


def _test():
    assert score_ratio(0.005, 0.005) == 70 and score_ratio(0.0075, 0.005) == 100 and score_ratio(0, 0.005) == 0 and score_ratio(None, 1) is None
    assert in_range(4, 3, 5) == 100 and in_range(1.5, 3, 5) == 50
    assert names('@A, b  c') == ['a', 'b', 'c']
    assert is_brand({'name': 'Greylongg Clothing', 'biography': ''}) and not is_brand({'name': 'Komal', 'biography': 'food lover'})
    posts = [{'caption': 'Polo tshirts for men #polo #menswear shop polo now'}, {'caption': 'New polo drop #polo cotton tshirts'}]
    terms, tags = text_terms(posts)
    assert terms[:2] == ['polo', 'tshirts'] and tags[0] == 'polo', (terms, tags)
    raw = {'username': 'greylongg', 'name': 'Greylongg | Polo T-shirts', 'biography': 'Premium polo tshirts for men. Shop now 👇 hi@grey.in', 'website': 'https://grey.in', 'profile_picture_url': 'x'}
    m = {'niches': ['fashion'], 'cities': [], 'contact_email': 'hi@grey.in'}
    checks, prof = profile_section(raw, m, terms, tags)
    ok = {c['check']: c['ok'] for c in checks}
    assert ok['name_keyword'] and ok['bio_cta'] and ok['bio_contact'] and not ok['location'] and ok['website'], ok
    assert ist('2026-12-08T13:00:00+0000').hour == 18
    rows, best = timing([{'er': 0.02, 'age_h': 100, 'ts': '2026-12-07T13:00:00+0000'}, {'er': 0.01, 'age_h': 100, 'ts': '2026-12-08T03:00:00+0000'}])
    assert best[0] == {'weekday': 'Mon', 'block_ist': '18-21', 'posts': 1, 'er_pct': 2.0}, best
    rl = lambda i, v, l: {'id': str(i), 'kind': 'reel', 'views': v, 'likes': l, 'shortcode': f'code{i}', 'date': '2026-12-01', 'url': ''}
    cp = crossposts([rl(i, 250, 5) for i in range(6)] + [rl(7, 57065, 19), rl(8, 625, 3), rl(9, None, 4), {**rl(10, None, 9), 'kind': 'photo'}],
                    [{'shortcode': 'code7', 'ig_views': 3406, 'fb_views': 53675}, {'shortcode': 'code10', 'ig_likes': 9}])
    assert [(x['shortcode'], x['label'][0]) for x in cp['posts']] == [('code7', 'C'), ('code8', 'P'), ('code10', 'C')], cp
    assert cp['possible'] == 1 and cp['client_supplied'] == 2 and crossposts([])['posts'] == []
    assert not crossposts([rl(i, 3000, 10) for i in range(5)])['posts'] and len(crossposts([rl(i, 30000, 10) for i in range(5)])['posts']) == 5
    fr = {'media': {'data': [{'permalink': 'https://www.instagram.com/reel/code7/', 'view_count': 57065}, {'permalink': 'https://www.instagram.com/p/code10/'}]}}
    ws_ = with_splits(fr, [{'shortcode': 'code7', 'ig_views': 3406}, {'shortcode': 'code10', 'ig_views': 5}])['media']['data']
    assert ws_[0]['view_count'] == 3406 and 'view_count' not in ws_[1] and fr['media']['data'][0]['view_count'] == 57065
    fs = findings([c for c in checks if not c['ok']] + [check('hashtag_cap', False, '7 hashtags', 'content')], {}, {'best_format': 'reel'}, None)
    assert all(f['key'] for f in fs) and fs[-1]['key'] == 'best_format', fs
    k = lambda **x: {'finding_keys': x}
    assert moved(k(bio_length='Bio uses 20/150 chars', website='No link in bio'), k(bio_length='Bio uses 30/150 chars', active='Quiet')) == {'fixed': ['No link in bio'], 'new': ['Quiet']}
    assert moved({}, k(a='b')) is None
    print('audit self-check OK')


if __name__ == '__main__':
    cmd, args = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ('test', [])
    if cmd == 'test': _test()
    elif cmd == 'run':
        r = audit(args[0], ' '.join(args[1:]), save=False)
        print(json.dumps({k: r.get(k) for k in ('overall_score', 'section_scores', 'level', 'account_type_guess', 'findings', 'research_tasks', 'error')}, indent=1, ensure_ascii=False))
    elif cmd == 'refresh':
        for h, ok, msg in refresh():
            print(('OK  ' if ok else 'FAIL'), '@' + h, '-', msg)
