"""Flowingo engine: Instagram Business Discovery -> metrics -> SQLite -> search, lists, campaigns, pipeline.

CLI:
  python engine.py add handle1 handle2 ...      fetch/refresh creators (1 API call each)
  python engine.py add-file handles.txt         handles from any text/CSV file
  python engine.py refresh                      re-fetch every saved creator (daily growth history)
  python engine.py rebuild                      recompute derived features, no API calls
  python engine.py search "food 10k-50k 3%+"    plain-language search
  python engine.py test                         self-check
Token and IG account id come from .env (never printed).
"""
import csv, hashlib, hmac, io, json, os, re, sqlite3, statistics as st, sys, threading, time, urllib.error, urllib.parse, urllib.request
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from pathlib import Path
import features as fx
import images, niche_ai

ROOT = Path(__file__).parent
DB = ROOT / 'flowingo.db'
POSTS = 25  # one API call returns up to 25 posts
FRESH_HOURS = 48  # posts younger than this are still collecting likes; excluded from engagement
IST = timezone(timedelta(hours=5, minutes=30))
STAGES = ['shortlisted', 'contacted', 'replied', 'negotiating', 'confirmed', 'posted', 'paid', 'declined']

NICHES = {  # ponytail: keyword tagging; swap for embeddings when niches get fuzzy
    'food': ['food', 'recipe', 'chef', 'foodie', 'cook', 'eat', 'restaurant', 'khana', 'baking'],
    'fashion': ['fashion', 'style', 'outfit', 'ootd', 'styling', 'wear', 'saree', 'lehenga'],
    'beauty': ['beauty', 'makeup', 'skincare', 'skin', 'mua', 'hair', 'nails', 'glow'],
    'fitness': ['fitness', 'gym', 'workout', 'yoga', 'fit', 'trainer', 'health', 'nutrition'],
    'tech': ['tech', 'gadget', 'smartphone', 'unboxing', 'review', 'android', 'iphone', 'laptop'],
    'comedy': ['comedy', 'funny', 'meme', 'sketch', 'comedian', 'vines', 'standup'],
    'travel': ['travel', 'trip', 'wanderlust', 'explore', 'backpack', 'hotel', 'yatra'],
    'finance': ['finance', 'money', 'invest', 'stock', 'trading', 'mutual fund', 'crypto'],
    'parenting': ['mom', 'mother', 'parent', 'baby', 'kids', 'mommy', 'dad'],
    'business': ['agency', 'marketing', 'business', 'brand', 'startup', 'founder', 'solutions'],
    'gaming': ['gaming', 'gamer', 'bgmi', 'valorant', 'esports', 'stream', 'minecraft'],
    'education': ['education', 'study', 'exam', 'upsc', 'neet', 'learn', 'teacher', 'course'],
    'automobile': ['car', 'bike', 'automobile', 'auto', 'drive', 'motorcycle', 'ev'],
    'pets': ['pet', 'dog', 'cat', 'puppy', 'kitten', 'pawrent'],
    'music': ['music', 'singer', 'song', 'cover', 'musician', 'rapper', 'producer'],
    'dance': ['dance', 'dancer', 'choreography', 'bollywood dance', 'kathak'],
    'sports': ['cricket', 'football', 'sports', 'athlete', 'kabaddi', 'badminton'],
    'lifestyle': ['lifestyle', 'vlog', 'daily', 'routine', 'life'],
    'art': ['art', 'artist', 'painting', 'illustration', 'sketch', 'design'],
    'health': ['health', 'doctor', 'wellness', 'diet', 'mental health', 'ayurveda'],
    'home': ['home', 'decor', 'interior', 'kitchen', 'organising', 'diy'],
    'motivation': ['motivation', 'mindset', 'success', 'inspiration', 'self improvement'],
}
CITIES = fx.TIER1 + fx.TIER2
LANG_WORDS = {'hindi': 'hindi/marathi', 'marathi': 'hindi/marathi', 'tamil': 'tamil', 'telugu': 'telugu', 'bengali': 'bengali',
              'bangla': 'bengali', 'gujarati': 'gujarati', 'punjabi': 'punjabi', 'kannada': 'kannada', 'malayalam': 'malayalam',
              'odia': 'odia', 'urdu': 'urdu', 'hinglish': 'hinglish', 'english': 'english'}
SPONSORED = ('#ad', '#sponsored', '#collab', 'paid partnership', '#partner', 'in collaboration with', '#gifted')
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.]{2,}')
PHONE = re.compile(r'(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}')

SCHEMA = """
create table if not exists creators (username text primary key, raw text, m text, fetched_at text);
create table if not exists failures (username text primary key, error text, at text);
create table if not exists history (username text, date text, followers integer, er_median real, primary key (username, date));
create table if not exists lists (id integer primary key, name text, client text, created text);
create table if not exists list_items (list_id integer, username text, note text, added text, primary key (list_id, username));
create table if not exists campaigns (id integer primary key, name text, client text, brand text, budget real, created text);
create table if not exists campaign_posts (campaign_id integer, username text, shortcode text, url text, cost real, added text, primary key (campaign_id, shortcode));
create table if not exists post_snapshots (shortcode text, at text, likes integer, comments integer, views integer, primary key (shortcode, at));
create table if not exists pipeline (username text primary key, stage text, email text, phone text, rate real, notes text, updated text);
create table if not exists clients (username text primary key, ig_id text, token_env text, competitors text, notes text, plan text, added text);
create table if not exists audits (username text, at text, data text, primary key (username, at));
create table if not exists fetch_cache (username text primary key, at text, full_history integer, raw text);
create table if not exists calendar (username text, date text, idx integer, format text, topic text, hook text, caption text, hashtags text, cta text, notes text, created text, primary key (username, date, idx));
"""


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def env():
    f = ROOT / '.env'
    filed = dict(l.split('=', 1) for l in f.read_text().splitlines() if '=' in l and not l.startswith('#')) if f.exists() else {}
    return {**filed, **os.environ}  # host env vars (Vercel) win over the local file


# Postgres (Supabase) when DATABASE_URL is set, else local SQLite. Columns per table, primary key first-listed in PK.
TABLES = {'creators': ('username raw m fetched_at', 'username'), 'failures': ('username error at', 'username'),
          'history': ('username date followers er_median', 'username date'),
          'list_items': ('list_id username note added', 'list_id username'),
          'campaign_posts': ('campaign_id username shortcode url cost added', 'campaign_id shortcode'),
          'post_snapshots': ('shortcode at likes comments views', 'shortcode at'),
          'pipeline': ('username stage email phone rate notes updated', 'username'),
          'ai_tags': ('username hash data at', 'username'), 'niche_overrides': ('username niches at', 'username'),
          'youtube': ('username data at', 'username'),
          'clients': ('username ig_id token_env competitors notes plan added', 'username'), 'audits': ('username at data', 'username at'), 'fetch_cache': ('username at full_history raw', 'username'),
          'calendar': ('username date idx format topic hook caption hashtags cta notes created', 'username date idx')}


