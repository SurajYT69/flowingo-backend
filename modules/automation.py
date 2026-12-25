"""Module 5: DM automation through Meta's official API (Unified-login token, graph.facebook.com).

Triggers:  comment      someone comments a keyword -> one private reply DM (+ optional public reply under the comment)
           dm           someone DMs a keyword -> reply (inside the 24 h window, which their message opens)
           story_reply  someone replies to a story -> reply
Lead capture: the rule asks for an email/phone first; the next DM from that person is checked, saved to `leads`
with the consent line shown, then the link is sent.
A question is never hidden by an auto-reply: what no rule could use, also while a rule waits for a tap, a follow or a contact,
keeps the chat in "unanswered" until a person answers (`agrees`, inbox.left_open). The rules themselves go on as always.

Safety (before every send): never reply to our own comments or echoes; one private reply per comment (claimed in
dm_log before sending, so duplicate webhooks can't double-send); max DM_MAX_PER_HOUR sends per account per hour
(default 500, safely under Meta's 750/hr private-reply limit; overflow is queued, sent by the jobs tick); block
detection: code 368 (subcode 1404169) pauses the account immediately for 24 h (368 is in Meta's Graph error table; subcode 1404169 was not found on a Meta page, so pausing is our cautious choice); 613 (rate limit) backs off via queue;
100/2534001 (archived/deleted thread) is treated as a per-recipient skip, not an account block.
Missed-comment sweep (jobs, every 5 min): last 72 h of comments on posts with active rules, max 30 per sweep.
AUTOMATION_DRY_RUN=1 = log what would be sent, call nothing. Patterns from openreply (MIT).
"""
import csv, io, json, random, re, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from .common import env, refuse, row, rows, run
from .connections import graph_url, look, token_for
from . import inbox, tracking

bp = Blueprint('automation', __name__)
TRIGGERS = ('comment', 'dm', 'story_reply', 'story_mention')
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
PHONE = re.compile(r'(?:\+?91[\s-]?)?([6-9]\d{4}[\s-]?\d{5})\b')
NEGATIVE_WORDS = (
    'scam', 'fake', 'fraud', 'worst', 'waste', 'bakwas', 'thug', 'refund', 'spam', 'bot',
    'report', 'cheat', 'loot', 'unsubscribe', 'hate', 'disgusting', 'pathetic', 'dhoka',
)
BLOCK = (368, 1404169)

# Verified against Meta Messenger/Instagram Messaging docs (2026-12-20):
# (code, subcode) or code -> (category, plain_reason, fix)
ERROR_MAP = {
    (368, 1404169): ('block', 'Instagram temporarily blocked messaging on this account.', 'Wait 24-48 hours and check Account Status in the Instagram app.'),
    368: ('block', 'Instagram temporarily blocked messaging on this account.', 'Wait 24-48 hours and check Account Status in the Instagram app.'),
    (613, 2534040): ('rate_limit', 'Instagram messaging rate limit reached.', 'Slow down sends; queued messages will retry automatically.'),
    613: ('rate_limit', 'Instagram messaging rate limit reached.', 'Slow down sends; queued messages will retry automatically.'),
    (100, 2534001): ('recipient', 'Recipient archived or deleted the conversation, or thread does not exist.', 'Skip this person; no action needed.'),
    (100, 2534025): ('comment', 'Comment is invalid for a private reply (over 7 days old, already replied, deleted, or own comment).', 'No action needed; only one private reply per comment within 7 days.'),
    (100, 2534037): ('routing', 'Another app owns this conversation.', 'In Meta Business Suite -> Inbox settings -> Conversation routing, set Flowingo as primary.'),
    (10, 2534022): ('window', 'Outside the 24-hour messaging window.', 'The person must message or tap a button before another DM can be sent.'),
    (200, 2534041): ('permission', 'Account owner disabled access to Instagram messages.', 'In Instagram app -> Settings -> Messages and story replies -> Message controls -> Connected tools, turn ON Allow access to messages.'),
    200: ('permission', 'Instagram refused the message because of a permission setting (usually Connected tools is off).', 'In Instagram app -> Settings -> Messages and story replies -> Message controls -> Connected tools, turn ON Allow access to messages.'),
    551: ('recipient', 'Recipient is unavailable or has blocked messages from this account.', 'Skip this person; do not retry.'),
    190: ('auth', 'Instagram access token expired or account disconnected.', 'Reconnect the Instagram account in Settings.'),
}


def explain_error(err):
    """Return (category, plain_reason, fix) for a Meta error dict."""
    if not err:
        return None
    code, sub = err.get('code'), err.get('error_subcode')
    hit = ERROR_MAP.get((code, sub)) or ERROR_MAP.get(code)
    if hit:
        return hit
    return ('other', err.get('message') or 'Instagram API error.', 'Check error code in Meta docs.')


def cap():
    return int(env('DM_MAX_PER_HOUR', '500') or 500)


def dedupe_hours():
    return int(env('DM_DEDUPE_HOURS', '0') or 0)


def is_negative_comment(text):
    t = (text or '').lower()
    return any(re.search(r'(?<!\w)' + re.escape(w) + r'(?!\w)', t) for w in NEGATIVE_WORDS)


def should_public_reply(count, first_n=25, mid_n=60, cap_n=100, roll=None):
    """Viral-post protection: always reply to first N, then taper down, cap at cap_n."""
    if count < first_n:
        return True
    if count >= cap_n:
        return False
    r = random.random() if roll is None else roll
    return r < (0.5 if count < mid_n else 0.25)


def public_replies_recent(ws, ig, rule_id):
    r = row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and automation_id = ? "
            "and kind = 'public_reply' and status in ('sent', 'queued') and at > now() - interval '24 hours'",
            (ws, ig, rule_id))
    return r['n'] if r else 0


def recently_sent(ws, ig, rule_id, uid, hours=None):
    h = dedupe_hours() if hours is None else hours
    if h <= 0 or not uid:
        return False
    r = row("select 1 as x from dm_log where workspace_id = ? and ig_user_id = ? and automation_id = ? "
            "and recipient_id = ? and kind in ('private_reply', 'dm') and status in ('sent', 'queued') "
            "and at > now() - (? || ' hours')::interval limit 1", (ws, ig, rule_id, uid, h))
    return bool(r)


def find_conflicts(rule, existing):
    """Warn if another enabled rule on the same account can match the same trigger, post, and keyword."""
    if not rule.get('enabled', True):
        return []
    warns = []
    r_media = set(rule.get('media_ids') or [])
    r_kws = {k.strip().lower() for k in (rule.get('keywords') or []) if k.strip()}
    for other in existing:
        if other.get('id') == rule.get('id') or not other.get('enabled', True):
            continue
        if other.get('trigger') != rule.get('trigger'):
            continue
        o_media = set(other.get('media_ids') or [])
        if rule.get('next_post_since') or other.get('next_post_since'):
            continue  # its post is not known yet
        media_overlap = not r_media or not o_media or bool(r_media & o_media)
        if not media_overlap:
            continue
        o_kws = {k.strip().lower() for k in (other.get('keywords') or []) if k.strip()}
        kw_overlap = not r_kws or not o_kws or bool(r_kws & o_kws)
        if kw_overlap:
            name = other.get('name') or other.get('trigger')
            warns.append(f"{name} (rule {other.get('id')}) answers the same words. When both match, only the older rule replies." if bool(r_media) == bool(o_media)
                         else f"On the picked posts this rule answers instead of {name}." if r_media else f"{name} still answers on the posts picked for it.")
    return warns


def whatsapp_url(phone, text=''):
    digits = re.sub(r'\D', '', str(phone or ''))
    if len(digits) == 10:
        digits = '91' + digits
    if not digits:
        return ''
    q = f"?text={urllib.parse.quote(text)}" if text else ''
    return f"https://wa.me/{digits}{q}"


def upi_url(vpa, name='', amount=None, note=''):
    vpa = str(vpa or '').strip()
    if '@' not in vpa:
        return ''
    params = {'pa': vpa}
    if name:
        params['pn'] = str(name)[:60]
    if amount not in (None, ''):
        params['am'] = f"{float(amount):.2f}"
    if note:
        params['tn'] = str(note)[:80]
    params['cu'] = 'INR'
    return 'upi://pay?' + urllib.parse.urlencode(params)


def message_access(ws):
    """May Flowingo answer messages? Per connected account: {state, refused, since, busy}. Instagram refuses with #200 while the switch "Allow access to messages" is off.
    The newest sign counts. Good: a message from a person arrived, one of ours went out, or our last look (connections.look) found the switch on.
    Bad: Instagram refused a message, or our last look found the switch off. ok | blocked | unknown = no sign yet.
    refused, since = replies refused after our last message went out, busy = auto-replies are on. Replies under comments need another permission, so they prove nothing here."""
    out, newest = {}, lambda *at: max((t for t in at if t), default=None)
    for r in rows('select a.ig_user_id, a.messages_on, a.messages_checked_at as looked, s.at as sent_at, h.at as heard_at, r.n as refused, r.first_at as since, r.last_at as refused_at, '
                  'exists (select 1 from automations m where m.workspace_id = a.workspace_id and m.ig_user_id = a.ig_user_id and m.enabled) as busy from ig_accounts a '
                  'left join lateral (select c.last_inbound_at as at from contacts c where c.workspace_id = a.workspace_id and c.ig_user_id = a.ig_user_id '
                  'and c.last_inbound_at is not null order by c.last_inbound_at desc limit 1) h on true '
                  "left join lateral (select l.at from dm_log l where l.workspace_id = a.workspace_id and l.ig_user_id = a.ig_user_id and l.status = 'sent' and l.kind <> 'public_reply' "
                  "and l.reason is distinct from 'dry run' order by l.at desc limit 1) s on true "
                  "left join lateral (select count(*) as n, min(l.at) as first_at, max(l.at) as last_at from dm_log l where l.workspace_id = a.workspace_id and l.ig_user_id = a.ig_user_id "
                  "and l.error_code = 200 and l.kind <> 'public_reply' and l.at > coalesce(s.at, '-infinity'::timestamptz)) r on true "
                  'where a.workspace_id = ?', (ws,)):
        good = newest(r['sent_at'], r['heard_at'], r['looked'] if r['messages_on'] else None)
        bad = newest(r['refused_at'], r['looked'] if r['messages_on'] is False else None)
        state = 'blocked' if bad and (not good or bad >= good) else 'ok' if good else 'unknown'
        out[r['ig_user_id']] = {'state': state, 'refused': r['refused'], 'since': r['since'], 'busy': r['busy']}
    return out


UNCLEAR = {}  # (workspace, account) -> when Instagram's answer last said nothing about the switch: asking again at once would not help


@bp.get('/api/automation/access')
def access_now():
    """Looks at the switch in the Instagram app right now; the setup screen asks every few seconds while it is open.
    -> {state, refused, since, busy, sure}. sure = Instagram gave a clear answer; if not, only a real message can tell."""
    ig = str(request.args.get('ig') or '')
    a = row("select status, messages_checked_at > now() - interval '4 seconds' as fresh from ig_accounts where workspace_id = ? and ig_user_id = ?", (g.ws, ig))
    if not a:
        return jsonify(error='This account is not connected.'), 404
    key, sure = (g.ws, ig), bool(a['fresh'])
    if not sure and a['status'] == 'active' and not dry() and time.time() - UNCLEAR.get(key, 0) > 60:
        sure = look(g.ws, ig, token_for(g.ws, ig)) is not None
        if not sure:
            UNCLEAR[key] = time.time()
    return {**message_access(g.ws)[ig], 'sure': sure}


