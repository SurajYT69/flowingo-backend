"""Module 5: DM automation through Meta's official API (Unified-login token, graph.facebook.com).

Triggers:  comment      someone comments a keyword -> one private reply DM (+ optional public reply under the comment)
           dm           someone DMs a keyword -> reply (inside the 24 h window, which their message opens)
           story_reply  someone replies to a story -> reply
Lead capture: the rule asks for an email/phone first; the next DM from that person is checked, saved to `leads`
with the consent line shown, then the link is sent.

Safety (before every send): never reply to our own comments or echoes; one private reply per comment (claimed in
dm_log before sending, so duplicate webhooks can't double-send); max DM_MAX_PER_HOUR sends per account per hour
(default 90; overflow is queued, sent by the jobs tick); block detection: 3 refusals (code 100 / subcode 2534001)
from different people within 10 minutes with no success in between pause the account for 30 minutes.
Missed-comment sweep (jobs, every 5 min): last 72 h of comments on posts with active rules, max 30 per sweep.
AUTOMATION_DRY_RUN=1 = log what would be sent, call nothing. Patterns from openreply (MIT).
"""
import csv, io, json, random, re, sys, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from .common import env, row, rows, run
from .connections import graph_url, token_for

bp = Blueprint('automation', __name__)
TRIGGERS = ('comment', 'dm', 'story_reply')
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
PHONE = re.compile(r'(?:\+?91[\s-]?)?([6-9]\d{4}[\s-]?\d{5})\b')
BLOCK = (100, 2534001)


def cap():
    return int(env('DM_MAX_PER_HOUR', '90') or 90)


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


def message_body(text, buttons):
    text = text[:640]
    bs = [b for b in (buttons or []) if b.get('title') and (b.get('url') or b.get('payload'))][:3]
    if not bs:
        return {'text': text}
    return {'attachment': {'type': 'template', 'payload': {'template_type': 'button', 'text': text, 'buttons': [
        {'type': 'postback', 'payload': b['payload'], 'title': b['title'][:20]} if b.get('payload') else
        {'type': 'web_url', 'url': b['url'], 'title': b['title'][:20]} for b in bs]}}}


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


# ---------- guard ----------

def paused(ws, ig):
    gd = row('select paused_until, pause_reason from account_guard where workspace_id = ? and ig_user_id = ?', (ws, ig))
    return gd if gd and gd['paused_until'] and gd['paused_until'] > datetime.now(timezone.utc) else None


def sent_last_hour(ws, ig):
    r = row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and status = 'sent' "
            "and kind in ('private_reply', 'dm') and at > now() - interval '1 hour'", (ws, ig))
    return r['n'] if r else 0


def strike(ws, ig, recipient):
    """Record a block refusal; pause for 30 min after 3 from different people in 10 min with no success between."""
    gd = row('select strikes from account_guard where workspace_id = ? and ig_user_id = ?', (ws, ig)) or {'strikes': []}
    now = row('select now() as t')['t']  # database clock, same as dm_log.at (server clocks can differ)
    last_ok = row("select max(at) as t from dm_log where workspace_id = ? and ig_user_id = ? and status = 'sent'", (ws, ig))
    since = max(now - timedelta(minutes=10), (last_ok or {}).get('t') or now - timedelta(minutes=10))
    s = [x for x in (gd['strikes'] or []) if datetime.fromisoformat(x['at']) > since] + [{'at': now.isoformat(), 'recipient': recipient}]
    pause = len({x['recipient'] for x in s}) >= 3
    run('insert into account_guard (workspace_id, ig_user_id, strikes, paused_until, pause_reason) values (?, ?, ?, ?, ?) '
        'on conflict (workspace_id, ig_user_id) do update set strikes = excluded.strikes, '
        'paused_until = coalesce(excluded.paused_until, account_guard.paused_until), pause_reason = coalesce(excluded.pause_reason, account_guard.pause_reason)',
        (ws, ig, json.dumps([] if pause else s), now + timedelta(minutes=30) if pause else None,
         'Instagram refused DMs to 3 people in 10 minutes (possible block). Paused 30 minutes.' if pause else None))
    return pause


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
        code = (err.get('code'), err.get('error_subcode'))
        reason = err.get('message')
        if code == BLOCK:
            strike(ws, ig, recipient or target)
            reason = 'Instagram refused this DM (possible block or the person restricts messages).'
        elif err.get('error_subcode') == 2534037:
            reason = 'Another app owns this conversation: Business Suite → Inbox settings → Conversation routing.'
        finish(log_id, 'failed', reason, err)
        return 'failed'
    finish(log_id, 'sent', 'dry run' if res.get('dry_run') else None)
    if kind != 'public_reply' and recipient:
        run('insert into contacts (workspace_id, ig_user_id, user_id, last_outbound_at) values (?, ?, ?, now()) on conflict '
            '(workspace_id, ig_user_id, user_id) do update set last_outbound_at = now()', (ws, ig, recipient))
    if rule_id and kind != 'public_reply':
        run('update automations set sent_count = sent_count + 1 where id = ?', (rule_id,))
    return 'sent'