def pg_sql(sql):
    """Translate this app's SQLite dialect to Postgres: ? params, insert or replace, lastrowid."""
    sql = sql.replace('?', '%s')
    m = re.match(r'\s*insert or replace into (\w+)', sql)
    if m:
        cols, pk = (s.split() for s in TABLES[m.group(1)])
        sets = ', '.join(f'{c}=excluded.{c}' for c in cols if c not in pk)
        sql = sql.replace('insert or replace', 'insert', 1) + f" on conflict ({', '.join(pk)}) do update set {sets}"
    elif re.match(r'\s*insert into (lists|campaigns) ', sql):
        sql += ' returning id'
    return sql


class PG:
    """sqlite3-shaped wrapper over psycopg so call sites stay unchanged. Autocommit: commit() is a no-op."""
    def __init__(self, url):
        import psycopg
        self.url, self.psycopg = url, psycopg
        self.c = psycopg.connect(url, autocommit=True, prepare_threshold=None)  # pooler (transaction mode) safe

    def execute(self, sql, params=()):
        sql = pg_sql(sql)
        try:
            cur = self.c.execute(sql, params)
        except self.psycopg.OperationalError:  # pooler dropped an idle connection: reconnect once
            self.c = self.psycopg.connect(self.url, autocommit=True, prepare_threshold=None)
            cur = self.c.execute(sql, params)
        if sql.endswith('returning id'):
            return SimpleNamespace(lastrowid=cur.fetchone()[0])
        return cur

    def commit(self):
        pass


_local = threading.local()  # ponytail: one connection per thread; add a pool if traffic grows


def db():
    url = env().get('DATABASE_URL', '').strip()
    if not url:
        c = sqlite3.connect(DB)
        c.executescript(SCHEMA)
        return c
    if getattr(_local, 'pg', None) is None:
        _local.pg = PG(url)
    return _local.pg


# Rate limits (developers.facebook.com/docs/graph-api/overview/rate-limiting):
# - Business Discovery = app-level Platform limit: 200 calls x daily active users per rolling hour; header X-App-Usage
#   {call_count, total_cputime, total_time} in % (100 = throttled); errors 4/17/32/613.
# - Client insights = Instagram Business Use Case limit: 4800 x impressions per rolling 24 h per app+account; header
#   X-Business-Use-Case-Usage {id: [{type, call_count, total_cputime, total_time, estimated_time_to_regain_access (min)}]}; error 80002.
# Meta: stop calling once throttled (more calls extend the lockout), spread calls, ask only for needed fields, avoid overlap.
USAGE = {}  # last X-App-Usage seen by this process
BUC = {}    # last Instagram X-Business-Use-Case-Usage per account id
APP_CODES, BUC_CODES = {4, 17, 32, 341, 613}, {80001, 80002}  # 341 = application limit reached (META_API.md)
RATE_CODES = APP_CODES | BUC_CODES
APP_PAUSE_MIN = 30  # Meta gives no ETA for app-level throttling; the window is a rolling hour
LIMIT_MSG = 'Meta API hourly limit reached (#4). Wait 30-60 min; accounts fetched recently still work from cache.'
BUC_MSG = 'Meta insights limit reached for this account (#80002). Try insights again in about {} min; the public audit still works.'
PROFILE_FIELDS = 'username,name,biography,website,profile_picture_url,followers_count,follows_count,media_count'
MEDIA_FIELDS = 'id,caption,like_count,comments_count,view_count,timestamp,media_type,media_product_type,media_url,thumbnail_url,permalink'
MEDIA_LIGHT = 'id,caption,like_count,comments_count,view_count,timestamp,media_type,media_product_type,permalink'  # older pages: no image links (Meta bills by processing time)
BUDGET_PCT = 75  # above this share of Meta's limit, serve cache instead of calling
FULL_REPAGE_DAYS = 30  # old posts barely change: re-read the whole history monthly, the newest posts on every fetch


def pct(d):
    return max([v for k, v in (d or {}).items() if k in ('call_count', 'total_cputime', 'total_time') and isinstance(v, (int, float))] or [0])


def _save_state(key, data):
    db().execute('insert or replace into fetch_cache values (?,?,?,?)', (key, now_iso(), 0, json.dumps(data)))


def _state(key, max_age_min):
    r = db().execute('select at, raw from fetch_cache where username=?', (key,)).fetchone()
    if not r or (time.time() - datetime.fromisoformat(r[0]).timestamp()) / 60 > max_age_min:
        return None
    return json.loads(r[1] or 'null')


def _note_usage(headers):
    try:
        app = json.loads(headers.get('X-App-Usage') or 'null')
        buc = json.loads(headers.get('X-Business-Use-Case-Usage') or 'null')
    except (ValueError, AttributeError):
        return
    if app:
        USAGE.update(app)
    for acct, rows in (buc or {}).items():
        for row in rows:
            if row.get('type') == 'instagram':
                BUC[acct] = row
    if (app or buc) and max(pct(USAGE), *[pct(r) for r in BUC.values()] or [0]) >= 50:  # share with other Vercel instances once it matters
        _save_state('__usage__', {'app': USAGE, 'buc': BUC})


def _pause(code):
    scope = 'buc' if code in BUC_CODES else 'app'
    eta = max([r.get('estimated_time_to_regain_access') or 0 for r in BUC.values()] or [0])
    minutes = max(eta, 5) if scope == 'buc' else max(eta, APP_PAUSE_MIN)
    until = datetime.fromtimestamp(time.time() + minutes * 60, timezone.utc).isoformat(timespec='seconds')
    _save_state(f'__limit_{scope}__', {'until': until, 'code': code})
    return LIMIT_MSG if scope == 'app' else BUC_MSG.format(minutes)