def account_checks(acct, errs, access='unknown'):
    """Onboarding and permission diagnostics for a connected Instagram account. access = its state from message_access."""
    scopes = set(acct.get('scopes') or []) if isinstance(acct.get('scopes'), list) else set(str(acct.get('scopes') or '').replace(',', ' ').split())
    scopes = {s for s in scopes if s.startswith('instagram_')}  # today's connect only saves "webhooks:on": no list means not known, not missing
    err_pairs = {(e.get('code'), e.get('subcode')) for e in (errs or [])}
    connected_tools_ok = access != 'blocked'
    routing_ok = (100, 2534037) not in err_pairs
    warnings = []
    if acct.get('status') != 'active':
        warnings.append('Instagram account is not active. Reconnect it in Settings.')
    if scopes and 'instagram_manage_messages' not in scopes:
        warnings.append('Missing instagram_manage_messages permission. Reconnect with the Flowingo connect config.')
    if scopes and 'instagram_manage_comments' not in scopes:
        warnings.append('Missing instagram_manage_comments permission. Reconnect with the Flowingo connect config.')
    if not connected_tools_ok:
        warnings.append('Enable Allow access to messages: Instagram app -> Settings -> Messages and story replies -> Message controls -> Connected tools.')
    if not routing_ok:
        warnings.append('Another app owns some conversations. Check Meta Business Suite -> Inbox settings -> Conversation routing.')
    warnings.append('Turn off Meta built-in automated replies and ice breakers so they do not conflict with Flowingo.')
    return {
        'token_active': acct.get('status') == 'active',
        'has_messages_scope': ('instagram_manage_messages' in scopes) if scopes else None,
        'has_comments_scope': ('instagram_manage_comments' in scopes) if scopes else None,
        'message_access': access,
        'connected_tools_ok': connected_tools_ok,
        'routing_ok': routing_ok,
        'warnings': warnings,
    }


def dry():
    return env('AUTOMATION_DRY_RUN') == '1'


# ---------- Graph calls ----------

def call(ws, ig, path, body=None, method=None, **q):
    """-> (json, error dict or None). Error dict has message, code, error_subcode."""
    if dry() and body is not None:
        return {'dry_run': True, 'message_id': 'dry'}, None
    tok = token_for(ws, ig)
    if not tok:
        return {}, {'message': 'account not connected', 'code': 190}
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(graph_url(path, **q), data=data, method=method,
                                 headers={'Authorization': 'Bearer ' + tok, **({'Content-Type': 'application/json'} if data else {})})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r), None
    except urllib.error.HTTPError as e:
        try:
            err = json.load(e).get('error') or {}
        except Exception:
            err = {}
        return {}, {'message': err.get('message') or f'HTTP {e.code}', 'code': err.get('code'), 'error_subcode': err.get('error_subcode')}
    except Exception as e:
        return {}, {'message': str(e), 'code': None}


def clip_bytes(text, limit=1000):
    """Meta: plain message text must be UTF-8 and 1000 bytes or less (Devanagari is 3 bytes a character)."""
    b = str(text or '').encode('utf-8')
    return str(text or '') if len(b) <= limit else b[:limit].decode('utf-8', 'ignore')


def message_body(text, buttons):
    text = text[:640]
    bs = [b for b in (buttons or []) if b.get('title') and (b.get('url') or b.get('payload'))][:3]
    if not bs:
        return {'text': clip_bytes(text)}
    return {'attachment': {'type': 'template', 'payload': {'template_type': 'button', 'text': text, 'buttons': [
        {'type': 'postback', 'payload': b['payload'], 'title': b['title'][:20]} if b.get('payload') else
        {'type': 'web_url', 'url': b['url'], 'title': b['title'][:20]} for b in bs]}}}


def link_card_body(title, url, subtitle='', image_url='', button_title='Open link'):
    """Meta generic template card (avoids separate throttling of raw URLs in plain-text DMs)."""
    el = {'title': str(title or 'Open link')[:80],
          'buttons': [{'type': 'web_url', 'url': str(url), 'title': str(button_title or 'Open link')[:20]}]}
    if subtitle:
        el['subtitle'] = str(subtitle)[:80]
    if image_url and re.match(r'https?://', str(image_url)):
        el['image_url'] = str(image_url)
    return {'attachment': {'type': 'template', 'payload': {'template_type': 'generic', 'elements': [el]}}}


def compute_health_score(sent_24h, failed_24h, sent_last_hour, hourly_cap, queued, is_paused, token_active, webhooks_on=True, err_pairs=None, has_rule_variation=True):
    """ReplyKaro-style 0-100 Account Health Score across 7 weighted factors (max 100)."""
    err_pairs = set(err_pairs or [])
    total_24h = sent_24h + failed_24h
    dm_success = 15 if total_24h == 0 else round(15 * (sent_24h / total_24h))
    auto_health = 0 if is_paused else (15 if not any(c == 200 for c, _ in err_pairs) and (100, 2534037) not in err_pairs else 7)
    vel_ratio = (sent_last_hour / max(hourly_cap, 1))
    velocity = 15 if vel_ratio < 0.7 else (10 if vel_ratio < 0.9 else 5)
    meta_api = 0 if any(c in (368,) for c, _ in err_pairs) else (8 if any(c in (613,) for c, _ in err_pairs) else 15)
    backlog = 15 if queued < 10 else (10 if queued < 50 else (5 if queued < 150 else 0))
    msg_quality = 15 if has_rule_variation else 10
    token = 10 if token_active else 0
    raw_score = dm_success + auto_health + velocity + meta_api + backlog + msg_quality + token
    if not webhooks_on:
        raw_score -= 20
    score = max(0, min(100, raw_score))
    return {
        'score': score,
        'band': 'healthy' if score >= 80 else ('watch' if score >= 50 else 'at_risk'),
        'breakdown': {
            'dm_success': dm_success, 'automation_health': auto_health, 'velocity': velocity,
            'meta_api': meta_api, 'queue_backlog': backlog, 'message_quality': msg_quality,
            'token_health': token, 'webhook_penalty': -20 if not webhooks_on else 0,
        },
    }


COLLAB_WORDS = ('collab', 'collaboration', 'sponsored', 'partnership', 'paid', 'campaign', 'barter', 'promotion', 'promo', 'brand deal', 'rate card', 'deliverable')
MONEY_RE = re.compile(r'(?:₹|rs\.?|inr|\$)\s?[\d,]+(?:\.\d+)?\s?k?|\b\d{2,}\s?k\b', re.I)


