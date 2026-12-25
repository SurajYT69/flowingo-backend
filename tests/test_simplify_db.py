"""The simplify contracts (C1 to C10) against a throwaway Postgres: python tests/test_simplify_db.py postgresql://...@127.0.0.1:PORT/...
Sign-in cookies, connect, to-do list, message access, questions during a lead form, approval links, pictures, clients, two workspaces.
Supabase, Instagram and every other address on the network are faked: a call nobody expected fails the test."""
import base64, contextlib, io, json, os, re, sys, tempfile, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')
from cryptography.fernet import Fernet
os.environ.setdefault('TOKEN_KEY', Fernet.generate_key().decode())
os.environ.update(SUPABASE_URL='https://auth.test', SUPABASE_ANON_KEY='anon', DASHBOARD_KEY='old-key', OWNER_EMAILS='')
import engine, images, server
from PIL import Image
from modules import attention, audits, auth, automation as A, common, connections, jobs, planner, reports, webhooks
from modules.common import row, rows, run
api = lambda *a, **k: local_db.api(server, *a, **k)
now, IST = datetime.now(timezone.utc), planner.IST
today = planner.today()

# ---------- the outside world ----------
USERS = {n: {'id': f'00000000-0000-0000-0000-00000000000{i}', 'email': f'{n}@x.in', 'user_metadata': {'full_name': f'{n.title()} Verma'}} for i, n in enumerate(('asha', 'meera', 'vik', 'other', 'stranger'), 1)}
sup = {'access': {}, 'refresh': {}, 'fail': None, 'calls': [], 'n': 0}
graph = {'fail': None, 'switch': {}, 'looks': 0}   # switch: "Allow access to messages" per account, on unless said otherwise


def pair(name, left=3600):
    """What Supabase hands out: an access token with its own expiry and a refresh token that works once."""
    sup['n'] += 1
    part = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
    a, r = f"{part({'alg': 'x'})}.{part({'sub': name, 'exp': int(time.time()) + left, 'n': sup['n']})}.sig", f'rt-{name}-{sup["n"]}'
    sup['access'][a], sup['refresh'][r] = name, name
    return a, r


def urlopen(req, timeout=None):
    url, body = req.full_url, json.loads(req.data) if req.data else None
    path, tok = url.split('.test/auth/v1/')[-1], (req.get_header('Authorization') or '').removeprefix('Bearer ')
    no = lambda code: urllib.error.HTTPError(url, code, 'no', {}, io.BytesIO(b'{"error": {"message": "refused", "code": 190}}'))
    if url.startswith('https://auth.test/'):
        assert req.get_header('Apikey') == 'anon'
        sup['calls'].append(path)
        if isinstance(sup['fail'], int):
            raise no(sup['fail'])
        if sup['fail']:
            raise sup['fail']
        if path == 'user':
            if tok not in sup['access']:
                raise no(401)
            return io.BytesIO(json.dumps(USERS[sup['access'][tok]]).encode())
        if path == 'token?grant_type=refresh_token':
            name = sup['refresh'].pop(body['refresh_token'], None)
            if not name:
                raise no(400)
            a, r = pair(name, 1800)
            return io.BytesIO(json.dumps({'access_token': a, 'refresh_token': r, 'expires_in': 1800}).encode())
        if path == 'logout?scope=local':
            sup['access'].pop(tok, None)
            return io.BytesIO(b'')
    if url.startswith('https://graph.facebook.com/'):
        if graph['fail']:
            raise graph['fail'] if not isinstance(graph['fail'], int) else no(graph['fail'])
        p = url.split('/v', 1)[1].split('/', 1)[1].split('?')[0]
        if p.endswith('/conversations'):
            graph['looks'] += 1
            assert url.endswith('?platform=instagram&fields=id&limit=1') and tok, url
            why = {'off': {'message': '(#200) The account owner has disabled access to instagram direct messages.', 'code': 200, 'error_subcode': 2534041},   # Meta's docs
                   'really off': {'message': '(#200) The account owner has disabled access to Instagram Direct Messaging Outside of Instagram App.', 'code': 200},      # what a real account got
                   'no right': {'message': '(#200) Requires instagram_manage_messages permission', 'code': 200}, 'unclear': {'message': '(#3) No capability', 'code': 3}}.get(graph['switch'].get(p.split('/')[0]))
            if why:
                raise urllib.error.HTTPError(url, 403, 'no', {}, io.BytesIO(json.dumps({'error': why}).encode()))
            return io.BytesIO(b'{"data": []}')
        return io.BytesIO(json.dumps({'oauth/access_token': {'access_token': 'ig-token'}, 'debug_token': {'data': {'expires_at': 0}}, 'me/assigned_instagram_accounts': {'data': [{'id': '900', 'username': 'newshop'}]},
                                      '900/subscribed_apps': {'success': True}}.get(p) or {'id': p, 'username': 'newshop' if p == '900' else f'acct{p}', 'name': 'New Shop', 'profile_picture_url': 'https://x.cdninstagram.com/new.jpg'}).encode())
    raise AssertionError('unexpected network call: ' + url)


urllib.request.urlopen = urlopen
for ws, name, role in ((1, 'asha', 'owner'), (1, 'meera', 'member'), (1, 'vik', 'viewer'), (2, 'other', 'owner')):
    run('insert into members (workspace_id, user_id, email, role, name) values (?, ?, ?, ?, ?)', (ws, USERS[name]['id'], USERS[name]['email'], role, name.title()))
def queries(fn):
    """-> (what fn returned, the SQL it sent)"""
    seen, real = [], engine.PG.execute
    engine.PG.execute = lambda self, sql, p=(): (seen.append(sql), real(self, sql, p))[1]
    try:
        return fn(), seen
    finally:
        engine.PG.execute = real


HTTPS = 'https://flow.test'
said = []  # every answer of the sign-in part, to prove that no token is ever in one


class Browser:
    """A browser with its own cookies, through the real login check of server.py."""
    def __init__(self, base=HTTPS):
        self.c, self.base = server.app.test_client(), base

    def __call__(self, method, path, body=None, **headers):
        r = self.c.open(path, method=method, json=body, base_url=self.base, headers={k.replace('_', '-'): v for k, v in headers.items()})
        said.append(r.get_data().decode('utf-8', 'replace'))
        return r

    def cookie(self, name):
        return self.c.get_cookie(name, domain=urllib.parse.urlsplit(self.base).hostname, path='/api/auth' if name == 'fg_rt' else '/')

    def sign_in(self, name):
        a, r = pair(name)
        assert self('POST', '/api/auth/session', {'access_token': a, 'refresh_token': r, 'expires_in': 3600}).get_json() == {'ok': True}
        return self


# ---------- C4: staying signed in ----------
b = Browser(); a1, r1 = pair('asha', 3000)
assert b('GET', '/api/me').status_code == 401
r = b('POST', '/api/auth/session', {'access_token': a1, 'refresh_token': r1, 'expires_in': 99999})
assert r.status_code == 200 and r.get_json() == {'ok': True} and r.headers['Cache-Control'] == 'no-store'
at, rt = b.cookie('fg_at'), b.cookie('fg_rt')
assert (at.value, at.http_only, at.secure, at.same_site, at.path) == (a1, True, True, 'Lax', '/') and 2990 <= at.max_age <= 3000, at      # as long as the token, whatever the page claims
assert (rt.value, rt.http_only, rt.secure, rt.same_site, rt.path, rt.max_age) == (r1, True, True, 'Lax', '/api/auth', 60 * 86400), rt
me = b('GET', '/api/me').get_json(); assert me['role'] == 'owner' and me['user']['email'] == 'asha@x.in'
h = Browser('http://localhost:8787').sign_in('asha'); assert not h.cookie('fg_at').secure and not h.cookie('fg_rt').secure and h.cookie('fg_rt').http_only
# Bad input, a refused token, another website, Supabase not answering: no cookie is set.
n = Browser()
assert n('POST', '/api/auth/session', {'access_token': 'x\r\nSet-Cookie: a=b', 'refresh_token': 'r'}).status_code == 400 and n('POST', '/api/auth/session', {}).status_code == 400 and n('POST', '/api/auth/session', ['x']).status_code == 400
assert n.c.post('/api/auth/session', data=json.dumps({'access_token': a1, 'refresh_token': r1}), content_type='text/plain', base_url=HTTPS).status_code == 400   # what a form on another site can send
assert n('POST', '/api/auth/session', {'access_token': a1, 'refresh_token': r1}, Sec_Fetch_Site='cross-site').status_code == 403
assert n('POST', '/api/auth/session', {'access_token': 'not.a.token', 'refresh_token': r1}).status_code == 401
sup['fail'] = urllib.error.URLError('down'); s = pair('asha')
assert n('POST', '/api/auth/session', {'access_token': s[0], 'refresh_token': s[1]}).status_code == 503 and not n.cookie('fg_at') and not n.cookie('fg_rt')
sup['fail'] = None
# The hour is over: the page asks for a new pair, and works on.
sup['access'].pop(a1); auth._cache.clear(); assert b('GET', '/api/me').status_code == 401
r = b('POST', '/api/auth/refresh'); assert r.status_code == 200 and r.get_json() == {'ok': True}
assert b.cookie('fg_at').value != a1 and b.cookie('fg_rt').value != r1 and 1790 <= b.cookie('fg_at').max_age <= 1800 and b.cookie('fg_rt').max_age == 60 * 86400 and b('GET', '/api/me').status_code == 200
# No answer is not a refusal: nobody is signed out and no request looks like "sign in again".
keep = b.cookie('fg_at').value, b.cookie('fg_rt').value
for f in (urllib.error.URLError('down'), TimeoutError(), 500, 503, 429):
    sup['fail'] = f; auth._cache.clear()
    assert b('POST', '/api/auth/refresh').status_code == 503 and b('GET', '/api/me').status_code == 503 and (b.cookie('fg_at').value, b.cookie('fg_rt').value) == keep, f