def send(ws, ig, rule, kind, target, recipient, uname, text, buttons=None):
    body = {'text': text[:1000]} if kind == 'public_reply' else message_body(text, buttons)
    log_id = claim(ws, ig, rule and rule['id'], kind, target, recipient, uname, text, body)
    if not log_id:
        return 'duplicate'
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
    if rule.get('follow_gate') and follows(ws, ig, user_id) is not True:
        return fill(rule.get('follow_gate_text') or GATE_TEXT, uname), gate_button(rule, ws, ig), 'follow'
    return reward(rule, uname)


# ---------- event processing ----------

def handle_comment(ws, ig, v):
    c_id, text = v.get('id'), v.get('text') or ''
    who = v.get('from') or {}
    uid, uname = who.get('id'), who.get('username')
    if not c_id or uid == ig or (uname and uname == own_username(ws, ig)):
        return ['skip: own comment']
    media = (v.get('media') or {}).get('id')
    out = []
    for r in rules_for(ws, ig, 'comment'):
        if r['media_ids'] and media not in r['media_ids']:
            continue
        if not matches(r, text):
            continue
        if r.get('opener', True):  # one private reply per comment: a button that opens the conversation
            msg, buttons, step = fill(r.get('opener_text') or OPENER_TEXT, uname), opener_button(r), 'open'
        else:
            msg, buttons, step = first_message(ws, ig, r, uid, uname)
        st = send(ws, ig, r, 'private_reply', c_id, uid, uname, msg, buttons)
        if step and st in ('sent', 'queued') and uid:
            set_lead_state(ws, ig, uid, r['id'], step)
        if r['public_replies'] and st in ('sent', 'queued'):  # posted by the jobs tick: keeps the webhook fast (Meta times it out)
            later(ws, ig, r, 'public_reply', c_id, uid, uname, fill(random.choice(r['public_replies']), uname))
        out.append(f"rule {r['id']}: {st}")
        break  # one private reply per comment
    return out or ['no rule matched']


