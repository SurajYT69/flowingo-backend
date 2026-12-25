"""Inbox: conversations people started with a connected account, from launch onwards (older chats are not imported).

GET  /api/inbox/chats                 ?ig=&filter=all|unanswered|followup|leads|collabs|done&q=&limit=&offset=  + counts per filter
                                      unanswered = they wrote last, or a question of theirs stands hidden behind an auto-reply (then last_text is that question)
GET  /api/inbox/chats/<ig>/<uid>      thread (newest 200), person, leads, what a collab message is missing; marks it seen
PUT  /api/inbox/chats/<ig>/<uid>      {tags, notes, done, collab}
POST /api/inbox/chats/<ig>/<uid>/reply  {text, key}   one manual DM through the official API, only inside Meta's 24-hour window

Stored: message text, its kind and buttons. Never the photo, video or voice note itself. Kept CHAT_DAYS (90), then deleted.
If the person unsends a message, our copy goes too. If they write "delete", the stored chat is wiped.
"""
import json, re, sys, traceback
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
from .common import LOOK_ONLY, env, row, rows, run

bp = Blueprint('inbox', __name__)
P = '/api/inbox/chats'
WINDOW = timedelta(hours=24)
LABEL = {'image': 'Photo', 'video': 'Video', 'audio': 'Voice message', 'share': 'Shared a post', 'ig_reel': 'Shared a reel', 'reel': 'Shared a reel',
         'ig_post': 'Shared a post', 'file': 'File', 'story_mention': 'Mentioned you in their Story', 'template': 'Card', 'unsupported': 'Message Instagram does not pass on'}
CONTACT_HINT = 'Please send a valid email or 10-digit mobile number.'  # an auto-reply that waits for a contact and got something else. It answers nobody
# contacts, and as o.text the question hidden behind an auto-reply: their newest message of the last 7 days that no rule could use (left_open) and that no person has
# answered since, here or in the Instagram app.
CHATS = ("contacts c left join lateral (select left(q.text, 200) as text from chat_messages q where c.last_from = 'us' and q.workspace_id = c.workspace_id and q.ig_user_id = c.ig_user_id "
         "and q.user_id = c.user_id and q.at > now() - interval '7 days' and q.direction = 'in' and q.automation_id is not null and not exists (select 1 from chat_messages a "
         "where a.workspace_id = c.workspace_id and a.ig_user_id = c.ig_user_id and a.user_id = c.user_id and a.source in ('manual', 'app') and a.at >= q.at) order by q.at desc limit 1) o on true")
STRONG = re.compile(r'\b(collab\w*|sponsor\w*|partnership|barter|brand deal|rate card|media kit|paid (?:promotion|reel|post|story))\b', re.I)
FILTERS = {
    'all': 'c.done_at is null',
    'unanswered': "c.done_at is null and c.last_inbound_at > now() - interval '24 hours' and (c.last_from = 'them' or o.text is not null)",  # the ones that can still be answered
    'followup': "c.done_at is null and c.last_from = 'us' and c.last_at < now() - interval '2 hours' and c.last_inbound_at > now() - interval '24 hours' and o.text is null",
    'leads': 'exists (select 1 from leads l where l.workspace_id = c.workspace_id and l.ig_user_id = c.ig_user_id and l.user_id = c.user_id)',
    'collabs': 'c.collab',
    'done': 'c.done_at is not null',
}


def chat_days():
    return int(env('CHAT_DAYS', '90') or 90)


# ---------- storing ----------

def event_time(m):
    """Meta's own time of the message (ms), never in the future."""
    now = datetime.now(timezone.utc)
    try:
        return min(datetime.fromtimestamp(int(m['timestamp']) / 1000, timezone.utc), now)
    except (KeyError, TypeError, ValueError, OSError, OverflowError):
        return now


def read_message(m):
    """Pure. -> (kind, text, button titles) of a message or button tap."""
    msg, pb = m.get('message') or {}, m.get('postback') or {}
    if pb:
        return 'postback', pb.get('title') or 'Tapped a button', []
    att = next((a for a in msg.get('attachments') or [] if a), {})
    kind = ('story_reply' if (msg.get('reply_to') or {}).get('story') else att.get('type') or ('unsupported' if msg.get('is_unsupported') else 'text'))
    pl = att.get('payload') or {}
    el = (pl.get('elements') or [{}])[0] if isinstance(pl.get('elements'), list) else {}
    text = msg.get('text') or pl.get('text') or el.get('title') or LABEL.get(kind) or ('' if kind == 'text' else 'Attachment')
    return kind, text, [b.get('title') for b in (pl.get('buttons') or el.get('buttons') or []) if b.get('title')]


