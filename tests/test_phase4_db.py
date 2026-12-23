"""Phase 4 against a throwaway Postgres: python tests/test_phase4_db.py postgresql://...@127.0.0.1:PORT/...
Clients, audits and client plans per workspace, private numbers only through the right token, client report links, share of voice, weekly summary. Instagram is faked."""
import base64, io, json, sys, tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
OLD_AUDIT = json.dumps({'overall_score': 50, 'section_scores': {'profile': 40}, 'level': 1, 'profile': {'name': 'Old'}, 'metrics': {'followers': 900, 'er_median': 0.01}, 'findings': ['No link in bio']})
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '', f"""
insert into clients values ('shop', 'ig-shop', null, 'rival', 'note', null, '2026-12-10T05:48:46+00:00');
insert into audits values ('shop', '2026-12-10T05:49:27+00:00', '{OLD_AUDIT}');
insert into calendar values ('shop', '2026-12-28', 1, 'reel', 'topic', '', '', '', '', '', '')""")
import os
os.environ.setdefault('TOKEN_KEY', 'test-key')
import account, audit, engine, images, mcp_server as M, planner, server
from modules import audits, common, competitors as C, influencers, jobs, reports, webhooks
from modules.common import row, rows, run
api = lambda *a, **k: local_db.api(server, *a, **k)
now, IST = datetime.now(timezone.utc), reports.IST
today = datetime.now(IST).date()

BIO, seen, budget = {}, [], {}
def raw(u, n=30, step=20):
    ps = [{'id': f'{u}{i}', 'timestamp': (now - timedelta(hours=60 + step * i)).strftime('%Y-%m-%dT%H:%M:%S+0000'), 'like_count': 100, 'comments_count': 10, 'media_type': 'VIDEO',
           'media_product_type': 'REELS', 'view_count': 4000, 'permalink': f'https://www.instagram.com/reel/{u}{i:02}x/', 'caption': 'Polo tshirts for men #polo', 'thumbnail_url': 'https://x.cdninstagram.com/a.jpg'} for i in range(n)]
    return {'id': 'ig-' + u, 'username': u, 'name': u.title(), 'biography': BIO.get(u, 'Shop polo tshirts'), 'followers_count': 1000, 'follows_count': 10, 'media_count': 200, 'media': {'data': ps}}
def fetch(u, *a, **k):
    seen.append(u)
    return raw(u) if u != 'ghost' else {'error': {'message': 'Invalid user id'}}
engine.fetch = engine.fetch_all = fetch
tokens = []
def graph(path, token_env=None, **q):
    tokens.append((path, token_env))
    return {'error': {'message': 'no', 'code': 10}}
engine.graph = graph
engine.busy = lambda scope='app': False

# The old global rows moved to workspace 1 only, once.
assert [c['username'] for c in audit.clients(1)] == ['shop'] and audit.clients(2) == [] and audit.client('shop')['added'].startswith('2026-12-10')
assert audit.history('shop')['audits'] == 1 and 'error' in audit.history('shop', 2)
assert row('select count(*) as n from client_calendar')['n'] == 1 and row('select count(*) as n from clients')['n'] == 1

A = '/api/audits'
s, r = api('POST', A, body={'handle': '@Shop'})
assert s == 201 and 'rival' in seen, r
d = api('GET', A + '/shop')[1]
assert len(d['runs']) == 2 and d['result']['posts'][0]['thumb'] and d['result']['findings'][0]['key'] and d['client']['competitors'] == ['rival'] and d['since_last'] is None
assert not any(k in d['result'] for k in audit.NOT_SAVED) and [c['field'] for c in d['profile_changes']][:1] == ['name']
assert ('ig-shop/insights', None) in tokens           # workspace 1: the system token is tried for its client
BIO['shop'] = 'Shop polo tshirts for men. DM to order, Mumbai. hi@shop.in, cash on delivery'
import time; time.sleep(1.1)
api('POST', A, body={'handle': 'shop'})
d = api('GET', A + '/shop')[1]
assert any('Bio uses' in x for x in d['since_last']['fixed']) and not d['since_last']['new'], d['since_last']
l = api('GET', A)[1]
assert (l['accounts'][0]['username'], l['accounts'][0]['audits'], l['accounts'][0]['client'], l['left_today']) == ('shop', 3, True, 18), l