def handle_message(ws, ig, m):
    msg, pb = m.get('message') or {}, m.get('postback') or {}
    uid = (m.get('sender') or {}).get('id')
    if (not msg and not pb) or msg.get('is_echo') or not uid or uid == ig:
        return ['skip: echo/own']
    text = msg.get('text') or pb.get('title') or ''
    mid = msg.get('mid') or pb.get('mid') or f"{uid}:{m.get('timestamp')}"
    run('insert into contacts (workspace_id, ig_user_id, user_id, last_inbound_at) values (?, ?, ?, now()) on conflict '
        '(workspace_id, ig_user_id, user_id) do update set last_inbound_at = now()', (ws, ig, uid))
    if (pb.get('payload') or '').startswith('open:'):  # opener button: conversation is open, continue the rule
        r = row('select * from automations where id = ? and workspace_id = ? and ig_user_id = ?', (int(pb['payload'][5:]), ws, ig))
        return [continue_rule(ws, ig, uid, mid, r) if r else 'opener: rule gone']
    if (pb.get('payload') or '').startswith('follow:'):  # "I am following" button
        r = row('select * from automations where id = ? and workspace_id = ? and ig_user_id = ?', (int(pb['payload'][7:]), ws, ig))
        return [follow_check(ws, ig, uid, mid, r) if r else 'follow button: rule gone']
    st = row('select automation_id, step from lead_state where workspace_id = ? and ig_user_id = ? and user_id = ? and expires_at > now()', (ws, ig, uid))
    if st and st['step'] == 'open':
        r = row('select * from automations where id = ?', (st['automation_id'],))
        return [continue_rule(ws, ig, uid, mid, r) if r else 'opener: rule gone']
    if st and st['step'] == 'follow':
        r = row('select * from automations where id = ?', (st['automation_id'],))
        return [follow_check(ws, ig, uid, mid, r) if r else 'follow: rule gone']
    if st:
        return [lead_reply(ws, ig, uid, mid, text, st['automation_id'])]
    trigger = 'story_reply' if (msg.get('reply_to') or {}).get('story') else 'dm'
    for r in rules_for(ws, ig, trigger):
        if matches(r, text):
            out, buttons, step = first_message(ws, ig, r, uid, None)
            s = send(ws, ig, r, 'dm', mid, uid, None, out, buttons)
            if step and s in ('sent', 'queued'):
                set_lead_state(ws, ig, uid, r['id'], step)
            return [f"rule {r['id']} ({trigger}): {s}"]
    return ['no rule matched']


def continue_rule(ws, ig, uid, mid, r):
    """After the opener tap: follow gate (checked with the messaging id, which Meta answers reliably) or the reward."""
    un = uname_of(ws, ig, uid)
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
    if not (email or phone):
        return 'lead: invalid ' + send(ws, ig, r, 'dm', mid, uid, None, 'Please send a valid email or 10-digit mobile number.')
    consent = r.get('consent_text') or CONSENT_TEXT
    run('insert into leads (workspace_id, ig_user_id, user_id, email, phone, automation_id, consent_text) values (?, ?, ?, ?, ?, ?, ?)',
        (ws, ig, uid, email and email.group(0).lower(), phone and re.sub(r'\D', '', phone.group(1)), rule_id, consent))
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
        if ev['field'] == 'comments':
            out += handle_comment(ws, ev['ig_user_id'], p.get('value') or {})
        elif ev['field'] == 'messages':
            out += handle_message(ws, ev['ig_user_id'], p)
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
        media = set()
        for r in rules_for(ws, ig, 'comment'):
            media |= set(r['media_ids'] or [])
        if not media or any(not r['media_ids'] for r in rules_for(ws, ig, 'comment')):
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
    rule = {**apply_vars(tpl['rule'], vars_), **{k: v for k, v in b.items() if k in FIELDS}, 'template': key}
    rule.setdefault('name', tpl['title'])
    data, errs = clean(rule)
    if errs:
        return jsonify(error='; '.join(errs)), 400
    cols = ['workspace_id', 'ig_user_id', *data]
    r = rows(f"insert into automations ({', '.join(cols)}) values ({', '.join('?' * len(cols))}) returning *", (g.ws, a['ig_user_id'], *data.values()))
    return r[0], 201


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
            errs.append('trigger must be comment, dm or story_reply')
    if not partial or 'dm_text' in out:
        if not str(out.get('dm_text') or '').strip():
            errs.append('dm_text is required')
    if 'keywords' in out:
        out['keywords'] = [str(k).strip() for k in (out['keywords'] or []) if str(k).strip()][:20]
    if 'public_replies' in out:
        out['public_replies'] = [str(k).strip()[:300] for k in (out['public_replies'] or []) if str(k).strip()][:10]
    if 'media_ids' in out:
        out['media_ids'] = [str(m) for m in (out['media_ids'] or [])] or None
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
    return None if g.role in ('owner', 'admin', 'member') else (jsonify(error='Viewers cannot change automations.'), 403)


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
    return r[0], 201