sup['fail'] = None; assert b('GET', '/api/me').status_code == 200 and b('POST', '/api/auth/refresh', Sec_Fetch_Site='cross-site').status_code == 403
# Refused (already used, taken back): 401 and both cookies go. Without a refresh cookie nothing is cleared.
sup['refresh'].clear(); r = b('POST', '/api/auth/refresh'); assert r.status_code == 401 and not b.cookie('fg_at') and not b.cookie('fg_rt') and b('GET', '/api/me').status_code == 401
b = Browser().sign_in('asha'); b.c.delete_cookie('fg_rt', domain='flow.test', path='/api/auth'); assert b('POST', '/api/auth/refresh').status_code == 401 and b.cookie('fg_at') and b('GET', '/api/me').status_code == 200
# Somebody else signs in without a refresh token: the old one must not stay behind.
b = Browser().sign_in('asha'); assert b('POST', '/api/auth/session', {'access_token': pair('other')[0]}).status_code == 200 and not b.cookie('fg_rt')
# Signing out clears all three cookies, ends the session at Supabase, and works when the login has already run out.
b = Browser().sign_in('asha'); b.c.set_cookie('fg_key', 'old-key', domain='flow.test'); t = b.cookie('fg_at').value; b('GET', '/api/me')
assert b('POST', '/api/logout', Sec_Fetch_Site='cross-site').status_code == 403 and b.cookie('fg_at')
assert b('POST', '/api/logout').get_json() == {'ok': True} and not any(b.cookie(c) for c in ('fg_at', 'fg_rt', 'fg_key')) and sup['calls'][-1] == 'logout?scope=local'
assert Browser()('GET', '/api/me', Authorization='Bearer ' + t).status_code == 401      # a copy of the token is worth nothing now
b = Browser().sign_in('asha'); sup['access'].clear(); auth._cache.clear(); assert b('POST', '/api/logout').status_code == 200 and not b.cookie('fg_rt')
b = Browser().sign_in('asha'); sup['fail'] = 500; assert b('POST', '/api/logout').status_code == 200 and not b.cookie('fg_rt'); sup['fail'] = None
# Without an invite: signed in, but nothing opens, and the answer says whom to ask.
r = Browser().sign_in('stranger')('GET', '/api/me'); assert r.status_code == 403 and r.get_json()['code'] == 'invite_only' and r.get_json()['error'] == 'Flowingo is by invite for now. Ask the owner of your team to invite stranger@x.in.'
assert not any(t in s for s in said for t in ('rt-asha', 'rt-other', '.sig', a1))
assert 'fg_key' in Browser()('GET', '/api/login?key=old-key').headers['Set-Cookie']

# ---------- C9, roles ----------
owner, member, viewer, other = (Browser().sign_in(x) for x in ('asha', 'meera', 'vik', 'other'))
LOOK = 'You can look at this, but not change it. Ask an owner or admin of your team.'
r = owner('POST', '/api/workspace', {'persona': 'brand'}).get_json(); assert r == {'id': 1, 'name': 'Flowingo', 'persona': 'brand'}, r
key = Browser(); key('GET', '/api/login?key=old-key')
assert owner('GET', '/api/me').get_json()['workspace']['persona'] == key('GET', '/api/me').get_json()['workspace']['persona'] == 'brand'          # also for the access key, which had a fixed answer
assert owner('POST', '/api/workspace', {'persona': 'agency'}).get_json()['persona'] == 'agency' and owner('POST', '/api/workspace', {'persona': 'x'}).get_json()['persona'] == 'agency'
# Every door there is: what changes something refuses a viewer in these words. What a viewer may send is on this list, so a new endpoint has to be thought about.
MAY = {'/api/' + p for p in 'automation/button-url automation/collabs/triage automation/rules/1/test bio/preview competitors/alerts/seen influencers/compliance/check influencers/creators/1/quote '
       'influencers/invoice/calc influencers/quote/verify metrics/brief planner/items/1/comments planner/match'.split()}
doors = {(m, re.sub('<[^>]+>', '1', u.rule)) for u in server.app.url_map.iter_rules() for m in u.methods - {'GET', 'HEAD', 'OPTIONS'}}
doors = {(m, p) for m, p in doors if p.startswith('/api/') and not re.match('/api/(public/|meta/|auth/|logout$|jobs/run$)', p)}; assert len(doors) > 80
for m, path in sorted(doors):
    r = viewer(m, path, {}); assert path in MAY and r.status_code < 500 or (r.status_code, r.get_json()['error']) == (403, LOOK), (m, path, r.status_code, r.get_data()[:200])
r = viewer('GET', '/api/connect/instagram/start?from=home'); assert (r.status_code, r.get_json()['error']) == (403, LOOK)
assert [viewer('GET', '/api/' + p).get_json()['error'] for p in ('influencers/removals', 'mcp/tokens')] == ['Only the owner of your team can see this.', 'Only an owner or admin of your team can see this.']   # lists a viewer cannot even look at
r = member('POST', '/api/workspace', {'persona': 'brand'}); assert (r.status_code, r.get_json()['error']) == (403, 'Only an owner or admin of your team can do this.')
assert member('PUT', f"/api/members/{USERS['vik']['id']}", {'role': 'admin'}).get_json()['error'] == 'Only the owner of your team can do this.'

# ---------- C2: the browser comes back to where it started ----------
def connect(q, **answer):
    u = owner('GET', '/api/connect/instagram/start' + q).get_json()['url']
    p = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(u).query))
    assert u.startswith('https://www.facebook.com/dialog/oauth?') and p['redirect_uri'] == 'https://flow.test/api/connect/instagram/callback', u    # the address registered at Meta
    assert common.unsign(p['state'])['from'] in ('home', 'settings'), q                                                                                              # nothing else gets into the state
    r = Browser()('GET', '/api/connect/instagram/callback?' + urllib.parse.urlencode({'state': p['state'], **answer}))
    return p['state'], r.headers['Location']
for q, page in (('?from=home', '/?'), ('?from=settings', '/settings/?'), ('', '/settings/?'), ('?from=https://evil.in', '/settings/?'), ('?from=/evil', '/settings/?')):
    assert connect(q, error='x', error_description='Cancelled')[1] == page + 'error=Cancelled', q
