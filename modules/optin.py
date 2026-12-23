"""Creator opt-in connect links (Item 15): the only Meta-compliant source of another creator's
audience demographics and private Reel/Story reach.

Flow:
1. Brand/agency calls POST /api/influencers/opt-in/invites -> gets shareable /creator-opt-in/<code> link.
2. Creator opens /creator-opt-in/<code>, reads plain-English DPDP consent text, clicks Connect Instagram.
3. /api/public/opt-in/<code>/start sends them to Meta Unified login using the SAME callback URL as normal connect
   (/api/connect/instagram/callback) with signed state {mode: 'optin', ...}.
4. Callback delegates to complete_callback(): stores encrypted read-only token on creator_optins, snapshots a
   verified media kit (profile, audience demographics, recent posts reach/views/ER, live Stories), and redirects
   to /creator-opt-in/<code>?connected=1. Does NOT subscribe webhooks or add the creator to ig_accounts.
5. Either the workspace or the creator can revoke anytime; token_enc and media_kit are wiped immediately.
"""
import html, json, secrets, statistics as st, sys, urllib.parse
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, redirect, request
from .common import base_url, decrypt, encrypt, env, row, rows, run, sign
from . import connections

bp = Blueprint('optin', __name__)
DEFAULT_CONSENT = (
    'By connecting your Instagram account, you agree to share a read-only media kit with this workspace '
    '(profile info, follower demographics, recent post/Reel reach and engagement, and live Story insights). '
    'Flowingo will never post, send DMs, or read your messages. You can revoke access and delete your shared data anytime using this link.'
)


def _fetch_media_kit(ig_id, token):
    """Snapshot verified creator media kit using the creator's own read-only token."""
    gurl = connections.graph_url
    get = lambda path, **q: connections.http(gurl(path, **q), token=token)[0]

    prof = get(ig_id, fields='id,username,name,biography,profile_picture_url,followers_count,follows_count,media_count,website')
    if isinstance(prof, dict) and 'error' in prof:
        return None, (prof['error'].get('message') if isinstance(prof['error'], dict) else str(prof['error']))

    # Audience demographics (available for 100+ followers)
    audience = {}
    for b in ('age', 'gender', 'city', 'country'):
        d = get(f'{ig_id}/insights', metric='follower_demographics', period='lifetime',
                metric_type='total_value', breakdown=b, timeframe='this_month')
        items = ((((d or {}).get('data') or [{}])[0].get('total_value') or {}).get('breakdowns') or [{}])[0].get('results') or []
        audience[b] = sorted(
            [{'key': r['dimension_values'][0], 'value': r['value']} for r in items if r.get('dimension_values')],
            key=lambda x: -x['value'],
        )[:10]

    # Recent posts & Reels summary
    media = (get(f'{ig_id}/media', limit=25, fields='id,media_type,media_product_type,timestamp,permalink,like_count,comments_count') or {}).get('data') or []
    posts = []
    for m in media:
        is_reel = m.get('media_product_type') == 'REELS'
        m_list = 'views,reach,likes,comments,shares,saved,total_interactions,ig_reels_avg_watch_time,total_views,total_likes,total_comments' if is_reel else 'views,reach,likes,comments,shares,saved,total_interactions'
        ins_res = get(f"{m['id']}/insights", metric=m_list)
        if 'error' in (ins_res or {}):
            ins_res = get(f"{m['id']}/insights", metric='views,reach,likes,comments,shares,saved,total_interactions')
        if 'error' in (ins_res or {}):
            ins_res = get(f"{m['id']}/insights", metric='reach,likes,comments,saved')
        ins = {x['name']: (x.get('values') or [{}])[0].get('value') for x in ((ins_res or {}).get('data') or [])}
        if is_reel:  # an error when the reel was not shared to Facebook, so it can't share a request with the metrics above
            fb = get(f"{m['id']}/insights", metric='facebook_views,crossposted_views') or {}
            ins.update({x['name']: (x.get('values') or [{}])[0].get('value') for x in (fb.get('data') or [])})
        reach, inter = ins.get('reach'), ins.get('total_interactions')
        posts.append({
            'id': m['id'], 'kind': 'reel' if is_reel else ('carousel' if m.get('media_type') == 'CAROUSEL_ALBUM' else 'photo'),
            'timestamp': m.get('timestamp'), 'permalink': m.get('permalink'),
            'views': ins.get('views'), 'reach': reach, 'likes': ins.get('likes', m.get('like_count')),
            'comments': ins.get('comments', m.get('comments_count')), 'shares': ins.get('shares'),
            'saves': ins.get('saved'), 'interactions': inter,
            'crossposted_views': ins.get('crossposted_views'),
            'facebook_views': ins.get('facebook_views'),
            'total_views': ins.get('total_views'),
            'total_likes': ins.get('total_likes'),
            'total_comments': ins.get('total_comments'),
            'er_on_reach': round(inter / reach, 4) if inter is not None and reach else None,
        })
    med = lambda arr: st.median(arr) if arr else None
    posts_summary = {
        'count': len(posts),
        'median_reach': med([p['reach'] for p in posts if p.get('reach') is not None]),
        'median_views': med([p['views'] for p in posts if p.get('views') is not None]),
        'median_reel_views': med([p['views'] for p in posts if p['kind'] == 'reel' and p.get('views') is not None]),
        'median_er_on_reach': round(med([p['er_on_reach'] for p in posts if p.get('er_on_reach') is not None]), 4) if any(p.get('er_on_reach') is not None for p in posts) else None,
    }

    # Live Stories snapshot (if any are currently active)
    st_items = (get(f'{ig_id}/stories', fields='id,timestamp,permalink') or {}).get('data') or []
    stories = []
    for s in st_items:
        sr = get(f"{s['id']}/insights", metric='views,reach,replies,shares,total_interactions')
        sins = {x['name']: (x.get('values') or [{}])[0].get('value') for x in ((sr or {}).get('data') or [])}
        stories.append({'id': s['id'], 'timestamp': s.get('timestamp'), 'permalink': s.get('permalink'), **sins})
    stories_summary = {
        'live_count': len(stories),
        'median_reach': med([x['reach'] for x in stories if x.get('reach') is not None]),
        'median_views': med([x['views'] for x in stories if x.get('views') is not None]),
    }

    return {
        'verified': True,
        'snapshot_at': datetime.now(timezone.utc).isoformat(),
        'profile': prof,
        'audience': audience,
        'audience_note': None if any(audience.values()) else 'Meta provides audience demographics only for accounts with 100+ followers.',
        'posts_summary': posts_summary,
        'recent_posts': posts[:12],
        'stories_summary': stories_summary,
        'live_stories': stories,
    }, None


