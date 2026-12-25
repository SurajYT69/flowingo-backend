"""Phase 3 against a throwaway Postgres: python tests/test_phase3_db.py postgresql://...@127.0.0.1:PORT/...
Inbox, manual replies, 24-hour window, unsend, "delete", Comment Shield, menus, retention, two workspaces. Instagram is faked."""
import json, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')
import mcp_server, server
from modules import automation as A, inbox, moderation, webhooks
from modules.common import row, rows, run
api = lambda *a, **k: local_db.api(server, *a, **k)

for ws, ig in ((1, '100'), (2, '200')):
    run("insert into ig_accounts (workspace_id, ig_user_id, username, token_enc, status) values (?, ?, ?, 'x', 'active')", (ws, ig, f'acct{ig}'))
sent, fail = [], {}
def fake(ws, ig, path, body=None, method=None, **q):
    if fail.get('err') and body is not None:
        return {}, fail['err']
    if path == f'{ig}/messages':
        sent.append((ig, body))
        to = body['recipient'].get('id') or '555'          # a comment id comes back as the person's messaging id
        return {'message_id': f'out{len(sent)}', 'recipient_id': to}, None
    if path == f'{ig}/messenger_profile':
        sent.append((ig, method, body, q))
        return {'data': [{'call_to_actions': [{'question': 'Price?', 'payload': 'menu:1'}], 'locale': 'default'}]}, None
    if q.get('fields', '').startswith('name,username'):
        return {'name': 'Riya S', 'username': 'riya', 'profile_pic': 'https://x.cdninstagram.com/a.jpg', 'follower_count': 1200, 'is_user_follow_business': True}, None
    if method == 'POST':
        sent.append((ig, path, q))
    return {}, None
A.call = fake

n = [0]
def hook(ig, field='messages', **m):
    """Through the real webhook parser, dedupe and processor."""
    n[0] += 1
    if field == 'messages':
        p = {'entry': [{'id': ig, 'messaging': [m]}]}
    else:
        p = {'entry': [{'id': ig, 'changes': [{'field': field, 'value': m}]}]}
    keys = []
    for f, acct, key, item in webhooks.events(p):
        run('insert into webhook_events (object, field, ig_user_id, event_key, payload) values (?, ?, ?, ?, ?) on conflict (event_key) do nothing', ('instagram', f, acct, key, json.dumps(item)))
        keys.append(key)
    return A.process_pending(keys)
ms = lambda ago_h=0: int((time.time() - ago_h * 3600) * 1000)
def dm(text, uid='555', ig='100', ago=0, mid=None, **x):
    return hook(ig, sender={'id': uid}, recipient={'id': ig}, timestamp=ms(ago), message={'mid': mid or f'm{n[0]}', 'text': text, **x})
C = '/api/inbox/chats'
chats = lambda f='all', ws=1, x='': [c['user_id'] for c in api('GET', f'{C}?filter={f}{x}', ws=ws)[1]['chats']]
thread = lambda uid='555', **k: api('GET', f'{C}/100/{uid}?peek=1', **k)[1]
errs = lambda: [r['error'] for r in rows("select error from webhook_events where error like '%%Error%%' or error like 'error%%'")]

# A rule answers; both sides land in the thread in order, once.
rid = A.rows("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons) values (1, '100', 'Price', 'dm', '{price}', 'Here you go', '[]') returning id as rid")[0]['rid']
dm('price please', ago=0.1)
hook('100', sender={'id': '100'}, recipient={'id': '555'}, timestamp=ms(), message={'mid': 'out1', 'is_echo': True, 'text': 'Here you go'})
t = thread()
assert [(m['direction'], m['source'], m['text']) for m in t['messages']] == [('in', 'person', 'price please'), ('out', 'rule', 'Here you go')], t['messages']
assert (t['person']['username'], t['person']['followers'], t['messages'][1]['rule']) == ('riya', 1200, 'Price') and chats('unanswered') == [] and chats() == ['555']
dm('and delivery?'); assert chats('unanswered') == ['555'] and thread()['person']['unread']
api('GET', f'{C}/100/555'); assert not thread()['person']['unread']
# The echo of our own send arriving first must not leave a copy or the wrong sender.
hook('100', sender={'id': '100'}, recipient={'id': '777'}, timestamp=ms(), message={'mid': 'out2', 'is_echo': True, 'text': 'typed in the app'})
assert chats() == ['555'] and row("select source from chat_messages where mid = 'out2'")['source'] == 'app'  # they never wrote: not a chat