st, loc = connect('?from=home', code='c'); assert loc == '/?connected=newshop', loc
assert row("select username, status, workspace_id, messages_on from ig_accounts where ig_user_id = '900'") == {'username': 'newshop', 'status': 'active', 'workspace_id': 1, 'messages_on': True}   # looked at once: nobody is asked for what is on already
back = lambda state: Browser()('GET', '/api/connect/instagram/callback?' + urllib.parse.urlencode({'state': state, 'code': 'c'})).headers['Location']
assert back(st[:-2] + 'xx').startswith('/settings/?error=') and back('').startswith('/settings/?error=')
assert back(common.sign({'ws': 1, 'uid': 'u', 'r': 'x', 'from': 'home'}, ttl=-5)).startswith('/?error=This+connect+link+expired')
# The daily check: fresh name and photo; "Meta is busy" or no network never disconnects an account, a refusal does.
state = lambda: row("select status, picture, name from ig_accounts where ig_user_id = '900'")
run("update ig_accounts set picture = 'https://x.cdninstagram.com/dead.jpg', name = 'Old' where ig_user_id = '900'")
assert connections.check_all() == [('newshop', 'active')] and state() == {'status': 'active', 'picture': 'https://x.cdninstagram.com/new.jpg', 'name': 'New Shop'}
switch = lambda: row("select messages_on from ig_accounts where ig_user_id = '900'")['messages_on']
graph['switch']['900'] = 'off'; connections.check_all(); assert state()['status'] == 'active' and switch() is False                       # found within a day, although Instagram tells nobody
for says, on in (('on', True), ('really off', False), ('on', True), ('no right', True)):                                                   # another refusal with the same code says nothing about the switch
    graph['switch']['900'] = says; connections.check_all(); assert switch() is on, says
graph['switch']['900'] = 'off'; connections.check_all(); assert switch() is False
graph['switch']['900'] = 'unclear'; connections.check_all(); assert state()['status'] == 'active' and switch() is False                   # no clear answer changes nothing
graph['fail'] = urllib.error.URLError('down'); connections.check_all(); assert state()['status'] == 'active'
graph['fail'] = 400; connections.check_all(); assert state()['status'] == 'expired'; graph['fail'] = None
run("delete from ig_accounts where ig_user_id = '900'")

# ---------- C3: may Flowingo answer messages? ----------
for i, (ws, ig, name) in enumerate(((1, '100', 'Chai & Code'), (1, '101', 'Mitti Pottery'), (2, '200', 'Other'))):
    run("insert into ig_accounts (workspace_id, ig_user_id, username, name, picture, token_enc, status, connected_at) values (?, ?, ?, ?, 'https://x.cdninstagram.com/face.jpg', 'x', 'active', now() + make_interval(secs => ?))", (ws, ig, f'acct{ig}', name, i))
sent, fans = [], set()
def call(ws, ig, path, body=None, method=None, **q):
    if path == f'{ig}/messages':
        sent.append((ig, body)); return {'message_id': f'out{len(sent)}', 'recipient_id': body['recipient'].get('id') or 'chat-' + body['recipient']['comment_id']}, None
    return ({'is_user_follow_business': path in fans}, None) if q.get('fields') == 'is_user_follow_business' else ({}, None)
A.call = call
k = [0]
def hook(ig, **m):
    k[0] += 1
    for f, acct, key_, item in webhooks.events({'entry': [{'id': ig, 'changes' if 'field' in m else 'messaging': [m]}]}):
        run('insert into webhook_events (object, field, ig_user_id, event_key, payload) values (?, ?, ?, ?, ?) on conflict (event_key) do nothing', ('instagram', f, acct, key_, json.dumps(item)))
    return A.process_pending([key_])
ms = lambda ago_h=0.0: int((time.time() - ago_h * 3600) * 1000)
def dm(text, uid='p1', ig='100', ago=0.0): return hook(ig, sender={'id': uid}, recipient={'id': ig}, timestamp=ms(ago), message={'mid': f'm{k[0]}', 'text': text})
def access(ig='100'):
    c = next(x for x in api('GET', '/api/automation/health')[1] if x['ig_user_id'] == ig)
    return c['checks']['message_access'], c['checks']['connected_tools_ok']
def logged(kind, status, code=None, ig='100', ago=0):
    k[0] += 1
    run('insert into dm_log (workspace_id, ig_user_id, kind, target, recipient_id, status, error_code, at) values (1, ?, ?, ?, ?, ?, ?, now() - make_interval(mins => ?))', (ig, kind, f't{k[0]}', f'x{k[0]}', status, code, ago))
assert access() == ('unknown', True) == access('101')                              # a new account: nobody has checked, so nothing is ticked and nothing is blamed
logged('public_reply', 'sent', ago=50); assert access() == ('unknown', True)         # a reply under a comment needs another permission
logged('private_reply', 'failed', 200, ago=40); assert access() == ('blocked', False) and access('101') == ('unknown', True)
logged('public_reply', 'sent', ago=30); assert access() == ('blocked', False) and not api('GET', '/api/automation/health')[1][0]['errors'][0]['resolved']
dm('hi', ago=0.25); assert access() == ('ok', True)                                  # the "hi" from another phone, 15 minutes ago
e = api('GET', '/api/automation/health')[1][0]; assert e['errors'][0]['resolved'] and e['health']['breakdown']['automation_health'] == 15
logged('dm', 'failed', 200, ago=10); assert access() == ('blocked', False)
e = api('GET', '/api/automation/health')[1][0]; assert not e['errors'][0]['resolved'] and e['health']['breakdown']['automation_health'] == 7
i = api('GET', '/api/attention')[1]['items'][0]; assert (i['kind'], i['text'], i['ig'], i['action']['href']) == ('dm_blocked', '2 replies did not go out today', '100', '/automations/?tab=rules&fix=access&ig=100') or today != (now - timedelta(minutes=45)).astimezone(IST).date(), i
logged('manual', 'sent', ago=5); assert access() == ('ok', True) and 'dm_blocked' not in [i['kind'] for i in api('GET', '/api/attention')[1]['items']]
# Flowingo looks at the switch itself: no test message and no second phone needed.
def look(ig='100', ws=1):
    s, j = api('GET', f'/api/automation/access?ig={ig}', ws=ws); return (j['state'], j['sure']) if s == 200 else s
later = lambda: run("update ig_accounts set messages_checked_at = messages_checked_at - interval '5 seconds'")
warned = lambda: [i['text'] for i in api('GET', '/api/attention')[1]['items'] if i['kind'] == 'dm_blocked']
run('update ig_accounts set token_enc = ?', (common.encrypt('tok'),)); graph.update(switch={'100': 'off', '101': 'unclear'}, looks=0)
assert look() == ('blocked', True) and access() == ('blocked', False) and warned() == []                                                   # off, but no auto-reply is on: a first step, not an alarm
on = row("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons) values (1, '100', 'Link', 'comment', '{link}', 'Here', '[]') returning id as x")['x']
assert warned() == ['Message access is off, so no auto-reply goes out']; run('delete from automations where id = ?', (on,))
graph['switch']['100'] = 'on'; assert look() == ('blocked', True) and graph['looks'] == 1                                                  # asked again within 4 seconds: the last answer, no call to Meta
later(); assert look() == ('ok', True) and access() == ('ok', True) and graph['looks'] == 2
logged('dm', 'failed', 200); assert access() == ('blocked', False); later(); assert look() == ('ok', True)                                 # a refusal counts until a newer look says it is on
assert look('101') == ('unknown', False) and look('101') == ('unknown', False) and graph['looks'] == 4                                     # no clear answer: not asked again for a minute, only a real message can tell
dm('hi', ig='101'); assert look('101') == ('ok', False) and access('101') == ('ok', True)
graph['switch']['100'] = 'off'; later(); assert look() == ('blocked', True); dm('hello', uid='p2', ago=-0.01); assert access() == ('ok', True)   # the newest sign counts
os.environ['AUTOMATION_DRY_RUN'] = '1'; n, _ = graph['looks'], later(); assert look()[1] is False and graph['looks'] == n; os.environ['AUTOMATION_DRY_RUN'] = '0'
assert look('200') == look('999') == look('') == 404 and look('200', ws=2)[0] == 'ok'                                                      # only accounts of one's own team
graph['switch'] = {}; run('update ig_accounts set messages_on = null, messages_checked_at = null')
run('delete from dm_log'); run('delete from contacts'); run('delete from chat_messages')