# Workspace 2: sees nothing, and can never borrow a host token for private numbers.
assert api('GET', A + '/shop', ws=2)[0] == 404 and api('GET', A, ws=2)[1]['accounts'] == [] and api('GET', f"{A}/shop/runs/{d['runs'][0]['id']}", ws=2)[0] == 404
tokens.clear()
assert api('PUT', A + '/shop/client', ws=2, body={'competitors': 'zed'})[0] == 200 and api('POST', A, ws=2, body={'handle': 'shop'})[0] == 201
assert tokens == [] and audit.client('shop')['competitors'] == ['rival'], tokens
assert 'error' in audit.add_client('shop', token_env='IG_USER_TOKEN', ws=2)
run("insert into ig_accounts (workspace_id, ig_user_id, username, token_enc, status) values (2, '200', 'shop', 'x', 'active'), (1, '100', 'mine', 'x', 'active')")
api('POST', A, ws=2, body={'handle': 'shop'})
assert tokens and all(t == 'acct:2:200' for _, t in tokens), tokens
assert audit.insight_source('shop', 1, audit.client('shop'))['token_env'] is None

# Roles, bad input, daily limit.
assert api('POST', A, role='viewer', body={'handle': 'shop'})[0] == 403 and api('DELETE', A + '/shop', role='member')[0] == 403
assert api('POST', A, body={'handle': 'two words'})[0] == 400 and api('POST', A, body={'handle': 'ghost'})[0] == 502
cap, audits.daily_cap = audits.daily_cap, lambda: 1
assert api('POST', A, body={'handle': 'shop'})[0] == 429 and api('POST', A, ws=2, body={'handle': 'x'})[0] == 429
audits.daily_cap = cap
api('PUT', A + '/shop/client', ws=2, body={'competitors': ''})
assert audit.client('shop', 2)['competitors'] == []

# Client content plans are separate too.
p = {'date': today.isoformat(), 'format': 'reel', 'topic': 't'}
assert planner.save_plan('shop', [p], ws=2)['saved'] == 1 and planner.save_plan('shop', [p, p])['saved'] == 2
planner.clear_plan('shop', '2000-01-01', '2100-01-01', ws=2)
assert row('select count(*) as n from client_calendar where workspace_id = 1')['n'] == 3 and row('select count(*) as n from client_calendar where workspace_id = 2')['n'] == 0

# Claude tools act for the connected member's workspace.
real = M.current_auth
as_ = lambda ws, role='owner', scope='read write': setattr(M, 'current_auth', lambda: {'ws': ws, 'uid': 'u', 'role': role, 'scope': scope})
as_(2)
assert [c['username'] for c in M.t_clients()] == ['shop'] and 'error' in M.t_audit_history('mine')
n = row('select count(*) as n from audit_runs')['n']
as_(2, 'viewer'); assert M.t_audit('shop')['overall_score'] is not None
as_(2, 'owner', 'read'); assert 'audit_id' not in M.t_audit('shop')
assert row('select count(*) as n from audit_runs')['n'] == n
as_(1); assert M.t_audits()['accounts'][0]['username'] == 'shop'

# ---- client report ----
month = (today.replace(day=1) - timedelta(days=1)).strftime('%Y-%m')
start, end = reports.bounds(month)
ps = (start - timedelta(days=1)).replace(day=1)
def day(d, f, v, ig='100', ws=1):
    run('insert into account_daily (workspace_id, ig_user_id, date, followers, views, reach) values (?, ?, ?, ?, ?, ?)', (ws, ig, d, f, v, None))
for i in range((end - ps).days):
    x = ps + timedelta(days=i)
    day(x, 1000 + i, 200 if x >= start else 100)
def post(i, when, kind='reel', inter=50, ig='100', ws=1):
    run('insert into media_insights (workspace_id, ig_user_id, media_id, posted_at, product_type, media_type, caption, permalink, thumbnail, views, reach, likes, comments, total_interactions) '
        "values (?, ?, ?, ?, ?, ?, 'Hook line\nmore', 'https://www.instagram.com/p/x/', 'https://x.cdninstagram.com/a.jpg', 500, 1000, ?, 10, ?)", (ws, ig, f'p{i}', when, kind, kind, inter - 10, inter))
at = lambda d, h=12: datetime(d.year, d.month, d.day, h, tzinfo=IST)
post(1, at(start, 1)); post(2, at(start + timedelta(9)), 'carousel', 90); post(3, at(end, 1)); post(4, at(start + timedelta(3)), 'STORY'); post(5, at(end - timedelta(1), 23), inter=20)
for st_, d_ in (('posted', 1), ('approved', 5), ('idea', 6)):
    run("insert into plan_items (workspace_id, ig_user_id, date, format, title, status) values (1, '100', ?, 'reel', 'T', ?)", (start + timedelta(d_), st_))