# Manual reply: sends once per key, viewers cannot, other workspaces cannot see it at all.
R = f'{C}/100/555/reply'
run("delete from chat_messages where mid = 'out2'")
s, r = api('POST', R, body={'text': 'Two days', 'key': 'k1'})
assert (s, r['status']) == (200, 'sent') and sent[-1] == ('100', {'recipient': {'id': '555'}, 'message': {'text': 'Two days'}})
k = len(sent); assert api('POST', R, body={'text': 'Two days', 'key': 'k1'})[1]['status'] == 'already sent' and len(sent) == k
assert api('POST', R, role='viewer', body={'text': 'x', 'key': 'k2'})[0] == 403 and api('POST', R, body={'text': '', 'key': 'k'})[0] == 400
assert api('POST', R, body={'text': 'न' * 400, 'key': 'k3'})[0] == 400 and api('GET', f'{C}/100/555', ws=2)[0] == 404 and api('POST', R, ws=2, body={'text': 'x', 'key': 'k'})[0] == 404 and chats(ws=2) == []
assert thread()['messages'][-1]['source'] == 'manual' and chats('unanswered') == [] and len(sent) == k
stats = api('GET', '/api/automation/rules/stats/summary')[1]
assert stats['total_messages'] == 1 and A.sent_last_hour(1, '100', ('dm', 'manual')) == 2 and A.sent_last_hour(1, '100') == 0, stats   # typed replies are not rule results; only first messages to commenters use the 500 an hour
# Refused by Instagram: the person is told, and it never goes out later by itself.
fail['err'] = {'code': 613, 'message': 'limit'}
assert api('POST', R, body={'text': 'late', 'key': 'k4'})[0] == 502 and row("select status from dm_log where text = 'late'")['status'] == 'failed'
assert A.paused(1, '100') and api('POST', R, body={'text': 'late', 'key': 'k4b'})[0] == 409; run('delete from account_guard')      # asked to slow down: a short break
fail['err'] = {'message': 'timed out', 'code': None}; s, r = api('POST', R, body={'text': 'maybe', 'key': 'k4c'}); assert s == 502 and 'did not confirm' in r['error'] and 'not sent' not in r['error']
fail['err'] = {'code': 368, 'message': 'blocked'}
assert api('POST', R, body={'text': 'late2', 'key': 'k5'})[0] == 502
fail.clear(); s, r = api('POST', R, body={'text': 'x', 'key': 'k6'}); assert s == 409 and A.paused(1, '100'); run('delete from account_guard')
run("update dm_log set at = now() - interval '5 minutes'"); A.send_queued(); assert len(sent) == k
run("insert into dm_log (workspace_id, ig_user_id, kind, target, recipient_id, text, status, at) values (1, '100', 'manual', 'manual:555:cut', '555', 'cut off', 'queued', now() - interval '5 minutes')")
A.send_queued(); assert len(sent) == k and row("select status from dm_log where text = 'cut off'")['status'] == 'failed'
# Window
dm('old one', uid='556', ago=30, mid='old1'); t = thread('556')
assert not t['person']['window_open'] and '556' in chats() and '556' not in chats('unanswered') and '24 hours' in t['cannot_reply'] and api('POST', f'{C}/100/556/reply', body={'text': 'x', 'key': 'w'})[0] == 409

# Tags, notes, done, search, collab, follow-up
assert api('PUT', f'{C}/100/555', body={'tags': ['VIP ', 'vip', ''], 'notes': 'likes chai', 'done': True})[1]['person']['tags'] == ['vip']
assert '555' not in chats() and chats('done') == ['555'] and chats('done', x='&q=vip') == ['555'] and chats('done', x='&q=%25') == [] and api('PUT', f'{C}/100/555', ws=2, body={'done': False})[0] == 404
dm('Hi, paid reel collab for our brand?'); assert '555' in chats() and chats('collabs') == ['555'] and len(thread()['collab_missing']) >= 1
api('PUT', f'{C}/100/555', body={'collab': False}); dm('about that collab'); assert chats('collabs') == []
api('POST', R, body={'text': 'ok', 'key': 'k7'}); run("update contacts set last_at = now() - interval '3 hours' where user_id = '555'"); assert chats('followup') == ['555']
a = api('GET', '/api/attention')[1]; assert not [i for i in a['items'] if i['kind'] == 'chat_waiting'] and a['waiting'] == {'100': 0}
dm('hello?', uid='558'); assert [(i['who'], i['text']) for i in api('GET', '/api/attention')[1]['items'] if i['kind'] == 'chat_waiting'] == [('Riya S', 'hello?')]

# Unsent message: our copy and the raw event go. Then "delete" wipes the chat but still confirms.
dm('my secret', uid='558', mid='sec'); hook('100', sender={'id': '558'}, recipient={'id': '100'}, timestamp=ms(), message={'mid': 'sec', 'is_deleted': True})
assert not row("select 1 as x from chat_messages where text = 'my secret'") and not row("select 1 as x from webhook_events where payload::text like '%%my secret%%'") and thread('558')['person']['last_text'] == 'hello?'
run("insert into leads (workspace_id, ig_user_id, user_id, phone, automation_id) values (1, '100', '555', '9876543210', ?)", (rid,)); assert chats('leads') == ['555']
dm('Delete'); assert not row("select 1 as x from leads") and [m['text'] for m in thread()['messages']] == ['Done. Your details have been deleted.']
assert thread()['person']['notes'] == '' and not row("select 1 as x from webhook_events where payload::text like '%%about that collab%%'") and not row("select 1 as x from dm_log where text = 'Two days'")

