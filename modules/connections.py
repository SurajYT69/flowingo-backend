"""Connect Instagram accounts to a workspace with Meta's Unified login (Facebook Login for Business + config_id).

Meta no longer offers "API setup with Instagram login" for newer apps; this app uses Unified login (Meta app ->
Instagram -> API setup with Unified login, config "Instagram API (unified login)", Instagram Login Compatible).
Flow: /api/connect/instagram/start?from=home|settings (signed in) -> facebook.com/dialog/oauth?config_id=... (the person picks their
Instagram account) -> /api/connect/instagram/callback (public; signed `state` names the workspace, the user and where they started)
-> code -> system-user token for their portfolio (never expires) -> /me/assigned_instagram_accounts -> each account's
profile -> saved encrypted in ig_accounts -> subscribed to webhooks (comments, messages) -> back to / or /settings/ with ?connected= or ?error=.
On graph.facebook.com the account `id` is the professional account id that webhooks and messaging use.
Env: META_APP_ID, META_LOGIN_CONFIG_ID (defaults below), IG_APP_SECRET, TOKEN_KEY. Pattern from openreply (MIT).
"""
import json, secrets, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone
from flask import Blueprint, g, jsonify, redirect, request
from .common import base_url, decrypt, encrypt, env, refuse, row, rows, run, sign, unsign

bp = Blueprint('connections', __name__)
APP_ID, CONFIG_ID = '1472127644399406', '1478281450486208'  # 'Flowingo connect': Instagram only, no ads
LANDING = {'home': '/', 'settings': '/settings/'}  # the only two places the browser can come back to


def app_id():
    return env('META_APP_ID', APP_ID)


def secret():
    return env('IG_APP_SECRET')


def graph_url(path, **q):
    return f"https://graph.facebook.com/{env('GRAPH_VERSION', 'v25.0')}/{path}" + ('?' + urllib.parse.urlencode(q) if q else '')


def http(url, data=None, token=None, method=None, timeout=30):
    """GET, or POST JSON when data is given -> (json, error message or None)."""
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    body = None
    if data is not None:
        body, headers['Content-Type'] = json.dumps(data).encode(), 'application/json'
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=body, headers=headers, method=method), timeout=timeout) as r:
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
        return refuse()
    if not ready():
        return jsonify(error='Instagram connect is not set up yet (IG_APP_SECRET / TOKEN_KEY).'), 503
    back = request.args.get('from')
    state = sign({'ws': g.ws, 'uid': g.user['id'], 'n': secrets.token_hex(8), 'r': redirect_uri(), 'from': back if back in LANDING else 'settings'})
    q = {'client_id': app_id(), 'config_id': env('META_LOGIN_CONFIG_ID', CONFIG_ID), 'redirect_uri': redirect_uri(),
         'response_type': 'code', 'override_default_response_type': 'true', 'prompt': 'login', 'state': state}
    return {'url': 'https://www.facebook.com/dialog/oauth?' + urllib.parse.urlencode(q)}


def _back(st, **q):
    return redirect(LANDING.get((st or {}).get('from'), '/settings/') + '?' + urllib.parse.urlencode(q))


def token_expiry(token):
    """Unified tokens are system-user tokens; debug_token says if/when one expires (0 = never)."""
    d, err = http(graph_url('debug_token', input_token=token, access_token=f'{app_id()}|{secret()}'))
    exp = ((d or {}).get('data') or {}).get('expires_at')
    return datetime.fromtimestamp(exp, timezone.utc) if exp else None


WEBHOOK_FIELDS = ['comments', 'messages', 'messaging_postbacks', 'messaging_seen', 'story_insights', 'mentions', 'live_comments']


def subscribe(ig_id, token):
    res, err = http(graph_url(f'{ig_id}/subscribed_apps'), {'subscribed_fields': WEBHOOK_FIELDS}, token)
    return bool(res.get('success')), err


def look(workspace_id, ig_id, token):
    """Is "Allow access to messages" on in the Instagram app? -> True, False, or None when the answer says nothing about the switch.
    Meta has no field for it. Its setup guide checks it by listing the account's chats right after the switch. When it is off, Instagram refuses with code 200:
    subcode 2534041 in Meta's docs, on a real account (2026-12-25) without a subcode, "The account owner has disabled access to Instagram Direct Messaging Outside of Instagram App."
    Nothing is read from the chats: we ask for one id and throw it away. A clear answer is remembered for automation.message_access."""
    p, err = http(graph_url(f'{ig_id}/conversations', platform='instagram', fields='id', limit=1), token=token, timeout=10)
    e = p.get('error') if err and isinstance(p.get('error'), dict) else {}
    off = e.get('code') == 200 and (e.get('error_subcode') == 2534041 or 'disabled access' in str(e.get('message')).lower())
    on = True if not err else False if off else None
    if on is not None:
        run('update ig_accounts set messages_on = ?, messages_checked_at = now() where workspace_id = ? and ig_user_id = ?', (on, workspace_id, str(ig_id)))
    return on