for i, (kind, status) in enumerate((('private_reply', 'sent'), ('dm', 'sent'), ('public_reply', 'sent'), ('dm', 'failed'), ('manual', 'sent'))):
    run("insert into dm_log (workspace_id, ig_user_id, kind, target, recipient_id, status, at) values (1, '100', ?, ?, 'r1', ?, ?)", (kind, f't{i}', status, at(start + timedelta(2))))
run("insert into leads (workspace_id, ig_user_id, email, captured_at) values (1, '100', 'a@b.c', ?)", (at(start + timedelta(2)),))
for u, k in (('rival', 3), ('quiet', 0)):
    run('insert into competitors (workspace_id, username) values (1, ?)', (u,))
    for d_ in (start - timedelta(1), start + timedelta(20)):
        run('insert into competitor_daily (username, date, followers, media_count) values (?, ?, ?, 900) on conflict do nothing', (u, d_, 5000 + (d_ > start) * 50))
    for i in range(k):
        run("insert into competitor_posts (username, media_id, posted_at, kind, likes, comments, views) values (?, ?, ?, 'reel', 90, 10, 1000)", (u, f'{u}{i}', at(start + timedelta(4 + i))))

R = '/api/reports'
tmp = Path(tempfile.mkdtemp()) / 'a.jpg'
from PIL import Image
Image.new('RGB', (1080, 1350), 'teal').save(tmp, 'JPEG')
images.get = lambda url: tmp
v = api('GET', f'{R}/preview?month={month}')[1]
m = v['metrics']
assert (m['views'], m['reach'], m['previous']['views'], m['followers_gained']) == (200 * (end - start).days, None, 100 * (start - ps).days, (end - start).days), m
assert (v['posts']['count'], v['posts']['stories'], v['posts']['best'][0]['media_id']) == (3, 1, 'p2') and v['running'] is False, v['posts']
assert (v['plan']['planned'], v['plan']['posted'], v['plan']['missed']) == (2, 1, 1), v['plan']
assert v['dms'] == {'messages': 3, 'people': 1, 'public_replies': 1, 'leads': 1, 'link_opens': 0}, v['dms']
sv = {x['username']: x for x in v['competitors']['accounts']}
assert (sv['rival']['interactions'], sv['mine']['interactions'], sv['quiet']['interactions_share']) == (300, 160, 0.0) and sv['mine']['interactions_share'] == 34.8, sv
assert row('select count(*) as n from client_reports')['n'] == 0
assert api('GET', f'{R}/preview?month=2099-01')[0] == 400 and api('GET', f'{R}/preview?month=x')[0] == 400
assert set(api('GET', f'{R}/preview?month={month}&sections=dms')[1]) & {'metrics', 'posts', 'plan', 'competitors'} == set()

b = io.BytesIO(); Image.new('RGBA', (1200, 400), (255, 0, 0, 90)).save(b, 'PNG')
logo = 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()
assert api('PUT', R + '/brand', body={'name': 'Mine Tea', 'logo': logo})[1]['logo'].startswith('data:image/png')
assert api('PUT', R + '/brand', body={'logo': 'data:image/svg+xml;base64,PHN2Zz4='})[0] == 400 and api('PUT', R + '/brand', body={'logo': 'data:image/png;base64,PHN2Zz4='})[0] == 400
assert api('GET', R)[1]['brand']['name'] == 'Mine Tea' and api('GET', R, ws=2)[1]['brand'] == {'name': '', 'logo': None}
assert api('POST', R, role='viewer', body={})[0] == 403
s, r = api('POST', R, body={'month': month, 'note': 'Good month', 'days': 7})
assert s == 201 and r['state'] == 'live' and r['url'].startswith('https://flow.test/client-report/?t='), r
tok = r['url'].split('t=')[1]
G = '/api/public/client-report/'
run('update account_daily set views = 1')          # later changes in the data do not change a sent report
s, pub = api('GET', G + tok)
assert s == 200 and pub['report']['metrics']['views'] == m['views'] and pub['note'] == 'Good month' and pub['brand']['name'] == 'Mine Tea'
assert 'picture' not in pub['report'] and 'cdninstagram' not in json.dumps(pub), 'expiring links must not reach the client'
img = server.app.test_client().get(pub['report']['posts']['best'][0]['thumb'])
assert img.status_code == 200 and img.data[:2] == b'\xff\xd8' and len(img.data) < 30000 and Image.open(io.BytesIO(img.data)).width <= 360
assert api('GET', f'{G}{tok}/img/p3')[0] == 404
assert api('GET', R)[1]['reports'][0]['opens'] == 1
for bad in (tok[:-1] + ('A' if tok[-1] != 'A' else 'B'), str(r['id']), '0.' + 'a' * 32, 'x', f"{r['id'] + 1}.{tok.split('.')[1]}"):
    assert api('GET', G + bad)[0] == 404, bad
