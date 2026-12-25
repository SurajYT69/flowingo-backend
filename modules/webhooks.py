"""Meta webhooks + Meta's required callbacks. All public (Meta calls them), all verified.

/webhooks/instagram  GET = subscription check (WEBHOOK_VERIFY_TOKEN); POST = events, signed with X-Hub-Signature-256
                     (checked against IG_LOGIN_APP_SECRET and IG_APP_SECRET). Each event is saved to webhook_events
                     (deduped on event_key) and answered 200 at once; the automation module processes them later.
                     Subscribe to both `comments` and `messages` (story replies and DMs arrive on `messages`).
/api/meta/deauthorize       user removed the app -> their tokens are marked revoked.
/api/meta/data-deletion     user asked Meta to delete their data -> tokens + events deleted, confirmation code returned.
/api/meta/deletion-status   public status page data for a confirmation code.
"""
import hashlib, hmac, json, secrets
from flask import Blueprint, jsonify, request
from .common import base_url, env, parse_signed_request, row, run

bp = Blueprint('webhooks', __name__)


def secrets_list():
    return [s for s in (env('IG_LOGIN_APP_SECRET'), env('IG_APP_SECRET')) if s]


def signature_ok(raw, header):
    if not header.startswith('sha256='):
        return False
    got = header[7:]
    return any(hmac.compare_digest(got, hmac.new(s.encode(), raw, hashlib.sha256).hexdigest()) for s in secrets_list())


def events(payload):
    """Flatten Meta's envelope into (field, ig_user_id, event_key, item) rows."""
    for e in payload.get('entry') or []:
        acct = str(e.get('id') or '')
        for ch in e.get('changes') or []:
            v = ch.get('value') or {}
            key = f"{ch.get('field')}:{v.get('id') or v.get('comment_id') or hashlib.sha1(json.dumps(v, sort_keys=True).encode()).hexdigest()}"
            yield ch.get('field'), acct, key, ch
        for m in e.get('messaging') or []:
            mid = (m.get('message') or {}).get('mid') or (m.get('postback') or {}).get('mid') or (m.get('reaction') or {}).get('mid')
            unsent = (m.get('message') or {}).get('is_deleted')  # same mid as the message itself: needs its own key or it is dropped as a repeat
            kind = 'deleted' if unsent else next((k for k in ('message', 'postback', 'reaction', 'read', 'referral', 'message_edit') if k in m), 'messaging')
            key = f"messages:{kind}:{mid or hashlib.sha1(json.dumps(m, sort_keys=True).encode()).hexdigest()}"
            yield 'messages', acct, key, m


@bp.get('/webhooks/instagram')
def verify():
    want = env('WEBHOOK_VERIFY_TOKEN')
    if want and request.args.get('hub.mode') == 'subscribe' and hmac.compare_digest(request.args.get('hub.verify_token', ''), want):
        return request.args.get('hub.challenge', ''), 200, {'Content-Type': 'text/plain'}
    return 'forbidden', 403


@bp.post('/webhooks/instagram')
def receive():
    raw = request.get_data()
    if not secrets_list() or not signature_ok(raw, request.headers.get('X-Hub-Signature-256', '')):
        return 'bad signature', 401
    try:
        payload = json.loads(raw)
    except ValueError:
        return 'bad json', 400
    keys = []
    for field, acct, key, item in events(payload):
        run('insert into webhook_events (object, field, ig_user_id, event_key, payload) values (?, ?, ?, ?, ?) '
            'on conflict (event_key) do nothing', (payload.get('object'), field, acct, key, json.dumps(item)))
        keys.append(key)
    try:  # act now (a send takes ~1 s); anything left is picked up by the jobs tick
        from .automation import process_pending
        process_pending(keys, seconds=4)  # Meta wants an answer within 5 seconds and stops sending events to those who are often late
    except Exception:
        import traceback
        print('webhook processing failed:', traceback.format_exc()[-1500:], flush=True)  # shows in Vercel logs
    return 'EVENT_RECEIVED', 200, {'Content-Type': 'text/plain'}


def _signed():
    sr = request.form.get('signed_request', '')
    for s in secrets_list():
        if (p := parse_signed_request(sr, s)):
            return p
    return None


@bp.post('/api/meta/deauthorize')
def deauthorize():
    p = _signed()
    if not p:
        return jsonify(error='bad signed_request'), 400
    uid = str(p.get('user_id') or '')
    run("update ig_accounts set status = 'revoked' where ig_user_id = ?", (uid,))
    return {'ok': True}


@bp.post('/api/meta/data-deletion')
def data_deletion():
    p = _signed()
    if not p:
        return jsonify(error='bad signed_request'), 400
    uid, code = str(p.get('user_id') or ''), secrets.token_hex(8)
    run('update audit_runs set result = null where username in (select username from ig_accounts where ig_user_id = ?)', (uid,))  # full audits can hold private insights
    run('delete from ig_accounts where ig_user_id = ?', (uid,))
    run('delete from webhook_events where ig_user_id = ?', (uid,))
    for t in ('links', 'rule_steps', 'media_daily', 'chat_messages', 'contacts', 'lead_state', 'comment_flags', 'shield_settings', 'leads', 'dm_log',
              'account_daily', 'media_insights', 'audience_snapshots', 'client_reports', 'report_brands', 'brand_voices', 'bio_pages'):  # link_clicks go with links; buttons, pictures and counts with bio_pages
        run(f'delete from {t} where ig_user_id = ?', (uid,))
    run('insert into deletion_requests (code, ig_user_id, source, done_at) values (?, ?, ?, now())', (code, uid, 'meta'))
    return {'url': base_url() + '/data-deletion/?code=' + code, 'confirmation_code': code}


@bp.get('/api/meta/deletion-status')
def deletion_status():
    r = row('select requested_at, done_at from deletion_requests where code = ?', (request.args.get('code', ''),))
    return {'found': bool(r), 'done': bool(r and r['done_at']), 'requested_at': r and r['requested_at']}
