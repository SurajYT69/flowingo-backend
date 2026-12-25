"""What needs somebody today, for Home and the numbers in the menu. Saved data only, no Meta calls.

GET /api/attention -> {count, waiting: {<account id>: people waiting for an answer}, items: [...]}
  item = {id, kind, severity: bad | warn, who, text, until?, ig?, account?, count, action: {label, href}, progress?} + title, label, value, detail for older screens
  who + text      the person or post and what it is about, in plain words
  until           a reply is possible until then (Instagram's 24-hour window)
  ig, account     whose it is. Missing when it belongs to the whole team, or to an account that is not clear. Nothing is ever added up over accounts
  action.href     opens the exact thing
incomplete: true  a part could not be read just now (it is in the server log), so an empty list does not mean "all clear"
Order: what stops an account from sending, then people by time left, then the rest as in ORDER.
"""
import contextlib, io, re, sys, traceback, urllib.parse
from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, g
from . import automation, inbox, influencers, planner, reports
from .common import row, rows

bp = Blueprint('attention', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
ORDER = ('dm_blocked', 'account_problem', 'account_paused', 'chat_waiting', 'client_answer', 'comments_flagged', 'plan_missed', 'plan_stuck',
         'proofs_waiting', 'dm_failed', 'report_due', 'alerts_unseen', 'lookups_high')
STOPS = ORDER[:3]   # nothing goes out from this account until somebody acts
PEOPLE = 5          # chats per account in the list; `waiting` has the full number
CLIENTS = ('agency', 'smm')


# ---------- words ----------

def cut(s, n=140):
    s = ' '.join(str(s or '').split())
    return s if len(s) <= n else s[:n - 1].rstrip() + '…'


def many(n, one, more=None):
    return f'{n:,} {one if n == 1 else more or one + "s"}'


def few(names):
    """'A', 'A and B', 'A, B and 2 more'"""
    a = [cut(x, 60) for x in names]
    return ' and '.join(a) if len(a) < 3 else f'{a[0]}, {a[1]} and {len(a) - 2} more'


def ist(v):
    return v.astimezone(IST)


def day_name(d, today):
    return d.strftime('%A') if 0 < (today - d).days < 7 else f"{d.day} {d.strftime('%b')}"


def clock(t):
    """'6:30 pm', '7 pm', '12 noon', as the screens write it."""
    return '12 noon' if (t.hour, t.minute) == (12, 0) else f"{t.hour % 12 or 12}{f':{t.minute:02}' if t.minute else ''} {'am' if t.hour < 12 else 'pm'}"


def when(v, now):
    t, today = ist(v), ist(now).date()
    day = {0: 'today', 1: 'tomorrow'}.get((t.date() - today).days) or 'on ' + (t.strftime('%A') if 1 < (t.date() - today).days < 7 else f"{t.day} {t.strftime('%b')}")
    return f'{day} at {clock(t)}'


def post_name(p):
    return p['title'] or p['hook'] or f"{(p['format'] or 'post').capitalize()} on {p['date'].day} {p['date'].strftime('%b')}"


# ---------- one function per kind: saved rows -> things to do ----------

def go(path, **q):
    q = {k: v for k, v in q.items() if v is not None}
    return path + ('?' + urllib.parse.urlencode(q) if q else '')


def todo(kind, key, who, text, label, href, a=None, n=1, **more):
    who, text = cut(who, 90), cut(text)
    return {'id': f'{kind}:{key}', 'kind': kind, 'severity': 'bad' if kind in STOPS else 'warn', 'who': who, 'text': text, **more,
            **({'ig': a['ig_user_id'], 'account': a['username']} if a else {}), 'count': n,
            'title': f'{who}: {text}' if text else who, 'label': who, 'value': '', 'detail': text, 'action': {'label': label, 'href': href}}


class Saved(dict):
    """The rows the list is made of. A part that was not read counts as empty."""
    def __missing__(self, k):
        return {} if k in ('access', 'lookups') else []

    def account(self, ig=None, username=None):
        """The connected account something belongs to; without a hint the only one there is, else None."""
        accts = self['accounts']
        if ig or username:
            return next((a for a in accts if a['ig_user_id'] == ig or username and a['username'] == username), None)
        return accts[0] if len(accts) == 1 else None

    def per_account(self, part):
        """[(account or None, its rows)] in the order the accounts were connected. Rows of an account that is not connected any more are left out."""
        out = {a['ig_user_id']: [] for a in self['accounts']}
        for r in self[part]:
            a = self.account(r['ig_user_id'])
            if a or not r['ig_user_id']:
                out.setdefault(a and a['ig_user_id'], []).append(r)
        return [(self.account(ig) if ig else None, rs) for ig, rs in out.items() if rs]


def blocked(d, now):
    for a in d['accounts']:
        x = d['access'].get(a['ig_user_id'])
        # Nobody was refused and no auto-reply is on: then it is still a first step, not a problem.
        if a['status'] == 'active' and x and x['state'] == 'blocked' and (x['refused'] or x['busy']):
            day, today = ist(x['since'] or now).date(), ist(now).date()
            yield todo('dm_blocked', a['ig_user_id'], 'Instagram is blocking your replies',
                       f"{many(x['refused'], 'reply', 'replies')} did not go out {'today' if day == today else 'since ' + day_name(day, today)}"
                       if x['refused'] else 'Message access is off, so no auto-reply goes out',
                       'Show me how', go('/automations/', tab='rules', fix='access', ig=a['ig_user_id']), a)


def problems(d, now):
    for a in d['accounts']:
        if a['status'] != 'active' or a['token_expires_at'] and a['token_expires_at'] <= now:
            yield todo('account_problem', a['ig_user_id'], f"@{a['username']} needs connecting again", 'No replies go out and no new numbers come in until then', 'Connect again', '/settings/', a)
        elif 'webhooks:off' in (a['scopes'] or ''):
            yield todo('account_problem', a['ig_user_id'], f"New messages for @{a['username']} do not reach us", 'Connect the account again to repair this', 'Connect again', '/settings/', a)


def paused(d, now):
    for a, rs in d.per_account('paused'):
        if a and rs[0]['paused_until'] > now:
            yield todo('account_paused', a['ig_user_id'], 'Instagram has stopped your messages for now', f"Replies start again {when(rs[0]['paused_until'], now)}", 'See why', '/settings/', a)


def chats(d, now):
    for a, rs in d.per_account('chats'):
        for c in rs if a else ():
            yield todo('chat_waiting', f"{a['ig_user_id']}:{c['user_id']}", c['name'] or c['username'] or 'Someone', c['text'] or 'Sent you a message', 'Reply',
                       go('/automations/', tab='inbox', chat=c['user_id'], ig=a['ig_user_id']), a, until=(c['last_inbound_at'] + inbox.WINDOW).isoformat())


def by_client(author):
    return (author or '').startswith('client:')


def answers(d, now):
    """What a client did with the posts we sent: a change asked for, a comment nobody answered, or their OK."""
    seen = set()
    for a, rs in d.per_account('moves'):
        for p in sorted((p for p in rs if p['status'] == 'changes'), key=lambda p: p['since'], reverse=True):
            m = re.search(r'-> changes(?:: (.+))?$', p['body'] or '', re.S)
            who = 'Your client asked for a change' if m and by_client(p['author']) else f"{p['author_name']} asked for a change" if m and p['author_name'] else 'A change was asked for'
            seen.add(p['id'])
            yield todo('client_answer', p['id'], post_name(p), f'{who}: {m[1]}' if m and m[1] else who, 'Open', go('/planner/', open=p['id'], ig=a and a['ig_user_id']), a)
    for a, rs in d.per_account('comments'):
        for p in sorted(rs, key=lambda p: p['created_at'], reverse=True):
            if p['id'] not in seen:
                name = p['author_name'] if p['author_name'] not in (None, '', 'Client') else 'Your client'
                yield todo('client_answer', p['id'], post_name(p), f"{name} wrote: {p['body']}", 'Open', go('/planner/', open=p['id'], ig=a and a['ig_user_id']), a)
    for a, rs in d.per_account('approved'):
        yield todo('client_answer', f"ok:{a['ig_user_id'] if a else 'team'}", f"Your client approved {many(len(rs), 'post')}", few([post_name(p) for p in rs]), 'See',
                   go('/planner/', open=rs[0]['id'], ig=a and a['ig_user_id']), a, len(rs))


def comments(d, now):
    for a, rs in d.per_account('flagged'):
        if a:
            yield todo('comments_flagged', a['ig_user_id'], f"{many(rs[0]['n'], 'comment')} to check", rs[0]['text'], 'Check', go('/automations/', tab='comments', ig=a['ig_user_id']), a, rs[0]['n'])


def missed(d, now):
    """Planned for a day that is over (with 6 hours of grace) and not seen live. Stories are left out: nobody can check them, so "did not go out" could be wrong."""
    today = (ist(now) - timedelta(hours=6)).date()
    for a, rs in d.per_account('planned'):
        rs = sorted((p for p in rs if p['date'] < today and p['format'] != 'story'), key=lambda p: (p['date'], p['id']), reverse=True)
        if rs:
            yield todo('plan_missed', rs[0]['id'], f"{many(len(rs), 'post')} did not go out", few([post_name(p) for p in rs]), 'Move it', go('/planner/', open=rs[0]['id'], ig=a and a['ig_user_id']), a, len(rs))


def stuck(d, now):
    """Waiting for an OK, and nothing happened to them for two days."""
    today = ist(now).date()
    for a, rs in d.per_account('moves'):
        rs = [p for p in rs if p['status'] == 'in_review' and p['updated_at'] < now - timedelta(hours=48)]
        if rs:
            lead = 'With your client' if all((p['body'] or '').endswith(planner.SENT) for p in rs) else 'Waiting'
            yield todo('plan_stuck', a['ig_user_id'] if a else 'team', f"{many(len(rs), 'post')} {'waits' if len(rs) == 1 else 'wait'} for an OK",
                       f"{lead} since {day_name(ist(min(p['since'] for p in rs)).date(), today)}", 'Send again', go('/planner/', send=1, ig=a and a['ig_user_id']), a, len(rs))


def proofs(d, now):
    for p in d['proofs']:
        who = f"{p['name'] or '@' + p['username']} sent {'a screenshot' if p['n'] == 1 else many(p['n'], 'screenshot')}" if p['people'] == 1 else f"{many(p['n'], 'screenshot')} from creators"
        yield todo('proofs_waiting', p['campaign_id'], who, 'Check the numbers before they count', 'Check', go('/campaigns/', id=p['campaign_id']),
                   d.account(username=p['brand']) if p['brand'] else d.account(), p['n'])


WHY = {'comment': 'The comment was deleted, too old or already answered', 'routing': 'Another app is set to answer instead of Flowingo',
       'window': 'Instagram only allows replies for 24 hours after someone writes', 'permission': 'Message access was off at that time',
       'recipient': 'Some people do not take messages from you', 'auth': 'The connection to Instagram had ended',
       'unsure': 'Instagram did not confirm them, so look in the chat', 'block': 'Instagram was limiting your messages', 'rate_limit': 'Instagram was limiting your messages'}


def failed(d, now):
    """Replies that did not go out in the last 24 hours and will not go out by themselves. Those that a bigger item above already explains are not counted twice."""
    for a, rs in d.per_account('failed'):
        off = a and (d['access'].get(a['ig_user_id']) or {}).get('state') == 'blocked'
        why = {}
        for e in rs if a else ():
            code, sub = e['error_code'], e['error_subcode']
            if (code, sub) == (100, 2534001) or code == 200 and off and not e['public'] or code == 190 and a['status'] != 'active':
                continue
            text = WHY.get(automation.explain_error({'code': code, 'error_subcode': sub})[0], 'Instagram refused it') if code else 'Waited too long, or sending was interrupted'
            why[text] = why.get(text, 0) + e['n']
        if why:
            n, top = sum(why.values()), max(why, key=why.get)
            yield todo('dm_failed', a['ig_user_id'], f"{many(n, 'reply', 'replies')} did not go out", top + (', and other reasons' if len(why) > 1 else ''), 'See why',
                       go('/automations/', tab='rules', status=1, ig=a['ig_user_id']), a, n)


def due(d, now):
    """Last month's report for a client: numbers are there, no link was made, and either they got one before or the month has just begun."""
    if len(d['accounts']) < 2 and d.get('persona') not in CLIENTS:
        return
    month, early = reports.last_month(ist(now).date()), ist(now).day <= 10
    name = datetime.strptime(month, '%Y-%m').strftime('%B')
    for a, rs in d.per_account('reports'):
        r = rs[0]
        if a and r['recorded'] and not r['sent'] and (r['before'] or early):
            yield todo('report_due', a['ig_user_id'], f"{name} report for {a['name'] or '@' + a['username']}", 'Ready to send', 'Send', go('/reports/', ig=a['ig_user_id'], month=month), a)


def news(x):
    """One competitor alert in plain words -> (who, text)."""
    u, title, body, data = x['subject'], x['title'], x['body'] or '', x['data'] or {}
    if x['kind'] == 'post_spike':
        kind = (re.search(r': an? (\w+) is taking off', title) or [0, 'post'])[1]
        m, what = re.search(r'views ([\d.]+)x', body), 'views'
        if not m:
            m, what = re.search(r'engagement ([\d.]+)x', body), 'likes and comments'
        return f"{u} has a {'photo' if kind == 'image' else kind} that is taking off", f"{m[1].removesuffix('.0')} times their usual {what}" if m else 'Much more than they usually get'
    if x['kind'] == 'follower_spike' and data.get('gain'):
        return f"{u} gained {data['gain']:,} followers", f"In {'one day' if data.get('days', 1) == 1 else many(data['days'], 'day')}, much faster than usual"
    if x['kind'] == 'collab' and (m := re.search(r': (paid partnership|collab) with (.+)$', title)):
        return f"{u} {'has a paid post' if m[1][0] == 'p' else 'posted'} with {m[2]}", 'See what they did together'
    if x['kind'] == 'weekly':
        return 'What your competitors did last week', re.split(r'(?<=\D)\. ', body)[0].rstrip('.') or title
    return title.lstrip('@'), re.sub(r'\s*https?://\S+', '', body).rstrip('.')


def rivals(d, now):
    """Each competitor belongs to the account it was added for. If that one is gone, it is news for the whole team."""
    first = {'post_spike': 0, 'follower_spike': 1, 'collab': 2}
    for a, xs in Saved(d, alerts=[x if d.account(x['ig_user_id']) else {**x, 'ig_user_id': None} for x in d['alerts']]).per_account('alerts'):
        who, text = news(min(xs, key=lambda x: (first.get(x['kind'], 3), -x['id'])))
        yield todo('alerts_unseen', a['ig_user_id'] if a else 'team', who, text, 'See it', go('/competitors/', ig=a and a['ig_user_id']), a, len(xs))


def limit(d, now):
    used, cap = d['lookups'].get('used') or 0, d['lookups'].get('limit') or 0
    if cap and used >= 0.8 * cap:
        yield todo('lookups_high', 'team', 'Almost out of new creators this month' if used < cap else 'No new creators left this month', f'{used:,} of {cap:,} used', 'See limits', '/discover/',
                   progress=round(used / cap, 3))


PARTS = (blocked, problems, paused, chats, answers, comments, missed, stuck, proofs, failed, due, rivals, limit)


def build_attention(d, now=None):
    """Pure: the rows of load() -> the answer. One bad row costs its own part, never the whole list."""
    d, now, items, missing = Saved(d), now or datetime.now(timezone.utc), [], bool(d.get('missing'))
    for part in PARTS:
        try:
            items += list(part(d, now))
        except Exception:
            missing = True
            print(f'attention, {part.__name__}:', traceback.format_exc()[-800:], flush=True)
    items.sort(key=lambda i: (ORDER.index(i['kind']), i.get('until') or ''))  # stable: accounts and parts keep their own order
    waiting = {a['ig_user_id']: 0 for a in d['accounts']}
    for c in d['chats']:
        waiting[c['ig_user_id']] = c['n']
    return {'count': sum(i['count'] for i in items), 'waiting': waiting, 'items': items, **({'incomplete': True} if missing else {})}


# ---------- saved rows ----------

OWN = 'join ig_accounts a on a.workspace_id = {0}.workspace_id and a.ig_user_id = {0}.ig_user_id'


def proofs_of(ws):
    ps = rows("select d.campaign_id, c.brand, count(*) as n, count(distinct p.username) as people, min(p.username) as username from campaign_proofs p "
              "join inf_deliverables d on d.id = p.deliverable_id join inf_campaigns c on c.id = d.campaign_id where p.workspace_id = ? and p.status = 'new' "
              'group by d.campaign_id, c.brand order by min(p.created_at)', (ws,))
    names = {r['username']: r['name'] for r in rows("select username, raw::json->>'name' as name from creators where username = any(?)", ([p['username'] for p in ps],))} if ps else {}
    return [{**p, 'name': names.get(p['username'])} for p in ps]


def load(ws):
    """Every part is read on its own. One that fails is left out and marks the answer as incomplete."""
    d = {'accounts': rows('select ig_user_id, username, name, status, scopes, token_expires_at from ig_accounts where workspace_id = ? order by connected_at', (ws,))}
    today = datetime.now(IST).date()
    month = reports.last_month(today)
    start, end = reports.bounds(month)
    parts = {
        'persona': lambda: (row('select persona from workspaces where id = ?', (ws,)) or {}).get('persona'),
        'access': lambda: automation.message_access(ws),
        'paused': lambda: rows(f"select x.ig_user_id, x.paused_until from account_guard x {OWN.format('x')} where x.workspace_id = ? and x.paused_until > now()", (ws,)),
        'chats': lambda: rows(
            'select w.ig_user_id, w.user_id, w.username, w.name, w.last_inbound_at, w.n, coalesce(w.question, m.text, w.last_text) as text from (select c.*, o.text as question, count(*) over (partition by c.ig_user_id) as n, '
            f"row_number() over (partition by c.ig_user_id order by c.last_inbound_at, c.user_id) as k from {inbox.CHATS} {OWN.format('c')} and a.status = 'active' "
            f"where c.workspace_id = ? and c.last_at is not null and {inbox.FILTERS['unanswered']}) w "
            "left join lateral (select text from chat_messages x where x.workspace_id = w.workspace_id and x.ig_user_id = w.ig_user_id and x.user_id = w.user_id and x.direction = 'in' "
            'order by x.at desc, x.id desc limit 1) m on true where w.k <= ? order by w.last_inbound_at', (ws, PEOPLE)),
        'moves': lambda: planner.last_moves(ws, 'in_review', 'changes'),
        'comments': lambda: rows(
            'select distinct on (i.id) i.id, i.ig_user_id, i.title, i.hook, i.format, i.date, c.author_name, c.body, c.created_at from plan_comments c join plan_items i on i.id = c.item_id '
            "where c.workspace_id = ? and i.status <> 'skipped' and c.kind = 'comment' and left(c.author, 7) = 'client:' and c.created_at > now() - interval '7 days' "
            "and not exists (select 1 from plan_comments t where t.item_id = c.item_id and t.id > c.id and left(t.author, 7) <> 'client:' and not (t.author = '' and t.author_name = 'Flowingo')) "
            'order by i.id desc, c.id desc', (ws,)),
        'approved': lambda: rows("select i.id, i.ig_user_id, i.title, i.hook, i.format, i.date from plan_items i where i.workspace_id = ? and i.status = 'approved' and left(i.approved_by, 7) = 'client:' "
                                 "and i.approved_at > now() - interval '24 hours' order by i.approved_at desc", (ws,)),
        'flagged': lambda: rows("select f.ig_user_id, count(*) as n, (array_agg(f.text order by f.created_at desc))[1] as text from comment_flags f where f.workspace_id = ? and f.status = 'suggested' group by 1", (ws,)),
        'planned': lambda: rows("select i.id, i.ig_user_id, i.title, i.hook, i.format, i.date from plan_items i where i.workspace_id = ? and i.status = any(?) and i.date < ?", (ws, list(planner.MATCH_STATUSES), today)),
        'proofs': lambda: proofs_of(ws),
        'failed': lambda: rows("select l.ig_user_id, l.error_code, l.error_subcode, l.kind = 'public_reply' as public, count(*) as n from dm_log l where l.workspace_id = ? and l.status = 'failed' "
                               "and l.at > now() - interval '24 hours' group by 1, 2, 3, 4", (ws,)),
        'reports': lambda: rows('select a.ig_user_id, exists (select 1 from account_daily d where d.workspace_id = a.workspace_id and d.ig_user_id = a.ig_user_id and d.date >= ? and d.date < ? '
                                'and coalesce(d.views, d.reach, d.followers) is not null) as recorded, '
                                'exists (select 1 from client_reports r where r.workspace_id = a.workspace_id and r.ig_user_id = a.ig_user_id and r.month = ? and r.revoked_at is null) as sent, '
                                'exists (select 1 from client_reports r where r.workspace_id = a.workspace_id and r.ig_user_id = a.ig_user_id and r.month < ?) as before from ig_accounts a where a.workspace_id = ?',
                                (start, end, month, month, ws)),
        'alerts': lambda: rows("select x.id, x.kind, x.subject, x.title, x.body, x.data, c.ig_user_id from alerts x left join competitors c on c.workspace_id = x.workspace_id and c.username = x.subject "
                               "where x.workspace_id = ? and x.module = 'competitors' and x.seen_at is null order by x.id desc limit 200", (ws,)),
        'lookups': lambda: {'used': influencers.used(ws), 'limit': influencers.quota()},
    }
    for name, read in parts.items():
        try:
            d[name] = read()
        except Exception:
            d['missing'] = True
            print(f'attention, reading {name}:', traceback.format_exc()[-800:], flush=True)
    return d


@bp.get('/api/attention')
def get_attention():
    return build_attention(load(g.ws))


def _test():
    now = datetime(2026, 12, 24, 14, 5, tzinfo=timezone.utc)  # Thursday 24 December 2026, 7:35 pm in India
    ago = lambda h: now - timedelta(hours=h)
    acct = lambda ig, name, **x: {'ig_user_id': ig, 'username': name, 'name': name.title(), 'status': 'active', 'scopes': 'webhooks:on', 'token_expires_at': None, **x}
    A, B = acct('1', 'chai'), acct('2', 'mitti')
    post = lambda i, ig='1', **x: {'id': i, 'ig_user_id': ig, 'title': f'Post {i}', 'hook': '', 'format': 'reel', 'date': date(2026, 12, 30), 'status': 'in_review', 'updated_at': ago(1), 'since': ago(1),
                                   'author': 'a@b.in', 'author_name': 'Asha', 'body': 'draft -> in_review: sent for approval', 'created_at': ago(1), **x}
    kinds = lambda r: [i['kind'] for i in r['items']]
    go_ = lambda now=now, **d: build_attention({'accounts': [A, B], **d}, now)
    assert build_attention({'accounts': []}, now) == {'count': 0, 'waiting': {}, 'items': []}

    # Everything at once: the order, one account per item, a link to the exact thing, and the older fields.
    r = go_(accounts=[A, B, acct('3', 'looms', status='expired')], access={'1': {'state': 'blocked', 'refused': 2, 'since': ago(50)}, '2': {'state': 'ok', 'refused': 0, 'since': None}},
            paused=[{'ig_user_id': '2', 'paused_until': now + timedelta(hours=20)}],
            chats=[{'ig_user_id': '2', 'user_id': 'u9', 'username': 'neel.k', 'name': 'Neel K', 'last_inbound_at': ago(22), 'n': 7, 'text': 'Is the winter menu\n available in Pune?'},
                   {'ig_user_id': '1', 'user_id': 'u8', 'username': 'riya', 'name': None, 'last_inbound_at': ago(1), 'n': 1, 'text': 'x' * 300}],
            moves=[post(1, since=ago(50), updated_at=ago(50)), post(2, since=ago(60), updated_at=ago(49)), post(3), post(4, '2', status='changes', author='client:Priya', author_name='Priya', body='in_review -> changes: Add the price')],
            comments=[{**post(5), 'author_name': 'Client', 'body': 'Can we post it earlier?'}, {**post(4, '2'), 'author_name': 'Priya', 'body': 'shown once only'}],
            approved=[post(6, '2'), post(7, '2'), post(8, '2')], flagged=[{'ig_user_id': '1', 'n': 2, 'text': 'free followers'}],
            planned=[post(10, date=date(2026, 12, 22), title='Winter brew'), post(11, date=date(2026, 12, 21), title='', hook='Stop boiling'), post(12, date=date(2026, 12, 22), format='story')],
            proofs=[{'campaign_id': 7, 'brand': 'mitti', 'n': 1, 'people': 1, 'username': 'tara.eats', 'name': 'Tara Menon'}],
            failed=[{'ig_user_id': '1', 'error_code': 200, 'error_subcode': None, 'public': False, 'n': 2}, {'ig_user_id': '1', 'error_code': 100, 'error_subcode': 2534001, 'public': False, 'n': 9},
                    {'ig_user_id': '2', 'error_code': 10, 'error_subcode': 2534022, 'public': False, 'n': 3}, {'ig_user_id': '2', 'error_code': None, 'error_subcode': None, 'public': False, 'n': 1}],
            reports=[{'ig_user_id': i, 'recorded': i != '3', 'sent': i == '1', 'before': True} for i in '123'],
            alerts=[{'id': 5, 'kind': 'collab', 'subject': 'rival', 'title': '@rival: collab with @kadak', 'body': 'Posted', 'data': {}, 'ig_user_id': '1'},
                    {'id': 4, 'kind': 'post_spike', 'subject': 'rival', 'title': '@rival: a reel is taking off', 'body': 'Posted 2026-12-20: engagement 2.6x their usual, views 3.4x their usual (21,000). https://x', 'data': {}, 'ig_user_id': '1'}],
            lookups={'used': 262, 'limit': 300})
    assert list(dict.fromkeys(kinds(r))) == list(ORDER) and 'incomplete' not in r, kinds(r)
    by = {}
    for i in r['items']:
        by.setdefault(i['kind'], []).append(i)
        assert i['title'] and i['label'] == i['who'] and i['detail'] == i['text'] and i['action']['href'].startswith('/') and len(i['text']) <= 140 and (i['severity'] == 'bad') == (i['kind'] in STOPS), i
    line = lambda k, n=0: (by[k][n].get('account'), by[k][n]['who'], by[k][n]['text'], by[k][n]['action']['href'], by[k][n]['count'])
    assert line('dm_blocked') == ('chai', 'Instagram is blocking your replies', '2 replies did not go out since Tuesday', '/automations/?tab=rules&fix=access&ig=1', 1), line('dm_blocked')
    assert line('account_problem')[:2] == ('looms', '@looms needs connecting again') and line('account_problem')[3] == line('account_paused')[3] == '/settings/'
    assert line('account_paused')[:3] == ('mitti', 'Instagram has stopped your messages for now', 'Replies start again tomorrow at 3:35 pm'), line('account_paused')
    assert line('chat_waiting') == ('mitti', 'Neel K', 'Is the winter menu available in Pune?', '/automations/?tab=inbox&chat=u9&ig=2', 1) and by['chat_waiting'][0]['until'] == (now + timedelta(hours=2)).isoformat()
    assert line('chat_waiting', 1)[:2] == ('chai', 'riya') and r['waiting'] == {'1': 1, '2': 7, '3': 0}
    assert [line('client_answer', n) for n in range(3)] == [
        ('mitti', 'Post 4', 'Your client asked for a change: Add the price', '/planner/?open=4&ig=2', 1), ('chai', 'Post 5', 'Your client wrote: Can we post it earlier?', '/planner/?open=5&ig=1', 1),
        ('mitti', 'Your client approved 3 posts', 'Post 6, Post 7 and 1 more', '/planner/?open=6&ig=2', 3)] and len(by['client_answer']) == 3, by['client_answer']
    assert line('comments_flagged') == ('chai', '2 comments to check', 'free followers', '/automations/?tab=comments&ig=1', 2)
    assert line('plan_missed') == ('chai', '2 posts did not go out', 'Winter brew and Stop boiling', '/planner/?open=10&ig=1', 2), line('plan_missed')
    assert line('plan_stuck') == ('chai', '2 posts wait for an OK', 'With your client since Tuesday', '/planner/?send=1&ig=1', 2), line('plan_stuck')
    assert line('proofs_waiting') == ('mitti', 'Tara Menon sent a screenshot', 'Check the numbers before they count', '/campaigns/?id=7', 1)
    assert line('dm_failed') == ('mitti', '4 replies did not go out', 'Instagram only allows replies for 24 hours after someone writes, and other reasons', '/automations/?tab=rules&status=1&ig=2', 4) and len(by['dm_failed']) == 1, by['dm_failed']
    assert line('report_due') == ('mitti', 'November report for Mitti', 'Ready to send', '/reports/?ig=2&month=2026-11', 1) and len(by['report_due']) == 1
    assert line('alerts_unseen') == ('chai', 'rival has a reel that is taking off', '3.4 times their usual views', '/competitors/?ig=1', 2), line('alerts_unseen')
    assert line('lookups_high')[:3] == (None, 'Almost out of new creators this month', '262 of 300 used') and by['lookups_high'][0]['progress'] == 0.873 and 'ig' not in by['lookups_high'][0]
    assert r['count'] == sum(i['count'] for i in r['items'])

    # Six hours of grace after midnight in India; ideas are not in the rows, stories cannot be checked.
    late = lambda h, m: len(go_(datetime(2026, 12, 21, h, m, tzinfo=IST), planned=[post(1, date=date(2026, 12, 20))])['items'])
    assert late(5, 30) == 0 and late(6, 30) == 1
    # Reports: a brand with one account is left alone; without an earlier report only in the first ten days; a sent one never.
    rep = lambda day, accounts=(A, B), **x: kinds(build_attention({'accounts': list(accounts), 'reports': [{'ig_user_id': '1', 'recorded': True, 'sent': False, 'before': False, **x}], 'persona': x.pop('persona', None)},
                                                                  datetime(2026, 12, day, 12, tzinfo=IST)))
    assert rep(10) == ['report_due'] and rep(11) == [] and rep(24, before=True) == ['report_due'] and rep(5, sent=True) == [] and rep(5, recorded=False) == []
    assert rep(5, (A,)) == [] and rep(5, (A,), persona='agency') == ['report_due'] and rep(5, (A,), persona='brand') == []
    # Without a clear account an item says so instead of naming the wrong one; an account that was disconnected is not mentioned.
    x = go_(planned=[post(1, None, date=date(2026, 12, 1)), post(2, 'gone', date=date(2026, 12, 1))])['items']
    assert [(i['count'], 'ig' in i, i['action']['href']) for i in x] == [(1, False, '/planner/?open=1')]
    assert build_attention({'accounts': [A], 'planned': [post(1, None, date=date(2026, 12, 1))]}, now)['items'][0]['ig'] == '1'
    # A change asked for inside the team is not the client's.
    assert go_(moves=[post(1, status='changes', body='in_review -> changes: shorter')])['items'][0]['text'] == 'Asha asked for a change: shorter'
    assert go_(moves=[post(1, status='changes', body=None, author=None, author_name=None)])['items'][0]['text'] == 'A change was asked for'
    # One bad part costs only itself, and the answer says that something is missing.
    with contextlib.redirect_stdout(io.StringIO()) as said:
        x = go_(alerts='bad', moves=[{}], flagged=[{'ig_user_id': '1', 'n': 1, 'text': 't'}])
    assert kinds(x) == ['comments_flagged'] and x['incomplete'] is True and 'rivals' in said.getvalue(), x
    assert news({'kind': 'follower_spike', 'subject': 'r', 'title': '', 'body': '', 'data': {'gain': 1200, 'days': 1}}) == ('r gained 1,200 followers', 'In one day, much faster than usual')
    assert news({'kind': 'collab', 'subject': 'r', 'title': '@r: paid partnership with @k', 'body': '', 'data': None})[0] == 'r has a paid post with @k'
    assert news({'kind': 'weekly', 'subject': '', 'title': 'Last week: 5 posts', 'body': '@b.in posted most: 5 posts, against 3 the week before. Strongest post: x.', 'data': {}})[1] == '@b.in posted most: 5 posts, against 3 the week before'
    assert clock(datetime(2026, 1, 1, 12)) == '12 noon' and clock(datetime(2026, 1, 1, 0, 5)) == '12:05 am' and clock(datetime(2026, 1, 1, 19)) == '7 pm'
    print('attention self-check OK')


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else print('usage: python -m modules.attention test')
