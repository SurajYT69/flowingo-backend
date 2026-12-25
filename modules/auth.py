"""Login (Supabase Auth: Google, Facebook), workspaces, members, invite-only access.

Google sends the browser back with an access token (works about an hour) and a refresh token. The login page posts both here once:
POST /api/auth/session   {access_token, refresh_token, expires_in} checks the access token with Supabase, then keeps both in cookies the page cannot read
POST /api/auth/refresh   trades the refresh token for a new pair. 401 + cleared cookies when Supabase refuses it, 503 + kept cookies when Supabase does not answer
POST /api/logout         ends the session at Supabase and clears every login cookie
Cookies: fg_at = access token, sent with every request; fg_rt = refresh token, sent only to /api/auth, 60 days from the last renewal.
Every request: the token (cookie, or `Authorization: Bearer`) is checked with Supabase (GET /auth/v1/user, cached 5 min) and we find the user's
workspace. Invite-only: a user gets in only if they are a member, have an invite for their email, or are in OWNER_EMAILS.
Tokens are never logged and never part of an answer.
"""
import hmac, json, re, threading, time, urllib.error, urllib.request
from flask import Blueprint, g, jsonify, redirect, request
from .common import _unb64, env, refuse, row, rows, run

bp = Blueprint('auth', __name__)
_cache, _lock = {}, threading.Lock()
ROLES = ('owner', 'admin', 'member', 'viewer')
PERSONAS = ('brand', 'agency', 'creator', 'smm')


def enabled():
    return bool(env('SUPABASE_URL') and env('SUPABASE_ANON_KEY'))


def token_from_request():
    h = request.headers.get('Authorization', '')
    return h[7:].strip() if h.startswith('Bearer ') else request.cookies.get('fg_at', '')


class NoAnswer(Exception):
    """Supabase could not be reached. That says nothing about the login, so nobody is signed out for it."""


def token_ok(t):
    """Looks like a token: safe to put into a header or a cookie."""
    return isinstance(t, str) and bool(re.fullmatch(r'[\w.~+/=-]{1,8000}', t, re.A))