def graph(path, token_env=None, **params):
    """token_env: name of the .env/Vercel variable holding a client's token; default is the system-user token.
    'acct:<workspace>:<ig_user_id>' = a connected account's own token (modules/connections, Unified login)."""
    e = env()
    if token_env and token_env.startswith('acct:'):
        from modules.connections import token_for  # lazy: modules imports engine
        _, ws, ig = token_env.split(':', 2)
        tok = token_for(int(ws), ig)
        if not tok:
            return {'error': {'message': 'This Instagram account is not connected (or its access expired). Connect it again.', 'code': 190}}
        token = params['access_token'] = tok
    else:
        token = params['access_token'] = e[token_env or 'IG_USER_TOKEN'].strip()
    if e.get('IG_APP_SECRET', '').strip():  # appsecret_proof: a leaked token is useless without the secret (META_API.md §7)
        params['appsecret_proof'] = hmac.new(e['IG_APP_SECRET'].strip().encode(), token.encode(), hashlib.sha256).hexdigest()
    url = f"https://graph.facebook.com/{e.get('GRAPH_VERSION', 'v25.0').strip()}/{path}?{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(url, timeout=40) as r:
            _note_usage(r.headers)
            return json.load(r)
    except urllib.error.HTTPError as err:
        _note_usage(err.headers)
        e = json.load(err).get('error', {})
        if e.get('code') in RATE_CODES:  # stop everyone calling: more calls would extend the lockout
            e['message'] = _pause(e['code'])
        return {'error': e}


def paused_until(scope='app'):
    lim = _state(f'__limit_{scope}__', 24 * 60)
    return lim['until'] if lim and datetime.fromisoformat(lim['until']).timestamp() > time.time() else None


def busy(scope='app'):
    """scope 'app' = Business Discovery budget, 'buc' = client insights budget. True = serve cache, don't call."""
    shared = _state('__usage__', 15) or {}
    if scope == 'app':
        used = max(pct(USAGE), pct(shared.get('app')))
    else:
        used = max([pct(r) for r in list(BUC.values()) + list((shared.get('buc') or {}).values())] or [0])
    return used >= BUDGET_PCT or bool(paused_until(scope))


def api_usage():
    """Where we stand against Meta's limits, for the api_usage MCP tool."""
    shared = _state('__usage__', 60) or {}
    app = USAGE or shared.get('app') or {}
    n = db().execute("select count(*) from fetch_cache where substr(username, 1, 2) <> '__'").fetchone()[0]
    return {'business_discovery_usage_pct': app or 'not measured yet (Meta sends it after some calls)',
            'business_discovery_paused_until': paused_until('app'), 'insights_usage_by_account': BUC or shared.get('buc') or None,
            'insights_paused_until': paused_until('buc'), 'guard': f'new calls stop above {BUDGET_PCT}%', 'cached_accounts': n,
            'limits': 'Business Discovery: 200 calls x app users per rolling hour (also capped by processing time). Insights: 4800 x impressions per 24 h per account.'}


DEAD_DAYS = 7  # personal account / wrong handle: don't spend calls on it again for a week (it may switch to Business)


def dead(u):
    """Recent 'Invalid user id' (#110) for this handle -> the saved error, so no call is made."""
    r = db().execute('select error, at from failures where username=?', (u,)).fetchone()
    if r and ('invalid user id' in (r[0] or '').lower() or '(#110)' in (r[0] or '')) and \
            time.time() - datetime.fromisoformat(r[1]).timestamp() < DEAD_DAYS * 86400:
        return {'error': {'code': 110, 'message': f'{r[0]} (checked {r[1][:10]}; personal account or wrong handle, retried after {DEAD_DAYS} days)'}}
    return None


def _note_dead(u, r):
    e = r.get('error') or {}
    if e.get('code') == 110 or 'invalid user id' in (e.get('message') or '').lower():
        db().execute('insert or replace into failures values (?,?,?)', (u, e.get('message') or 'Invalid user id', now_iso()))


def cached(u):
    """(raw, age_hours, full_history) from fetch_cache, or (None, None, False)."""
    r = db().execute('select at, full_history, raw from fetch_cache where username=?', (u,)).fetchone()
    if not r:
        return None, None, False
    return json.loads(r[2]), (time.time() - datetime.fromisoformat(r[0]).timestamp()) / 3600, bool(r[1])


def merge_posts(new, old):
    """Newest copy of each post wins; keeps older posts that fell out of the newest page."""
    seen = {m['id']: m for m in old}
    seen.update({m['id']: m for m in new})
    return sorted(seen.values(), key=lambda m: m['timestamp'], reverse=True)


def remember(u, raw, full):
    old, _, old_full = cached(u)
    if old and not full:  # a short fetch refreshes the newest posts of a saved full history
        raw = {**raw, 'media': {'data': merge_posts(raw['media']['data'], old['media']['data'])}}
        full = old_full
    db().execute('insert or replace into fetch_cache values (?,?,?,?)', (u, now_iso(), int(full), json.dumps(raw, ensure_ascii=False)))


def _stale(raw, age):
    return {**raw, 'stale_hours': round(age, 1), 'note': 'Meta limit reached: showing the saved copy from ' + f'{age:.1f} hours ago'}


def fetch(handle, max_age_h=0):
    """Profile + last 25 posts (1 call). max_age_h > 0 serves a saved copy that young (audits, compares) to save calls."""
    handle = handle.strip().lstrip('@').lower()
    old, age, _ = cached(handle)
    if old and age <= max_age_h:
        return {**old, 'media': {'data': old['media']['data'][:POSTS]}, 'cached_hours': round(age, 1)}
    if (d := dead(handle)):
        return d
    if busy():
        return _stale({**old, 'media': {'data': old['media']['data'][:POSTS]}}, age) if old else {'error': {'message': LIMIT_MSG, 'code': 4}}
    r = graph(env()['IG_USER_ID'].strip(), fields=f'business_discovery.username({handle}){{{PROFILE_FIELDS},media.limit({POSTS}){{{MEDIA_FIELDS}}}}}')
    raw = r.get('business_discovery', r)
    _note_dead(handle, raw)
    if 'error' not in raw:
        remember(handle, {**raw, 'media': {'data': raw.get('media', {}).get('data', [])}}, False)
    return raw