# Menu: right format, linked rule runs, foreign rule refused.
M = '/api/automation/profile-menu'
assert api('POST', M, body={'ice_breakers': [{'question': 'Price?', 'rule_id': rid}], 'menu': []})[0] == 200
assert sent[-2] == ('100', 'POST', {'platform': 'instagram', 'ice_breakers': [{'locale': 'default', 'call_to_actions': [{'question': 'Price?', 'payload': f'menu:{rid}'}]}]}, {'platform': 'instagram'})
assert sent[-1] == ('100', 'DELETE', {'fields': ['persistent_menu']}, {'platform': 'instagram'}) and api('POST', M, ws=2, body={'menu': [{'title': 'x', 'rule_id': rid}]})[0] == 400
assert api('POST', M, role='viewer', body={'menu': []})[0] == 403 and api('GET', M)[1]['ice_breakers'][0]['rule_id'] == 1
hook('100', sender={'id': '559'}, recipient={'id': '100'}, timestamp=ms(), postback={'mid': 'pb1', 'title': 'Price?', 'payload': f'menu:{rid}'})
assert [m['text'] for m in thread('559')['messages']] == ['Price?', 'Here you go']

# Shield: suggests, never hides on its own; complaints and own comments are left alone.
F = '/api/moderation/flags'
def comment(i, text, uid='900', ig='100'): return hook(ig, 'comments', id=str(i), text=text, **{'from': {'id': uid, 'username': 'troll'}}, media={'id': 'p1'})
k = len(sent)
for i, x in enumerate(('free followers here', 'you idiot', 'this brand is a fraud', 'lovely reel')): comment(1000 + i, x)
comment(1010, 'free followers', uid='100'); comment(1000, 'free followers here')
fs = api('GET', F)[1]; assert [f['text'] for f in fs['flags']] == ['you idiot', 'free followers here'] and len(sent) == k and api('GET', F, ws=2)[1]['flags'] == []
i = fs['flags'][0]['id']; D = f'{F}/{i}'
assert api('POST', D, ws=2, body={'action': 'hide'})[0] == 404 and api('POST', D, role='viewer', body={'action': 'hide'})[0] == 403
assert api('POST', D, body={'action': 'hide'})[1]['status'] == 'hidden' and sent[-1] == ('100', '1001', {'hide': 'true'})
assert api('POST', D, body={'action': 'undo'})[1]['status'] == 'suggested' and sent[-1][2] == {'hide': 'false'}
k = len(sent); assert api('POST', D, body={'action': 'keep'})[1]['status'] == 'kept' and len(sent) == k
fail['err'] = {'code': 100, 'error_subcode': 33, 'message': 'gone'}; assert api('POST', D, body={'action': 'hide'})[1]['status'] == 'gone'; fail.clear()
S = '/api/moderation/settings'
assert api('GET', S)[1]['auto_hide'] is False and api('PUT', S, role='member', body={'auto_hide': True})[0] == 403 and api('PUT', S, body={'auto_hide': 'yes'})[0] == 400
api('PUT', S, body={'auto_hide': True}); comment(1020, 'chutiya'); comment(1021, 'what an idiot')
assert {f['text']: (f['status'], f['auto']) for f in api('GET', F + '?status=all')[1]['flags']}.items() >= {'chutiya': ('hidden', True), 'what an idiot': ('suggested', False)}.items()
api('PUT', S, body={'enabled': False}); comment(1030, 'chutiya'); assert not row("select 1 as x from comment_flags where comment_id = '1030'")

# Claude tools: read-only connections cannot send; a repeated call sends once.
X = mcp_server; k = len(sent)
assert X.t_inbox_chats()['counts']['all'] >= 1 and X.t_inbox_reply('100', '559', 'Hi')['ok'] and X.t_inbox_reply('100', '559', 'Hi')['ok'] and len(sent) == k + 1
assert not X.can_call('inbox_reply', 'owner', 'read')[0] and not X.can_call('comment_flag_decide', 'viewer', 'read write')[0] and X.can_call('inbox_chats', 'viewer', 'read')[0]

# Retention
run("update chat_messages set at = now() - interval '91 days' where user_id = '558'"); run("update contacts set last_at = now() - interval '91 days', last_inbound_at = now() - interval '91 days', last_outbound_at = null where user_id = '558'")
run("update webhook_events set received_at = now() - interval '31 days' where event_key = 'comments:1000'")
inbox.retention(); assert '558' not in chats() and '559' in chats() and not row("select 1 as x from webhook_events where event_key = 'comments:1000'")
assert not errs(), errs()

# Meta's data-deletion request clears every table for that account and leaves the other one alone.
dm('hi', uid='600', ig='200'); webhooks._signed = lambda: {'user_id': '100'}; webhooks.base_url = lambda: ''
with server.app.test_request_context('/api/meta/data-deletion', method='POST'):
    assert webhooks.data_deletion()['confirmation_code']
for t in ('chat_messages', 'contacts', 'comment_flags', 'shield_settings', 'dm_log', 'leads', 'lead_state', 'webhook_events'):
    assert not rows(f"select 1 as x from {t} where ig_user_id = '100'"), t
assert rows("select 1 as x from chat_messages where ig_user_id = '200'")
print('phase 3 database test OK')