def triage_collab_message(text, min_budget=0):
    """Classify a brand collab DM into most_relevant / less_relevant / waiting + missing-detail questions."""
    t = (text or '').strip()
    low = t.lower()
    is_collab = any(w in low for w in COLLAB_WORDS)
    money = MONEY_RE.search(t)
    has_deliverable = any(w in low for w in ('reel', 'story', 'stories', 'post', 'carousel', 'video', 'youtube', 'shorts'))
    has_timeline = any(w in low for w in ('week', 'month', 'day', 'tomorrow', 'urgent', 'deadline', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'))
    is_barter_only = 'barter' in low and not money
    missing = []
    if not money and not is_barter_only:
        missing.append('What is your budget for this collaboration?')
    if not has_deliverable:
        missing.append('Which deliverables do you need (Reel, Story, Carousel)?')
    if not has_timeline:
        missing.append('What is your target posting timeline?')
    if not is_collab:
        bucket = 'less_relevant'
    elif is_barter_only and min_budget > 0:
        bucket = 'less_relevant'
    elif missing:
        bucket = 'waiting'
    else:
        bucket = 'most_relevant'
    return {
        'bucket': bucket,
        'is_collab': is_collab,
        'mentions_budget': bool(money),
        'budget_text': money.group(0) if money else None,
        'is_barter': is_barter_only,
        'has_deliverable': has_deliverable,
        'has_timeline': has_timeline,
        'follow_up_questions': missing[:3],
    }


def fill(text, username):
    if username:
        return (text or '').replace('{username}', '@' + username)
    return re.sub(r'\s*\{username\}', '', text or '')  # unknown name: drop it cleanly ("Hey!" not "Hey there")


def uname_of(ws, ig, uid):
    r = row("select recipient_username as u from dm_log where workspace_id = ? and ig_user_id = ? and recipient_id = ? "
            "and recipient_username is not null order by id desc limit 1", (ws, ig, uid))
    return r and r['u']


# ---------- matching ----------

def matches(rule, text):
    kws = [k.strip().lower() for k in (rule.get('keywords') or []) if k.strip()]
    if not kws:
        return True
    t = (text or '').lower()
    if rule.get('match') == 'partial':
        return any(k in t for k in kws)
    return any(re.search(r'(?<!\w)' + re.escape(k) + r'(?!\w)', t) for k in kws)


def rules_for(ws, ig, trigger):
    return rows('select * from automations where workspace_id = ? and ig_user_id = ? and trigger = ? and enabled order by id', (ws, ig, trigger))


def next_post(posts, since):
    """Pure. The first post published after `since`: [{id, timestamp}] -> id or None."""
    new = [(t, p['id']) for p in posts if p.get('timestamp') and (t := datetime.strptime(p['timestamp'], '%Y-%m-%dT%H:%M:%S%z')) > since]
    return min(new)[1] if new else None


def bind_next(ws, ig, media=None):
    """Rules waiting for the next post: attach it once it is live. `media` = the post a comment came in on (a known older post needs no call)."""
    waiting = rows("select id, next_post_since from automations where workspace_id = ? and ig_user_id = ? and trigger = 'comment' and enabled and next_post_since is not null", (ws, ig))
    if not waiting:
        return 0
    if media:
        known = row('select posted_at from media_insights where workspace_id = ? and ig_user_id = ? and media_id = ?', (ws, ig, media))
        if known and known['posted_at'] <= min(r['next_post_since'] for r in waiting):
            return 0
    res, err = call(ws, ig, f'{ig}/media', fields='id,timestamp', limit=25)
    n = 0
    for r in waiting:
        if (mid := next_post(res.get('data', []), r['next_post_since'])):
            run('update automations set media_ids = ?, next_post_since = null, updated_at = now() where id = ? and next_post_since is not null', ([mid], r['id']))
            n += 1
    return n


# ---------- guard ----------

def paused(ws, ig):
    gd = row('select paused_until, pause_reason from account_guard where workspace_id = ? and ig_user_id = ?', (ws, ig))
    return gd if gd and gd['paused_until'] and gd['paused_until'] > datetime.now(timezone.utc) else None


def sent_last_hour(ws, ig):
    r = row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and status = 'sent' "
            "and kind in ('private_reply', 'dm', 'manual') and at > now() - interval '1 hour'", (ws, ig))
    return r['n'] if r else 0


def pause_account(ws, ig, hours=24, reason='Instagram temporarily blocked messaging (code 368). Paused 24 hours.'):
    """Immediately pause automated sends for an account (used on Meta code 368 / 1404169)."""
    now = row('select now() as t')['t']
    run('insert into account_guard (workspace_id, ig_user_id, strikes, paused_until, pause_reason) values (?, ?, ?, ?, ?) '
        'on conflict (workspace_id, ig_user_id) do update set strikes = ?, paused_until = excluded.paused_until, pause_reason = excluded.pause_reason',
        (ws, ig, '[]', now + timedelta(hours=hours), reason, '[]'))


def strike(ws, ig, recipient):
    """Legacy helper kept for compatibility; 100/2534001 is no longer treated as a block."""
    return False


# ---------- sending ----------

def claim(ws, ig, rule_id, kind, target, rid, uname, text, body=None):
    """Reserve (kind, target) before sending. False if it was already sent or queued."""
    r = rows('insert into dm_log (workspace_id, ig_user_id, automation_id, kind, target, recipient_id, recipient_username, text, body, status) '
             "values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued') on conflict do nothing returning id as log_id",  # not 'returning id': engine.PG treats that as lastrowid
             (ws, ig, rule_id, kind, target, rid, uname, text, json.dumps(body) if body else None))
    return r[0]['log_id'] if r else None


def finish(log_id, status, reason=None, err=None):
    run('update dm_log set status = ?, reason = ?, error_code = ?, error_subcode = ?, at = now() where id = ?',
        (status, reason, (err or {}).get('code'), (err or {}).get('error_subcode'), log_id))


def deliver(ws, ig, log_id, kind, target, recipient, body, rule_id=None):
    """Send one message now, respecting pause and hourly cap. Returns status."""
    if paused(ws, ig):
        return 'queued'  # stays queued; jobs retries after the pause
    if kind != 'public_reply' and sent_last_hour(ws, ig) >= cap():
        return 'queued'
    if kind == 'public_reply':
        res, err = call(ws, ig, f'{target}/replies', {'message': body['text']}, method='POST')
    else:
        to = {'comment_id': target} if kind == 'private_reply' else {'id': recipient}
        res, err = call(ws, ig, f'{ig}/messages', {'recipient': to, 'message': body}, method='POST')
    if err:
        cat, reason, _fix = explain_error(err)
        if cat == 'block':
            pause_account(ws, ig, hours=24, reason=reason)
            finish(log_id, 'queued', reason, err)
            return 'queued'
        if cat == 'rate_limit':
            finish(log_id, 'queued', reason, err)
            return 'queued'
        finish(log_id, 'failed', reason, err)
        return 'failed'
    finish(log_id, 'sent', 'dry run' if res.get('dry_run') else None)
    # Instagram answers with the person's messaging id; a comment only gives a different one.
    recipient = str(res.get('recipient_id') or recipient or '')
    if kind != 'public_reply' and recipient:
        inbox.quietly(inbox.sent, ws, ig, recipient, f'dry:{log_id}' if res.get('dry_run') else res.get('message_id') or f'log:{log_id}', body,
                      'manual' if kind == 'manual' else 'rule', rule_id)
        run('insert into contacts (workspace_id, ig_user_id, user_id, last_outbound_at) values (?, ?, ?, now()) on conflict '
            '(workspace_id, ig_user_id, user_id) do update set last_outbound_at = now()', (ws, ig, recipient))
    if rule_id and kind != 'public_reply':
        run('update automations set sent_count = sent_count + 1 where id = ?', (rule_id,))
    return 'sent'


def send(ws, ig, rule, kind, target, recipient, uname, text, buttons=None):
    tracking.mark_start()
    body = {'text': text[:1000]} if kind == 'public_reply' else message_body(text, buttons)
    log_id = claim(ws, ig, rule and rule['id'], kind, target, recipient, uname, text, body)
    if not log_id:
        return 'duplicate'
    if kind != 'public_reply' and not dry():
        body = tracking.wrap(ws, ig, rule and rule['id'], log_id, recipient, body)
    st = deliver(ws, ig, log_id, kind, target, recipient, body, rule and rule['id'])
    if st == 'queued':
        run("insert into jobs (workspace_id, kind, payload, run_at) values (?, 'dm_send', ?, now() + interval '5 minutes')",
            (ws, json.dumps({'log_id': log_id, 'ig': ig, 'kind': kind, 'target': target, 'recipient': recipient, 'body': body,
                             'rule_id': rule and rule['id']})))
    return st


GATE_TEXT = 'You are one step away {username}! This is for followers only. Follow the account, then tap the button below.'
NOT_FOLLOWING_TEXT = 'We cannot see your follow yet. Follow the account, then tap the button again.'
FOLLOW_BUTTON = 'I am following'  # Meta: button titles max 20 chars
OPENER_TEXT = 'Hey {username}! Tap the button below and I will send it right away.'
OPENER_BUTTON = 'Send it'
PROFILE_BUTTON = 'Visit profile'
ASK_TEXT = 'Reply with your email or phone number and I will send the link.'
CONSENT_TEXT = 'Your email or phone is used only for this offer. Reply "delete" anytime to remove it.'


def later(ws, ig, rule, kind, target, recipient, uname, text):
    """Claim now, send from the jobs tick (within ~5 minutes)."""
    body = {'text': text[:1000]} if kind == 'public_reply' else message_body(text, None)
    log_id = claim(ws, ig, rule and rule['id'], kind, target, recipient, uname, text, body)
    if log_id:
        run("insert into jobs (workspace_id, kind, payload, run_at) values (?, 'dm_send', ?, now())",
            (ws, json.dumps({'log_id': log_id, 'ig': ig, 'kind': kind, 'target': target, 'recipient': recipient, 'body': body,
                             'rule_id': rule and rule['id']})))
    return 'queued' if log_id else 'duplicate'


def follows(ws, ig, user_id):
    """True / False, or None when Instagram can't tell us (the gate then stays closed)."""
    if not user_id:
        return None
    res, err = call(ws, ig, user_id, fields='is_user_follow_business')
    if err or 'is_user_follow_business' not in res:
        return None
    return bool(res['is_user_follow_business'])


def opener_button(rule):
    return [{'title': (rule.get('opener_button_text') or OPENER_BUTTON)[:20], 'payload': f"open:{rule['id']}"}]


def gate_button(rule, ws=None, ig=None):
    """Follow gate buttons: [Visit profile -> instagram profile] + [I am following -> re-check]."""
    bs = []
    label = rule.get('profile_button_text')
    un = own_username(ws, ig) if ws and ig else None
    if un and label != '':
        bs.append({'title': (label or PROFILE_BUTTON)[:20], 'url': f'https://www.instagram.com/{un}/'})
    return bs + [{'title': (rule.get('follow_button_text') or FOLLOW_BUTTON)[:20], 'payload': f"follow:{rule['id']}"}]


def reward(rule, uname):
    """What comes after the gate: the contact ask (lead capture) or the content. -> (text, buttons, next_step)"""
    if rule.get('ask_contact'):
        return fill(rule.get('ask_text') or ASK_TEXT, uname) + '\n\n' + (rule.get('consent_text') or CONSENT_TEXT), None, 'contact'
    return fill(rule['dm_text'], uname), rule.get('buttons') or [], None


def first_message(ws, ig, rule, user_id, uname):
    """What the rule sends first. -> (text, buttons, conversation step to remember or None)"""
    if rule.get('follow_gate'):
        if follows(ws, ig, user_id) is not True:
            return fill(rule.get('follow_gate_text') or GATE_TEXT, uname), gate_button(rule, ws, ig), 'follow'
        tracking.step(ws, ig, rule['id'], user_id, 'following')
    return reward(rule, uname)


# ---------- event processing ----------

# What people type instead of tapping "Send it" or "I am following". Every word must be in one of these lists, in the rule's keywords or on its buttons, and one of them must say yes.
YES = frozenset('yes yess yeah yep yup ya ok okay okey okk k kk sure done follow followed following send sent link want please pls plz start hi hello hey thanks thank thankyou thanku thx ty '
                'haan han haa ha ji hanji theek chahiye bhejo bhej bhejdo karo kiya kia diya dia liya lia gaya gya hogaya hogya kardiya karliya krdiya krliya '
                'हाँ हां हा जी ओके भेजो भेज किया दिया लिया गया फॉलो लिंक चाहिए धन्यवाद नमस्ते'.split())
FILLER = frozenset('i im am ive have has did now already just it me you u your ur the this that to my account page id profile insta instagram again too also and so very much need '
                   'bro bhai sir mam maam madam dear kar kr ho hai h hu hun hoon main mai maine aap aapko ko do de dedo dijiye mujhe कर दो है हो हूँ मैं मैंने को मुझे आपको'.split())
ASKS = frozenset('do does did can could will would shall should may is are was were have has what when where which who whose why how kya kab kaise kahan kaha kitna kitne kitni kaun kyu kyun '
                 'क्या कब कैसे कहाँ कहां कितना कितने कितनी कौन क्यों'.split())


def agrees(msg, text, rule):
    """Pure. Is this the tap, only typed: "done", "yes please", the rule's keyword, a thumbs up? When in doubt it is not, then a person sees it."""
    if not text.strip():  # a photo or a voice message can hold a question, a heart cannot
        return all((a or {}).get('type') == 'like_heart' for a in msg.get('attachments') or [])
    words = lambda s: [w for w in (''.join(c for c in x if c.isalnum() or 0x900 <= ord(c) <= 0x963) for x in str(s).lower().split()) if w]
    said = words(text)
    own = [words(s) for s in [*(rule.get('keywords') or []), rule.get('opener_button_text') or OPENER_BUTTON, rule.get('follow_button_text') or FOLLOW_BUTTON]]
    if said and said in own:
        return True
    if any(c in text for c in '?？❓❔⁉') or said and said[0] in ASKS:
        return False
    yes = YES.union(*own) - FILLER
    return not said or all(w in yes or w in FILLER for w in said) and any(w in yes for w in said)


def handle_comment(ws, ig, v):
    c_id, text = v.get('id'), v.get('text') or ''
    who = v.get('from') or {}
    uid, uname = who.get('id'), who.get('username')
    if not c_id or uid == ig or (uname and uname == own_username(ws, ig)):
        return ['skip: own comment']
    media = (v.get('media') or {}).get('id')
    out = []
    bind_next(ws, ig, media)
    for r in sorted(rules_for(ws, ig, 'comment'), key=lambda r: not r['media_ids']):  # a rule made for this post wins over an "any post" rule
        if r['next_post_since'] or (r['media_ids'] and media not in r['media_ids']):
            continue
        if not matches(r, text):
            continue
        if recently_sent(ws, ig, r['id'], uid):
            out.append(f"rule {r['id']}: skip (frequency cap)")
            continue
        if r.get('opener', True):  # one private reply per comment: a button that opens the conversation
            msg, buttons, step = fill(r.get('opener_text') or OPENER_TEXT, uname), opener_button(r), 'open'
        else:
            msg, buttons, step = first_message(ws, ig, r, uid, uname)
        st = send(ws, ig, r, 'private_reply', c_id, uid, uname, msg, buttons)
        if step and st in ('sent', 'queued') and uid:
            set_lead_state(ws, ig, uid, r['id'], step)
        if r['public_replies'] and st in ('sent', 'queued'):  # posted by the jobs tick: keeps the webhook fast (Meta times it out)
            if is_negative_comment(text):
                out.append(f"rule {r['id']}: public reply skipped (negative comment)")
            elif not should_public_reply(public_replies_recent(ws, ig, r['id'])):
                out.append(f"rule {r['id']}: public reply skipped (viral cap)")
            else:
                later(ws, ig, r, 'public_reply', c_id, uid, uname, fill(random.choice(r['public_replies']), uname))
        out.append(f"rule {r['id']}: {st}")
        break  # one private reply per comment
    return out or ['no rule matched']


def handle_message(ws, ig, m):
    msg, pb = m.get('message') or {}, m.get('postback') or {}
    uid = (m.get('sender') or {}).get('id')
    if (not msg and not pb) or msg.get('is_echo') or msg.get('is_deleted') or not uid or uid == ig:
        return ['skip: echo/own/unsent']
    text = msg.get('text') or pb.get('title') or ''
    mid = msg.get('mid') or pb.get('mid') or f"{uid}:{m.get('timestamp')}"
    run('insert into contacts (workspace_id, ig_user_id, user_id, last_inbound_at) values (?, ?, ?, ?) on conflict '
        '(workspace_id, ig_user_id, user_id) do update set last_inbound_at = greatest(contacts.last_inbound_at, excluded.last_inbound_at)', (ws, ig, uid, inbox.event_time(m)))
    if (pb.get('payload') or '').startswith('open:'):  # opener button: conversation is open, continue the rule
        r = row('select * from automations where id = ? and workspace_id = ? and ig_user_id = ?', (int(pb['payload'][5:]), ws, ig))
        return [continue_rule(ws, ig, uid, mid, r) if r else 'opener: rule gone']
    if (pb.get('payload') or '').startswith('follow:'):  # "I am following" button
        r = row('select * from automations where id = ? and workspace_id = ? and ig_user_id = ?', (int(pb['payload'][7:]), ws, ig))
        return [follow_check(ws, ig, uid, mid, r) if r else 'follow button: rule gone']
    if (mt := re.fullmatch(r'menu:(\d+)', pb.get('payload') or '')):  # conversation starter or DM menu item linked to a rule
        r = row('select * from automations where id = ? and workspace_id = ? and ig_user_id = ? and enabled', (int(mt.group(1)), ws, ig))
        if r:
            out, buttons, step = first_message(ws, ig, r, uid, uname_of(ws, ig, uid))
            s = send(ws, ig, r, 'dm', mid, uid, None, out, buttons)
            if step and s in ('sent', 'queued'):
                set_lead_state(ws, ig, uid, r['id'], step)
            return [f"menu -> rule {r['id']}: {s}"]
    if text.strip().lower() == 'delete':
        inbox.quietly(inbox.forget, ws, ig, uid)
    if text.strip().lower() in ('delete', 'stop'):  # the consent line promises this at any time, also after the lead was saved
        tracking.forget(ws, ig, uid)
        ld = row('select automation_id from leads where workspace_id = ? and ig_user_id = ? and user_id = ? order by id desc limit 1', (ws, ig, uid))
        if ld:
            run('delete from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
            run('delete from leads where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
            r = row('select * from automations where id = ?', (ld['automation_id'],))
            return ['lead: deleted on request ' + send(ws, ig, r, 'dm', mid, uid, None, 'Done. Your details have been deleted.')]
    st = row('select automation_id, step from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ? and expires_at > now()', (ws, ig, uid))
    if st and st['step'] in ('open', 'follow'):
        r = row('select * from automations where id = ?', (st['automation_id'],))
        if not r:
            return ['opener: rule gone' if st['step'] == 'open' else 'follow: rule gone']
        if not agrees(msg, text, r):
            inbox.quietly(inbox.left_open, ws, mid, r['id'])
        return [(continue_rule if st['step'] == 'open' else follow_check)(ws, ig, uid, mid, r)]
    if st:
        return [lead_reply(ws, ig, uid, mid, text, st['automation_id'])]
    atts = msg.get('attachments') or []
    is_mention = any((a or {}).get('type') == 'story_mention' for a in atts)
    trigger = 'story_mention' if is_mention else ('story_reply' if (msg.get('reply_to') or {}).get('story') else 'dm')
    for r in rules_for(ws, ig, trigger):
        if matches(r, text):
            if recently_sent(ws, ig, r['id'], uid):
                return [f"rule {r['id']} ({trigger}): skip (frequency cap)"]
            out, buttons, step = first_message(ws, ig, r, uid, None)
            s = send(ws, ig, r, 'dm', mid, uid, None, out, buttons)
            if step and s in ('sent', 'queued'):
                set_lead_state(ws, ig, uid, r['id'], step)
            return [f"rule {r['id']} ({trigger}): {s}"]
    if not agrees(msg, text, {}):  # typed below "Send it" as well: after a comment Instagram gives the chat another id, so the step is not known here
        inbox.quietly(inbox.left_open, ws, mid)
    return ['no rule matched']


def continue_rule(ws, ig, uid, mid, r):
    """After the opener tap: follow gate (checked with the messaging id, which Meta answers reliably) or the reward."""
    un = uname_of(ws, ig, uid)
    tracking.step(ws, ig, r['id'], uid, 'tapped')
    text, buttons, step = first_message(ws, ig, r, uid, un)
    s = send(ws, ig, r, 'dm', mid, uid, un, text, buttons)
    if step:
        set_lead_state(ws, ig, uid, r['id'], step)
    else:
        run('delete from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
    return f"opened -> {step or 'reward'}: {s}"


def follow_check(ws, ig, uid, mid, r):
    """Person says they followed (button or text). Verified -> reward; otherwise remind with the same button."""
    un = uname_of(ws, ig, uid)
    if follows(ws, ig, uid) is True:
        tracking.step(ws, ig, r['id'], uid, 'following')
        text, buttons, step = reward(r, un)
        s = send(ws, ig, r, 'dm', mid, uid, un, text, buttons)
        if step:
            set_lead_state(ws, ig, uid, r['id'], step)
        else:
            run('delete from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
        return f"follow verified: {s}"
    s = send(ws, ig, r, 'dm', mid, uid, un, fill(r.get('not_following_text') or NOT_FOLLOWING_TEXT, un), gate_button(r, ws, ig))
    set_lead_state(ws, ig, uid, r['id'], 'follow')
    return f"not following yet: {s}"


def set_lead_state(ws, ig, uid, rule_id, step='contact'):
    run('insert into lead_state (workspace_id, ig_user_id, user_id, automation_id, step, expires_at) values (?, ?, ?, ?, ?, now() + interval \'24 hours\') '
        'on conflict (workspace_id, ig_user_id, user_id) do update set automation_id = excluded.automation_id, step = excluded.step, '
        'expires_at = excluded.expires_at', (ws, ig, uid, rule_id, step))


def lead_reply(ws, ig, uid, mid, text, rule_id):
    r = row('select * from automations where id = ?', (rule_id,))
    if not r:
        run('delete from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
        return 'lead: rule gone'
    if text.strip().lower() in ('delete', 'stop'):
        run('delete from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
        run('delete from leads where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
        return 'lead: deleted on request ' + send(ws, ig, r, 'dm', mid, uid, None, 'Done. Your details have been deleted.')
    email, phone = EMAIL.search(text), PHONE.search(text)
    if not (email or phone):  # maybe a real question: the chat stays in Waiting until a person has answered it
        inbox.quietly(inbox.left_open, ws, mid, rule_id)
        return 'lead: invalid ' + send(ws, ig, r, 'dm', mid, uid, None, inbox.CONTACT_HINT)
    consent = r.get('consent_text') or CONSENT_TEXT
    run('insert into leads (workspace_id, ig_user_id, user_id, email, phone, automation_id, consent_text) values (?, ?, ?, ?, ?, ?, ?)',
        (ws, ig, uid, email and email.group(0).lower(), phone and re.sub(r'\D', '', phone.group(1)), rule_id, consent))
    inbox.quietly(inbox.contact_came, ws, ig, uid)
    run('delete from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
    thanks = r.get('thanks_text') or 'Thank you! Here is your link.'
    return 'lead: saved ' + send(ws, ig, r, 'dm', mid, uid, None, thanks + '\n\n' + fill(r['dm_text'], None), r.get('buttons') or [])


_own = {}


def own_username(ws, ig):
    if (ws, ig) not in _own:
        a = row('select username from ig_accounts where workspace_id = ? and ig_user_id = ?', (ws, ig))
        _own[(ws, ig)] = a and a['username']
    return _own[(ws, ig)]


def process_event(ev):
    """One webhook_events row -> automation for every workspace that connected this account."""
    p = ev['payload'] if isinstance(ev['payload'], dict) else json.loads(ev['payload'])
    out = []
    for a in rows("select workspace_id from ig_accounts where ig_user_id = ? and status = 'active'", (ev['ig_user_id'],)):
        ws = a['workspace_id']
        if ev['field'] in ('comments', 'live_comments'):
            out += handle_comment(ws, ev['ig_user_id'], p.get('value') or {})
            if ev['field'] == 'comments':
                from . import moderation
                out += inbox.quietly(moderation.review, ws, ev['ig_user_id'], p.get('value') or {}) or []
        elif ev['field'] == 'messages':
            uid = inbox.quietly(inbox.receive, ws, ev['ig_user_id'], p)  # stored first, so an automatic answer lands after it
            out += handle_message(ws, ev['ig_user_id'], p)
            if uid:
                inbox.quietly(inbox.profile, ws, ev['ig_user_id'], uid)  # after answering: a name is nice, a fast reply matters more
        elif ev['field'] == 'messaging_seen':
            out.append('seen: logged')
        elif ev['field'] == 'story_insights':
            out.append('story_insights: logged')
        elif ev['field'] == 'mentions':
            out.append('mention: logged')
    return out or ['account not connected']


def process_pending(keys=None, limit=25):
    """Claim and process unprocessed webhook events (optionally only these event_keys)."""
    q = ('update webhook_events set processed_at = now() where id in (select id from webhook_events where processed_at is null '
         + ('and event_key = any(?) ' if keys else '') + 'order by id limit ?) returning id, field, ig_user_id, payload')
    done = []
    for ev in rows(q, ((list(keys), limit) if keys else (limit,))):
        try:
            note = process_event(ev)
            run('update webhook_events set error = ? where id = ?', ('; '.join(note)[:500], ev['id']))
        except Exception as e:
            run('update webhook_events set error = ? where id = ?', (f'{type(e).__name__}: {e}'[:500], ev['id']))
            note = [f'error: {e}']
        done.append((ev['id'], note))
    return done


def send_queued(limit=30):
    """Jobs: retry queued sends whose time has come (pause over, hourly room)."""
    out = []
    for j in rows("update jobs set status = 'running', attempts = attempts + 1 where id in (select id from jobs where kind = 'dm_send' "
                  "and status = 'queued' and run_at <= now() order by run_at limit ?) returning id, workspace_id, payload, attempts", (limit,)):
        p = j['payload'] if isinstance(j['payload'], dict) else json.loads(j['payload'])
        st = deliver(j['workspace_id'], p['ig'], p['log_id'], p['kind'], p['target'], p['recipient'], p['body'], p.get('rule_id'))
        if st == 'queued' and j['attempts'] < 48:
            run("update jobs set status = 'queued', run_at = now() + interval '10 minutes' where id = ?", (j['id'],))
        else:
            if st == 'queued':
                finish(p['log_id'], 'failed', 'Gave up after 8 hours in the queue.')
            run("update jobs set status = ?, done_at = now() where id = ?", ('done' if st == 'sent' else 'failed', j['id']))
        out.append(f"{p['kind']}:{st}")
    # Sends whose process stopped mid-way (claimed, never finished, no job): resend from the saved body.
    # A reply somebody typed is the exception: it must never go out later on its own.
    run("update dm_log set status = 'failed', reason = 'Interrupted before it was sent' where kind = 'manual' and status = 'queued' and at < now() - interval '2 minutes'")
    for l in rows("select * from dm_log where status = 'queued' and at < now() - interval '2 minutes' and at > now() - interval '7 days' "
                  "and not exists (select 1 from jobs j where j.kind = 'dm_send' and j.status in ('queued', 'running') "
                  "and (j.payload->>'log_id')::bigint = dm_log.id) order by id limit ?", (limit,)):
        body = l['body'] if isinstance(l['body'], dict) else (json.loads(l['body']) if l['body'] else {'text': l['text']})
        st = deliver(l['workspace_id'], l['ig_user_id'], l['id'], l['kind'], l['target'], l['recipient_id'], body, l['automation_id'])
        out.append(f"recovered {l['kind']}:{st}")
    return out


def sweep(max_comments=30):
    """Missed-comment sweep: recent comments on posts with active comment rules, fed through the normal path."""
    new = []
    for a in rows("select distinct a.workspace_id, a.ig_user_id from automations a join ig_accounts i on i.workspace_id = a.workspace_id "
                  "and i.ig_user_id = a.ig_user_id and i.status = 'active' where a.enabled and a.trigger = 'comment'"):
        ws, ig = a['workspace_id'], a['ig_user_id']
        bind_next(ws, ig)
        rs = [r for r in rules_for(ws, ig, 'comment') if not r['next_post_since']]
        media = {m for r in rs for m in r['media_ids'] or []}
        if any(not r['media_ids'] for r in rs):
            res, err = call(ws, ig, f'{ig}/media', fields='id,timestamp', limit=10)
            cutoff = datetime.now(timezone.utc) - timedelta(hours=72)
            media |= {m['id'] for m in res.get('data', []) if datetime.strptime(m['timestamp'], '%Y-%m-%dT%H:%M:%S%z') > cutoff}
        for mid in list(media)[:10]:
            res, err = call(ws, ig, f'{mid}/comments', fields='id,text,timestamp,from,username', limit=50)
            for c in res.get('data', []):
                if len(new) >= max_comments:
                    break
                ts = datetime.strptime(c['timestamp'], '%Y-%m-%dT%H:%M:%S%z') if c.get('timestamp') else None
                if ts and ts < datetime.now(timezone.utc) - timedelta(hours=72):
                    continue
                who = c.get('from') or {'username': c.get('username')}
                key = f"comments:{c['id']}"
                ins = rows('insert into webhook_events (object, field, ig_user_id, event_key, payload) values (?, ?, ?, ?, ?) '
                           'on conflict (event_key) do nothing returning event_key',
                           ('instagram', 'comments', ig, key, json.dumps({'field': 'comments', 'source': 'sweep',
                            'value': {'id': c['id'], 'text': c.get('text'), 'from': who, 'media': {'id': mid}}})))
                new += [r['event_key'] for r in ins]
    return process_pending(new, limit=max_comments) if new else []


# ---------- templates ----------
# Ready-made rules. {link}, {code}, {brand}, {price_link}, {freebie} are filled from `vars` when used; {username} at send time.
TEMPLATES = {
    'comment_link': {
        'title': 'Comment LINK to get the link', 'about': 'Classic comment-to-DM. Followers only.',
        'needs': ['link'], 'rule': {'trigger': 'comment', 'keywords': ['link'], 'follow_gate': True,
        'dm_text': 'Here is your link {username}.', 'buttons': [{'title': 'Open link', 'url': '{link}'}],
        'public_replies': ['Check your DMs {username}', 'Sent {username}, check your inbox', 'Done {username}, the link is in your DMs']}},
    'price_list': {
        'title': 'Comment PRICE to get the price list', 'about': 'Stops "price?" comments from going unanswered.',
        'needs': ['price_link'], 'rule': {'trigger': 'comment', 'keywords': ['price', 'rate', 'cost', 'how much'], 'match': 'partial',
        'dm_text': 'Hi {username}! Here are our prices. Reply here if you have any questions.', 'buttons': [{'title': 'See prices', 'url': '{price_link}'}],
        'public_replies': ['Sent you the prices in DM {username}']}},
    'freebie_email': {
        'title': 'Freebie for email (lead magnet)', 'about': 'Follow, share email or phone, get the freebie. Builds your lead list.',
        'needs': ['link', 'freebie'], 'rule': {'trigger': 'comment', 'keywords': ['free', 'guide', 'pdf'], 'follow_gate': True, 'ask_contact': True,
        'ask_text': 'Reply with your email or WhatsApp number to get the {freebie}.', 'thanks_text': 'Thank you! Here is your {freebie}.',
        'dm_text': 'Download it here.', 'buttons': [{'title': 'Get it', 'url': '{link}'}],
        'public_replies': ['Sent it to your DMs {username}']}},
    'discount_code': {
        'title': 'Comment CODE to get a discount code', 'about': 'Followers-only discount. Great for launches and sales.',
        'needs': ['code', 'link'], 'rule': {'trigger': 'comment', 'keywords': ['code', 'discount', 'offer'], 'follow_gate': True,
        'dm_text': 'Your code: {code}. Use it at checkout.', 'buttons': [{'title': 'Shop now', 'url': '{link}'}],
        'public_replies': ['Sent your code in DM {username}']}},
    'giveaway': {
        'title': 'Giveaway entry', 'about': 'Comment to enter; only followers get confirmed.',
        'needs': ['brand'], 'rule': {'trigger': 'comment', 'keywords': ['giveaway', 'enter', 'me'], 'follow_gate': True,
        'dm_text': 'You are in the {brand} giveaway {username}. We will DM the winner. Good luck!',
        'public_replies': ['Entry confirmed {username}']}},
    'dm_info': {
        'title': 'DM INFO to get details', 'about': 'Auto-reply when someone DMs a keyword.',
        'needs': ['link'], 'rule': {'trigger': 'dm', 'keywords': ['info', 'details', 'price'], 'match': 'partial',
        'dm_text': 'Hi! All the details are here. Ask anything else and our team will reply.', 'buttons': [{'title': 'Details', 'url': '{link}'}]}},
    'collab_inquiry': {
        'title': 'DM COLLAB for brand inquiries', 'about': 'Collects brand contact details for collaborations.',
        'needs': [], 'rule': {'trigger': 'dm', 'keywords': ['collab', 'collaboration', 'barter', 'promotion'], 'match': 'partial', 'ask_contact': True,
        'ask_text': 'Thanks for reaching out about a collab! Send your work email or phone number and our team will contact you within 48 hours.',
        'thanks_text': 'Got it! Our team will be in touch soon.', 'dm_text': 'Meanwhile, take a look at our work.'}},
    'story_reply': {
        'title': 'Story reply: thank you and link', 'about': 'Replies to anyone who reacts or replies to your story.',
        'needs': ['link'], 'rule': {'trigger': 'story_reply', 'keywords': [],
        'dm_text': 'Thanks for replying to our story! Take a look.', 'buttons': [{'title': 'Open', 'url': '{link}'}]}},
    'story_mention': {
        'title': 'Story mention: thank you', 'about': 'Replies when someone mentions your account in their story.',
        'needs': ['link'], 'rule': {'trigger': 'story_mention', 'keywords': [],
        'dm_text': 'Thanks for mentioning us in your story! Here is something for you.', 'buttons': [{'title': 'Open', 'url': '{link}'}]}},
}


def apply_vars(v, vars_):
    if isinstance(v, str):
        for k, val in vars_.items():
            v = v.replace('{' + k + '}', str(val))
        return v
    if isinstance(v, list):
        return [apply_vars(x, vars_) for x in v]
    if isinstance(v, dict):
        return {k: apply_vars(x, vars_) for k, x in v.items()}
    return v


@bp.get('/api/automation/templates')
def templates():
    return jsonify([{'key': k, 'title': v['title'], 'about': v['about'], 'needs': v['needs'], 'rule': v['rule']} for k, v in TEMPLATES.items()])


@bp.post('/api/automation/templates/<key>')
def use_template(key):
    """Create a rule from a template. Body: {ig, vars: {link, code, ...}, keywords?, media_ids?, follow_gate?, name?, ...overrides}"""
    if (stop := can_edit()):
        return stop
    tpl = TEMPLATES.get(key)
    if not tpl:
        return jsonify(error='unknown template'), 404
    b = request.get_json(silent=True) or {}
    vars_ = {k: str(v).strip() for k, v in (b.get('vars') or {}).items() if str(v).strip()}
    missing = [n for n in tpl['needs'] if n not in vars_]
    if missing:
        return jsonify(error='Fill in: ' + ', '.join(missing), needs=tpl['needs']), 400
    a = account_arg(b)
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    rule = {**apply_vars(tpl['rule'], vars_), **{k: v for k, v in b.items() if k in FIELDS or k == 'next_post'}, 'template': key}
    rule.setdefault('name', tpl['title'])
    data, errs = clean(rule)
    if errs:
        return jsonify(error='; '.join(errs)), 400
    cols = ['workspace_id', 'ig_user_id', *data]
    r = rows(f"insert into automations ({', '.join(cols)}) values ({', '.join('?' * len(cols))}) returning *", (g.ws, a['ig_user_id'], *data.values()))
    return {**r[0], 'warnings': find_conflicts(r[0], rows('select * from automations where workspace_id = ? and ig_user_id = ?', (g.ws, a['ig_user_id'])))}, 201


# ---------- endpoints ----------

FIELDS = ('name', 'trigger', 'media_ids', 'keywords', 'match', 'dm_text', 'buttons', 'public_replies', 'follow_gate', 'follow_gate_text',
          'follow_button_text', 'not_following_text', 'profile_button_text', 'opener', 'opener_text', 'opener_button_text', 'ask_contact', 'ask_text', 'thanks_text', 'consent_text', 'enabled', 'template')


def clean(b, partial=False):
    out, errs = {}, []
    for k in FIELDS:
        if k in b:
            out[k] = b[k]
    if not partial or 'trigger' in out:
        if out.get('trigger') not in TRIGGERS:
            errs.append('trigger must be comment, dm, story_reply or story_mention')
    if not partial or 'dm_text' in out:
        if not str(out.get('dm_text') or '').strip():
            errs.append('dm_text is required')
    if 'keywords' in out:
        out['keywords'] = [str(k).strip() for k in (out['keywords'] or []) if str(k).strip()][:20]
    if 'public_replies' in out:
        out['public_replies'] = [str(k).strip()[:300] for k in (out['public_replies'] or []) if str(k).strip()][:10]
    if 'media_ids' in out:
        out['media_ids'] = [str(m) for m in (out['media_ids'] or [])] or None
        out['next_post_since'] = None
    if b.get('next_post'):
        out.update(media_ids=None, next_post_since=datetime.now(timezone.utc))
    elif 'next_post' in b:
        out['next_post_since'] = None
    if out.get('trigger', 'comment') != 'comment':
        out.update(media_ids=None, next_post_since=None)
    if 'buttons' in out:
        bs = [{'title': str(x.get('title', ''))[:20], 'url': str(x.get('url', ''))} for x in (out['buttons'] or [])][:3]
        if any(not re.match(r'https?://', x['url']) or not x['title'] for x in bs):
            errs.append('each button needs a title and an http(s) url')
        out['buttons'] = json.dumps(bs)
    if 'match' in out and out['match'] not in ('word', 'partial'):
        errs.append('match must be word or partial')
    if not partial and not str(out.get('name') or '').strip():
        out['name'] = (out.get('trigger') or 'rule') + ' ' + ', '.join(out.get('keywords') or ['any'])
    return out, errs


def account_arg(b=None):
    want = str((b or {}).get('ig') or request.args.get('ig') or '').lstrip('@')
    accts = rows("select ig_user_id, username from ig_accounts where workspace_id = ? and status = 'active' order by connected_at", (g.ws,))
    a = next((x for x in accts if want in (x['ig_user_id'], x['username'])), None) if want else (accts[0] if accts else None)
    return a


def can_edit():
    return None if g.role in ('owner', 'admin', 'member') else refuse()


@bp.get('/api/automation/posts')
def pick_posts():
    """Posts to choose from in a rule, newest first. Saved posts are the fallback when Instagram does not answer."""
    a = account_arg()
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    ig, after = a['ig_user_id'], request.args.get('after') or ''
    if after and not re.fullmatch(r'[\w=+/-]{1,500}', after):
        return jsonify(error='bad cursor'), 400
    res, err = call(g.ws, ig, f'{ig}/media', fields='id,caption,media_type,media_product_type,timestamp,thumbnail_url,media_url', limit=24, **({'after': after} if after else {}))
    if err:
        if after:
            return jsonify(error='Instagram did not answer. Try again in a minute.'), 502
        ps = rows("select media_id, posted_at, product_type, caption, thumbnail from media_insights where workspace_id = ? and ig_user_id = ? and product_type <> 'STORY' order by posted_at desc limit 60", (g.ws, ig))
        return {'posts': [{'id': p['media_id'], 'date': p['posted_at'].isoformat(), 'kind': p['product_type'], 'caption': (p['caption'] or '')[:120], 'thumb': p['thumbnail']} for p in ps], 'after': None, 'saved': True}
    kind = lambda m: 'reel' if m.get('media_product_type') == 'REELS' else {'CAROUSEL_ALBUM': 'carousel', 'VIDEO': 'video'}.get(m.get('media_type'), 'photo')
    pg = res.get('paging') or {}
    return {'posts': [{'id': m['id'], 'date': m.get('timestamp'), 'kind': kind(m), 'caption': (m.get('caption') or '')[:120], 'thumb': m.get('thumbnail_url') or (None if m.get('media_type') == 'VIDEO' else m.get('media_url'))}
                      for m in res.get('data', [])], 'after': (pg.get('cursors') or {}).get('after') if pg.get('next') else None, 'saved': False}


@bp.get('/api/automation/rules')
def list_rules():
    return jsonify(rows('select * from automations where workspace_id = ? order by id', (g.ws,)))


@bp.post('/api/automation/rules')
def create_rule():
    if (stop := can_edit()):
        return stop
    b = request.get_json(silent=True) or {}
    a = account_arg(b)
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    data, errs = clean(b)
    if errs:
        return jsonify(error='; '.join(errs)), 400
    cols = ['workspace_id', 'ig_user_id', *data]
    r = rows(f"insert into automations ({', '.join(cols)}) values ({', '.join('?' * len(cols))}) returning *", (g.ws, a['ig_user_id'], *data.values()))
    created = r[0]
    existing = rows('select * from automations where workspace_id = ? and ig_user_id = ?', (g.ws, a['ig_user_id']))
    warns = find_conflicts(created, existing)
    if warns:
        created = {**created, 'warnings': warns}
    return created, 201


@bp.put('/api/automation/rules/<int:rid>')
def update_rule(rid):
    if (stop := can_edit()):
        return stop
    data, errs = clean(request.get_json(silent=True) or {}, partial=True)
    if errs:
        return jsonify(error='; '.join(errs)), 400
    if not data:
        return jsonify(error='nothing to change'), 400
    if data.get('next_post_since') and row('select 1 as x from automations where id = ? and workspace_id = ? and next_post_since is not null', (rid, g.ws)):
        del data['next_post_since']  # already waiting: another save must not skip a post that went live in between
    r = rows(f"update automations set {', '.join(k + ' = ?' for k in data)}, updated_at = now() where id = ? and workspace_id = ? returning *",
             (*data.values(), rid, g.ws))
    if not r:
        return jsonify(error='not found'), 404
    updated = r[0]
    existing = rows('select * from automations where workspace_id = ? and ig_user_id = ?', (g.ws, updated['ig_user_id']))
    warns = find_conflicts(updated, existing)
    if warns:
        updated = {**updated, 'warnings': warns}
    return updated


@bp.delete('/api/automation/rules/<int:rid>')
def delete_rule(rid):
    if (stop := can_edit()):
        return stop
    run('delete from automations where id = ? and workspace_id = ?', (rid, g.ws))
    return {'ok': True}


@bp.post('/api/automation/rules/<int:rid>/test')
def test_rule(rid):
    """Dry run: does this text trigger the rule, and what would be sent? Sends nothing."""
    r = row('select * from automations where id = ? and workspace_id = ?', (rid, g.ws))
    if not r:
        return jsonify(error='not found'), 404
    b = request.get_json(silent=True) or {}
    text, uname = b.get('text', ''), b.get('username') or 'test_user'
    if not matches(r, text):
        return {'matches': False, 'note': 'No keyword matched.'}
    if r['follow_gate']:
        first = fill(r.get('follow_gate_text') or GATE_TEXT, uname) + '  [button: ' + (r.get('follow_button_text') or FOLLOW_BUTTON) + '] (skipped if they already follow)'
    elif r['ask_contact']:
        first = fill(r.get('ask_text') or ASK_TEXT, uname)
    else:
        first = fill(r['dm_text'], uname)
    return {'matches': True, 'would_send': first, 'buttons': r['buttons'], 'public_reply_options': r['public_replies'],
            'follow_gate': r['follow_gate'], 'sends_left_this_hour': max(cap() - sent_last_hour(g.ws, r['ig_user_id']), 0)}


def _parse_dt_utc(v):
    if v is None:
        return None
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    dt = datetime.fromisoformat(str(v).replace('Z', '+00:00'))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def aggregate_rule_stats(log_rows, lead_rows, active_rule_ids, days=30, now=None):
    """Pure: per-rule stats (active rules only) + summary with removed_rules so active + removed == totals.
    Messages = sent dms + private_replies in the last `days` days (matching studio dmsSent).
    """
    now_dt = _parse_dt_utc(now) or datetime.now(timezone.utc)
    since = (now_dt - timedelta(days=days)) if days is not None else None
    active = set(active_rule_ids or ())
    out = {}
    removed = {'messages': 0, 'public_replies': 0, 'leads': 0}

    def slot(aid):
        return out.setdefault(aid, {
            'rule_id': aid, 'sent': 0, 'queued': 0, 'failed': 0,
            'private_replies': 0, 'dms': 0, 'public_replies': 0, 'messages': 0, 'leads': 0,
        })

    for r in log_rows or ():
        at = _parse_dt_utc(r.get('at'))
        if since is not None and at is not None and at <= since:
            continue
        aid = r.get('automation_id')
        status = r.get('status')
        kind = r.get('kind')
        n = int(r.get('n', 1) or 0)
        if aid is not None and aid in active:
            d = slot(aid)
            if status in ('sent', 'queued', 'failed'):
                d[status] += n
            if status == 'sent':
                if kind == 'private_reply':
                    d['private_replies'] += n
                    d['messages'] += n
                elif kind == 'dm':
                    d['dms'] += n
                    d['messages'] += n
                elif kind == 'public_reply':
                    d['public_replies'] += n
        else:
            if status == 'sent':
                if kind in ('private_reply', 'dm'):
                    removed['messages'] += n
                elif kind == 'public_reply':
                    removed['public_replies'] += n

    for l in lead_rows or ():
        cap_at = _parse_dt_utc(l.get('captured_at'))
        if since is not None and cap_at is not None and cap_at <= since:
            continue
        aid = l.get('automation_id')
        n = int(l.get('n', 1) or 0)
        if aid is not None and aid in active:
            slot(aid)['leads'] += n
        else:
            removed['leads'] += n

    rules_list = list(out.values())
    active_messages = sum(d['messages'] for d in rules_list)
    active_public = sum(d['public_replies'] for d in rules_list)
    active_leads = sum(d['leads'] for d in rules_list)
    summary = {
        'days': days,
        'messages': active_messages,
        'public_replies': active_public,
        'leads': active_leads,
        'removed_rules': removed,
        'total_messages': active_messages + removed['messages'],
        'total_public_replies': active_public + removed['public_replies'],
        'total_leads': active_leads + removed['leads'],
    }
    return rules_list, summary


def _parse_stats_days():
    raw = request.args.get('days')
    if raw in (None, ''):
        return 30, None
    if str(raw).lower() == 'all':
        return None, None
    try:
        d = int(raw)
    except ValueError:
        return None, (jsonify(error='days must be a positive integer or all'), 400)
    if d < 1 or d > 730:
        return None, (jsonify(error='days must be between 1 and 730'), 400)
    return d, None


def _load_rule_stats(ws, ig=None, days=30):
    since = (datetime.now(timezone.utc) - timedelta(days=days)) if days is not None else None
    ig_sql = ' and ig_user_id = ?' if ig else ''
    ig_arg = (ig,) if ig else ()
    active_ids = {r['id'] for r in rows(f'select id from automations where workspace_id = ?{ig_sql}', (ws, *ig_arg))}
    log_q = f"select automation_id, status, kind, count(*) as n from dm_log where workspace_id = ?{ig_sql}"
    log_args = [ws, *ig_arg]
    if since is not None:
        log_q += ' and at > ?'
        log_args.append(since)
    log_q += ' group by automation_id, status, kind'
    lead_q = f"select automation_id, count(*) as n from leads where source = 'dm' and workspace_id = ?{ig_sql}"  # a link-in-bio form is not a DM rule
    lead_args = [ws, *ig_arg]
    if since is not None:
        lead_q += ' and captured_at > ?'
        lead_args.append(since)
    lead_q += ' group by automation_id'
    return aggregate_rule_stats(rows(log_q, tuple(log_args)), rows(lead_q, tuple(lead_args)), active_ids, days=days)


@bp.get('/api/automation/rules/stats')
def rules_stats():
    """Per-rule DM automation results (sent, queued, failed, breakdown by kind, messages, leads captured)."""
    days, err = _parse_stats_days()
    if err:
        return err
    rules_list, _ = _load_rule_stats(g.ws, request.args.get('ig') or None, days=days)
    return jsonify(rules_list)


@bp.get('/api/automation/rules/stats/summary')
def rules_stats_summary():
    """Totals across active rules + removed_rules so rules + removed_rules == total_messages (last 30 days)."""
    days, err = _parse_stats_days()
    if err:
        return err
    _, summary = _load_rule_stats(g.ws, request.args.get('ig') or None, days=days)
    return jsonify(summary)


@bp.get('/api/automation/follow-ups')
def follow_ups():
    """Contacts still inside Meta's 24 h window who received a DM >2 h ago with no reply yet."""
    rs = rows(f"select ig_user_id, user_id, username, last_inbound_at, last_outbound_at from {inbox.CHATS} "
              "where workspace_id = ? and last_inbound_at > now() - interval '24 hours' "
              "and last_outbound_at is not null and last_outbound_at < now() - interval '2 hours' "
              "and last_outbound_at > last_inbound_at and o.text is null order by last_outbound_at asc limit 100", (g.ws,))
    return jsonify({'count': len(rs), 'contacts': rs})


@bp.get('/api/automation/log')
def log():
    lim = min(int(request.args.get('limit', 100) or 100), 500)
    return jsonify(rows('select * from dm_log where workspace_id = ? order by id desc limit ?', (g.ws, lim)))


@bp.get('/api/automation/leads')
def leads():
    source, ig = request.args.get('source') or None, request.args.get('ig') or None
    return jsonify(rows('select * from leads where workspace_id = ? and (?::text is null or source = ?) and (?::text is null or ig_user_id = ?) order by id desc limit 1000', (g.ws, source, source, ig, ig)))


@bp.delete('/api/automation/leads/<int:i>')
def delete_lead(i):
    """Someone asked to be removed."""
    if (stop := can_edit()):
        return stop
    run('delete from leads where id = ? and workspace_id = ?', (i, g.ws))
    return {'ok': True}


@bp.get('/api/automation/leads.csv')
def leads_csv():
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(['captured_at', 'account', 'user_id', 'username', 'email', 'phone', 'rule', 'source', 'consent_text'])
    for l in rows('select l.*, a.username as account, r.name as rule from leads l left join ig_accounts a on a.workspace_id = l.workspace_id '
                  'and a.ig_user_id = l.ig_user_id left join automations r on r.id = l.automation_id where l.workspace_id = ? order by l.id', (g.ws,)):
        w.writerow([l['captured_at'], l['account'], l['user_id'], l['username'], l['email'], l['phone'], l['rule'], l['source'], l['consent_text']])
    return buf.getvalue(), 200, {'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="flowingo-leads.csv"'}


@bp.post('/api/automation/button-url')
def button_url():
    """Build India-ready WhatsApp (wa.me) or UPI payment URLs for DM buttons/text."""
    b = request.get_json(silent=True) or {}
    kind = b.get('kind')
    if kind == 'whatsapp':
        url = whatsapp_url(b.get('phone'), b.get('text') or '')
        return ({'url': url, 'meta_button_ok': True} if url else (jsonify(error='valid phone number required'), 400))
    if kind == 'upi':
        url = upi_url(b.get('vpa'), b.get('name') or '', b.get('amount'), b.get('note') or '')
        return ({'url': url, 'meta_button_ok': False, 'note': 'Use an https payment link (Razorpay/Cashfree/etc.) for Meta buttons; upi:// works in plain text.'}
                if url else (jsonify(error='valid UPI VPA required'), 400))
    return jsonify(error='kind must be whatsapp or upi'), 400


@bp.post('/api/automation/rules/<int:rid>/rewind')
def rewind_rule(rid):
    """User-run 7-day comment rewind for a comment rule. dry_run=true (default) returns preview counts."""
    if (stop := can_edit()):
        return stop
    r = row('select * from automations where id = ? and workspace_id = ?', (rid, g.ws))
    if not r:
        return jsonify(error='not found'), 404
    if r['trigger'] != 'comment':
        return jsonify(error='rewind only applies to comment rules'), 400
    b = request.get_json(silent=True) or {}
    dry_run = bool(b.get('dry_run', True))
    try:
        max_send = min(max(int(b.get('max_send') or 50), 1), 200)
    except (TypeError, ValueError):
        return jsonify(error='max_send must be an integer'), 400
    ws, ig = g.ws, r['ig_user_id']
    if r['next_post_since']:
        return jsonify(error='This rule is waiting for your next post, so there are no comments to go back to.'), 409
    media = list(r['media_ids'] or [])
    if not media:
        res, err = call(ws, ig, f'{ig}/media', fields='id,timestamp', limit=10)
        if err:
            return jsonify(error=err.get('message') or 'Could not list recent posts'), 502
        cutoff = datetime.now(timezone.utc) - timedelta(days=7)
        media = [m['id'] for m in res.get('data', []) if m.get('timestamp') and datetime.strptime(m['timestamp'], '%Y-%m-%dT%H:%M:%S%z') > cutoff]
    total = already_sent = matched = 0
    to_queue = []
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    own_un = own_username(ws, ig)
    for mid in media[:10]:
        res, err = call(ws, ig, f'{mid}/comments', fields='id,text,timestamp,from,username', limit=100)
        if err:
            continue
        for c in res.get('data', []):
            ts = datetime.strptime(c['timestamp'], '%Y-%m-%dT%H:%M:%S%z') if c.get('timestamp') else None
            if ts and ts < cutoff:
                continue
            who = c.get('from') or {'username': c.get('username')}
            if who.get('id') == ig or (who.get('username') and who.get('username') == own_un):
                continue
            total += 1
            if not matches(r, c.get('text') or ''):
                continue
            matched += 1
            seen = row("select 1 as x from dm_log where workspace_id = ? and kind = 'private_reply' and target = ? and status in ('sent', 'queued') limit 1",
                       (ws, c['id']))
            if seen:
                already_sent += 1
                continue
            to_queue.append((mid, c, who))
    runnable = to_queue[:max_send]
    queued_keys = []
    if not dry_run and runnable:
        for mid, c, who in runnable:
            key = f"comments:{c['id']}"
            ins = rows('insert into webhook_events (object, field, ig_user_id, event_key, payload) values (?, ?, ?, ?, ?) '
                       'on conflict (event_key) do nothing returning event_key',
                       ('instagram', 'comments', ig, key, json.dumps({'field': 'comments', 'source': 'rewind',
                        'value': {'id': c['id'], 'text': c.get('text'), 'from': who, 'media': {'id': mid}}})))
            queued_keys += [x['event_key'] for x in ins]
        if queued_keys:
            process_pending(queued_keys, limit=max_send)
    return {
        'rule_id': rid, 'dry_run': dry_run, 'posts_scanned': len(media[:10]),
        'total_comments_7d': total, 'matched': matched, 'already_sent': already_sent,
        'runnable': len(to_queue), 'queued_now': len(queued_keys),
        'sends_left_this_hour': max(cap() - sent_last_hour(ws, ig), 0),
        'sample': [{'id': c['id'], 'username': who.get('username'), 'text': (c.get('text') or '')[:80]} for _, c, who in runnable[:5]],
    }


def read_menu(data):
    """Pure. Meta's messenger_profile answer -> what the screen edits."""
    out = {'ice_breakers': [], 'menu': []}
    rid = lambda p: int(p[5:]) if re.fullmatch(r'menu:\d+', p or '') else None
    for d in data or []:
        for part in [d, *(d.get('ice_breakers') or []), *(d.get('persistent_menu') or [])]:
            for a in part.get('call_to_actions') or []:
                if a.get('question'):
                    out['ice_breakers'].append({'question': a['question'], 'rule_id': rid(a.get('payload'))})
                elif a.get('title'):
                    out['menu'].append({'title': a['title'], 'url': a.get('url'), 'rule_id': rid(a.get('payload'))})
    return out


def menu_payloads(b, rule_ids):
    """Pure. Checked input -> (ice breaker actions or None, menu actions or None, error). None = leave that part alone."""
    def target(x, i):
        if x.get('rule_id') in (None, ''):
            return f'ask:{i}', None  # no rule: the tap simply shows up in the Inbox
        ok = str(x['rule_id']).isdigit() and int(x['rule_id']) in rule_ids
        return (f"menu:{int(x['rule_id'])}", None) if ok else (None, 'that rule does not belong to this account')
    ice = menu = None
    if isinstance(b.get('ice_breakers'), list):
        ice = []
        for i, x in enumerate([x for x in b['ice_breakers'] if str(x.get('question') or '').strip()]):
            p, err = target(x, i)
            if err:
                return None, None, err
            ice.append({'question': str(x['question']).strip()[:80], 'payload': p})
        if len(ice) > 4:
            return None, None, 'Instagram allows up to 4 conversation starters'
    if isinstance(b.get('menu'), list):
        menu = []
        for i, x in enumerate([x for x in b['menu'] if str(x.get('title') or '').strip()]):
            title = str(x['title']).strip()[:30]
            if x.get('url'):
                if not re.match(r'https?://\S+$', str(x['url'])):
                    return None, None, f'"{title}" needs a full link starting with https://'
                menu.append({'type': 'web_url', 'title': title, 'url': str(x['url'])})
                continue
            p, err = target(x, i)
            if err:
                return None, None, err
            menu.append({'type': 'postback', 'title': title, 'payload': p})
        if len(menu) > 5:
            return None, None, 'Keep the menu to 5 items'
    return ice, menu, None


@bp.get('/api/automation/profile-menu')
def get_profile_menu():
    """Conversation starters (ice breakers) and the DM menu as they are on Instagram now."""
    a = account_arg()
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    res, err = call(g.ws, a['ig_user_id'], f"{a['ig_user_id']}/messenger_profile", fields='ice_breakers,persistent_menu', platform='instagram')
    if err:
        return jsonify(error='Instagram did not return the menu: ' + str(err.get('message'))), 502
    return {'account': a, **read_menu(res.get('data'))}


@bp.post('/api/automation/profile-menu')
def set_profile_menu():
    """{ice_breakers: [{question, rule_id?}] (max 4), menu: [{title, url | rule_id}] (max 5)}. An empty list removes that part."""
    if (stop := can_edit()):
        return stop
    b = request.get_json(silent=True) or {}
    a = account_arg(b)
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    ig = a['ig_user_id']
    ice, menu, bad = menu_payloads(b, {r['id'] for r in rows('select id from automations where workspace_id = ? and ig_user_id = ?', (g.ws, ig))})
    if bad:
        return jsonify(error=bad), 400
    if ice is None and menu is None:
        return jsonify(error='Provide ice_breakers or menu'), 400
    path = f'{ig}/messenger_profile'
    for name, items in (('ice_breakers', ice), ('persistent_menu', menu)):
        if items is None:
            continue
        if items:
            _, err = call(g.ws, ig, path, {'platform': 'instagram', name: [{'locale': 'default', 'call_to_actions': items}]}, method='POST', platform='instagram')
        else:
            _, err = call(g.ws, ig, path, {'fields': [name]}, method='DELETE', platform='instagram')
        if err:
            return jsonify(error=('Conversation starters' if name == 'ice_breakers' else 'DM menu') + ' not saved: ' + str(err.get('message'))), 502
    return {'ok': True, 'account': a, 'note': 'Open chats show the change after a refresh.'}


@bp.post('/api/automation/collabs/triage')
def collabs_triage():
    """Classify one or many brand collab DM texts into most_relevant / less_relevant / waiting."""
    b = request.get_json(silent=True) or {}
    try:
        min_budget = float(b.get('min_budget') or 0)
    except (TypeError, ValueError):
        return jsonify(error='min_budget must be a valid number'), 400
    if 'messages' in b and isinstance(b['messages'], list):
        return {'results': [{**triage_collab_message(m.get('text') if isinstance(m, dict) else m, min_budget),
                             'id': m.get('id') if isinstance(m, dict) else None} for m in b['messages'][:50]]}
    return triage_collab_message(b.get('text') or '', min_budget)


@bp.get('/api/automation/check')
@bp.get('/api/automation/health')
def health():
    out, access = [], message_access(g.ws)
    for a in rows("select ig_user_id, username, status, scopes from ig_accounts where workspace_id = ? order by connected_at", (g.ws,)):
        ig = a['ig_user_id']
        may = access.get(ig, {}).get('state', 'unknown')
        p = paused(g.ws, ig)
        errs = []
        # An error counts against the account only if no message went out after it. For missing message access, message_access decides.
        last_ok = (row("select max(at) as t from dm_log where workspace_id = ? and ig_user_id = ? and status = 'sent'", (g.ws, ig)) or {}).get('t')
        for e in rows("select error_code, error_subcode, count(*) as count, max(at) as last_at, max(reason) as sample_reason, bool_or(kind <> 'public_reply') as message "
                      "from dm_log where workspace_id = ? and ig_user_id = ? and error_code is not null "
                      "and at > now() - interval '7 days' group by error_code, error_subcode order by count desc, last_at desc",
                      (g.ws, ig)):
            cat, reason, fix = explain_error({'code': e['error_code'], 'error_subcode': e['error_subcode'], 'message': e['sample_reason']})
            errs.append({'code': e['error_code'], 'subcode': e['error_subcode'], 'count': e['count'],
                         'last_at': e['last_at'], 'category': cat, 'reason': reason, 'fix': fix,
                         'resolved': may != 'blocked' if e['error_code'] == 200 and e['message'] else bool(last_ok and e['last_at'] and last_ok > e['last_at'])})
        live = [e for e in errs if not e['resolved']]
        sent_1h = sent_last_hour(g.ws, ig)
        hc = cap()
        queued_n = (row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and status = 'queued'", (g.ws, ig)) or {}).get('n') or 0
        sent_24h = (row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and status = 'sent' and at > now() - interval '24 hours'", (g.ws, ig)) or {}).get('n') or 0
        failed_24h = (row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and status = 'failed' and at > now() - interval '24 hours'", (g.ws, ig)) or {}).get('n') or 0
        rules_n = (row('select count(*) as n from automations where workspace_id = ? and ig_user_id = ? and enabled', (g.ws, ig)) or {}).get('n') or 0
        has_var = bool(row("select 1 as x from automations where workspace_id = ? and ig_user_id = ? and array_length(public_replies, 1) > 1 limit 1", (g.ws, ig)))
        webhooks_on = 'webhooks:off' not in str(a.get('scopes') or '')
        hs = compute_health_score(sent_24h, failed_24h, sent_1h, hc, queued_n, bool(p), a.get('status') == 'active',
                                  webhooks_on=webhooks_on, err_pairs=[(e['code'], e['subcode']) for e in live], has_rule_variation=has_var)
        next_slot = 0
        if p and p.get('paused_until'):
            next_slot = max(0, int((p['paused_until'] - datetime.now(timezone.utc)).total_seconds()))
        elif sent_1h >= hc:
            oldest = row("select min(at) as t from dm_log where workspace_id = ? and ig_user_id = ? and status = 'sent' "
                         "and kind in ('private_reply', 'dm', 'manual') and at > now() - interval '1 hour'", (g.ws, ig))
            if oldest and oldest.get('t'):
                next_slot = max(0, int((oldest['t'] + timedelta(hours=1) - datetime.now(timezone.utc)).total_seconds()))
        out.append({**a, 'sent_last_hour': sent_1h, 'hourly_cap': hc,
                    'dedupe_hours': dedupe_hours(),
                    'paused_until': p and p['paused_until'], 'pause_reason': p and p['pause_reason'],
                    'queued': queued_n, 'sent_24h': sent_24h, 'failed_24h': failed_24h,
                    'next_slot_in_seconds': next_slot,
                    'health': hs,
                    'rules': rules_n,
                    'errors': errs,
                    'checks': account_checks(a, live, may)})
    return jsonify(out)


if __name__ == '__main__':
    ok, g_ = (lambda t, m={}, **r: agrees(m, t, {'keywords': ['link', 'how much'], **r})), {'attachments': [{'type': 'audio'}]}
    for t in ('Done', 'done ✅', 'I am following', "I'm following!", 'send it', 'Yes please', 'ok done bro', 'link?', 'Link pls', 'how much?', 'link bhej do bhai', 'follow kar liya', 'ho gaya', 'i already follow you',
              'yes i did', 'thank you so much', '👍', '❤️🔥', 'हो गया।', 'हाँ भेज दो', 'i want it', 'follow kr diya'):
        assert ok(t), t
    for t in ('Do you deliver to Pune?', 'do you have it', 'is it vegan', 'price', 'what is the price', 'done but no link', 'link not working', 'kitna hai', 'send it to Pune', 'have you sent it', 'send?', '???', '❓', 'no', 'stop',
              'nahi mila', 'a@b.in', 'क्या यह मिलेगा', 'you have it'):
        assert not ok(t), t
    assert not ok('', g_) and ok('', {'attachments': [{'type': 'like_heart'}]}) and ok('Show my code', follow_button_text='Show my code') and not ok('show my order', follow_button_text='Show my code')
    r = {'keywords': ['link', 'price'], 'match': 'word'}
    assert matches(r, 'Link pls') and matches(r, 'price?') and not matches(r, 'linked') and not matches(r, 'hello')
    assert matches({**r, 'match': 'partial'}, 'linked') and matches({'keywords': []}, 'anything')
    assert EMAIL.search('mera mail a.b+c@gmail.com hai') and PHONE.search('call 98765 43210') and PHONE.search('+91 9876543210')
    assert not PHONE.search('12345')
    b = message_body('hi', [{'title': 'Shop now please click', 'url': 'https://x.in'}])
    assert b['attachment']['payload']['buttons'][0]['title'] == 'Shop now please click'[:20]
    assert fill('Hey {username}', 'ana') == 'Hey @ana' and fill('Hey {username}!', None) == 'Hey!' and fill('link {username}.', None) == 'link.'
    assert len(clip_bytes('\u0928' * 600).encode()) <= 1000 and clip_bytes('hello') == 'hello'
    assert explain_error({'code': 368, 'error_subcode': 1404169})[0] == 'block'
    assert explain_error({'code': 613, 'error_subcode': 2534040})[0] == 'rate_limit'
    assert explain_error({'code': 100, 'error_subcode': 2534001})[0] == 'recipient'
    assert explain_error({'code': 200, 'error_subcode': 2534041})[0] == 'permission'
    assert explain_error({'code': 10, 'error_subcode': 2534022})[0] == 'window'
    assert explain_error({'code': 100, 'error_subcode': 2534037})[0] == 'routing'
    assert explain_error({'code': 551})[0] == 'recipient' and explain_error({'code': 200})[0] == 'permission'
    assert not account_checks({'status': 'active'}, [], 'blocked')['connected_tools_ok'] and account_checks({'status': 'active'}, [])['connected_tools_ok']
    assert cap() == 500
    t0 = datetime(2026, 1, 2, tzinfo=timezone.utc)
    ps = [{'id': 'c', 'timestamp': '2026-01-04T00:00:00+0000'}, {'id': 'b', 'timestamp': '2026-01-03T00:00:00+0000'}, {'id': 'a', 'timestamp': '2026-01-01T00:00:00+0000'}]
    assert next_post(ps, t0) == 'b' and next_post(ps[2:], t0) is None and next_post([], t0) is None
    base = {'trigger': 'comment', 'dm_text': 'x'}
    assert clean({**base, 'next_post': True, 'media_ids': ['1']})[0]['media_ids'] is None and clean({**base, 'media_ids': ['1']})[0]['next_post_since'] is None
    assert clean({'trigger': 'dm', 'dm_text': 'x', 'next_post': True})[0]['next_post_since'] is None and 'next_post_since' not in clean({'name': 'n'}, partial=True)[0]
    assert is_negative_comment('This is a total scam!') and is_negative_comment('bakwas product') and not is_negative_comment('link please')
    assert should_public_reply(0) and should_public_reply(24) and not should_public_reply(100)
    assert should_public_reply(30, roll=0.4) and not should_public_reply(30, roll=0.6)
    assert should_public_reply(70, roll=0.2) and not should_public_reply(70, roll=0.3)
    w = find_conflicts({'id': 2, 'trigger': 'comment', 'keywords': ['link'], 'enabled': True, 'media_ids': None},
                       [{'id': 1, 'name': 'Rule 1', 'trigger': 'comment', 'keywords': ['link', 'price'], 'enabled': True, 'media_ids': ['m1']}])
    assert len(w) == 1
    assert not find_conflicts({'id': 2, 'trigger': 'comment', 'keywords': ['link'], 'enabled': False},
                              [{'id': 1, 'trigger': 'comment', 'keywords': ['link'], 'enabled': True}])
    assert whatsapp_url('9876543210', 'Hi there') == 'https://wa.me/919876543210?text=Hi%20there'
    assert upi_url('shop@okicici', 'Flowingo', 299, 'Plan').startswith('upi://pay?')
    chk = account_checks({'status': 'active', 'scopes': ['instagram_manage_messages']}, [{'code': 200, 'subcode': 2534041}], 'blocked')
    assert chk['token_active'] and chk['has_messages_scope'] and not chk['connected_tools_ok'] and chk['routing_ok']
    chk = account_checks({'status': 'active', 'scopes': 'webhooks:on'}, [])
    assert chk['has_messages_scope'] is None and not any('permission' in w for w in chk['warnings']) and chk['message_access'] == 'unknown'
    card = link_card_body('Buy guide', 'https://x.in/g', 'Limited offer', 'https://x.in/i.png')
    assert card['attachment']['payload']['template_type'] == 'generic'
    hs_ok = compute_health_score(50, 0, 10, 500, 0, False, True, webhooks_on=True)
    hs_bad = compute_health_score(0, 10, 500, 500, 200, True, False, webhooks_on=False, err_pairs=[(368, 1404169)])
    assert hs_ok['score'] >= 90 and hs_ok['band'] == 'healthy' and hs_bad['score'] < 30 and hs_bad['band'] == 'at_risk'
    assert triage_collab_message('Paid reel collab for Rs 15000 next week')['bucket'] == 'most_relevant'
    assert triage_collab_message('Interested in a collab with your page')['bucket'] == 'waiting'
    assert triage_collab_message('Barter collab only', min_budget=1000)['bucket'] == 'less_relevant'
    now_t = datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc)
    recent_at = (now_t - timedelta(days=5)).isoformat()
    old_at = (now_t - timedelta(days=35)).isoformat()
    fx_logs = [
        *[{'automation_id': 1, 'kind': 'private_reply', 'status': 'sent', 'at': recent_at} for _ in range(3)],
        *[{'automation_id': 1, 'kind': 'dm', 'status': 'sent', 'at': recent_at} for _ in range(2)],
        *[{'automation_id': 1, 'kind': 'public_reply', 'status': 'sent', 'at': recent_at} for _ in range(4)],
        *[{'automation_id': 2, 'kind': 'private_reply', 'status': 'sent', 'at': recent_at} for _ in range(4)],
        {'automation_id': 2, 'kind': 'dm', 'status': 'failed', 'at': recent_at},
        *[{'automation_id': 99, 'kind': 'dm', 'status': 'sent', 'at': recent_at} for _ in range(8)],  # deleted rule
        {'automation_id': 99, 'kind': 'public_reply', 'status': 'sent', 'at': recent_at},
        {'automation_id': 1, 'kind': 'dm', 'status': 'sent', 'at': old_at},  # outside 30-day window
    ]
    fx_leads = [
        {'automation_id': 1, 'captured_at': recent_at},
        {'automation_id': 99, 'captured_at': recent_at},
        {'automation_id': 1, 'captured_at': old_at},
    ]
    rs, sm = aggregate_rule_stats(fx_logs, fx_leads, active_rule_ids=[1, 2], days=30, now=now_t)
    by_id = {x['rule_id']: x for x in rs}
    assert by_id[1]['messages'] == 5 and by_id[1]['public_replies'] == 4 and by_id[1]['sent'] == 9 and by_id[1]['leads'] == 1
    assert by_id[2]['messages'] == 4 and by_id[2]['failed'] == 1 and 99 not in by_id
    assert sm['messages'] == 9 and sm['public_replies'] == 4 and sm['leads'] == 1
    assert sm['removed_rules'] == {'messages': 8, 'public_replies': 1, 'leads': 1}
    assert sm['total_messages'] == 17
    assert sum(x['messages'] for x in rs) + sm['removed_rules']['messages'] == sm['total_messages']
    dms_sent_compat = sum(1 for x in fx_logs if x['kind'] != 'public_reply' and x['status'] == 'sent' and _parse_dt_utc(x['at']) > now_t - timedelta(days=30))
    assert sm['total_messages'] == dms_sent_compat
    ice, menu, bad = menu_payloads({'ice_breakers': [{'question': 'Price?', 'rule_id': 7}, {'question': ' '}, {'question': 'Hi'}], 'menu': [{'title': 'Shop', 'url': 'https://x.in'}]}, {7})
    assert not bad and [x['payload'] for x in ice] == ['menu:7', 'ask:1'] and menu[0]['type'] == 'web_url'
    assert menu_payloads({'ice_breakers': [{'question': 'x', 'rule_id': 8}]}, {7})[2] and menu_payloads({'menu': [{'title': 'x', 'url': 'x.in'}]}, set())[2]
    assert menu_payloads({'ice_breakers': [{'question': 'q'}] * 5}, set())[2] and menu_payloads({'menu': []}, set()) == (None, [], None)
    flat = read_menu([{'call_to_actions': [{'question': 'Price?', 'payload': 'menu:7'}], 'locale': 'default'}])
    nested = read_menu([{'persistent_menu': [{'locale': 'default', 'call_to_actions': [{'type': 'web_url', 'title': 'Shop', 'url': 'https://x.in'}]}]}])
    assert flat['ice_breakers'] == [{'question': 'Price?', 'rule_id': 7}] and nested['menu'][0]['url'] == 'https://x.in'
    print('automation self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.automation test')