@bp.put('/api/automation/rules/<int:rid>')
def update_rule(rid):
    if (stop := can_edit()):
        return stop
    data, errs = clean(request.get_json(silent=True) or {}, partial=True)
    if errs:
        return jsonify(error='; '.join(errs)), 400
    if not data:
        return jsonify(error='nothing to change'), 400
    r = rows(f"update automations set {', '.join(k + ' = ?' for k in data)}, updated_at = now() where id = ? and workspace_id = ? returning *",
             (*data.values(), rid, g.ws))
    return r[0] if r else (jsonify(error='not found'), 404)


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


@bp.get('/api/automation/log')
def log():
    lim = min(int(request.args.get('limit', 100) or 100), 500)
    return jsonify(rows('select * from dm_log where workspace_id = ? order by id desc limit ?', (g.ws, lim)))


@bp.get('/api/automation/leads')
def leads():
    return jsonify(rows('select * from leads where workspace_id = ? order by id desc limit 1000', (g.ws,)))


@bp.get('/api/automation/leads.csv')
def leads_csv():
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(['captured_at', 'account', 'user_id', 'username', 'email', 'phone', 'rule', 'consent_text'])
    for l in rows('select l.*, a.username as account, r.name as rule from leads l left join ig_accounts a on a.workspace_id = l.workspace_id '
                  'and a.ig_user_id = l.ig_user_id left join automations r on r.id = l.automation_id where l.workspace_id = ? order by l.id', (g.ws,)):
        w.writerow([l['captured_at'], l['account'], l['user_id'], l['username'], l['email'], l['phone'], l['rule'], l['consent_text']])
    return buf.getvalue(), 200, {'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="flowingo-leads.csv"'}


@bp.get('/api/automation/health')
def health():
    out = []
    for a in rows("select ig_user_id, username, status, scopes from ig_accounts where workspace_id = ? order by connected_at", (g.ws,)):
        p = paused(g.ws, a['ig_user_id'])
        out.append({**a, 'sent_last_hour': sent_last_hour(g.ws, a['ig_user_id']), 'hourly_cap': cap(),
                    'paused_until': p and p['paused_until'], 'pause_reason': p and p['pause_reason'],
                    'queued': (row("select count(*) as n from dm_log where workspace_id = ? and ig_user_id = ? and status = 'queued'",
                                   (g.ws, a['ig_user_id'])) or {}).get('n'),
                    'rules': (row('select count(*) as n from automations where workspace_id = ? and ig_user_id = ? and enabled',
                                  (g.ws, a['ig_user_id'])) or {}).get('n')})
    return jsonify(out)


if __name__ == '__main__':
    r = {'keywords': ['link', 'price'], 'match': 'word'}
    assert matches(r, 'Link pls') and matches(r, 'price?') and not matches(r, 'linked') and not matches(r, 'hello')
    assert matches({**r, 'match': 'partial'}, 'linked') and matches({'keywords': []}, 'anything')
    assert EMAIL.search('mera mail a.b+c@gmail.com hai') and PHONE.search('call 98765 43210') and PHONE.search('+91 9876543210')
    assert not PHONE.search('12345')
    b = message_body('hi', [{'title': 'Shop now please click', 'url': 'https://x.in'}])
    assert b['attachment']['payload']['buttons'][0]['title'] == 'Shop now please click'[:20]
    assert fill('Hey {username}', 'ana') == 'Hey @ana' and fill('Hey {username}!', None) == 'Hey!' and fill('link {username}.', None) == 'link.'
    print('automation self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.automation test')