# ---------- C5: a question is not lost while an auto-reply waits for an email ----------
C, HINT = '/api/inbox/chats', 'Please send a valid email or 10-digit mobile number.'
listed = lambda f='all', ig='100': [c['user_id'] for c in api('GET', f'{C}?filter={f}&ig={ig}')[1]['chats']]
waits = lambda ig='100': api('GET', '/api/attention')[1]['waiting'][ig]
texts = lambda uid='p1': [m['text'] for m in api('GET', f'{C}/100/{uid}?peek=1')[1]['messages']]
rid = row("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons, ask_contact, ask_text) values (1, '100', 'Offer', 'dm', '{offer}', 'Here is the link', '[]', true, 'Your email please') returning id as x")['x']
menu = row("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons) values (1, '100', 'Menu', 'dm', '{menu}', 'Our menu', '[]') returning id as x")['x']
dm('offer'); assert listed('unanswered') == [] and waits() == 0                     # the auto-reply answered
dm('Do you deliver to Pune?'); assert texts()[-1] == HINT and listed('unanswered') == ['p1'] and waits() == 1 and listed('followup') == []
c = api('GET', f'{C}?filter=unanswered')[1]['chats'][0]; assert c['last_text'] == 'Do you deliver to Pune?' and c['unread'] and api('GET', f'{C}?ig=100')[1]['counts']['unanswered'] == 1
hook('100', sender={'id': '100'}, recipient={'id': 'p1'}, timestamp=ms(), message={'mid': f'out{len(sent)}', 'is_echo': True, 'text': HINT}); assert listed('unanswered') == ['p1']
n = len(sent); dm('Hello? Anyone?'); dm('ok'); assert len(sent) == n + 2 and texts().count(HINT) == 3 and listed('unanswered') == ['p1']                 # it asks again each time, as before, and the question stays in Waiting
hook('100', sender={'id': 'p1'}, recipient={'id': '100'}, timestamp=ms(), postback={'mid': 'tap1', 'title': 'Menu', 'payload': f'menu:{menu}'})
run("update contacts set last_at = now() - interval '3 hours'")
assert texts()[-1] == 'Our menu' and listed('unanswered') == ['p1'] and waits() == 1 and listed('followup') == []                                      # another auto-reply does not answer the question either
i = next(i for i in api('GET', '/api/attention')[1]['items'] if i['kind'] == 'chat_waiting'); assert i['text'] == 'ok' and i['action']['href'] == '/automations/?tab=inbox&chat=p1&ig=100' and i['until'][:13] == (now + timedelta(hours=24)).isoformat()[:13] or now.minute > 55, i
assert api('POST', f'{C}/100/p1/reply', body={'text': 'Yes, in 2 days', 'key': 'k'})[0] == 200 and listed('unanswered') == [] and waits() == 0         # a person answered
tap = lambda n_: hook('100', sender={'id': 'p1'}, recipient={'id': '100'}, timestamp=ms(), postback={'mid': f'tap{n_}', 'title': 'Menu', 'payload': f'menu:{menu}'})
tap(2); assert listed('unanswered') == [] and listed('followup') == []                                                                                  # answered by the auto-reply, nothing is open
n = len(sent); dm('And to Mumbai?'); assert len(sent) == n + 1 and listed('unanswered') == ['p1']; tap(3); assert listed('unanswered') == ['p1']        # a new question: the auto-reply asks for the contact, as before, and cannot hide it
t = api('GET', f'{C}/100/p1?peek=1')[1]['messages']; assert {(m['direction'], m['automation_id'], m['rule']) for m in t} == {('in', None, None), ('out', rid, 'Offer'), ('out', menu, 'Menu'), ('out', None, None)}, t
api('POST', f'{C}/100/p1/reply', body={'text': 'Too', 'key': 'k2'}); assert listed('unanswered') == []
dm('offer', uid='p2'); dm('What is the price?', uid='p2'); assert listed('unanswered') == ['p2']
hook('100', sender={'id': '100'}, recipient={'id': 'p2'}, timestamp=ms(-0.001), message={'mid': 'app1', 'is_echo': True, 'text': '250 rupees'}); assert listed('unanswered') == []   # answered in the Instagram app
dm('offer', uid='p3'); dm('is this real?', uid='p3'); assert listed('unanswered') == ['p3']
dm('riya@example.com', uid='p3'); assert listed('unanswered') == [] and row("select email from leads where user_id = 'p3'")['email'] == 'riya@example.com'               # the contact arrived
dm('Any discount?', uid='p3'); assert listed('unanswered') == ['p3']; api('PUT', f'{C}/100/p3', body={'done': True}); assert listed('unanswered') == [] and waits() == 0
dm('offer', uid='p3'); dm('is it vegan?', uid='p3'); api('PUT', f'{C}/100/p3', body={'done': True}); dm('menu', uid='p3'); assert listed('unanswered') == ['p3']         # the form still waits, so this goes to a person as well
api('PUT', f'{C}/100/p3', body={'done': True}); run("delete from lead_state where user_id = 'p3'"); dm('menu', uid='p3'); assert texts('p3')[-1] == 'Our menu' and listed('unanswered') == [] and 'p3' in listed()   # settled questions stay settled
hook('100', sender={'id': 'p2'}, recipient={'id': '100'}, timestamp=ms(), message={'mid': 'm-last', 'is_deleted': True})
# The same at the two steps before: "I am following" and "Send it". The rule goes on word for word as before, and only a real question keeps the chat waiting.
gate = row("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons, follow_gate) values (1, '100', 'Gift', 'dm', '{gift}', 'Your gift', '[]', true) returning id as x")['x']
both = row("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons, follow_gate, ask_contact, ask_text) values (1, '100', 'Prize', 'dm', '{prize}', 'Your prize', '[]', true, true, 'Your email please') returning id as x")['x']
last_ = lambda uid: api('GET', f'{C}/100/{uid}?peek=1')[1]
button = lambda uid, what, i: hook('100', sender={'id': uid}, recipient={'id': '100'}, timestamp=ms(), postback={'mid': f'b{len(sent)}{uid}', 'title': 'Tap', 'payload': f'{what}:{i}'})
dm('gift', uid='f1'); dm('done ✅', uid='f1'); assert texts('f1')[-1] == A.CHECKING_TEXT
run("update jobs set run_at = now() - interval '1 second' where kind = 'follow_look'"); A.follow_looks(); assert texts('f1')[-1] == A.NOT_FOLLOWING_TEXT and listed('unanswered') == []                                      # the expected answer, only not true yet
dm('Do you ship to Pune?', uid='f1'); assert texts('f1')[-1] == 'Do you ship to Pune?' and listed('unanswered') == ['f1'] and waits() == 1 and listed('followup') == []
p_ = api('GET', f'{C}?filter=unanswered&ig=100')[1]['chats'][0]; assert (p_['last_text'], p_['last_from'], p_['unread']) == ('Do you ship to Pune?', 'them', True) and last_('f1')['person']['last_text'] == 'Do you ship to Pune?'
assert next(i for i in api('GET', '/api/attention')[1]['items'] if i['kind'] == 'chat_waiting')['text'] == 'Do you ship to Pune?'
dm('And to Mumbai?', uid='f1'); hook('100', sender={'id': 'f1'}, recipient={'id': '100'}, timestamp=ms(), postback={'mid': 'starter', 'title': 'Where are you?', 'payload': 'ask:1'}); assert last_('f1')['person']['last_text'] == 'Where are you?'   # the newest one; also a conversation starter that nobody answers
assert [c['user_id'] for c in api('GET', f'{C}?ig=100&q=where are')[1]['chats']] == ['f1']                                                                   # what the list shows can be found
fans.add('f1'); button('f1', 'follow', gate); assert texts('f1')[-1] == 'Your gift' and listed('unanswered') == ['f1']                                         # the gate opens as always, the question is still there
assert next(i for i in api('GET', '/api/attention')[1]['items'] if i['kind'] == 'chat_waiting')['text'] == 'Where are you?'                                    # and not the tap after it
run("update contacts set last_at = now() - interval '3 hours', last_inbound_at = now() - interval '4 hours', last_outbound_at = now() - interval '3 hours' where user_id = 'f1'")
nudge = lambda: [x['user_id'] for x in api('GET', '/api/automation/follow-ups')[1]['contacts']]; assert listed('followup') == nudge() == []                 # they wait for us, not we for them
api('POST', f'{C}/100/f1/reply', body={'text': 'Yes we do', 'key': 'f'}); assert listed('unanswered') == [] and not last_('f1')['person']['unread']
run("update contacts set last_at = now() - interval '3 hours', last_inbound_at = now() - interval '4 hours', last_outbound_at = now() - interval '3 hours' where user_id = 'f1'"); assert listed('followup') == nudge() == ['f1']
dm('Great, bye', uid='f1'); assert last_('f1')['person']['last_text'] == 'Great, bye' and listed('unanswered') == ['f1']; api('PUT', f'{C}/100/f1', body={'done': True})
assert [b['message'].get('text') or b['message']['attachment']['payload']['text'] for _, b in sent if b['recipient'].get('id') == 'f1'] == [A.fill(A.GATE_TEXT, None), A.CHECKING_TEXT, A.NOT_FOLLOWING_TEXT, 'Your gift', 'Yes we do']   # a question gets no reminder on top, a person answers it
A.set_lead_state(1, '100', 'o1', gate, 'open'); fans.add('o1'); dm('yes please', uid='o1'); assert texts('o1')[-1] == 'Your gift' and listed('unanswered') == []
A.set_lead_state(1, '100', 'o2', gate, 'open'); fans.add('o2'); dm('is it vegan', uid='o2'); assert texts('o2')[-1] == 'Your gift' and listed('unanswered') == ['o2'] and waits() == 1
api('PUT', f'{C}/100/o2', body={'done': True}); assert listed('unanswered') == []
A.set_lead_state(1, '100', 'o3', gate, 'open'); hook('100', sender={'id': 'o3'}, recipient={'id': '100'}, timestamp=ms(), message={'mid': 'voice', 'attachments': [{'type': 'audio', 'payload': {'url': 'x'}}]})
assert api('GET', f'{C}?filter=unanswered&ig=100')[1]['chats'][0]['last_text'] == 'Voice message'; api('PUT', f'{C}/100/o3', body={'done': True})
# The email settles what was asked about the email, not a question from the step before.
dm('prize', uid='f2'); dm('when does it end', uid='f2'); fans.add('f2'); button('f2', 'follow', both); dm('why do you need it', uid='f2'); dm('f2@b.in', uid='f2')
assert texts('f2')[-1].startswith('Thank you!') and [c['last_text'] for c in api('GET', f'{C}?filter=unanswered&ig=100')[1]['chats']] == ['when does it end']
dm('prize', uid='f3'); fans.add('f3'); button('f3', 'follow', both); dm('why do you need it', uid='f3'); assert 'f3' in listed('unanswered'); dm('f3@b.in', uid='f3'); assert 'f3' not in listed('unanswered')
# On the real Instagram a comment and the chat that follows have different ids, so nobody knows that this person is at "Send it". The question stays all the same.
post = row("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons) values (1, '100', 'Post', 'comment', '{link}', 'Your link', '[]') returning id as x")['x']
def commented(cid, text='link'): hook('100', field='comments', value={'id': cid, 'text': text, 'from': {'id': 'x-' + cid, 'username': 'riya'}, 'media': {'id': 'm1'}}); return 'chat-' + cid
u = commented('c1'); assert sent[-1][1]['recipient'] == {'comment_id': 'c1'} and u not in listed()                                                          # a comment alone is not a chat
dm('Do you ship to Goa?', uid=u); button(u, 'open', post); assert texts(u)[-1] == 'Your link' and u in listed('unanswered') and last_(u)['person']['last_text'] == 'Do you ship to Goa?'
run("update chat_messages set at = at - interval '8 days' where user_id = ?", (u,)); assert u not in listed('unanswered')                                    # nobody digs up old ones
u = commented('c2'); dm('Hi', uid=u); dm('🙏', uid=u); assert u in listed('unanswered'); button(u, 'open', post); assert u not in listed('unanswered')         # nothing was asked
dm('Do you ship to Goa?', uid='z1'); dm('ok', uid='z1'); assert last_('z1')['person']['last_text'] == 'ok'; dm('menu', uid='z1'); assert texts('z1')[-1] == 'Our menu' and 'z1' in listed('unanswered')                              # without any step: the word of a rule does not answer it either
assert not rows("select 1 as x from webhook_events where error like '%%Error%%'")
run('delete from chat_messages'); run('delete from contacts'); run('delete from lead_state'); run('delete from dm_log')