def _public_page(title, body_html, status=200):
    doc = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)} — Flowingo</title>
<style>
body{{font-family:system-ui,-apple-system,sans-serif;background:#FAFAFA;color:#14121F;margin:0;padding:32px 16px;display:flex;justify-content:center}}
.card{{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:14px;max-width:520px;width:100%;padding:28px;box-shadow:0 4px 20px rgba(0,0,0,.04)}}
h1{{font-size:20px;margin:0 0 8px}} p{{line-height:1.5;color:#3A3A44;font-size:14px}}
.box{{background:#F6F6F8;border:1px solid rgba(0,0,0,.06);border-radius:10px;padding:14px;font-size:13px;color:#3A3A44;margin:16px 0}}
.btn{{display:inline-block;background:#14121F;color:#fff;text-decoration:none;border:0;border-radius:10px;padding:12px 18px;font-size:14px;font-weight:600;cursor:pointer}}
.btn.danger{{background:#fff;color:#B42318;border:1px solid #FECDCA}}
.meta{{font-size:12px;color:#6E6E73;margin-top:16px}}
.err{{background:#FEF3F2;color:#B42318;border:1px solid #FECDCA;border-radius:10px;padding:10px 12px;font-size:13px;margin:12px 0}}
.ok{{background:#ECFDF3;color:#027A48;border:1px solid #ABEFC6;border-radius:10px;padding:10px 12px;font-size:13px;margin:12px 0}}
</style></head><body><div class="card">{body_html}</div></body></html>"""
    return doc, status, {'Content-Type': 'text/html; charset=utf-8'}


def _invite_url(code):
    return f'{base_url()}/creator-opt-in/{code}'


def _clean_optin(r):
    if not r:
        return None
    out = dict(r)
    out.pop('token_enc', None)
    out['url'] = _invite_url(out['code']) if out.get('code') else None
    return out


# ---------- workspace endpoints ----------

@bp.post('/api/influencers/opt-in/invites')
def create_invite():
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers cannot create creator invites.'), 403
    b = request.get_json(silent=True) or {}
    try:
        days = min(max(int(b.get('days') or 14), 1), 60)
        camp_id = int(b['campaign_id']) if b.get('campaign_id') not in (None, '') else None
    except (TypeError, ValueError):
        return jsonify(error='days and campaign_id must be valid integers'), 400
    code = secrets.token_urlsafe(12)
    exp = datetime.now(timezone.utc) + timedelta(days=days)
    consent = str(b.get('consent_text') or DEFAULT_CONSENT).strip()[:1500]
    handle = str(b.get('expected_handle') or '').lstrip('@').strip()[:60] or None
    r = rows(
        'insert into creator_optins (workspace_id, code, campaign_id, expected_handle, consent_text, created_by, expires_at) '
        'values (?, ?, ?, ?, ?, ?, ?) returning id, workspace_id, code, campaign_id, expected_handle, consent_text, status, created_at, expires_at',
        (g.ws, code, camp_id, handle, consent, str(g.user.get('id') or ''), exp),
    )
    return _clean_optin(r[0]), 201


@bp.get('/api/influencers/opt-in')
def list_optins():
    rs = rows(
        'select id, workspace_id, code, campaign_id, expected_handle, status, ig_user_id, username, '
        'created_at, expires_at, connected_at, refreshed_at, revoked_at '
        'from creator_optins where workspace_id = ? order by id desc',
        (g.ws,),
    )
    return jsonify([_clean_optin(r) for r in rs])


@bp.get('/api/influencers/opt-in/<int:oid>')
def get_optin(oid):
    r = row('select * from creator_optins where id = ? and workspace_id = ?', (oid, g.ws))
    if not r:
        return jsonify(error='not found'), 404
    return _clean_optin(r)


@bp.post('/api/influencers/opt-in/<int:oid>/refresh')
def refresh_optin(oid):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers cannot refresh creator data.'), 403
    r = row("select * from creator_optins where id = ? and workspace_id = ? and status = 'connected'", (oid, g.ws))
    if not r or not r.get('token_enc'):
        return jsonify(error='Creator is not connected or access was revoked.'), 404
    kit, err = _fetch_media_kit(r['ig_user_id'], decrypt(r['token_enc']))
    if err:
        return jsonify(error=f'Could not refresh creator insights: {err}'), 502
    run('update creator_optins set media_kit = ?, refreshed_at = now() where id = ? and workspace_id = ?',
        (json.dumps(kit), oid, g.ws))
    return {'ok': True, 'id': oid, 'media_kit': kit}


@bp.post('/api/influencers/opt-in/<int:oid>/revoke')
def revoke_optin(oid):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers cannot revoke creator connections.'), 403
    run("update creator_optins set status = 'revoked', token_enc = null, media_kit = null, revoked_at = now() "
        'where id = ? and workspace_id = ?', (oid, g.ws))
    return {'ok': True, 'id': oid, 'status': 'revoked'}


# ---------- public creator endpoints (no Flowingo login) ----------

@bp.get('/creator-opt-in/<code>')
def creator_page(code):
    r = row('select c.*, w.name as workspace_name from creator_optins c join workspaces w on w.id = c.workspace_id where c.code = ?', (code,))
    if not r:
        return _public_page('Invite not found', '<h1>Invite link not found</h1><p>Please ask the brand for a fresh invite link.</p>', 404)
    ws_name = html.escape(r.get('workspace_name') or 'A brand')
    err = request.args.get('error')
    err_html = f'<div class="err">{html.escape(err)}</div>' if err else ''
    if r['status'] == 'revoked' or request.args.get('revoked'):
        return _public_page('Access revoked', f'<h1>Access revoked</h1><p>Your Instagram token and shared media kit for <b>{ws_name}</b> have been deleted.</p>')
    if r['status'] == 'connected' or request.args.get('connected'):
        handle = html.escape(r.get('username') or 'your account')
        return _public_page(
            'Connected',
            f'<h1>Media kit shared</h1><div class="ok">@{handle} is connected (read-only) with <b>{ws_name}</b>.</div>'
            '<p>They can view your verified profile stats, audience demographics, recent post/Reel reach, and active Story reach. '
            'Flowingo does not post or send messages from your account.</p>'
            f'<form method="post" action="/api/public/opt-in/{html.escape(code)}/revoke">'
            '<button class="btn danger" type="submit">Revoke access and delete shared data</button></form>'
            '<p class="meta">Save this link if you ever want to revoke access later.</p>',
        )
    if r['expires_at'] and r['expires_at'] < datetime.now(timezone.utc):
        return _public_page('Invite expired', '<h1>This invite link has expired</h1><p>Please ask the brand for a new link.</p>', 410)
    hint = f'<p>Requested account: <b>@{html.escape(r["expected_handle"])}</b></p>' if r.get('expected_handle') else ''
    return _public_page(
        'Share verified media kit',
        f'<h1>Share your Instagram media kit with {ws_name}</h1>{hint}{err_html}'
        f'<div class="box">{html.escape(r["consent_text"])}</div>'
        f'<a class="btn" href="/api/public/opt-in/{html.escape(code)}/start">Connect Instagram (read-only)</a>'
        '<p class="meta">Tip: if Instagram opened this inside its in-app browser, tap the menu button and choose Open in Chrome or Safari. Uses Meta official Unified login; revoke anytime from this page.</p>',
    )


@bp.get('/api/public/opt-in/<code>/start')
def creator_start(code):
    r = row('select * from creator_optins where code = ?', (code,))
    if not r:
        return redirect(f'/creator-opt-in/{urllib.parse.quote(code)}')
    if r['status'] != 'pending':
        return redirect(f'/creator-opt-in/{urllib.parse.quote(code)}')
    if r['expires_at'] and r['expires_at'] < datetime.now(timezone.utc):
        return redirect(f'/creator-opt-in/{urllib.parse.quote(code)}')
    if not connections.ready():
        return redirect(f'/creator-opt-in/{urllib.parse.quote(code)}?' + urllib.parse.urlencode({'error': 'Instagram connect is not configured yet.'}))
    state = sign({'mode': 'optin', 'ws': r['workspace_id'], 'optin_id': r['id'], 'code': code,
                  'n': secrets.token_hex(8), 'r': connections.redirect_uri()})
    q = {'client_id': connections.app_id(), 'config_id': env('META_LOGIN_CONFIG_ID', connections.CONFIG_ID),
         'redirect_uri': connections.redirect_uri(), 'response_type': 'code',
         'override_default_response_type': 'true', 'prompt': 'login', 'state': state}
    return redirect('https://www.facebook.com/dialog/oauth?' + urllib.parse.urlencode(q))


def complete_callback(st_data, oauth_code):
    """Called by connections.callback() when state.mode == 'optin'."""
    code = st_data.get('code', '')
    back = lambda **q: redirect(f'/creator-opt-in/{urllib.parse.quote(code)}' + ('?' + urllib.parse.urlencode(q) if q else ''))
    if not oauth_code:
        return back(error='Missing authorization code from Meta.')
    tok, err = connections.http(connections.graph_url(
        'oauth/access_token', client_id=connections.app_id(), client_secret=connections.secret(),
        redirect_uri=st_data['r'], code=oauth_code,
    ))
    if err or not tok.get('access_token'):
        return back(error='Meta did not accept the login: ' + (err or 'no token'))
    token = tok['access_token']
    accts, err = connections.http(connections.graph_url('me/assigned_instagram_accounts', fields='id,username'), token=token)
    ids = [a['id'] for a in (accts.get('data') or []) if a.get('id')]
    if err or not ids:
        return back(error='No Instagram account was selected. Please try again and pick your Instagram account.')
    ig_id = str(ids[0])
    kit, kerr = _fetch_media_kit(ig_id, token)
    if kerr or not kit:
        return back(error='Could not read Instagram insights: ' + (kerr or 'unknown error'))
    username = (kit.get('profile') or {}).get('username') or (accts['data'][0].get('username'))
    run("update creator_optins set status = 'connected', ig_user_id = ?, username = ?, token_enc = ?, media_kit = ?, "
        'connected_at = now(), refreshed_at = now() where id = ? and workspace_id = ?',
        (ig_id, username, encrypt(token), json.dumps(kit), st_data['optin_id'], st_data['ws']))
    return back(connected='1')


@bp.post('/api/public/opt-in/<code>/revoke')
def creator_revoke(code):
    r = row('select id, workspace_id from creator_optins where code = ?', (code,))
    if not r:
        return jsonify(error='not found'), 404
    run("update creator_optins set status = 'revoked', token_enc = null, media_kit = null, revoked_at = now() where id = ?", (r['id'],))
    return redirect(f'/creator-opt-in/{urllib.parse.quote(code)}?revoked=1')


if __name__ == '__main__':
    from flask import Flask
    with Flask(__name__).test_request_context('https://flowingo-ten.vercel.app/'):
        c = _clean_optin({'id': 1, 'code': 'abc', 'token_enc': 'secret', 'status': 'pending'})
        assert 'token_enc' not in c and c['status'] == 'pending' and c['url'].endswith('/creator-opt-in/abc')
    print('optin self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.optin test')