def fetch_all(handle, max_posts=1000, budget_s=30, max_age_h=0):
    """Whole account: profile + every post, 100 per call, up to max_posts. With a saved full history, only the newest
    100 are fetched (1 call) and merged; a full re-page happens when the history is over 7 days old.
    A failed page stops paging and keeps what was fetched (raw['partial'] says why)."""
    handle = handle.strip().lstrip('@').lower()
    old, age, full = cached(handle)
    if old and full and age <= max_age_h:
        return {**old, 'cached_hours': round(age, 1)}
    if (d := dead(handle)):
        return d
    if busy():
        return _stale(old, age) if old else {'error': {'message': LIMIT_MSG, 'code': 4}}
    ig, t0 = env()['IG_USER_ID'].strip(), time.time()
    q = lambda page, fields=MEDIA_FIELDS: graph(ig, fields=f'business_discovery.username({handle}){{{PROFILE_FIELDS},{page}{{{fields}}}}}')
    if old and full and age <= 24 * FULL_REPAGE_DAYS:
        r = q(f'media.limit({25 if age <= 72 else 100})')  # only the newest posts change
        if 'error' in r:
            return _stale(old, age) if r['error'].get('code') in RATE_CODES else r
        raw = r['business_discovery']
        raw['media'] = {'data': merge_posts(raw.get('media', {}).get('data', []), old['media']['data'])[:max_posts]}
        remember(handle, raw, True)
        return raw
    data, after, raw = [], None, {}
    while len(data) < max_posts:
        if data and time.time() - t0 > budget_s:  # stay inside Vercel's 60 s
            raw['partial'] = f'stopped after {budget_s}s; analysed the newest {len(data)} posts'
            break
        r = q(f'media.after({after}).limit(100)', MEDIA_LIGHT) if after else q('media.limit(100)')
        if 'error' in r:
            if not data:
                _note_dead(handle, r)
                return _stale(old, age) if old and r['error'].get('code') in RATE_CODES else r
            raw['partial'] = r['error'].get('message')
            break
        raw = r['business_discovery']
        md = raw.pop('media', {})
        data += md.get('data', [])
        after = md.get('paging', {}).get('cursors', {}).get('after')
        if not after or not md.get('data'):
            break
    raw['media'] = {'data': data[:max_posts]}
    remember(handle, raw, not raw.get('partial') and max_posts >= 1000)
    return raw


def shortcode(url):
    m = re.search(r'instagram\.com/(?:[\w.]+/)?(?:p|reel|reels|tv)/([\w-]+)', url or '')
    return m and m[1]


def tags(text, bio=''):
    """Whole-word keyword scores; bio words count triple. Keep niches scoring >= 40% of the top one (max 3)."""
    t, b = text.lower(), bio.lower()
    hits = lambda s, w: len(re.findall(rf'(?<![a-z]){re.escape(w)}(?:s|es)?(?![a-z])', s))
    score = {n: sum(hits(t, w) + 2 * hits(b, w) for w in words) for n, words in NICHES.items()}
    top = max(score.values() or [0])
    niches = [n for n, s in sorted(score.items(), key=lambda x: -x[1]) if s >= 3 and s >= 0.4 * top][:3]
    return niches, [c for c in CITIES if hits(b, c)]  # location from bio only; captions mention places they visit


def _to_ist_date(d):
    if isinstance(d, datetime):
        return d.astimezone(IST).date() if d.tzinfo else d.date()
    if isinstance(d, date):
        return d
    s = str(d).strip()
    if len(s) == 10:
        return date.fromisoformat(s)
    dt = datetime.fromisoformat(s.replace('Z', '+00:00'))
    return dt.astimezone(IST).date() if dt.tzinfo else dt.date()


def posting_rate(dates, today=None):
    """Pure: (posts_per_week, last_post_days_ago) from post dates/timestamps in IST.
    posts_per_week = posts in the last 28 days before today (IST) / 4, rounded to 1 decimal (0.0 if none).
    """
    ref = _to_ist_date(today) if today is not None else datetime.now(IST).date()
    parsed = [_to_ist_date(d) for d in (dates or []) if d is not None]
    if not parsed:
        return 0.0, None
    cutoff = ref - timedelta(days=28)
    recent = sum(1 for d in parsed if cutoff < d <= ref)
    days_ago = max(0, (ref - max(parsed)).days)
    return round(recent / 4, 1), days_ago


def _fresh_posting(m):
    if isinstance(m, dict) and 'posts' in m:
        ppw, days_ago = posting_rate([p.get('ts') or p.get('date') for p in m['posts']])
        return {**m, 'posts_per_week': ppw, 'last_post_days_ago': days_ago}
    return m


def metrics(raw, now=None):
    now = now or datetime.now(timezone.utc)
    F = raw.get('followers_count') or 0
    posts = []
    for m in raw.get('media', {}).get('data', []):
        ts = datetime.strptime(m['timestamp'], '%Y-%m-%dT%H:%M:%S%z')
        kind = 'reel' if m.get('media_product_type') == 'REELS' else {'CAROUSEL_ALBUM': 'carousel', 'IMAGE': 'photo', 'VIDEO': 'video'}.get(m.get('media_type'), 'post')
        likes, comments = m.get('like_count'), m.get('comments_count') or 0
        cap = m.get('caption') or ''
        posts.append({
            'id': m['id'], 'kind': kind, 'date': ts.date().isoformat(), 'age_h': round((now - ts).total_seconds() / 3600),
            'likes': likes, 'comments': comments, 'views': m.get('view_count'),
            'er': round(((likes or 0) + comments) / F, 5) if F else None,
            'sponsored': any(s in cap.lower() for s in SPONSORED),
            'mentions': fx.handles(cap),  # from the full caption; API strips '@'
            'thumb': m.get('thumbnail_url') or m.get('media_url'), 'url': m.get('permalink'),
            'shortcode': shortcode(m.get('permalink')), 'caption': cap[:2200], 'hour': ts.hour, 'weekday': ts.weekday(), 'ts': m['timestamp'],
        })
    settled = [p for p in posts if p['age_h'] >= FRESH_HOURS and p['er'] is not None]
    med = lambda xs: round(st.median(xs), 5) if xs else None
    by_kind = {}
    for k in sorted({p['kind'] for p in settled}):
        g = [p for p in settled if p['kind'] == k]
        by_kind[k] = {'posts': len(g), 'er': med([p['er'] for p in g]), 'views': med([p['views'] for p in g if p['views']])}
    ref_day = _to_ist_date(now) if now is not None else datetime.now(IST).date()
    ppw, last_days_ago = posting_rate([p['ts'] for p in posts], today=ref_day)
    niches, cities = tags(' '.join(p['caption'] for p in posts), raw.get('biography') or '')
    best = max(settled, key=lambda p: p['er'], default=None)
    return {
        'followers': F, 'following': raw.get('follows_count'), 'total_posts': raw.get('media_count'),
        'er_median': med([p['er'] for p in settled]), 'er_avg': round(st.mean([p['er'] for p in settled]), 5) if settled else None,
        'likes_median': med([p['likes'] for p in settled if p['likes'] is not None]),
        'views_median': med([p['views'] for p in settled if p['views']]),
        'posts_per_week': ppw, 'last_post_days_ago': last_days_ago,
        'sponsored_share': round(sum(p['sponsored'] for p in posts) / len(posts), 2) if posts else 0,
        'last_post': posts[0]['date'] if posts else None, 'by_kind': by_kind, 'best_post': best and best['id'],
        'likes_hidden': bool(posts) and all(p['likes'] is None for p in posts),
        'niches': niches, 'cities': cities, 'posts': posts,
    }