# ---------- C6: only what was sent, with the brand's name ----------
P = '/api/planner/items'
def plan(title, status='draft', ig='100', ws=1, days=3, **x):
    r = api('POST', P, ws=ws, body={'title': title, 'date': (today + timedelta(days=days)).isoformat(), 'ig': ig, 'status': status, 'caption': 'text', **x})
    assert r[0] == 201, r
    return r[1]['id']
idea, draft, secret, okd = plan('Idea', 'idea'), plan('Draft'), plan('Secret'), plan('Approved', 'approved')
foreign = plan('Foreign', ig='200', ws=2)
status = lambda i: row('select status from plan_items where id = ?', (i,))['status']
L = '/api/planner/review-link'
r = member('POST', L, {'item_ids': [draft, idea, okd], 'days': 7, 'ig': '100'}).get_json()
assert [i['status'] for i in r['items']] == ['draft', 'idea', 'approved'] and status(draft) == 'draft'                                                 # made, not sent yet
r = member('POST', L, {'item_ids': [draft, idea, okd, foreign], 'days': 7, 'ig': '100', 'send': True}); d = r.get_json()
assert r.status_code == 200 and d['items'] == [{'id': draft, 'status': 'in_review'}, {'id': idea, 'status': 'in_review'}, {'id': okd, 'status': 'approved'}] and d['url'].startswith('https://flow.test/review/?t='), d
assert status(foreign) == 'draft' and status(secret) == 'draft' and 6.9 < (datetime.fromisoformat(d['expires_at']) - now).total_seconds() / 86400 < 7.1
assert rows("select author, author_name, kind, body from plan_comments where item_id = ?", (idea,)) == [{'author': 'meera@x.in', 'author_name': 'Meera Verma', 'kind': 'status', 'body': 'idea -> in_review: sent for approval'}]
assert not rows('select 1 as x from plan_comments where item_id in (?, ?)', (okd, foreign))
for body, code in (({'item_ids': [], 'send': True}, 400), ({'item_ids': 'x'}, 400), ({'item_ids': ['x']}, 400), ({'from': '24.12.2026'}, 400), ({'item_ids': [draft], 'ig': '200'}, 404), ({'item_ids': [foreign], 'send': True}, 404), ({'item_ids': [999999]}, 404)):
    assert member('POST', L, body).status_code == code, body
assert status(foreign) == 'draft' and viewer('POST', L, {'item_ids': [secret], 'send': True}).status_code == 403 and status(secret) == 'draft'
assert other('POST', L, {'item_ids': [secret], 'send': True}).status_code == 404 and other('POST', L, {'item_ids': [secret, foreign]}).get_json()['items'] == [{'id': foreign, 'status': 'draft'}] and status(secret) == 'draft'   # workspace 2 reaches only its own
G = '/api/public/review/'; tok = d['url'].split('t=')[1]; pub = Browser()                                                                               # a client: no login at all
r = pub('GET', G + tok); v = r.get_json()
assert r.status_code == 200 and 'no-store' in r.headers['Cache-Control'] and v['account'] == {'username': 'acct100', 'name': 'Chai & Code', 'picture': f'{G}{tok}/account.jpg'} and v['from_name'] == 'Meera' and v['expires_at'] == d['expires_at'], v
assert [(i['id'], i['status'], i['picture'], i['comments']) for i in v['items']] == [(idea, 'in_review', None, []), (draft, 'in_review', None, []), (okd, 'approved', None, [])] and 'Secret' not in str(v) and 'cdninstagram' not in str(v)
# Tampered, cut, foreign and expired links open nothing.
body64, sig = tok.split('.')
data = json.loads(base64.urlsafe_b64decode(body64 + '=' * (-len(body64) % 4)))
forged = base64.urlsafe_b64encode(json.dumps({**data, 'item_ids': [secret, foreign]}).encode()).decode().rstrip('=') + '.' + sig
for t in (forged, body64, body64 + '.', tok[:-1] + ('A' if tok[-1] != 'A' else 'B'), 'x', planner.sign_review({**data, 'exp': int(time.time()) - 1}), tok[:-1] + '₹'):
    for m, p_ in (('GET', ''), ('GET', '/account.jpg'), ('GET', f'/items/{draft}/picture'), ('POST', f'/items/{draft}/decision'), ('POST', f'/items/{draft}/comments')):
        assert pub(m, G + urllib.parse.quote(t) + p_, {'decision': 'approved', 'body': 'x'} if m == 'POST' else None).status_code == 404, (t, p_)
