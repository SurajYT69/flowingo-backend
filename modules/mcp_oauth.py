"""OAuth 2.1 authorization server for Flowingo's remote MCP (/mcp) with PKCE (S256) and
RFC 7591 Dynamic Client Registration (Item 16).

Discovery:
  GET  /.well-known/oauth-protected-resource      (RFC 9728)
  GET  /.well-known/oauth-protected-resource/mcp  (RFC 9728 path-suffixed)
  GET  /.well-known/oauth-authorization-server    (RFC 8414)
OAuth 2.1:
  POST /oauth/register                            (RFC 7591 DCR)
  GET  /oauth/authorize                           (consent screen; requires PKCE S256)
  POST /oauth/authorize                           (issues 5-min signed auth code)
  POST /oauth/token                               (authorization_code + refresh_token rotation)
Workspace management (signed in):
  GET    /api/mcp/tokens                          (active tokens, no secrets)
  DELETE /api/mcp/tokens/<client_id>              (revoke client tokens)

Access tokens (1 h) and refresh tokens (30 d) are stored only as SHA-256 hashes in mcp_oauth_tokens.
Legacy static MCP_TOKEN remains supported in api/mcp.py for backwards compatibility.
"""
import base64, hashlib, hmac, html, json, secrets, sys, urllib.parse
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, redirect, request
from .common import base_url, env, row, rows, run, sign, unsign
from . import auth

bp = Blueprint('mcp_oauth', __name__)
SCOPES = ('read', 'write')
ACCESS_TTL_S = 3600
REFRESH_TTL_S = 30 * 86400


def _hash(tok):
    return hashlib.sha256(str(tok or '').encode()).hexdigest()


def _pkce_s256(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(str(verifier or '').encode()).digest()).rstrip(b'=').decode()


def _valid_redirect_uri(u):
    try:
        p = urllib.parse.urlsplit(str(u or ''))
        if p.scheme == 'https' and p.netloc:
            return True
        if p.scheme == 'http' and p.hostname in ('localhost', '127.0.0.1'):
            return True
        return False
    except Exception:
        return False


def _clean_scopes(raw, role='viewer'):
    want = [s for s in str(raw or 'read write').replace(',', ' ').split() if s in SCOPES]
    if not want:
        want = ['read']
    if role == 'viewer':
        want = [s for s in want if s == 'read'] or ['read']
    return ' '.join(dict.fromkeys(want))


def verify_access_token(raw_token):
    """Opaque MCP OAuth access token -> {ws, uid, role, scope, client_id} or None."""
    if not raw_token or not str(raw_token).startswith('fg_mcp_'):
        return None
    r = row(
        "select workspace_id, user_id, role, scope, client_id, expires_at from mcp_oauth_tokens "
        "where token_hash = ? and kind = 'access' and revoked_at is null",
        (_hash(raw_token),),
    )
    if not r or not r.get('expires_at') or r['expires_at'] <= datetime.now(timezone.utc):
        return None
    return {'ws': int(r['workspace_id']), 'uid': r['user_id'], 'role': r['role'],
            'scope': r['scope'], 'client_id': r['client_id'], 'auth': 'oauth'}


def _issue_pair(client_id, ws, uid, role, scope):
    access = 'fg_mcp_' + secrets.token_urlsafe(32)
    refresh = 'fg_rf_' + secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    run('insert into mcp_oauth_tokens (token_hash, kind, client_id, workspace_id, user_id, role, scope, expires_at) '
        'values (?, ?, ?, ?, ?, ?, ?, ?)',
        (_hash(access), 'access', client_id, ws, uid, role, scope, now + timedelta(seconds=ACCESS_TTL_S)))
    run('insert into mcp_oauth_tokens (token_hash, kind, client_id, workspace_id, user_id, role, scope, expires_at) '
        'values (?, ?, ?, ?, ?, ?, ?, ?)',
        (_hash(refresh), 'refresh', client_id, ws, uid, role, scope, now + timedelta(seconds=REFRESH_TTL_S)))
    return {'access_token': access, 'token_type': 'Bearer', 'expires_in': ACCESS_TTL_S,
            'refresh_token': refresh, 'scope': scope}


def _page(title, body_html, status=200):
    doc = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)} — Flowingo MCP</title>