def enrich(username, raw, m, history=(), c=None):
    """Derived features that need no API call. Safe to rerun any time (rebuild)."""
    text = (raw.get('biography') or '') + ' ' + ' '.join(p['caption'] for p in m['posts'])
    bio = raw.get('biography') or ''
    m.update({
        'tier': fx.tier(m['followers']), 'risk': fx.risk(m, history), 'collabs': fx.collabs(m, username),
        'languages': fx.language(text), 'city': fx.city_tier(bio),
        'contact_email': (EMAIL.findall(bio) or [None])[0], 'contact_phone': (PHONE.findall(bio) or [None])[0],
        'growth_30d': growth(history, 30),
    })
    if c is not None:
        niche_ai.apply(c, username, m)  # manual override > Gemini > keywords
    m['cost'] = fx.cost(m)  # last: uses niches, city and languages
    return m


def growth(history, days):
    hs = sorted(history, key=lambda h: h['date'])
    if len(hs) < 2:
        return None
    last = hs[-1]
    cutoff = datetime.fromisoformat(last['date']).toordinal() - days
    base = next((h for h in hs if datetime.fromisoformat(h['date']).toordinal() >= cutoff), hs[0])
    return round((last['followers'] - base['followers']) / base['followers'], 4) if base['followers'] and base is not last else None


def history_of(c, username):
    return [{'date': d, 'followers': f, 'er_median': e} for d, f, e in
            c.execute('select date, followers, er_median from history where username=? order by date', (username,))]


def save(c, raw):
    m = metrics(raw)
    u = raw['username'].lower()
    raw.pop('media', None)  # posts live in metrics
    c.execute('insert or replace into history values (?,?,?,?)', (u, datetime.now(timezone.utc).date().isoformat(), m['followers'], m['er_median']))
    enrich(u, raw, m, history_of(c, u), c)
    c.execute('insert or replace into creators values (?,?,?,?)', (u, json.dumps(raw), json.dumps(m), now_iso()))
    images.prefetch([raw.get('profile_picture_url')] + [p['thumb'] for p in m['posts']])  # keep images after links expire
    tracked = {r[0] for r in c.execute('select shortcode from campaign_posts where username=?', (u,))}
    for p in m['posts']:  # snapshot campaign posts every time their creator is fetched
        if p['shortcode'] in tracked:
            c.execute('insert or replace into post_snapshots values (?,?,?,?,?)', (p['shortcode'], now_iso(), p['likes'], p['comments'], p['views']))
    return m


def add(handles, delay=1.0):
    """Fetch and store. Returns list of (handle, ok, message)."""
    out, c = [], db()
    for h in dict.fromkeys(h.strip().lstrip('@').lower() for h in handles if h.strip()):
        raw = fetch(h)
        if 'error' in raw:
            msg = raw['error'].get('message', 'error')
            c.execute('insert or replace into failures values (?,?,?)', (h, msg, now_iso()))
            out.append((h, False, msg))
        else:
            m = save(c, raw)
            c.execute('delete from failures where username=?', (h,))
            out.append((h, True, f"{m['followers']} followers, median ER {m['er_median']}"))
        c.commit()
        time.sleep(delay)  # stay well under the ~200 calls/hour limit
    ok = [h for h, good, _ in out if good]
    if ok:
        try:
            niche_ai.tag(set(ok))  # Gemini niches for new/changed creators; keywords stay if it fails
        except Exception as e:
            print('niche_ai skipped:', e, file=sys.stderr)
    return out


def refresh_all(delay=1.0):
    return add([r[0] for r in db().execute('select username from creators')], delay)


def rebuild():
    c = db()
    for u, raw, m in c.execute('select username, raw, m from creators').fetchall():
        raw, m = json.loads(raw), json.loads(m)
        m['niches'], m['cities'] = tags(' '.join(p['caption'] for p in m['posts']), raw.get('biography') or '')
        for p in m['posts']:
            p['mentions'] = fx.handles(p['caption'])  # full captions are stored, so detection can improve offline
            p.setdefault('shortcode', shortcode(p.get('url')))
        c.execute('update creators set m=? where username=?', (json.dumps(enrich(u, raw, m, history_of(c, u), c)), u))
    c.commit()


# ---------- search ----------
def parse_query(q):
    """Plain language -> filters. '10k-50k', '50k+', 'under 20k', '3%+', niches, cities, Hinglish 'se zyada',
    '@brand' (worked with), languages, 'tier 2', 'low risk'."""
    q = q.lower()
    num = lambda s, u: float(s) * {'k': 1e3, 'm': 1e6, 'l': 1e5, 'lakh': 1e5, '': 1}[u or '']
    f = {}
    if m := re.search(r'(\d+(?:\.\d+)?)\s*(k|m|l|lakh)?\s*(?:-|to|se)\s*(\d+(?:\.\d+)?)\s*(k|m|l|lakh)\b', q):
        f['min_followers'], f['max_followers'] = num(m[1], m[2] or m[4]), num(m[3], m[4])
    elif m := re.search(r'(\d+(?:\.\d+)?)\s*(k|m|l|lakh)\s*(?:\+|plus|se zyada|se jyada|or more|above)', q):
        f['min_followers'] = num(m[1], m[2])
    elif m := re.search(r'(?:under|below|less than|se kam)\s*(\d+(?:\.\d+)?)\s*(k|m|l|lakh)', q) or re.search(r'(\d+(?:\.\d+)?)\s*(k|m|l|lakh)\s*se kam', q):
        f['max_followers'] = num(m[1], m[2])
    if m := re.search(r'(\d+(?:\.\d+)?)\s*%', q):
        f['min_er'] = float(m[1]) / 100
    f['niches'] = [n for n, w in NICHES.items() if n in q or any(re.search(rf'\b{re.escape(x)}', q) for x in w[:4])]
    f['cities'] = [c for c in CITIES if re.search(rf'\b{re.escape(c)}\b', q)]
    f['brands'] = [b.lower() for b in fx.MENTION.findall(q)]
    f['languages'] = sorted({v for k, v in LANG_WORDS.items() if re.search(rf'\b{k}\b', q)})
    if re.search(r'tier[\s-]?(2|3|two|three)|small cit|chhote shehar', q): f['city_tier'] = 'tier-2/3'
    if re.search(r'low[\s-]?risk|genuine|real followers|no fake', q): f['max_risk'] = 'low'
    if 'micro' in q: f.setdefault('min_followers', 1e4); f.setdefault('max_followers', 1e5)
    if 'nano' in q: f.setdefault('min_followers', 1e3); f.setdefault('max_followers', 1e4)
    if 'mega' in q or 'celebrity' in q: f.setdefault('min_followers', 1e6)
    return f