too_old = lambda t: pub('GET', G + t).get_json().get('from_name')
assert too_old(planner.sign_review({**data, 'exp': 1})) == 'Meera' and too_old(forged) is None and set(pub('GET', G + planner.sign_review({**data, 'exp': 1})).get_json()) == {'error', 'from_name'}   # whom to ask for a new one, and nothing else
said_yes = lambda i, t=tok, **x: pub('POST', f'{G}{t}/items/{i}/decision', {'decision': 'approved', 'name': 'Priya', **x})
assert said_yes(secret).status_code == 404 and said_yes(foreign).status_code == 404 and status(secret) == status(foreign) == 'draft'                      # not in this link
assert said_yes(draft).get_json() == {'ok': True, 'item_id': draft, 'status': 'approved'} and said_yes(draft).status_code == 200
assert row('select approved_by from plan_items where id = ?', (draft,))['approved_by'] == 'client:Priya' and len(rows("select 1 as x from plan_comments where item_id = ? and author = 'client:Priya'", (draft,))) == 1  # a second tap adds nothing
assert said_yes(idea, decision='changes').status_code == 400 and said_yes(idea, decision='changes', note='Shorter hook').status_code == 200 and said_yes(draft, decision='changes', note='Not yet').status_code == 200
assert row('select status, approved_by, approved_at from plan_items where id = ?', (draft,)) == {'status': 'changes', 'approved_by': None, 'approved_at': None}
assert pub('POST', f'{G}{tok}/items/{okd}/comments', {'body': 'Lovely', 'name': 'Priya'}).status_code == 200 and pub('POST', f'{G}{tok}/items/{secret}/comments', {'body': 'x'}).status_code == 404
v = pub('GET', G + tok).get_json(); assert [c['body'] for c in v['items'][0]['comments']] == ['in_review -> changes: Shorter hook'] and datetime.fromisoformat(v['items'][2]['comments'][0]['at'])
# The team works on it again, or it is live: shown, but not to be decided. Dropped: gone.
api('POST', f'{P}/{idea}/status', body={'status': 'draft'}); r = said_yes(idea); assert r.status_code == 409 and r.get_json()['code'] == 'not_open' and status(idea) == 'draft'
api('POST', f'{P}/{okd}/status', body={'status': 'posted'}); assert said_yes(okd).status_code == 409 and okd in [i['id'] for i in pub('GET', G + tok).get_json()['items']]
api('POST', f'{P}/{okd}/status', body={'status': 'skipped'}); r = said_yes(okd); assert okd not in [i['id'] for i in pub('GET', G + tok).get_json()['items']] and (r.status_code, r.get_json()['error']) == (409, 'The team has taken this post out of the plan.')
# The client's own OK is kept, also when somebody from the team had approved the post before.
team = plan('Team', 'approved'); t3 = member('POST', L, {'item_ids': [team]}).get_json()['url'].split('t=')[1]; assert said_yes(team, t3).status_code == 200 and row('select approved_by from plan_items where id = ?', (team,))['approved_by'] == 'client:Priya'
owner('DELETE', f'{P}/{team}'); assert said_yes(team, t3).status_code == 409 and pub('GET', G + t3).get_json()['items'] == []
# Sent again after a change was asked for: back to waiting.
assert member('POST', L, {'item_ids': [draft], 'send': True}).get_json()['items'] == [{'id': draft, 'status': 'in_review'}] and said_yes(draft).status_code == 200
# Links from before: a whole period, without names. They still open, but ideas and drafts are no longer in them.
wait = plan('Waiting', 'in_review'); mitti = plan('Mitti', 'in_review', ig='101')
old = planner.sign_review({'ws': 1, 'ig': '100', 'from': today.isoformat(), 'to': (today + timedelta(days=30)).isoformat(), 'item_ids': None, 'exp': int(time.time()) + 3600})
v = pub('GET', G + old).get_json(); assert [i['id'] for i in v['items']] == [draft, wait] and v['from_name'] is None and v['account']['name'] == 'Chai & Code', v
assert said_yes(secret, old).status_code == 404 and said_yes(idea, old).status_code == 404 and said_yes(mitti, old).status_code == 404 and said_yes(wait, old).status_code == 200
v = pub('GET', G + planner.sign_review({'ws': 1, 'exp': int(time.time()) + 3600})).get_json(); assert {i['id'] for i in v['items']} == {draft, wait, mitti} and v['account'] is None, v   # two accounts: no name is better than a wrong one
r = member('POST', L, {'from': today.isoformat()}).get_json(); assert {i['id'] for i in r['items']} == {draft, wait, mitti}
# Other things we sign are not review links: a creator with an opt-in link sees such a blob in the address of the Facebook login, without any login here.
run("insert into creator_optins (workspace_id, code, consent_text, created_by, expires_at) values (1, 'abc', 'ok', 'u', now() + interval '3 days')")
blob = lambda u: urllib.parse.parse_qs(urllib.parse.urlsplit(u).query)['state'][0]
optin = blob(pub('GET', '/api/public/opt-in/abc/start').headers['Location'])
for t in (optin, blob(owner('GET', '/api/connect/instagram/start').get_json()['url']), common.sign({'t': 'mcp_code', 'ws': 1, 'cid': 'x'}), common.sign({'ws': 1, 'uid': 'u'})):
    assert pub('GET', G + t).status_code == 404 and pub('POST', f'{G}{t}/items/{wait}/decision', {'decision': 'approved'}).status_code == 404
assert back(tok).startswith('/settings/?error=')                                                                                                       # and a review link is not a Facebook login
assert Browser()('GET', '/api/connect/instagram/callback?' + urllib.parse.urlencode({'state': optin, 'error': 'x', 'error_description': 'Cancelled'})).headers['Location'] == '/creator-opt-in/abc?error=Cancelled'   # the opt-in flow is as before
# The photo of the account opens without a login, small and as our own copy.
f = Path(tempfile.mkdtemp()) / 'face.jpg'; Image.new('RGB', (900, 900), 'teal').save(f)
images.get = lambda u: f if u else None
r = pub('GET', f'{G}{tok}/account.jpg'); assert r.status_code == 200 and r.mimetype == 'image/jpeg' and Image.open(io.BytesIO(r.data)).size == (160, 160)
images.get = lambda u: None; assert pub('GET', f'{G}{tok}/account.jpg').status_code == 404
run("insert into bio_pages (workspace_id, ig_user_id, slug, photo) values (1, '100', 'chai', ?)", (f.read_bytes(),)); assert pub('GET', f'{G}{tok}/account.jpg').status_code == 200

# ---------- C7: a picture per post ----------
def url(im, kind='PNG', **x):
    buf = io.BytesIO(); im.save(buf, kind, **x); return f'data:image/{kind.lower()};base64,' + base64.b64encode(buf.getvalue()).decode()
