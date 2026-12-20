"""Connect Instagram accounts to a workspace with Meta's Unified login (Facebook Login for Business + config_id).

Meta no longer offers "API setup with Instagram login" for newer apps; this app uses Unified login (Meta app ->
Instagram -> API setup with Unified login, config "Instagram API (unified login)", Instagram Login Compatible).
Flow: /api/connect/instagram/start (signed in) -> facebook.com/dialog/oauth?config_id=... (the person picks their
Instagram account) -> /api/connect/instagram/callback (public; signed `state` names the workspace and user)
-> code -> system-user token for their portfolio (never expires) -> /me/assigned_instagram_accounts -> each account's
profile -> saved encrypted in ig_accounts -> subscribed to webhooks (comments, messages).
On graph.facebook.com the account `id` is the professional account id that webhooks and messaging use.
Env: META_APP_ID, META_LOGIN_CONFIG_ID (defaults below), IG_APP_SECRET, TOKEN_KEY. Pattern from openreply (MIT).
"""
import json, secrets, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, redirect, request
from .common import base_url, decrypt, encrypt, env, row, rows, run, sign, unsign

bp = Blueprint('connections', __name__)
APP_ID, CONFIG_ID = '1472127644399406', '1478281450486208'  # 'Flowingo connect': Instagram only, no ads


def app_id():
    return env('META_APP_ID', APP_ID)


def secret():
    return env('IG_APP_SECRET')


def graph_url(path, **q):
    return f"https://graph.facebook.com/{env('GRAPH_VERSION', 'v25.0')}/{path}" + ('?' + urllib.parse.urlencode(q) if q else '')


def http(url, data=None, token=None, method=None):
    """GET, or POST JSON when data is given -> (json, error message or None)."""
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    body = None
    if data is not None:
        body, headers['Content-Type'] = json.dumps(data).encode(), 'application/json'
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=headers, method=method), timeout=30) as r:
            return json.load(r), None
    except urllib.error.HTTPError as e:
        try:
            err = json.load(e)
        except Exception:
            err = {}
        msg = (err.get('error') or {}).get('message') if isinstance(err.get('error'), dict) else None
        return err, msg or f'HTTP {e.code}'
    except Exception as e:
        return {}, str(e)


def redirect_uri():
    return base_url() + '/api/connect/instagram/callback'


def ready():
    return bool(secret() and env('TOKEN_KEY'))


@bp.get('/api/connect/instagram/start')
def start():
    if g.role == 'viewer':
        return jsonify(error='Viewers cannot connect accounts.'), 403
    if not ready():
        return jsonify(error='Instagram connect is not set up yet (IG_APP_SECRET / TOKEN_KEY).'), 503
    state = sign({'ws': g.ws, 'uid': g.user['id'], 'n': secrets.token_hex(8), 'r': redirect_uri()})
    q = {'client_id': app_id(), 'config_id': env('META_LOGIN_CONFIG_ID', CONFIG_ID), 'redirect_uri': redirect_uri(),
         'response_type': 'code', 'override_default_response_type': 'true', 'prompt': 'login', 'state': state}
    return {'url': 'https://www.facebook.com/dialog/oauth?' + urllib.parse.urlencode(q)}


def _back(**q):
    return redirect('/settings/?' + urllib.parse.urlencode(q))


def token_expiry(token):
    """Unified tokens are system-user tokens; debug_token says if/when one expires (0 = never)."""
    d, err = http(graph_url('debug_token', input_token=token, access_token=f'{app_id()}|{secret()}'))
    exp = ((d or {}).get('data') or {}).get('expires_at')
    return datetime.fromtimestamp(exp, timezone.utc) if exp else None


WEBHOOK_FIELDS = ['comments', 'messages', 'messaging_postbacks', 'messaging_seen', 'story_insights', 'mentions', 'live_comments']


def subscribe(ig_id, token):
    res, err = http(graph_url(f'{ig_id}/subscribed_apps'), {'subscribed_fields': WEBHOOK_FIELDS}, token)
    return bool(res.get('success')), err