RISK_ORDER = {'low': 0, 'medium': 1, 'high': 2, 'unknown': 3}


def row_of(u, raw, m, at):
    m = _fresh_posting(m)
    return {'username': u, 'name': raw.get('name'), 'picture': raw.get('profile_picture_url'), 'biography': raw.get('biography'),
            'website': raw.get('website'), 'fetched_at': at, **{k: v for k, v in m.items() if k != 'posts'}}


def search(q='', sort='er_median', list_id=None, source=None, **extra):
    """source: (username, raw, m, fetched_at) rows to search instead of every saved creator (a workspace's own set)."""
    f = {**parse_query(q), **{k: v for k, v in extra.items() if v not in (None, '', [])}}
    members = {r[0] for r in db().execute('select username from list_items where list_id=?', (list_id,))} if list_id else None
    rows = []
    if source is None:
        source = ((u, json.loads(raw), json.loads(m), at) for u, raw, m, at in db().execute('select username, raw, m, fetched_at from creators'))
    for u, raw, m, at in source:
        if members is not None and u not in members: continue
        if f.get('min_followers') and m['followers'] < f['min_followers']: continue
        if f.get('max_followers') and m['followers'] > f['max_followers']: continue
        if f.get('min_er') and (m['er_median'] or 0) < f['min_er']: continue
        if f.get('niches') and not set(f['niches']) & set(m['niches']): continue
        if f.get('cities') and not set(f['cities']) & set(m['cities']): continue
        if f.get('languages'):
            langs = set(m.get('languages', [])) | {w.strip() for w in re.split(r'[+,/]', (m.get('content_language') or '').lower()) if w.strip()}
            langs |= {'hindi/marathi'} if 'hindi' in langs or 'marathi' in langs else set()
            if not set(f['languages']) & langs: continue
        if f.get('city_tier') and (m.get('city') or {}).get('tier') != f['city_tier']: continue
        if f.get('max_risk') and RISK_ORDER[(m.get('risk') or {}).get('band', 'unknown')] > RISK_ORDER[f['max_risk']]: continue
        if f.get('brands') and not set(f['brands']) & {x['handle'] for x in m.get('collabs', [])}: continue
        rows.append(row_of(u, raw, m, at))
    rows.sort(key=lambda r: r.get(sort) or 0, reverse=True)
    return {'filters': f, 'results': rows}


def creator(username):
    c = db()
    u = username.lower()
    r = c.execute('select raw, m, fetched_at from creators where username=?', (u,)).fetchone()
    if not r:
        return None
    p = c.execute('select stage, email, phone, rate, notes, updated from pipeline where username=?', (u,)).fetchone()
    return {**json.loads(r[0]), 'metrics': _fresh_posting(json.loads(r[1])), 'fetched_at': r[2], 'history': history_of(c, u),
            'lists': [i for (i,) in c.execute('select list_id from list_items where username=?', (u,))],
            'pipeline': dict(zip(['stage', 'email', 'phone', 'rate', 'notes', 'updated'], p)) if p else None}


def suggestions():
    rows = [(u, json.loads(m)) for u, m in db().execute('select username, m from creators')]
    failed = {r[0] for r in db().execute('select username from failures')}
    return [s for s in fx.snowball(rows) if s['handle'] not in failed]


def brand_report(brand):
    """Which saved creators tagged this brand, sponsored first."""
    b = brand.lower().lstrip('@')
    out = []
    for u, raw, m in db().execute('select username, raw, m from creators'):
        m = json.loads(m)
        for x in m.get('collabs', []):
            if x['handle'] == b:
                out.append({'username': u, 'name': json.loads(raw).get('name'), 'followers': m['followers'], 'er_median': m['er_median'], **x})
    return sorted(out, key=lambda x: (-x['sponsored'], -x['posts']))


# ---------- lists ----------
def lists():
    return [dict(zip(['id', 'name', 'client', 'created', 'count'], r)) for r in db().execute(
        'select l.id, l.name, l.client, l.created, count(i.username) from lists l left join list_items i on i.list_id=l.id group by l.id order by l.id desc')]


def create_list(name, client=''):
    c = db()
    cur = c.execute('insert into lists (name, client, created) values (?,?,?)', (name.strip() or 'Untitled list', client.strip(), now_iso()))
    c.commit()
    return cur.lastrowid


def list_set(list_id, username, on=True, note=''):
    c = db()
    if on: c.execute('insert or replace into list_items values (?,?,?,?)', (list_id, username.lower(), note, now_iso()))
    else: c.execute('delete from list_items where list_id=? and username=?', (list_id, username.lower()))
    c.commit()


def delete_list(list_id):
    c = db()
    c.execute('delete from list_items where list_id=?', (list_id,))
    c.execute('delete from lists where id=?', (list_id,))
    c.commit()


# ---------- CSV / Google Sheets ----------
CSV_COLS = ['username', 'name', 'followers', 'er_median', 'views_median', 'posts_per_week', 'tier', 'niches', 'languages',
            'cities', 'risk', 'cost_low_inr', 'cost_high_inr', 'contact_email', 'last_post', 'profile']


def csv_safe(v):
    """Names come from Instagram: a cell starting with = + - @ would run as a formula in Excel or Sheets."""
    return "'" + v if isinstance(v, str) and v[:1] in ('=', '+', '-', '@', '\t', '\r') else v


def to_csv(rows):
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(CSV_COLS)
    for r in rows:
        w.writerow([csv_safe(x) for x in [r['username'], r.get('name') or '', r['followers'], r['er_median'], r.get('views_median') or '', r.get('posts_per_week') or '',
                    r.get('tier'), ', '.join(r.get('niches', [])), ', '.join(r.get('languages', [])), ', '.join(r.get('cities', [])),
                    (r.get('risk') or {}).get('band'), (r.get('cost') or {}).get('low'), (r.get('cost') or {}).get('high'),
                    r.get('contact_email') or '', r.get('last_post') or '', f"https://instagram.com/{r['username']}"]])
    return out.getvalue()


def handles_from_text(text):
    """Accepts @handles, instagram.com URLs, plain names, or a CSV with a username/handle column."""
    links = lambda t: re.findall(r'instagram\.com/([\w.]+)', t) + re.findall(r'(?<![\w.+-])@([\w.]{2,30})', t)  # not the end of an email
    rows = list(csv.reader(io.StringIO(text)))
    head = [h.strip().lower().lstrip('\ufeff') for h in rows[0]] if rows else []
    i = next((head.index(h) for h in ('username', 'handle', 'instagram', 'instagram handle', 'instagram username', 'profile') if h in head), None)
    if i is not None and len(rows) > 1:  # a sheet with a handle column: ignore every other column
        found = [(links(r[i]) or [r[i]])[0] for r in rows[1:] if len(r) > i and re.fullmatch(r'\S{2,200}', r[i].strip())]
    else:
        found = links(text) or re.findall(r'[\w.]{2,30}', text)
    skip = {'p', 'reel', 'reels', 'stories', 'explore', 'username', 'handle', 'instagram', 'www', 'https', 'http', 'com'}
    return [h.strip().strip('.').lower() for h in dict.fromkeys(found) if h.strip().strip('.').lower() not in skip]