assert api('GET', f"{R}/{r['id']}", ws=2)[0] == 404 and api('POST', f"{R}/{r['id']}/revoke", ws=2)[0] == 404 and api('POST', f"{R}/{r['id']}/link", ws=2)[0] == 404
api('DELETE', f"{R}/{r['id']}", ws=2)
assert api('GET', f"{R}/{r['id']}")[1]['report']['posts']['best'][0]['thumb'].startswith('data:image/jpeg')
assert api('POST', f"{R}/{r['id']}/revoke")[1]['url'] is None and api('GET', G + tok)[0] == 404 and api('GET', f"{G}{tok}/img/p2")[0] == 404
new = api('POST', f"{R}/{r['id']}/link", body={'days': 30})[1]['url'].split('t=')[1]
assert new != tok and api('GET', G + tok)[0] == 404 and api('GET', G + new)[0] == 200
run("update client_reports set expires_at = now() - interval '1 minute'")
assert api('GET', G + new)[0] == 404 and api('GET', R)[1]['reports'][0]['state'] == 'expired'
as_(1); rr = M.t_report_create(month=month); assert rr['url'] and M.t_reports()['brand'] == {'name': 'Mine Tea', 'has_logo': True} and M.t_report_revoke(rr['id'])['state'] == 'off'
assert not M.can_call('client_report_create', 'viewer')[0] and not M.can_call('client_report_create', 'owner', 'read')[0]
M.current_auth = real

# ---- share of voice: a busy rival whose older posts were never read ----
run('insert into competitors (workspace_id, username) values (2, ?)', ('busy',))
run("insert into competitor_daily (username, date, followers, media_count) values ('busy', ?, 9000, 900)", (today,))
for i in range(25):
    run("insert into competitor_posts (username, media_id, posted_at, kind, likes, comments) values ('busy', ?, ?, 'photo', null, 4)", (f'b{i}', now - timedelta(hours=5 * i + 1)))
v = api('GET', '/api/competitors/voice', ws=2)[1]
bz = next(x for x in v['accounts'] if x['username'] == 'busy')
assert bz['at_least'] and not v['compared'] and bz['interactions'] == 100 and len(v['notes']) == 2 and 'rival' not in [x['username'] for x in v['accounts']], v
assert api('GET', '/api/competitors/voice?days=5')[0] == 400

# Weekly summary: one alert per workspace per week.
mon = start + timedelta(days=(7 - start.weekday()) % 7 + 7)
w = C.week_of(1, mon)
assert [c['username'] for c in w['competitors']] == ['rival', 'quiet'] and w['lines'], w
assert C.weekly_alerts(mon) == ['1:saved', '2:saved'] and C.weekly_alerts(mon + timedelta(1)) == ['1:already there', '2:already there']
a = [x for x in api('GET', '/api/competitors/alerts')[1]['alerts'] if x['kind'] == 'weekly']
assert len(a) == 1 and a[0]['title'].startswith('Last week: ') and api('GET', '/api/competitors/weekly')[0] == 200
assert {'competitors.weekly'} <= set(jobs.TASKS)

# Removal requests reach audits; Meta's deletion callback reaches reports.
run("insert into client_reports (workspace_id, ig_user_id, month, sections, data, nonce, expires_at) values (2, '200', '2026-11', '{dms}', '{}', 'n', now())")
influencers.remove_creator('rival')
left = rows('select username, result from audit_runs')
assert left and all('rival' not in json.dumps(x['result'] or {}) for x in left) and api('POST', A, body={'handle': 'rival'})[0] == 502
influencers.remove_creator('shop')
assert not rows("select 1 as x from audit_runs where username = 'shop'") and not rows("select 1 as x from audits where username = 'shop'") and audit.client('shop')
webhooks._signed = lambda: {'user_id': '200'}
assert api('POST', '/api/meta/data-deletion')[0] == 200
assert not rows("select 1 as x from client_reports where ig_user_id = '200'") and rows("select 1 as x from client_reports where ig_user_id = '100'") and rows("select 1 as x from account_daily where ig_user_id = '100'")
assert not rows("select 1 as x from account_daily where ig_user_id = '200'")
assert api('DELETE', A + '/shop')[0] == 200 and audit.client('shop') is None
print('phase 4 database test OK')