def touch(ws, ig, uid, who, text, at):
    """Newest line of the chat on the contact. Their message reopens a chat that was marked done."""
    if who == 'us' and text == CONTACT_HINT:  # the list goes on showing what they wrote, as unanswered
        return
    run('insert into contacts (workspace_id, ig_user_id, user_id, last_text, last_from, last_at, last_inbound_at) values (?, ?, ?, ?, ?, ?, ?) '
        'on conflict (workspace_id, ig_user_id, user_id) do update set '
        'last_text = case when excluded.last_at >= coalesce(contacts.last_at, excluded.last_at) then excluded.last_text else contacts.last_text end, '
        'last_from = case when excluded.last_at >= coalesce(contacts.last_at, excluded.last_at) then excluded.last_from else contacts.last_from end, '
        "done_at = case when excluded.last_from = 'them' then null else contacts.done_at end, "
        'last_inbound_at = greatest(contacts.last_inbound_at, excluded.last_inbound_at), last_at = greatest(contacts.last_at, excluded.last_at)',
        (ws, ig, uid, (text or '')[:200], who, at, at if who == 'them' else None))


def receive(ws, ig, m):
    """Store one webhook message: from the person, or an echo of something the account sent (also from the Instagram app)."""
    msg, pb = m.get('message') or {}, m.get('postback') or {}
    sender, to = (m.get('sender') or {}).get('id'), (m.get('recipient') or {}).get('id')
    out = bool(msg.get('is_echo')) or sender == ig
    uid = to if out else sender
    if (not msg and not pb) or not uid or uid == ig:
        return None
    mid = msg.get('mid') or pb.get('mid') or f"{uid}:{m.get('timestamp')}"
    if msg.get('is_deleted'):
        return unsend(ws, ig, uid, mid)
    kind, text, buttons = read_message(m)
    at = event_time(m)
    new = rows('insert into chat_messages (workspace_id, ig_user_id, user_id, mid, direction, source, kind, text, buttons, at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) '
               'on conflict (workspace_id, mid) do nothing returning mid', (ws, ig, uid, mid, 'out' if out else 'in', 'app' if out else 'person', kind, text[:4000], buttons, at))
    if not new:
        return None  # an echo of a message we recorded when we sent it, or a repeat delivery
    touch(ws, ig, uid, 'us' if out else 'them', text, at)
    if not out and STRONG.search(text):
        run('update contacts set collab = true where workspace_id = ? and ig_user_id = ? and user_id = ? and collab is null', (ws, ig, uid))
    return uid


def sent(ws, ig, uid, mid, body, source, rule_id=None):
    """A message Flowingo sent. The echo may have been stored first, so this one wins."""
    pl = (body.get('attachment') or {}).get('payload') or {}
    kind, text, buttons = read_message({'message': {'text': body.get('text'), 'attachments': [{'type': 'template', 'payload': pl}] if pl else []}})
    run('insert into chat_messages (workspace_id, ig_user_id, user_id, mid, direction, source, automation_id, kind, text, buttons) '
        "values (?, ?, ?, ?, 'out', ?, ?, 'text', ?, ?) on conflict (workspace_id, mid) do update set source = excluded.source, "
        'automation_id = excluded.automation_id, kind = excluded.kind, text = excluded.text, buttons = excluded.buttons',
        (ws, ig, uid, mid, source, rule_id, text, buttons))
    touch(ws, ig, uid, 'us', text, datetime.now(timezone.utc))


def left_open(ws, mid, rule_id=0):
    """No rule could use this message, so it may be a question. Whatever auto-replies send next, the chat stays unanswered until a person writes or somebody
    marks it done. The mark is the rule that waited for something else, 0 without one."""
    run("update chat_messages set automation_id = ? where workspace_id = ? and mid = ? and direction = 'in'", (rule_id, ws, mid))


def contact_came(ws, ig, uid):
    """The email or phone number arrived: what they wrote while the form waited for it is settled. A question from before that is not."""
    run("update chat_messages m set automation_id = null from lead_state s where s.workspace_id = ? and s.ig_user_id = ? and s.user_id = ? and s.step = 'contact' and m.workspace_id = s.workspace_id "
        "and m.ig_user_id = s.ig_user_id and m.user_id = s.user_id and m.direction = 'in' and m.automation_id is not null and m.at >= s.expires_at - interval '24 hours'", (ws, ig, uid))