def sheet_csv(url):
    """Public Google Sheet link -> CSV text. Only docs.google.com is fetched."""
    m = re.match(r'https://docs\.google\.com/spreadsheets/d/([\w-]+)', url or '')
    if not m:
        raise ValueError('Paste a docs.google.com/spreadsheets link shared as "Anyone with the link"')
    gid = (re.search(r'[#&?]gid=(\d+)', url) or [None, '0'])[1]
    with urllib.request.urlopen(f'https://docs.google.com/spreadsheets/d/{m[1]}/export?format=csv&gid={gid}', timeout=30) as r:
        if 'csv' not in r.headers.get('Content-Type', ''):  # a private sheet answers with a sign-in page
            raise ValueError('This sheet is private. Share it as "Anyone with the link", then try again')
        return r.read(2_000_000).decode('utf-8', 'replace')


# ---------- campaigns ----------
def create_campaign(name, client='', brand='', budget=None):
    c = db()
    cur = c.execute('insert into campaigns (name, client, brand, budget, created) values (?,?,?,?,?)', (name.strip() or 'Untitled campaign', client, brand.lstrip('@').lower(), budget, now_iso()))
    c.commit()
    return cur.lastrowid


def campaigns():
    return [dict(zip(['id', 'name', 'client', 'brand', 'budget', 'created', 'posts'], r)) for r in db().execute(
        'select c.id, c.name, c.client, c.brand, c.budget, c.created, count(p.shortcode) from campaigns c left join campaign_posts p on p.campaign_id=c.id group by c.id order by c.id desc')]


def add_campaign_post(campaign_id, url, username, cost=None):
    sc = shortcode(url)
    if not sc:
        return False, 'Not an Instagram post or reel link'
    c = db()
    c.execute('insert or replace into campaign_posts values (?,?,?,?,?,?)', (campaign_id, username.lower().lstrip('@'), sc, url, cost, now_iso()))
    c.commit()
    res = add([username], delay=0)  # fetch now so the first snapshot exists
    m = json.loads((db().execute('select m from creators where username=?', (username.lower().lstrip('@'),)).fetchone() or ['{}'])[0])
    if not any(p.get('shortcode') == sc for p in m.get('posts', [])):
        return True, 'Saved. This post is older than the creator\'s last 25, so live numbers are not available for it'
    return res[0][1], res[0][2] if not res[0][1] else 'Saved and tracked'


def refresh_campaign(campaign_id):
    return add([r[0] for r in db().execute('select distinct username from campaign_posts where campaign_id=?', (campaign_id,))], delay=0.5)


def campaign_report(campaign_id):
    c = db()
    row = c.execute('select id, name, client, brand, budget, created from campaigns where id=?', (campaign_id,)).fetchone()
    if not row:
        return None
    camp = dict(zip(['id', 'name', 'client', 'brand', 'budget', 'created'], row))
    posts, tot = [], {'likes': 0, 'comments': 0, 'views': 0, 'cost': 0, 'emv': 0}
    for u, sc, url, cost, added in c.execute('select username, shortcode, url, cost, added from campaign_posts where campaign_id=?', (campaign_id,)):
        snaps = [dict(zip(['at', 'likes', 'comments', 'views'], s)) for s in c.execute('select at, likes, comments, views from post_snapshots where shortcode=? order by at', (sc,))]
        last = snaps[-1] if snaps else {'likes': None, 'comments': None, 'views': None}
        m = json.loads((c.execute('select m from creators where username=?', (u,)).fetchone() or ['{}'])[0])
        info = next((p for p in m.get('posts', []) if p.get('shortcode') == sc), {})
        eng = (last['likes'] or 0) + (last['comments'] or 0)
        emv = fx.emv(last['views'] or 0, eng)
        posts.append({'username': u, 'shortcode': sc, 'url': url, 'cost': cost, 'added': added, 'snapshots': snaps, **last,
                      'thumb': info.get('thumb'), 'kind': info.get('kind'), 'date': info.get('date'), 'followers': m.get('followers'),
                      'er': round(eng / m['followers'], 5) if m.get('followers') else None, 'emv': emv})
        for k in ('likes', 'comments', 'views'): tot[k] += last[k] or 0
        tot['cost'] += cost or 0
        tot['emv'] += emv
    tot['engagements'] = tot['likes'] + tot['comments']
    tot['cpe'] = round(tot['cost'] / tot['engagements'], 2) if tot['cost'] and tot['engagements'] else None
    tot['cpm'] = round(tot['cost'] / tot['views'] * 1000, 2) if tot['cost'] and tot['views'] else None
    return {**camp, 'posts': posts, 'totals': tot}


def utm(url, campaign, creator, source='instagram', medium='influencer'):
    p = urllib.parse.urlsplit(url if '://' in url else 'https://' + url)
    q = dict(urllib.parse.parse_qsl(p.query))
    q.update({'utm_source': source, 'utm_medium': medium, 'utm_campaign': re.sub(r'\W+', '-', campaign.lower()).strip('-'), 'utm_content': creator.lower().lstrip('@')})
    return urllib.parse.urlunsplit(p._replace(query=urllib.parse.urlencode(q)))


# ---------- pipeline ----------
def set_pipeline(username, **fields):
    c = db()
    u = username.lower().lstrip('@')
    cur = c.execute('select stage, email, phone, rate, notes from pipeline where username=?', (u,)).fetchone()
    vals = dict(zip(['stage', 'email', 'phone', 'rate', 'notes'], cur or ['shortlisted', None, None, None, '']))
    if not cur:  # prefill public contact from bio
        m = json.loads((c.execute('select m from creators where username=?', (u,)).fetchone() or ['{}'])[0])
        vals['email'], vals['phone'] = m.get('contact_email'), m.get('contact_phone')
    vals.update({k: v for k, v in fields.items() if k in vals and v is not None})
    if vals['stage'] not in STAGES:
        vals['stage'] = 'shortlisted'
    c.execute('insert or replace into pipeline values (?,?,?,?,?,?,?)', (u, vals['stage'], vals['email'], vals['phone'], vals['rate'], vals['notes'], now_iso()))
    c.commit()
    return vals