ex = Image.Exif(); ex[0x0112] = 6; ex[0x010F] = 'SECRETCAMERA'                                # a phone photo lying on its side, with camera data
im = Image.new('RGB', (1600, 1200), 'red'); im.paste('blue', (0, 0, 800, 1200))
Q = f'{P}/{secret}/picture'
assert viewer('PUT', Q, {'image': url(im)}).status_code == 403 and other('PUT', Q, {'image': url(im)}).status_code == 404 and member('GET', Q).status_code == 404 and Browser()('GET', Q).status_code == 401
r = member('PUT', Q, {'image': url(im, 'JPEG', exif=ex, comment=b'SECRETNOTE', quality=95)}); pic = r.get_json()['picture']
assert r.status_code == 200 and pic.startswith(f'{Q}?v='), r.get_json()
r = member('GET', pic); got = Image.open(io.BytesIO(r.data))
assert r.mimetype == 'image/jpeg' and got.size == (720, 960) and got.getpixel((360, 40))[2] > 200 and got.getpixel((360, 920))[0] > 200 and not got.getexif() and b'SECRET' not in r.data and r.headers['Cache-Control'].startswith('private')
assert row('select width, height, workspace_id from post_pictures where item_id = ?', (secret,)) == {'width': 720, 'height': 960, 'workspace_id': 1}
w = Image.new('RGBA', (300, 200), (0, 0, 0, 0))                                                 # see-through becomes white, small stays small
time.sleep(0.01); new = member('PUT', Q, {'image': url(w, 'WEBP', lossless=True)}).get_json()['picture']; got = Image.open(io.BytesIO(member('GET', new).data)); assert new != pic and got.size == (300, 200) and got.getpixel((5, 5)) == (255, 255, 255)
for bad in (None, 'x', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,AAAA', 'data:image/png;base64,A', 'https://x.in/a.png', url(im, 'GIF')):
    assert member('PUT', Q, {'image': bad}).status_code == 400, bad
assert member('PUT', Q, {'image': 'data:image/png;base64,' + 'A' * (4 * 1024 * 1024)}).status_code == 413 and member('GET', new).status_code == 200
# The list has the address and never the picture itself.
r, sql = queries(lambda: member('GET', f'{P}?from={today}&to={today + timedelta(days=9)}')); items = {i['id']: i for i in r.get_json()['items']}
assert items[secret]['picture'] == new and items[draft]['picture'] is None and not any('jpeg' in s for s in sql) and 'picture_at' not in items[secret]
assert member('GET', f'{P}/{secret}').get_json()['picture'] == new == member('PUT', f'{P}/{secret}', {'title': 'Secret 2'}).get_json()['picture'] == api('POST', f'{P}/{secret}/status', body={'status': 'approved'})[1]['picture']
assert other('GET', Q).status_code == 404 and other('DELETE', Q).status_code == 404 and other('GET', f'{P}/{secret}').status_code == 404
# Under a link: only the pictures of its posts. The words and the picture were approved together: a member's new picture needs a new OK, an admin's does not.
t2 = member('POST', L, {'item_ids': [secret]}).get_json()['url'].split('t=')[1]
v = pub('GET', G + t2).get_json()['items'][0]; assert v['picture'].startswith(f'{G}{t2}/items/{secret}/picture?v=') and pub('GET', v['picture']).data[:2] == b'\xff\xd8' and pub('GET', f'{G}{tok}/items/{secret}/picture').status_code == 404
assert owner('PUT', Q, {'image': url(w)}).status_code == 200 and status(secret) == 'approved' and member('PUT', Q, {'image': url(w)}).status_code == 200 and status(secret) == 'in_review'
assert viewer('DELETE', Q).status_code == 403 and member('DELETE', Q).get_json() == {'ok': True} and member('GET', Q).status_code == 404 and member('GET', f'{P}/{secret}').get_json()['picture'] is None and member('DELETE', Q).status_code == 200
# Gone with the post, and 60 days after its date.
for i in (secret, draft, wait): assert member('PUT', f'{P}/{i}/picture', {'image': url(w)}).status_code == 200
owner('DELETE', f'{P}/{secret}'); assert row('select count(*) as n from post_pictures')['n'] == 2
run('update plan_items set date = ? where id = ?', (today - timedelta(days=60), draft)); run('update plan_items set date = ? where id = ?', (today - timedelta(days=59), wait))
assert jobs.run_task('planner.pictures') == {'task': 'planner.pictures', 'ok': True, 'note': ['1 picture deleted']} and [r['item_id'] for r in rows('select item_id from post_pictures')] == [wait]
run('delete from plan_items')

# ---------- C1: things to do, per account, with a link to the exact thing ----------
todo = lambda ws=1: api('GET', '/api/attention', ws=ws)[1]
pick = lambda kind, ws=1: [i for i in todo(ws)['items'] if i['kind'] == kind]
assert todo(2) == {'count': 0, 'waiting': {'200': 0}, 'items': []}, todo(2)
for n in range(7): dm(f'Question {n}', uid=f'q{n}', ago=20 - n)
dm('Kitna hai?', uid='m1', ig='101', ago=22); dm('Too late', uid='m2', ig='101', ago=30); dm('Hi', uid='o1', ig='200')
r = todo(); w = [i for i in r['items'] if i['kind'] == 'chat_waiting']
assert r['waiting'] == {'100': 7, '101': 1} and [(i['account'], i['text']) for i in w] == [('acct101', 'Kitna hai?')] + [('acct100', f'Question {n}') for n in range(5)], w      # least time first, 5 per account
assert todo(2)['waiting'] == {'200': 1} and w[0]['until'] < w[1]['until'] and w[0]['who'] == 'Someone'
run('update contacts set done_at = now()')
old_ = lambda i, h, t='updated_at': run(f'update plan_items set {t} = now() - make_interval(hours => ?) where id = ?', (h, i))
a1_, a2_, b1_ = plan('One'), plan('Two'), plan('Three', ig='101')
link = member('POST', L, {'item_ids': [a1_, a2_], 'send': True}).get_json()['url'].split('t=')[1]; link_b = member('POST', L, {'item_ids': [b1_], 'send': True}).get_json()['url'].split('t=')[1]
assert pick('plan_stuck') == [] and pick('client_answer') == []
run("update plan_comments set created_at = now() - interval '50 hours'"); [old_(i, 50) for i in (a1_, a2_, b1_)]
s = pick('plan_stuck'); assert [(i['account'], i['who'], i['count'], i['action']['href']) for i in s] == [('acct100', '2 posts wait for an OK', 2, '/planner/?send=1&ig=100'), ('acct101', '1 post waits for an OK', 1, '/planner/?send=1&ig=101')], s
assert s[0]['text'] == 'With your client since ' + attention.day_name((now - timedelta(hours=50)).astimezone(IST).date(), today)
for _ in range(2): member('POST', L, {'item_ids': [a1_, a2_], 'send': True})                                                                                      # sent again (two taps): quiet for two days, and one line in the history
assert [i['account'] for i in pick('plan_stuck')] == ['acct101'] and [r['body'] for r in rows('select body from plan_comments where item_id = ? order by id', (a1_,))] == ['draft -> in_review: sent for approval', 'in_review -> in_review: sent for approval']
# The client's answer shows at once, and goes when the team has reacted.
said_yes(b1_, link_b); said_yes(a1_, link, decision='changes', note='Add the price'); pub('POST', f'{G}{link}/items/{a2_}/comments', {'body': 'Can it go out earlier?', 'name': 'Priya'})
c = {i['who']: (i['account'], i['text'], i['action']['href']) for i in pick('client_answer')}
assert c == {'One': ('acct100', 'Your client asked for a change: Add the price', f'/planner/?open={a1_}&ig=100'), 'Two': ('acct100', 'Priya wrote: Can it go out earlier?', f'/planner/?open={a2_}&ig=100'),
             'Your client approved 1 post': ('acct101', 'Three', f'/planner/?open={b1_}&ig=101')}, c
member('POST', f'{P}/{a2_}/comments', {'body': 'Yes, Friday'}); member('POST', L, {'item_ids': [a1_], 'send': True}); old_(b1_, 25, 'approved_at'); assert pick('client_answer') == []
asks = lambda: [i['text'] for i in pick('client_answer')]
pub('POST', f'{G}{link}/items/{a2_}/comments', {'body': 'Thanks'}); assert asks() == ['Your client wrote: Thanks']; run("update plan_comments set created_at = now() - interval '6 days'"); assert asks() == ['Your client wrote: Thanks']
member('POST', L, {'item_ids': [a2_], 'send': True}); assert asks() == []                                                                                          # sending it again is an answer too
pub('POST', f'{G}{link}/items/{a2_}/comments', {'body': 'Hello?'}); assert asks() == ['Your client wrote: Hello?']; run("update plan_comments set created_at = now() - interval '8 days'"); assert asks() == []
owner('POST', f'{P}/{a2_}/status', {'status': 'changes', 'note': 'Bigger logo'}); assert pick('client_answer')[0]['text'] == 'Asha Verma asked for a change: Bigger logo'      # the team itself, not the client
run('delete from plan_items')
late = plan('Winter brew', 'approved', days=-3); plan('Older', days=-5); plan('Dream', 'idea', days=-3); plan('Poll', 'approved', days=-3, format='story'); plan('Clay', 'approved', ig='101', days=-2)
m = pick('plan_missed'); assert [(i['account'], i['who'], i['text'], i['count'], i['action']['href'].split('&')[0]) for i in m][0] == ('acct100', '2 posts did not go out', 'Winter brew and Older', 2, f'/planner/?open={late}') and m[1]['who'] == '1 post did not go out', m
run('delete from plan_items')
for i, (ig, t) in enumerate((('100', 'free followers here'), ('100', 'you idiot'), ('101', 'spam'), ('200', 'x'))):
    run("insert into comment_flags (workspace_id, ig_user_id, comment_id, text, created_at) values (?, ?, ?, ?, now() + make_interval(secs => ?))", (2 if ig == '200' else 1, ig, f'cf{i}', t, i))
assert [(i['account'], i['count'], i['text'], i['action']['href']) for i in pick('comments_flagged')] == [('acct100', 2, 'you idiot', '/automations/?tab=comments&ig=100'), ('acct101', 1, 'spam', '/automations/?tab=comments&ig=101')]
run('delete from dm_log'); logged('dm', 'failed', 10); logged('dm', 'failed', 551); logged('dm', 'failed', 10); logged('dm', 'failed', 10, ig='101', ago=1500)
f_ = pick('dm_failed'); assert [(i['account'], i['who'], i['count'], i['action']['href']) for i in f_] == [('acct100', '3 replies did not go out', 3, '/automations/?tab=rules&status=1&ig=100')] and 'other reasons' in f_[0]['text'], f_
run("insert into account_guard (workspace_id, ig_user_id, paused_until) values (1, '101', now() + interval '5 hours')"); assert [(i['account'], i['severity'], i['action']['href']) for i in pick('account_paused')] == [('acct101', 'bad', '/settings/')]
run("update ig_accounts set status = 'expired' where ig_user_id = '101'"); assert todo()['items'][0]['kind'] == 'account_problem' and todo()['items'][0]['account'] == 'acct101'
run("update ig_accounts set status = 'active' where ig_user_id = '101'"); run('delete from account_guard'); run('delete from comment_flags'); run('delete from dm_log')
for u, ig, kind, title, body in (('rivalchai', '100', 'post_spike', '@rivalchai: a reel is taking off', 'Posted 2026-12-20: views 3.4x their usual (21,000). https://x'), ('clayco', '101', 'collab', '@clayco: collab with @kiln', 'Posted')):
    run('insert into competitors (workspace_id, username, ig_user_id) values (1, ?, ?)', (u, ig))
    run("insert into alerts (workspace_id, module, kind, subject, ref, title, body, data) values (1, 'competitors', ?, ?, ?, ?, ?, '{}')", (kind, u, u, title, body))
assert [(i['account'], i['who'], i['text'], i['action']['href']) for i in pick('alerts_unseen')] == [('acct100', 'rivalchai has a reel that is taking off', '3.4 times their usual views', '/competitors/?ig=100'), ('acct101', 'clayco posted with @kiln', 'See what they did together', '/competitors/?ig=101')], pick('alerts_unseen')
cid = row("insert into inf_campaigns (workspace_id, name, brand) values (1, 'Diwali', 'acct101') returning id as x")['x']
did = row("insert into inf_deliverables (campaign_id, workspace_id, username, kind) values (?, 1, 'tara.eats', 'story') returning id as x", (cid,))['x']
run("insert into campaign_proofs (workspace_id, deliverable_id, username, jpeg) values (1, ?, 'tara.eats', 'x')", (did,)); run("insert into creators (username, raw) values ('tara.eats', '{\"name\": \"Tara Menon\"}')")
assert [(i['account'], i['who'], i['action']['href']) for i in pick('proofs_waiting')] == [('acct101', 'Tara Menon sent a screenshot', f'/campaigns/?id={cid}')]
# A report is due: more than one account (or an agency), numbers for the month, nothing sent, and a habit of sending or the first ten days.
month = reports.last_month(); start, end = reports.bounds(month); before = reports.last_month(start)
assert pick('report_due') == []
for ig in ('100', '101'): run('insert into account_daily (workspace_id, ig_user_id, date, followers, views) values (1, ?, ?, 10, 5)', (ig, start + timedelta(days=3)))
def report(ig, month, gone=None, days=5, opens=0):
    return row("insert into client_reports (workspace_id, ig_user_id, month, sections, data, nonce, expires_at, revoked_at, opens) values (1, ?, ?, '{metrics}', '{}', 'n', now() + make_interval(days => ?), ?, ?) returning id as x", (ig, month, days, gone, opens))['x']
report('101', before); d_ = [(i['account'], i['who'], i['action']['href']) for i in pick('report_due')]; name = start.strftime('%B')
assert ('acct101', f'{name} report for Mitti Pottery', f'/reports/?ig=101&month={month}') in d_ and len(d_) == (2 if today.day <= 10 else 1), d_
report('101', month, gone=now); assert 'acct101' in [i['account'] for i in pick('report_due')]                # turned off does not count
rep = report('101', month, days=-1); assert 'acct101' not in [i['account'] for i in pick('report_due')]        # expired does
run("insert into account_daily (workspace_id, ig_user_id, date, followers) values (2, '200', ?, 10)", (start,)); run("insert into client_reports (workspace_id, ig_user_id, month, sections, data, nonce, expires_at) values (2, '200', ?, '{metrics}', '{}', 'n', now())", (before,))
assert pick('report_due', 2) == []; run("update workspaces set persona = 'smm' where id = 2"); assert [i['account'] for i in pick('report_due', 2)] == ['acct200']                 # one account: only for people who work for clients
# A part that cannot be read never looks like "all clear".
real = planner.last_moves; planner.last_moves = lambda *a: 1 / 0
with contextlib.redirect_stdout(io.StringIO()): r = todo()
planner.last_moves = real; assert r['incomplete'] is True and r['items'] and 'incomplete' not in todo()

# ---------- C10 and C8 ----------
for u, at_, score in (('acct101', now - timedelta(days=9), 57), ('acct101', now, 64), ('acct101', now - timedelta(days=30), 40)):
    run('insert into audit_runs (workspace_id, username, at, data) values (1, ?, ?, ?)', (u, at_, json.dumps({'overall_score': score})))
run("insert into audit_runs (workspace_id, username, at, data) values (2, 'acct101', now(), '{\"overall_score\": 5}')")
w1 = plan('Wait', 'in_review', ig='101'); plan('Wait 2', 'in_review', ig='101'); plan('Draft', ig='101'); old_(w1, 70)
(s, c), sql = queries(lambda: api('GET', '/api/clients')); one, two = c['clients']
assert s == 200 and len(sql) == 4 and c['month'] == month and list(one) == list(two) == ['ig', 'username', 'name', 'picture', 'report', 'waiting_posts', 'score'], (c, len(sql))
assert (one['ig'], one['name'], one['report'], one['waiting_posts'], one['score']) == ('100', 'Chai & Code', {'state': 'none'}, {'count': 0, 'since': None}, None), one
assert two['report'] == {'state': 'sent', 'id': rep, 'sent_at': two['report']['sent_at'], 'opens': 0, 'last_open_at': None, 'url': None}, two                      # the link has expired
assert two['waiting_posts']['count'] == 2 and 69 < (now - datetime.fromisoformat(two['waiting_posts']['since'])).total_seconds() / 3600 < 71 and (two['score']['score'], two['score']['previous']) == (64, 57), two
new = report('101', month, opens=4); report('101', month, gone=now, opens=9); two = api('GET', '/api/clients')[1]['clients'][1]; assert two['report']['id'] == new and two['report']['opens'] == 4 and two['report']['url'].startswith('https://flow.test/client-report/?t=')
plan('No account yet', 'in_review', ig=None, ws=2); assert other('GET', '/api/clients').get_json()['clients'][0]['waiting_posts']['count'] == 1 and api('GET', '/api/clients')[1]['clients'][0]['waiting_posts']['count'] == 0
assert [x['ig'] for x in other('GET', '/api/clients').get_json()['clients']] == ['200'] and other('GET', '/api/clients').get_json()['clients'][0]['score'] is None and Browser()('GET', '/api/clients').status_code == 401
v = member('GET', f'/api/reports/preview?ig=100&month={month}&sections=metrics,posts').get_json()                                                                    # C8
assert v['sections'] == ['metrics', 'posts'] and set(v) == {'month', 'username', 'name', 'picture', 'followers', 'running', 'through', 'sections', 'metrics', 'posts', 'summary'} and v['metrics']['days_saved'] == 1 and v['metrics']['previous'] is None, v

# ---------- a profile check that fails does not use up one of the day ----------
left = lambda: api('GET', '/api/audits')[1]['left_today']
engine.fetch_all = engine.fetch = lambda *a, **k: {'error': {'message': 'Invalid user id', 'code': 110}}
n = left(); assert member('POST', '/api/audits', {'handle': 'ghost'}).status_code == 502 and left() == n == audits.daily_cap() - 1                                    # the one counted is the saved check from above
print('simplify database test OK')