def supabase(path, body=None, token=None, timeout=10):
    """One call to Supabase Auth -> its answer, or None when it refuses. Raises NoAnswer when it is down, busy or unreachable."""
    headers = {'apikey': env('SUPABASE_ANON_KEY'), 'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + token} if token else {})}
    req = urllib.request.Request(env('SUPABASE_URL').rstrip('/') + '/auth/v1/' + path, data=None if body is None else json.dumps(body).encode(), headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
        d = json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        if 400 <= e.code < 500 and e.code not in (408, 425, 429):
            return None
        raise NoAnswer from None
    except (OSError, ValueError):
        raise NoAnswer from None
    if not isinstance(d, dict):
        raise NoAnswer
    return d


def verify(token):
    """Supabase access token -> {id, email, name, avatar}, or None when it cannot be accepted now."""
    try:
        return user_of(token)
    except NoAnswer:
        return None


def user_of(token):
    """Like verify, but tells a refused token (None) from a check that could not be made (NoAnswer)."""
    if not token_ok(token):
        return None
    with _lock:
        hit = _cache.get(token)
        if hit and hit[0] > time.time():
            return hit[1]
    u = supabase('user', token=token)
    user = None
    if u and u.get('id') and u.get('email'):
        meta = u.get('user_metadata') or {}
        user = {'id': u['id'], 'email': u['email'].lower(), 'name': meta.get('full_name') or meta.get('name') or '',
                'avatar': meta.get('avatar_url') or meta.get('picture') or ''}
    with _lock:
        if len(_cache) > 5000:
            _cache.clear()
        _cache[token] = (time.time() + (300 if user else 30), user)
    return user


def memberships(user):
    """The user's workspaces; accepts pending invites and bootstraps owners on first sign-in."""
    ms = rows('select m.workspace_id, m.role, w.name, w.persona from members m join workspaces w on w.id = m.workspace_id '
              'where m.user_id = ? order by m.workspace_id', (user['id'],))
    if ms:
        return ms
    owners = [e.strip().lower() for e in env('OWNER_EMAILS').split(',') if e.strip()]
    if user['email'] in owners:
        run('insert into members (workspace_id, user_id, email, role, name, avatar) values (1, ?, ?, ?, ?, ?) on conflict do nothing',
            (user['id'], user['email'], 'owner', user['name'], user['avatar']))
    for inv in rows('select workspace_id, role from invites where lower(email) = ? and accepted_at is null', (user['email'],)):
        run('insert into members (workspace_id, user_id, email, role, name, avatar) values (?, ?, ?, ?, ?, ?) on conflict do nothing',
            (inv['workspace_id'], user['id'], user['email'], inv['role'], user['name'], user['avatar']))
        run('update invites set accepted_at = now() where workspace_id = ? and lower(email) = ?', (inv['workspace_id'], user['email']))
    return rows('select m.workspace_id, m.role, w.name, w.persona from members m join workspaces w on w.id = m.workspace_id '
                'where m.user_id = ? order by m.workspace_id', (user['id'],))


def legacy_ok():
    """Old dashboard key cookie (fg_key = DASHBOARD_KEY). Kept until the new login page ships; acts as the owner."""
    want, got = (env('DASHBOARD_KEY') or '').strip(), request.cookies.get('fg_key', '').strip()
    return bool(want) and hmac.compare_digest(got.encode(), want.encode())


# ---------- the login cookies ----------

RENEW_DAYS = 60
RT_PATH = '/api/auth'  # the refresh token goes nowhere else


def cookie(path='/'):
    """HttpOnly: no script on the page can read it. Secure everywhere except plain http on this computer."""
    local = (request.host or '').rsplit(':', 1)[0].strip('[]') in ('localhost', '127.0.0.1', '::1')
    return {'path': path, 'httponly': True, 'samesite': 'Lax', 'secure': request.is_secure or not local}


def from_elsewhere():
    """A form or script on another website: it must not sign anybody in or out."""
    return request.headers.get('Sec-Fetch-Site') == 'cross-site'


def seconds_left(token, told=None):
    """How long an access token still works: its own expiry, else what Supabase said."""
    try:
        left = int(json.loads(_unb64(token.split('.')[1]))['exp'] - time.time())
    except Exception:
        left = int(told) if str(told).isdigit() else 3600
    return max(1, min(left, 7 * 86400))


def private(r, status=200):
    r = jsonify(**r)
    r.status_code = status
    r.headers['Cache-Control'] = 'no-store'
    return r


def signed_in(access, refresh, told=None):
    r = private({'ok': True})
    r.set_cookie('fg_at', access, max_age=seconds_left(access, told), **cookie())
    if refresh:
        r.set_cookie('fg_rt', refresh, max_age=RENEW_DAYS * 86400, **cookie(RT_PATH))
    else:  # an older one may belong to somebody else who used this browser
        r.delete_cookie('fg_rt', **cookie(RT_PATH))
    return r


def no_answer():
    return private({'error': 'We could not check your sign-in right now. Try again in a minute.', 'code': 'signin_check'}, 503)


@bp.post('/api/auth/session')
def start_session():
    """After Google: check the access token, then keep both tokens in cookies. Works for people without an invite too: /api/me tells them whom to ask."""
    if from_elsewhere():
        return private({'error': 'Sign in on the Flowingo page.'}, 403)
    if not enabled():
        return private({'error': 'Google sign-in is not set up on this server.'}, 503)
    b = request.get_json(silent=True)
    b = b if isinstance(b, dict) else {}
    access, refresh = b.get('access_token'), b.get('refresh_token')
    if not token_ok(access) or (refresh and not token_ok(refresh)):
        return private({'error': 'The sign-in did not come through. Try again.', 'code': 'signin'}, 400)
    try:
        user = user_of(access)
    except NoAnswer:
        return no_answer()
    if not user:
        return private({'error': 'Your sign-in was not accepted or has run out. Try again.', 'code': 'signin'}, 401)
    return signed_in(access, refresh, b.get('expires_in'))


@bp.post('/api/auth/refresh')
def renew_session():
    if from_elsewhere():
        return private({'error': 'Sign in on the Flowingo page.'}, 403)
    refresh = request.cookies.get('fg_rt', '')
    if not refresh or not enabled():
        return private({'error': 'Sign in first.', 'code': 'signin'}, 401)
    try:
        new = supabase('token?grant_type=refresh_token', {'refresh_token': refresh}) if token_ok(refresh) else None
    except NoAnswer:
        return no_answer()
    if new is None:  # ended, used up or taken back: this sign-in is over
        r = private({'error': 'Your sign-in has run out. Sign in again.', 'code': 'signin'}, 401)
        r.delete_cookie('fg_at', **cookie())
        r.delete_cookie('fg_rt', **cookie(RT_PATH))
        return r
    if not (token_ok(new.get('access_token')) and token_ok(new.get('refresh_token'))):
        return no_answer()
    return signed_in(new['access_token'], new['refresh_token'], new.get('expires_in'))


@bp.get('/api/login')
def legacy_login():
    key = request.args.get('key', '').strip()  # pasted keys often carry a space or newline
    want = (env('DASHBOARD_KEY') or '').strip()
    if not (want and hmac.compare_digest(key.encode(), want.encode())):
        return redirect('/login/#error_description=That+access+key+is+not+right')
    r = redirect('/')
    r.set_cookie('fg_key', key, max_age=31536000, **cookie())
    return r


@bp.post('/api/logout')
def logout():
    """Also works when the login has already run out. Supabase ends the session too, so a copied refresh token is worth nothing."""
    if from_elsewhere():
        return private({'error': 'Sign out on the Flowingo page.'}, 403)
    access = request.cookies.get('fg_at', '')
    if enabled() and token_ok(access):
        with _lock:
            _cache.pop(access, None)
        try:
            supabase('logout?scope=local', {}, token=access, timeout=5)
        except NoAnswer:
            pass
    r = private({'ok': True})
    for name, path in (('fg_key', '/'), ('fg_at', '/'), ('fg_rt', RT_PATH)):
        r.delete_cookie(name, **cookie(path))
    return r


_FACE = {}


def legacy_face():
    """Name and photo for the dashboard-key session: the workspace owner's own (read once), not a generic label."""
    if 'v' not in _FACE:
        try:
            m = row("select name, avatar from members where workspace_id = 1 and role = 'owner' order by joined_at limit 1") or {}
        except Exception:
            m = {}
        _FACE['v'] = {'name': m.get('name') or 'Owner', 'avatar': m.get('avatar') or ''}
    return _FACE['v']


def gate():
    """Run before every protected request. Sets g.user, g.ws, g.role. Returns a response to stop, or None."""
    user, answered = None, True
    if enabled():
        try:
            user = user_of(token_from_request())
        except NoAnswer:
            answered = False
    if not user and legacy_ok():
        g.user, g.ws, g.role = {'id': 'legacy-owner', 'email': '', **legacy_face()}, 1, 'owner'
        w = row('select name, persona from workspaces where id = 1') or {}  # as saved: the switch in Settings changes it
        g.memberships = [{'workspace_id': 1, 'role': 'owner', 'name': w.get('name') or 'Flowingo', 'persona': w.get('persona') or 'agency'}]
        return None
    if not answered:  # not a 401: that would send people to the login page and lose what they typed
        return no_answer()
    if not user:
        return jsonify(error='Sign in first.', code='signin'), 401
    ms = memberships(user)
    if not ms:
        return jsonify(error='Flowingo is by invite for now. Ask the owner of your team to invite ' + user['email'] + '.',
                       code='invite_only', email=user['email']), 403
    want = request.headers.get('X-Workspace') or request.cookies.get('fg_ws')
    cur = next((m for m in ms if str(m['workspace_id']) == str(want)), ms[0])
    g.user, g.ws, g.role, g.memberships = user, cur['workspace_id'], cur['role'], ms
    return None


def need(*roles):
    return None if g.get('role') in roles else refuse('an owner or admin' if 'admin' in roles else 'the owner')


@bp.get('/api/public/config')
def public_config():
    """What the browser needs to start a login. The anon key is public by design (RLS keeps tables closed)."""
    return {'supabase_url': env('SUPABASE_URL'), 'supabase_anon_key': env('SUPABASE_ANON_KEY'), 'auth': enabled(),
            'providers': [p for p in env('AUTH_PROVIDERS', 'google').split(',') if p]}


@bp.get('/api/me')
def me():
    if not g.get('user'):  # local without Supabase config
        return {'user': None, 'auth': False}
    mods = rows('select module, enabled from workspace_modules where workspace_id = ?', (g.ws,))
    return {'user': g.user, 'auth': enabled(), 'workspace': next(m for m in g.memberships if m['workspace_id'] == g.ws),
            'workspaces': g.memberships, 'role': g.role, 'modules': {m['module']: bool(m['enabled']) for m in mods}}


@bp.post('/api/workspace')
def update_workspace():
    if (stop := need('owner', 'admin')):
        return stop
    b = request.get_json(silent=True) or {}
    if b.get('name'):
        run('update workspaces set name = ? where id = ?', (str(b['name'])[:80], g.ws))
    if b.get('persona') in PERSONAS:
        run('update workspaces set persona = ? where id = ?', (b['persona'], g.ws))
    return row('select id, name, persona from workspaces where id = ?', (g.ws,))


@bp.get('/api/members')
def members():
    return {'members': rows('select user_id, email, role, name, avatar, joined_at from members where workspace_id = ? order by joined_at', (g.ws,)),
            'invites': rows('select email, role, invited_by, created_at from invites where workspace_id = ? and accepted_at is null order by created_at', (g.ws,)),
            'me': g.user['id'], 'role': g.role}


@bp.post('/api/invites')
def invite():
    if (stop := need('owner', 'admin')):
        return stop
    b = request.get_json(silent=True) or {}
    email = str(b.get('email', '')).strip().lower()
    role = b.get('role') if b.get('role') in ('admin', 'member', 'viewer') else 'member'
    if '@' not in email or len(email) > 200:
        return jsonify(error='Enter a valid email.'), 400
    if row('select 1 as x from members where workspace_id = ? and lower(email) = ?', (g.ws, email)):
        return jsonify(error=email + ' is already a member.'), 400
    run('insert into invites (workspace_id, email, role, invited_by) values (?, ?, ?, ?) '
        'on conflict (workspace_id, email) do update set role = excluded.role, accepted_at = null', (g.ws, email, role, g.user['email']))
    return {'ok': True, 'email': email, 'role': role}


@bp.delete('/api/invites/<path:email>')
def cancel_invite(email):
    if (stop := need('owner', 'admin')):
        return stop
    run('delete from invites where workspace_id = ? and lower(email) = ? and accepted_at is null', (g.ws, email.lower()))
    return {'ok': True}


@bp.put('/api/members/<uid>')
def change_role(uid):
    if (stop := need('owner')):
        return stop
    role = (request.get_json(silent=True) or {}).get('role')
    if role not in ('admin', 'member', 'viewer'):
        return jsonify(error='Role must be admin, member or viewer.'), 400
    if uid == g.user['id']:
        return jsonify(error="You can't change your own role."), 400
    if row("select 1 as x from members where workspace_id = ? and user_id = ? and role = 'owner'", (g.ws, uid)):
        return jsonify(error="The owner's role can't be changed here."), 400
    run('update members set role = ? where workspace_id = ? and user_id = ?', (role, g.ws, uid))
    return {'ok': True, 'role': role}


@bp.delete('/api/members/<uid>')
def remove_member(uid):
    if (stop := need('owner')):
        return stop
    if uid == g.user['id']:
        return jsonify(error="You can't remove yourself."), 400
    if row("select 1 as x from members where workspace_id = ? and user_id = ? and role = 'owner'", (g.ws, uid)):
        return jsonify(error="The owner can't be removed."), 400
    run('delete from members where workspace_id = ? and user_id = ?', (g.ws, uid))
    return {'ok': True}