def after_reconnect(ig_id):
    from . import automation
    try:
        automation.after_reconnect(ig_id)
    except Exception as e:
        print('waiting comments not opened again:', type(e).__name__, flush=True)


@bp.get('/api/connect/instagram/callback')
def callback():
    st = unsign(request.args.get('state', ''))
    if not st or 'r' not in st:  # run out, or signed by us for something else
        return _back(unsign(request.args.get('state', ''), even_expired=True), error='This connect link expired. Try again.')
    if st.get('mode') == 'optin':
        from . import optin
        if request.args.get('error'):
            return redirect(f"/creator-opt-in/{urllib.parse.quote(st.get('code', ''))}?" +
                            urllib.parse.urlencode({'error': request.args.get('error_description') or 'Connect was cancelled.'}))
        return optin.complete_callback(st, request.args.get('code', ''))
    if request.args.get('error'):
        return _back(st, error=request.args.get('error_description') or 'Connect was cancelled.')
    tok, err = http(graph_url('oauth/access_token', client_id=app_id(), client_secret=secret(),
                              redirect_uri=st['r'], code=request.args.get('code', '')))
    if err or not tok.get('access_token'):
        return _back(st, error='Meta did not accept the login: ' + (err or 'no token'))
    token = tok['access_token']
    accts, err = http(graph_url('me/assigned_instagram_accounts', fields='id,username'), token=token)
    ids = [a['id'] for a in (accts.get('data') or []) if a.get('id')]
    if err or not ids:
        return _back(st, error='No Instagram account was picked. Connect again and choose your Instagram account.' + (f' ({err})' if err else ''))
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
        after_reconnect(str(ig_id))
        look(st['ws'], ig_id, token)  # often it is on already, from another tool: then nobody is asked to turn it on
        done.append(p.get('username') or ig_id)
    if not done:
        return _back(st, error='Could not read the picked Instagram account.')
    return _back(st, connected=','.join(done))


@bp.get('/api/connections')
def connections():
    return {'accounts': rows('select ig_user_id, username, name, picture, account_type, scopes, token_expires_at, '
                             'connected_at, refreshed_at, status from ig_accounts where workspace_id = ? order by connected_at', (g.ws,)),
            'ready': ready()}


@bp.delete('/api/connections/<ig_user_id>')
def disconnect(ig_user_id):
    if g.role not in ('owner', 'admin'):
        return refuse()
    run('delete from ig_accounts where workspace_id = ? and ig_user_id = ?', (g.ws, ig_user_id))
    return {'ok': True}


def token_for(workspace_id, ig_user_id):
    """Decrypted token for an account in a workspace, or None."""
    r = row("select token_enc from ig_accounts where workspace_id = ? and ig_user_id = ? and status = 'active'", (workspace_id, ig_user_id))
    return decrypt(r['token_enc']) if r else None


BUSY = {1, 2, 4, 17, 32, 341, 368, 613}  # Meta is down, limits us or blocks us for a while: that says nothing about our access


def check_all():
    """Daily check: mark accounts whose token expired or was revoked (Unified tokens cannot be refreshed; the person reconnects),
    keep name and photo fresh (Instagram's photo links stop working after a while), and look if messages are still open to us: when somebody
    turns that switch off, new messages simply stop arriving, without any error. Returns [(username, status)]."""
    out = []
    for a in rows("select workspace_id, ig_user_id, username, token_enc from ig_accounts where status = 'active'"):
        p, err = http(graph_url(a['ig_user_id'], fields='id,username,name,profile_picture_url'), token=decrypt(a['token_enc']))
        key, status = (a['workspace_id'], a['ig_user_id']), 'active'
        if not err:
            run('update ig_accounts set username = coalesce(?, username), name = coalesce(?, name), picture = coalesce(?, picture) where workspace_id = ? and ig_user_id = ?',
                (p.get('username'), p.get('name'), p.get('profile_picture_url'), *key))
            look(*key, decrypt(a['token_enc']))
            # Meta stops sending events to an app that failed to answer for an hour, and tells nobody. Asking again every day repairs it.
            ok, _ = subscribe(a['ig_user_id'], decrypt(a['token_enc']))
            if ok:
                run("update ig_accounts set scopes = replace(scopes, 'webhooks:off', 'webhooks:on') where workspace_id = ? and ig_user_id = ? and scopes like '%%webhooks:off%%'", key)
        elif isinstance(e := p.get('error'), dict) and not e.get('is_transient') and e.get('code') not in BUSY:
            run("update ig_accounts set status = 'expired' where workspace_id = ? and ig_user_id = ?", key)
            status = f'expired: {err}'
        else:  # no answer today is not a refusal: replies keep going, tomorrow's check decides
            status = f'not checked: {err}'
        out.append((a['username'], status))
        time.sleep(0.2)
    return out


if __name__ == '__main__':
    if sys.argv[1:] == ['check']:
        for u, s in check_all():
            print(u, s)
    else:
        print('usage: python -m modules.connections check')
