"""Login (Supabase Auth: Google, Facebook), workspaces, members, invite-only access.

The browser signs in with supabase-js and sends its access token as `Authorization: Bearer` (or the `fg_at` cookie,
for <img> and downloads). We check the token with Supabase (GET /auth/v1/user, cached 5 min) and find the user's
workspace. Invite-only: a user gets in only if they are a member, have an invite for their email, or are in OWNER_EMAILS.
"""
import hmac, json, threading, time, urllib.request
from flask import Blueprint, g, jsonify, redirect, request
from .common import env, row, rows, run

bp = Blueprint('auth', __name__)
_cache, _lock = {}, threading.Lock()
ROLES = ('owner', 'admin', 'member', 'viewer')
PERSONAS = ('brand', 'agency', 'creator', 'smm')


def enabled():
    return bool(env('SUPABASE_URL') and env('SUPABASE_ANON_KEY'))


def token_from_request():
    h = request.headers.get('Authorization', '')
    return h[7:].strip() if h.startswith('Bearer ') else request.cookies.get('fg_at', '')


def verify(token):
    """Supabase access token -> {id, email, name, avatar} or None."""
    if not token:
        return None
    with _lock:
        hit = _cache.get(token)
        if hit and hit[0] > time.time():
            return hit[1]
    req = urllib.request.Request(env('SUPABASE_URL').rstrip('/') + '/auth/v1/user',
                                 headers={'apikey': env('SUPABASE_ANON_KEY'), 'Authorization': 'Bearer ' + token})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            u = json.load(r)
    except Exception:
        u = None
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


@bp.get('/api/login')
def legacy_login():
    key = request.args.get('key', '').strip()  # pasted keys often carry a space or newline
    want = (env('DASHBOARD_KEY') or '').strip()
    if not (want and hmac.compare_digest(key.encode(), want.encode())):
        return redirect('/login/#error_description=That+dashboard+key+is+not+right.')
    r = redirect('/')
    r.set_cookie('fg_key', key, max_age=31536000, httponly=True, secure=request.is_secure, samesite='Lax')
    return r


@bp.post('/api/logout')
def logout():
    """Clear both login cookies (fg_key is httponly, so the browser can't drop it itself)."""
    r = jsonify(ok=True)
    for c in ('fg_key', 'fg_at'):
        r.delete_cookie(c, path='/', secure=request.is_secure, samesite='Lax')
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
    user = verify(token_from_request()) if enabled() else None
    if not user and legacy_ok():
        g.user, g.ws, g.role = {'id': 'legacy-owner', 'email': '', **legacy_face()}, 1, 'owner'
        g.memberships = [{'workspace_id': 1, 'role': 'owner', 'name': 'Flowingo', 'persona': 'agency'}]
        return None
    if not user:
        return jsonify(error='Sign in first.', code='signin'), 401
    ms = memberships(user)
    if not ms:
        return jsonify(error='Flowingo is invite-only right now. Ask the workspace owner to invite ' + user['email'] + '.',
                       code='invite_only', email=user['email']), 403
    want = request.headers.get('X-Workspace') or request.cookies.get('fg_ws')
    cur = next((m for m in ms if str(m['workspace_id']) == str(want)), ms[0])
    g.user, g.ws, g.role, g.memberships = user, cur['workspace_id'], cur['role'], ms
    return None


def need(*roles):
    if g.get('role') not in roles:
        return jsonify(error='Only ' + ' or '.join(roles) + ' can do this.'), 403
    return None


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