def quietly(fn, *a):
    """Storing a chat must never stop an automation from answering."""
    try:
        return fn(*a)
    except Exception:
        print('inbox:', traceback.format_exc()[-800:], flush=True)


def unsend(ws, ig, uid, mid):
    run('delete from chat_messages where workspace_id = ? and mid = ?', (ws, mid))
    run("update webhook_events set payload = '{}' where event_key = ?", (f'messages:message:{mid}',))
    last = row('select text, direction, at from chat_messages where workspace_id = ? and ig_user_id = ? and user_id = ? and text is distinct from ? order by at desc, id desc limit 1', (ws, ig, uid, CONTACT_HINT))
    run('update contacts set last_text = ?, last_from = ?, last_at = ? where workspace_id = ? and ig_user_id = ? and user_id = ?',
        (last and (last['text'] or '')[:200], last and ('them' if last['direction'] == 'in' else 'us'), last and last['at'], ws, ig, uid))


def forget(ws, ig, uid):
    """The person wrote "delete": remove the stored chat, our notes, and the copies inside the event and send logs."""
    run('delete from chat_messages where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
    run("update contacts set tags = '{}', notes = '', collab = null, last_text = null, last_from = null, last_at = null, name = null, picture = null, followers = null, "
        'follows = null where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
    run("update dm_log set text = null, body = null where workspace_id = ? and ig_user_id = ? and recipient_id = ? and status <> 'queued'", (ws, ig, uid))
    run("update webhook_events set payload = '{}' where ig_user_id = ? and field = 'messages' and processed_at is not null "
        "and (payload->'sender'->>'id' = ? or payload->'recipient'->>'id' = ?)", (ig, uid, uid))


def profile(ws, ig, uid, max_age_days=7):
    """Name, handle and photo. Instagram allows this only for people who messaged the account."""
    from .automation import call, dry
    c = row('select profile_at from contacts where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, uid))
    if dry() or not c or (c['profile_at'] and c['profile_at'] > datetime.now(timezone.utc) - timedelta(days=max_age_days)):
        return
    p, _err = call(ws, ig, uid, fields='name,username,profile_pic,follower_count,is_user_follow_business')
    run('update contacts set username = coalesce(?, username), name = coalesce(?, name), picture = coalesce(?, picture), followers = coalesce(?, followers), '
        'follows = coalesce(?, follows), profile_at = now() where workspace_id = ? and ig_user_id = ? and user_id = ?',
        (p.get('username'), p.get('name'), p.get('profile_pic'), p.get('follower_count'), p.get('is_user_follow_business'), ws, ig, uid))


def retention():
    """Daily job: chats, flagged comments and message texts go after CHAT_DAYS; raw events after 30 days (the missed-comment checks need 7)."""
    d = chat_days()
    n = len(rows("delete from chat_messages where at < now() - make_interval(days => ?) returning id as x", (d,)))
    c = len(rows("delete from contacts where greatest(last_inbound_at, last_outbound_at, last_at) < now() - make_interval(days => ?) returning user_id", (d,)))
    f = len(rows("delete from comment_flags where created_at < now() - make_interval(days => ?) returning id as x", (d,)))
    run("update dm_log set text = null, body = null, recipient_username = null where at < now() - make_interval(days => ?) and (text is not null or body is not null)", (d,))
    e = len(rows("delete from webhook_events where processed_at is not null and received_at < now() - interval '30 days' returning id as x"))
    return [f'messages:{n}', f'contacts:{c}', f'comments:{f}', f'events:{e}']


# ---------- endpoints ----------

COLS = ('c.ig_user_id, c.user_id, c.username, c.name, c.picture, c.followers, c.follows, c.tags, c.notes, c.collab, c.done_at, coalesce(o.text, c.last_text) as last_text, '
        "case when o.text is null then c.last_from else 'them' end as last_from, c.last_at, c.last_inbound_at, "
        "((c.last_from = 'them' or o.text is not null) and (c.seen_at is null or c.seen_at < c.last_inbound_at)) as unread, " + FILTERS['leads'] + ' as lead')
STARTED = 'c.workspace_id = ? and c.ig_user_id = ? and c.last_at is not null and c.last_inbound_at is not null'  # people who wrote to us; a comment alone is not a chat


def shape(c):
    end = c['last_inbound_at'] and c['last_inbound_at'] + WINDOW
    iso = lambda v: v.isoformat() if isinstance(v, datetime) else v
    return {**{k: iso(v) for k, v in c.items()}, 'window_ends_at': iso(end), 'window_open': bool(end and end > datetime.now(timezone.utc))}


def person(ig, uid):
    return row(f'select {COLS} from {CHATS} where {STARTED} and c.user_id = ?', (g.ws, ig, uid))


def why_not(ws, ig, c):
    """Why a manual reply cannot go out now, in plain words, or None."""
    from .automation import paused, room
    if not row("select 1 as x from ig_accounts where workspace_id = ? and ig_user_id = ? and status = 'active'", (ws, ig)):
        return 'This Instagram account is not connected. Reconnect it in Settings.'
    if not shape(c)['window_open']:
        return 'Instagram only allows replies within 24 hours of their last message. You can reply again when they write.'
    if (p := paused(ws, ig)):
        return p['pause_reason'] or 'Instagram paused messaging for this account.'
    if not room(ws, ig, 'manual'):
        return 'The hourly message limit is reached. Try again in a few minutes.'
    return None


@bp.get(P)
def chats():
    from .automation import account_arg
    a = account_arg()
    if not a:
        return {'account': None, 'chats': [], 'counts': {k: 0 for k in FILTERS}, 'keep_days': chat_days()}
    f = request.args.get('filter', 'all')
    if f not in FILTERS:
        return jsonify(error='filter must be one of: ' + ', '.join(FILTERS)), 400
    num = lambda k, d, hi: min(int(request.args.get(k, d)), hi) if str(request.args.get(k, d)).isdigit() else d
    base, args = STARTED, [g.ws, a['ig_user_id']]
    q = request.args.get('q', '').strip().lstrip('@')[:80]
    like, qargs = '', []
    if q:
        like = ' and (c.username ilike ? or c.name ilike ? or coalesce(o.text, c.last_text) ilike ? or ? = any(c.tags))'
        esc = '%' + re.sub(r'([\\%_])', r'\\\1', q) + '%'
        qargs = [esc, esc, esc, q.lower()]
    lim = num('limit', 50, 200)
    cs = rows(f'select {COLS} from {CHATS} where {base} and {FILTERS[f]}{like} order by c.last_at desc limit ? offset ?', (*args, *qargs, lim + 1, num('offset', 0, 100000)))
    counts = row('select ' + ', '.join(f'count(*) filter (where {w}) as {k}' for k, w in FILTERS.items()) + f' from {CHATS} where {base}', tuple(args))
    return {'account': a, 'chats': [shape(c) for c in cs[:lim]], 'more': len(cs) > lim, 'counts': counts, 'keep_days': chat_days()}


@bp.get(P + '/<ig>/<uid>')
def thread(ig, uid):
    from .automation import triage_collab_message
    if not person(ig, uid):
        return jsonify(error='chat not found'), 404
    quietly(profile, g.ws, ig, uid)
    ms = rows("select m.id, m.direction, m.source, case when m.direction = 'out' then m.automation_id end as automation_id, r.name as rule, m.kind, m.text, m.buttons, m.at from chat_messages m "
              "left join automations r on r.id = m.automation_id and r.workspace_id = m.workspace_id and m.direction = 'out' where m.workspace_id = ? and m.ig_user_id = ? and m.user_id = ? "
              'order by m.at desc, m.id desc limit 200', (g.ws, ig, uid))[::-1]
    if request.args.get('peek') != '1' and g.role != 'viewer':
        run('update contacts set seen_at = now() where workspace_id = ? and ig_user_id = ? and user_id = ?', (g.ws, ig, uid))
    c = person(ig, uid)
    theirs = ' '.join(m['text'] or '' for m in ms if m['direction'] == 'in')[-3000:]
    return {'person': shape(c), 'messages': [{**m, 'at': m['at'].isoformat()} for m in ms], 'cannot_reply': why_not(g.ws, ig, c) if g.role != 'viewer' else LOOK_ONLY,
            'leads': rows('select email, phone, captured_at from leads where workspace_id = ? and ig_user_id = ? and user_id = ? order by id desc limit 5', (g.ws, ig, uid)),
            'collab_missing': triage_collab_message(theirs)['follow_up_questions'] if c['collab'] else [], 'keep_days': chat_days()}


@bp.put(P + '/<ig>/<uid>')
def update(ig, uid):
    from .automation import can_edit
    if (stop := can_edit()):
        return stop
    if not person(ig, uid):
        return jsonify(error='chat not found'), 404
    b, sets, vals = request.get_json(silent=True) or {}, [], []
    if 'tags' in b:
        if not isinstance(b['tags'], list):
            return jsonify(error='tags must be a list'), 400
        sets.append('tags = ?')
        vals.append(list(dict.fromkeys(t for t in (str(x).strip().lower()[:30] for x in b['tags']) if t))[:10])
    if 'notes' in b:
        sets.append('notes = ?')
        vals.append(str(b['notes'] or '')[:2000])
    if 'done' in b:
        sets.append('done_at = ' + ('now()' if b['done'] else 'null'))
    if 'collab' in b:
        sets.append('collab = ?')
        vals.append(bool(b['collab']))
    if not sets:
        return jsonify(error='nothing to change'), 400
    run(f"update contacts set {', '.join(sets)} where workspace_id = ? and ig_user_id = ? and user_id = ?", (*vals, g.ws, ig, uid))
    if b.get('done'):  # their open question is settled too, also when they write again
        run("update chat_messages set automation_id = null where workspace_id = ? and ig_user_id = ? and user_id = ? and direction = 'in' and automation_id is not null", (g.ws, ig, uid))
    return {'person': shape(person(ig, uid))}


@bp.post(P + '/<ig>/<uid>/reply')
def reply(ig, uid):
    """key = one id per press of Send, so a double click or a retry after a lost answer never sends twice."""
    from .automation import UNSURE, can_edit, claim, deliver, finish
    if (stop := can_edit()):
        return stop
    c = person(ig, uid)
    if not c:
        return jsonify(error='chat not found'), 404
    b = request.get_json(silent=True) or {}
    text, key = str(b.get('text') or '').strip(), re.sub(r'[^\w-]', '', str(b.get('key') or ''))[:64]
    if not text or not key:
        return jsonify(error='Write a message first.' if not text else 'key is required'), 400
    if len(text.encode()) > 1000:
        return jsonify(error='That is too long for one Instagram message. Keep it under 1,000 characters (about 330 in Hindi script).'), 400
    if (no := why_not(g.ws, ig, c)):
        return jsonify(error=no), 409
    body, target = {'text': text}, f'manual:{uid}:{key}'
    log_id = claim(g.ws, ig, None, 'manual', target, uid, c['username'], text, body)
    if not log_id:
        return {'ok': True, 'status': 'already sent'}
    if deliver(g.ws, ig, log_id, 'manual', target, uid, body) == 'sent':
        return {'ok': True, 'status': 'sent'}
    l = row('select status, reason from dm_log where id = ?', (log_id,))
    if l['status'] == 'queued':  # a person typed this for now, so it must not go out hours later on its own
        finish(log_id, 'failed', l['reason'] or 'Instagram is limiting messages right now.')
    if l['reason'] == UNSURE:
        return jsonify(error='Instagram did not confirm your message. Look in the Instagram app if it arrived before you send it again.'), 502
    return jsonify(error=(l['reason'] or 'Instagram is limiting messages right now.') + ' Your message was not sent.'), 502


if __name__ == '__main__':
    R = read_message
    assert R({'message': {'text': 'hi'}}) == ('text', 'hi', []) and R({'postback': {'title': 'Send it'}}) == ('postback', 'Send it', [])
    assert R({'message': {'text': 'nice', 'reply_to': {'story': {'id': '1'}}}})[0] == 'story_reply'
    assert R({'message': {'attachments': [{'type': 'image', 'payload': {'url': 'https://x'}}]}}) == ('image', 'Photo', [])
    assert R({'message': {'attachments': [{'type': 'template', 'payload': {'text': 'Tap', 'buttons': [{'title': 'Go'}]}}]}}) == ('template', 'Tap', ['Go'])
    assert R({'message': {'is_unsupported': True}})[0] == 'unsupported' and R({'message': {'attachments': [{'type': 'new_thing'}]}})[1] == 'Attachment'
    assert event_time({'timestamp': 1766500000000}).year == 2025 and event_time({}).tzinfo and event_time({'timestamp': 9e15}) <= datetime.now(timezone.utc)
    assert STRONG.search('Paid reel for our brand') and STRONG.search('want to collaborate?') and not STRONG.search('is there a promo code? I paid already')
    print('inbox self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.inbox test')