@bp.get('/api/connect/instagram/callback')
def callback():
    st = unsign(request.args.get('state', ''))
    if not st:
        return _back(error='This connect link expired. Try again.')
    if st.get('mode') == 'optin':
        from . import optin
        if request.args.get('error'):
            return redirect(f"/creator-opt-in/{urllib.parse.quote(st.get('code', ''))}?" +
                            urllib.parse.urlencode({'error': request.args.get('error_description') or 'Connect was cancelled.'}))
        return optin.complete_callback(st, request.args.get('code', ''))
    if request.args.get('error'):
        return _back(error=request.args.get('error_description') or 'Connect was cancelled.')
    tok, err = http(graph_url('oauth/access_token', client_id=app_id(), client_secret=secret(),
                              redirect_uri=st['r'], code=request.args.get('code', '')))
    if err or not tok.get('access_token'):
        return _back(error='Meta did not accept the login: ' + (err or 'no token'))
    token = tok['access_token']
    accts, err = http(graph_url('me/assigned_instagram_accounts', fields='id,username'), token=token)
    ids = [a['id'] for a in (accts.get('data') or []) if a.get('id')]
    if err or not ids:
        return _back(error='No Instagram account was picked. Connect again and choose your Instagram account.' + (f' ({err})' if err else ''))
    expires, done = token_expiry(token), []
    for ig_id in ids:
        p, err = http(graph_url(ig_id, fields='id,username,name,profile_picture_url,followers_count'), token=token)
        if err:
            continue
        sub_ok, _ = subscribe(ig_id, token)
        run('insert into ig_accounts (workspace_id, ig_user_id, username, name, picture, account_type, token_enc, token_expires_at, '
            'scopes, connected_by, refreshed_at, status) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), ?) '
            'on conflict (workspace_id, ig_user_id) do update set username = excluded.username, name = excluded.name, '
            'picture = excluded.picture, token_enc = excluded.token_enc, token_expires_at = excluded.token_expires_at, '
            'scopes = excluded.scopes, connected_by = excluded.connected_by, refreshed_at = now(), status = excluded.status',
            (st['ws'], str(ig_id), p.get('username'), p.get('name'), p.get('profile_picture_url'), 'unified',
             encrypt(token), expires, 'webhooks:' + ('on' if sub_ok else 'off'), st['uid'] if len(st['uid']) == 36 else None, 'active'))
        done.append(p.get('username') or ig_id)
    if not done:
        return _back(error='Could not read the picked Instagram account.')
    return _back(connected=','.join(done))


@bp.get('/api/connections')
def connections():
    return {'accounts': rows('select ig_user_id, username, name, picture, account_type, scopes, token_expires_at, '
                             'connected_at, refreshed_at, status from ig_accounts where workspace_id = ? order by connected_at', (g.ws,)),
            'ready': ready()}


@bp.delete('/api/connections/<ig_user_id>')
def disconnect(ig_user_id):
    if g.role not in ('owner', 'admin'):
        return jsonify(error='Only owner or admin can disconnect accounts.'), 403
    run('delete from ig_accounts where workspace_id = ? and ig_user_id = ?', (g.ws, ig_user_id))
    return {'ok': True}


def token_for(workspace_id, ig_user_id):
    """Decrypted token for an account in a workspace, or None."""
    r = row("select token_enc from ig_accounts where workspace_id = ? and ig_user_id = ? and status = 'active'", (workspace_id, ig_user_id))
    return decrypt(r['token_enc']) if r else None


def check_all():
    """Daily check: mark accounts whose token expired or was revoked. Unified tokens cannot be refreshed; the
    person reconnects. Returns [(username, status)]."""
    out = []
    for a in rows("select workspace_id, ig_user_id, username, token_enc from ig_accounts where status = 'active'"):
        _, err = http(graph_url(a['ig_user_id'], fields='id'), token=decrypt(a['token_enc']))
        status = 'active' if not err else 'expired'
        if status != 'active':
            run("update ig_accounts set status = 'expired' where workspace_id = ? and ig_user_id = ?", (a['workspace_id'], a['ig_user_id']))
        out.append((a['username'], status if not err else f'expired: {err}'))
        time.sleep(0.2)
    return out


if __name__ == '__main__':
    if sys.argv[1:] == ['check']:
        for u, s in check_all():
            print(u, s)
    else:
        print('usage: python -m modules.connections check')