def pipeline():
    out = []
    c = db()
    for u, stage, email, phone, rate, notes, updated in c.execute('select * from pipeline order by updated desc'):
        r = c.execute('select raw, m from creators where username=?', (u,)).fetchone()
        raw, m = (json.loads(r[0]), json.loads(r[1])) if r else ({}, {})
        out.append({'username': u, 'stage': stage, 'email': email, 'phone': phone, 'rate': rate, 'notes': notes, 'updated': updated,
                    'name': raw.get('name'), 'picture': raw.get('profile_picture_url'), 'followers': m.get('followers'),
                    'er_median': m.get('er_median'), 'cost': m.get('cost')})
    return out


def remove_pipeline(username):
    c = db()
    c.execute('delete from pipeline where username=?', (username.lower(),))
    c.commit()


def _test():
    q = parse_query('Delhi ki mahila food bloggers jinke 50k se zyada followers hain')
    assert q['min_followers'] == 5e4 and 'food' in q['niches'] and 'delhi' in q['cities'], q
    q = parse_query('skincare creators 10k-50k with 3%+ engagement in Mumbai')
    assert (q['min_followers'], q['max_followers'], q['min_er']) == (1e4, 5e4, 0.03) and 'beauty' in q['niches'] and q['cities'] == ['mumbai'], q
    q = parse_query('tamil food creators tier 2 low risk who worked with @swiggyindia')
    assert q['languages'] == ['tamil'] and q['city_tier'] == 'tier-2/3' and q['max_risk'] == 'low' and q['brands'] == ['swiggyindia'], q
    assert parse_query('micro fitness')['max_followers'] == 1e5 and parse_query('tech under 20k')['max_followers'] == 2e4
    assert tags('my outfit today, great vibes')[0] == []
    assert shortcode('https://www.instagram.com/reel/C9xYz_12/?igsh=abc') == 'C9xYz_12' and shortcode('https://instagram.com/user/p/AbC-1/') == 'AbC-1'
    assert set(handles_from_text('@one, https://instagram.com/two/')) == {'one', 'two'}
    assert handles_from_text('name,handle\nA,abc.def\nB,xyz') == ['abc.def', 'xyz']
    assert handles_from_text('Name,Email,Instagram\nA,a@gmail.com,@abc.def\nB,b@x.in,https://instagram.com/xyz/?a=1\nC,c@x.in,') == ['abc.def', 'xyz']
    assert handles_from_text('mail me a.b@gmail.com or @real_one') == ['real_one']
    assert csv_safe('=HYPERLINK(1)') == "'=HYPERLINK(1)" and csv_safe(-5) == -5 and csv_safe('Asha') == 'Asha'
    assert 'utm_content=komal' in utm('shop.in/x?a=1', 'Diwali Drop', '@Komal') and 'a=1' in utm('shop.in/x?a=1', 'Diwali Drop', 'k')
    assert growth([{'date': '2026-11-01', 'followers': 100}, {'date': '2026-11-20', 'followers': 110}], 30) == 0.1
    assert pg_sql('insert or replace into campaign_posts values (?,?,?,?,?,?)') == ('insert into campaign_posts values (%s,%s,%s,%s,%s,%s) on conflict '
        '(campaign_id, shortcode) do update set username=excluded.username, url=excluded.url, cost=excluded.cost, added=excluded.added')
    assert pg_sql('insert into lists (name) values (?)').endswith('returning id') and pg_sql('select 1 where a=?') == 'select 1 where a=%s'
    now = datetime(2026, 12, 9, tzinfo=timezone.utc)
    raw = {'followers_count': 1000, 'biography': 'Mumbai food blogger collabs: hi@x.in', 'media': {'data': [
        {'id': '3', 'timestamp': '2026-12-08T10:00:00+0000', 'like_count': 500, 'comments_count': 0, 'media_type': 'VIDEO', 'media_product_type': 'REELS'},
        {'id': '2', 'timestamp': '2026-12-01T10:00:00+0000', 'like_count': 40, 'comments_count': 10, 'media_type': 'VIDEO', 'media_product_type': 'REELS', 'view_count': 900, 'caption': 'with @brandx'},
        {'id': '1', 'timestamp': '2026-11-24T10:00:00+0000', 'like_count': 10, 'comments_count': 0, 'media_type': 'IMAGE', 'caption': 'recipe #ad @BrandX', 'permalink': 'https://www.instagram.com/p/AAA/'}]}}
    m = metrics(raw, now)
    assert m['er_median'] == 0.03 and m['best_post'] == '2' and m['by_kind']['reel']['er'] == 0.05 and m['posts_per_week'] == 0.8 and m['last_post_days_ago'] == 1
    assert posting_rate(['2026-09-29', '2026-09-30'], today='2026-12-21') == (0.0, 82)
    assert posting_rate([], today='2026-12-21') == (0.0, None)
    assert posting_rate(['2026-12-21', '2026-12-10', '2026-11-24', '2026-11-23'], today='2026-12-21') == (0.8, 0)
    assert posting_rate(['2026-12-20T20:00:00+0000'], today='2026-12-21') == (0.2, 0)  # 20:00 UTC = 01:30 IST next day (Dec 21)
    assert m['posts'][2]['mentions'] == ['brandx'] and m['posts'][2]['shortcode'] == 'AAA'
    e = enrich('me', raw, m)
    assert e['collabs'][0]['handle'] == 'brandx' and e['collabs'][0]['posts'] == 2 and e['contact_email'] == 'hi@x.in' and e['tier'] == 'nano'
    assert hmac.new(b'secret', b'token', hashlib.sha256).hexdigest().startswith('e94111')  # appsecret_proof = HMAC-SHA256(token, key=secret)
    print('engine self-check OK')


if __name__ == '__main__':
    cmd, args = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ('test', [])
    if cmd == 'test': _test()
    elif cmd in ('add', 'add-file'):
        handles = handles_from_text(Path(args[0]).read_text()) if cmd == 'add-file' else args
        for h, ok, msg in add(handles):
            print(('OK  ' if ok else 'FAIL'), '@' + h, '-', msg)
    elif cmd == 'refresh':
        for h, ok, msg in refresh_all():
            print(('OK  ' if ok else 'FAIL'), '@' + h, '-', msg)
    elif cmd == 'rebuild': rebuild(); print('rebuilt')
    elif cmd == 'search':
        for r in search(' '.join(args))['results']:
            print(f"@{r['username']:<24} {r['followers']:>10,}  ER {((r['er_median'] or 0) * 100):5.2f}%  risk {r['risk']['band']:<8} {','.join(r['niches'])}")