<style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#FAFAFA;color:#14121F;margin:0;padding:32px 16px;display:flex;justify-content:center}}
.card{{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:14px;max-width:460px;width:100%;padding:28px;box-shadow:0 4px 20px rgba(0,0,0,.04)}}
h1{{font-size:19px;margin:0 0 8px}} p,li{{font-size:14px;color:#3A3A44;line-height:1.5}}
label{{display:block;font-size:13px;font-weight:600;margin:12px 0 4px}}
input[type=password],select{{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid rgba(0,0,0,.15);border-radius:9px;font-size:14px}}
.row{{margin:14px 0;display:flex;gap:10px}}
.btn{{background:#14121F;color:#fff;border:0;border-radius:10px;padding:11px 16px;font-size:14px;font-weight:600;cursor:pointer}}
.btn.alt{{background:#fff;color:#14121F;border:1px solid rgba(0,0,0,.15);text-decoration:none;display:inline-block}}
.err{{background:#FEF3F2;color:#B42318;border:1px solid #FECDCA;border-radius:10px;padding:10px 12px;font-size:13px;margin:12px 0}}
.meta{{font-size:12px;color:#6E6E73;margin-top:14px}}
</style></head><body><div class="card">{body_html}</div></body></html>"""
    return doc, status, {'Content-Type': 'text/html; charset=utf-8'}


# ---------- Discovery metadata ----------

@bp.get('/.well-known/oauth-protected-resource')
@bp.get('/.well-known/oauth-protected-resource/mcp')
def protected_resource_metadata():
    base = base_url()
    return {
        'resource': f'{base}/mcp',
        'authorization_servers': [base],
        'scopes_supported': list(SCOPES),
        'bearer_methods_supported': ['header'],
    }


@bp.get('/.well-known/oauth-authorization-server')
def authorization_server_metadata():
    base = base_url()
    return {
        'issuer': base,
        'authorization_endpoint': f'{base}/oauth/authorize',
        'token_endpoint': f'{base}/oauth/token',
        'registration_endpoint': f'{base}/oauth/register',
        'response_types_supported': ['code'],
        'grant_types_supported': ['authorization_code', 'refresh_token'],
        'code_challenge_methods_supported': ['S256'],
        'scopes_supported': list(SCOPES),
        'token_endpoint_auth_methods_supported': ['none'],
    }


# ---------- Dynamic Client Registration (RFC 7591) ----------

@bp.post('/oauth/register')
def register_client():
    b = request.get_json(silent=True) or {}
    uris = [str(u).strip() for u in (b.get('redirect_uris') or []) if str(u).strip()]
    if not uris or not all(_valid_redirect_uri(u) for u in uris):
        return jsonify(error='invalid_redirect_uri', error_description='redirect_uris must be https or localhost http URLs.'), 400
    cid = 'fgc_' + secrets.token_urlsafe(16)
    name = str(b.get('client_name') or 'MCP Client').strip()[:100]
    scope = _clean_scopes(b.get('scope') or 'read write', role='owner')
    grants = ['authorization_code', 'refresh_token']
    run('insert into mcp_oauth_clients (client_id, client_name, redirect_uris, grant_types, scope) values (?, ?, ?, ?, ?)',
        (cid, name, json.dumps(uris), json.dumps(grants), scope))
    return {'client_id': cid, 'client_name': name, 'redirect_uris': uris, 'grant_types': grants,
            'response_types': ['code'], 'scope': scope, 'token_endpoint_auth_method': 'none'}, 201


# ---------- Authorization Endpoint ----------

def _current_user_and_workspaces():
    """Return (user, memberships) from Supabase token/cookie or legacy dashboard key."""
    user = auth.verify(auth.token_from_request()) if auth.enabled() else None
    if user:
        return user, auth.memberships(user)
    if auth.legacy_ok():
        return {'id': 'legacy-owner', 'email': '', 'name': 'Owner'}, [{'workspace_id': 1, 'role': 'owner', 'name': 'Flowingo'}]
    return None, []


def _check_authorize_params(args):
    cid = args.get('client_id', '')
    ru = args.get('redirect_uri', '')
    cc = args.get('code_challenge', '')
    ccm = args.get('code_challenge_method', '')
    if args.get('response_type') != 'code':
        return None, 'response_type must be code'
    cl = row('select * from mcp_oauth_clients where client_id = ?', (cid,))
    if not cl:
        return None, 'unknown client_id'
    allowed = cl['redirect_uris'] if isinstance(cl['redirect_uris'], list) else json.loads(cl['redirect_uris'] or '[]')
    if ru not in allowed:
        return None, 'redirect_uri does not match registered client'
    if not cc or ccm != 'S256':
        return None, 'PKCE S256 (code_challenge and code_challenge_method=S256) is required'
    return cl, None


@bp.get('/oauth/authorize')
def authorize_get():
    cl, err = _check_authorize_params(request.args)
    if err:
        return _page('Invalid request', f'<h1>Invalid OAuth request</h1><div class="err">{html.escape(err)}</div>', 400)
    user, ms = _current_user_and_workspaces()
    hidden = ''.join(f'<input type="hidden" name="{k}" value="{html.escape(request.args.get(k, ""))}">'
                     for k in ('client_id', 'redirect_uri', 'response_type', 'scope', 'state', 'code_challenge', 'code_challenge_method'))
    cname = html.escape(cl.get('client_name') or cl['client_id'])
    req_scope = html.escape(request.args.get('scope') or 'read write')
    if not user or not ms:
        return _page(
            'Authorize ' + cname,
            f'<h1>Connect {cname} to Flowingo</h1>'
            '<p>Sign in with your workspace dashboard key (or sign into Flowingo first in this browser) to approve access.</p>'
            f'<form method="post" action="/oauth/authorize">{hidden}'
            '<label>Dashboard key</label><input type="password" name="dashboard_key" required placeholder="Enter DASHBOARD_KEY">'
            '<div class="row"><button class="btn" type="submit">Approve access</button></div>'
            f'<p class="meta">Requested permissions: <b>{req_scope}</b></p></form>',
        )
    opts = ''.join(f'<option value="{m["workspace_id"]}">{html.escape(m["name"])} ({html.escape(m["role"])})</option>' for m in ms)
    return _page(
        'Authorize ' + cname,
        f'<h1>Connect {cname} to Flowingo</h1>'
        f'<p>Signed in as <b>{html.escape(user.get("email") or user.get("name") or "Owner")}</b>.</p>'
        f'<form method="post" action="/oauth/authorize">{hidden}'
        f'<label>Workspace</label><select name="workspace_id">{opts}</select>'
        f'<label><input type="checkbox" name="allow_write" value="1" {"checked" if "write" in (request.args.get("scope") or "read write") else ""}> Allow write actions (create paused rules, update planner/campaigns)</label>'
        '<input type="hidden" name="consent_form" value="1">'
        '<div class="row"><button class="btn" type="submit">Approve</button>'
        '<button class="btn alt" type="submit" name="deny" value="1">Cancel</button></div>'
        '<p class="meta">Access tokens expire in 1 hour and can be revoked anytime from Flowingo.</p></form>',
    )


@bp.post('/oauth/authorize')
def authorize_post():
    cl, err = _check_authorize_params(request.form)
    if err:
        return _page('Invalid request', f'<h1>Invalid OAuth request</h1><div class="err">{html.escape(err)}</div>', 400)
    ru = request.form.get('redirect_uri', '')
    state = request.form.get('state', '')
    if request.form.get('deny'):
        q = {'error': 'access_denied', **({'state': state} if state else {})}
        return redirect(ru + ('&' if '?' in ru else '?') + urllib.parse.urlencode(q))
    user, ms = _current_user_and_workspaces()
    if not user or not ms:
        dk = (request.form.get('dashboard_key') or '').strip()
        want = env('DASHBOARD_KEY')
        if not (want and hmac.compare_digest(dk.encode(), want.encode())):
            return _page('Unauthorized', '<h1>Sign in required</h1><div class="err">Invalid dashboard key or expired session.</div>', 401)
        user, ms = {'id': 'legacy-owner', 'email': '', 'name': 'Owner'}, [{'workspace_id': 1, 'role': 'owner', 'name': 'Flowingo'}]
    want_ws = request.form.get('workspace_id')
    cur = next((m for m in ms if str(m['workspace_id']) == str(want_ws)), ms[0])
    scope_in = request.form.get('scope') or 'read write'
    if request.form.get('consent_form') and not request.form.get('allow_write'):
        scope_in = 'read'
    scope = _clean_scopes(scope_in, role=cur['role'])
    if not env('TOKEN_KEY'):
        return _page('Server error', '<div class="err">TOKEN_KEY is not configured.</div>', 503)
    code = sign({'t': 'mcp_code', 'cid': cl['client_id'], 'ru': ru, 'cc': request.form.get('code_challenge'),
                 'ws': int(cur['workspace_id']), 'uid': str(user['id']), 'role': cur['role'], 'scope': scope}, ttl=300)
    q = {'code': code, **({'state': state} if state else {})}
    return redirect(ru + ('&' if '?' in ru else '?') + urllib.parse.urlencode(q))


# ---------- Token Endpoint ----------

@bp.post('/oauth/token')
def token_endpoint():
    b = request.form.to_dict() if request.form else (request.get_json(silent=True) or {})
    gt = b.get('grant_type')
    if gt == 'authorization_code':
        payload = unsign(b.get('code', ''))
        if not payload or payload.get('t') != 'mcp_code':
            return jsonify(error='invalid_grant', error_description='Code is invalid or expired.'), 400
        if b.get('client_id') != payload.get('cid') or b.get('redirect_uri') != payload.get('ru'):
            return jsonify(error='invalid_grant', error_description='client_id or redirect_uri mismatch.'), 400
        verifier = b.get('code_verifier', '')
        if not verifier or not hmac.compare_digest(_pkce_s256(verifier), payload.get('cc', '')):
            return jsonify(error='invalid_grant', error_description='PKCE code_verifier check failed.'), 400
        # One-time use: claim the code by inserting its hash (primary key = atomic). A replay fails here.
        try:
            run('insert into mcp_oauth_tokens (token_hash, kind, client_id, workspace_id, user_id, role, scope, expires_at) '
                'values (?, ?, ?, ?, ?, ?, ?, ?)',
                (_hash(b.get('code', '')), 'code', payload['cid'], payload['ws'], payload['uid'], payload['role'],
                 payload['scope'], datetime.now(timezone.utc) + timedelta(minutes=10)))
        except Exception:
            return jsonify(error='invalid_grant', error_description='Code was already used.'), 400
        return jsonify(_issue_pair(payload['cid'], payload['ws'], payload['uid'], payload['role'], payload['scope']))
    if gt == 'refresh_token':
        rt = b.get('refresh_token', '')
        r = row("select * from mcp_oauth_tokens where token_hash = ? and kind = 'refresh' and revoked_at is null", (_hash(rt),))
        if not r or not r.get('expires_at') or r['expires_at'] <= datetime.now(timezone.utc):
            return jsonify(error='invalid_grant', error_description='Refresh token is invalid or expired.'), 400
        run('update mcp_oauth_tokens set revoked_at = now() where token_hash = ?', (_hash(rt),))
        return jsonify(_issue_pair(r['client_id'], int(r['workspace_id']), r['user_id'], r['role'], r['scope']))
    return jsonify(error='unsupported_grant_type'), 400


# ---------- Workspace token management ----------

@bp.get('/api/mcp/tokens')
def list_tokens():
    if g.role not in ('owner', 'admin'):
        return jsonify(error='Only owner or admin can view MCP OAuth tokens.'), 403
    rs = rows(
        'select t.client_id, c.client_name, t.user_id, t.role, t.scope, t.kind, t.created_at, t.expires_at '
        'from mcp_oauth_tokens t left join mcp_oauth_clients c on c.client_id = t.client_id '
        'where t.workspace_id = ? and t.kind in (\'access\',\'refresh\') and t.revoked_at is null and t.expires_at > now() order by t.created_at desc',
        (g.ws,),
    )
    return jsonify(rs)


@bp.delete('/api/mcp/tokens/<client_id>')
def revoke_client_tokens(client_id):
    if g.role not in ('owner', 'admin'):
        return jsonify(error='Only owner or admin can revoke MCP OAuth tokens.'), 403
    run('update mcp_oauth_tokens set revoked_at = now() where workspace_id = ? and client_id = ? and revoked_at is null',
        (g.ws, client_id))
    return {'ok': True, 'client_id': client_id}


if __name__ == '__main__':
    v = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    assert _pkce_s256(v) == 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'  # RFC 7636 Appendix B test vector
    assert _valid_redirect_uri('https://claude.ai/api/mcp/auth_callback')
    assert _valid_redirect_uri('http://127.0.0.1:3000/cb')
    assert not _valid_redirect_uri('http://evil.example/cb')
    assert _clean_scopes('read write', 'viewer') == 'read'
    assert _clean_scopes('read write', 'member') == 'read write'
    print('mcp_oauth self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.mcp_oauth test')
