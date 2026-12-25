"""Replies must not get lost. DB test: python tests/test_delivery_db.py postgresql://...@127.0.0.1:PORT/...
Interrupted runs, pauses, blocks, boosted posts, new follows, stop, older comments, reconnecting, one message per person. Instagram is faked."""
import json, os, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')
import server
from modules import automation as A, jobs, webhooks
from modules.common import row, rows, run
api = lambda *a, **k: local_db.api(server, *a, **k)
for ws, ig in ((1, '100'), (1, '101'), (2, '200')):
    run("insert into ig_accounts (workspace_id, ig_user_id, username, token_enc, status) values (?, ?, ?, 'x', 'active')", (ws, ig, f'acct{ig}'))
A.token_for = lambda ws, ig: 'tok'
sent, fail, fans, posts, under = [], {}, set(), [], {}


def fake(ws, ig, path, body=None, method=None, **q):
    if body is not None:
        if fail.get('crash'):
            raise SystemExit('Vercel stopped us')
        if fail.get(ig) or fail.get('all'):
            return {}, fail.get(ig) or fail['all']
        sent.append((path, body))
        to = (body.get('recipient') or {})
        return {'message_id': f'out{len(sent)}', 'recipient_id': to.get('id') or 'chat-' + str(to.get('comment_id'))}, None
    if q.get('fields') == 'is_user_follow_business':
        return {'is_user_follow_business': path in fans}, None
    if q.get('fields') == 'id':
        return ({}, fail['account']) if fail.get('account') else ({'id': path}, None)
    if path.endswith('/media'):
        return ({}, fail['media']) if fail.get('media') else ({'data': posts}, None)
    if path.endswith('/comments'):
        return {'data': under.get(path.split('/')[0], [])}, None
    if str(q.get('fields', '')).startswith('name,username'):
        return {'name': 'Riya S', 'username': 'riya'}, None
    return {}, None


A.call = fake
k = [0]
def rule(**x):
    d = {'workspace_id': 1, 'ig_user_id': '100', 'name': 'R', 'trigger': 'comment', 'keywords': ['link'], 'dm_text': 'Here you go', 'buttons': '[]', 'opener': False, **x}
    return row(f"insert into automations ({', '.join(d)}) values ({', '.join('?' * len(d))}) returning id as x", tuple(d.values()))['x']
def store(ig, item, field='comments'):
    p = {'entry': [{'id': ig, 'changes': [{'field': 'comments', 'value': item}]}]} if field == 'comments' else {'entry': [{'id': ig, 'messaging': [item]}]}
    out = []
    for f, acct, key, it in webhooks.events(p):
        run('insert into webhook_events (object, field, ig_user_id, event_key, payload) values (?, ?, ?, ?, ?) on conflict (event_key) do nothing', ('instagram', f, acct, key, json.dumps(it)))
        out.append(key)
    return out
def comment(text='link', uid=None, ig='100', media='p1', go=True, **x):
    k[0] += 1
    keys = store(ig, {'id': f'9{k[0]:04}', 'text': text, 'from': {'id': uid or f'u{k[0]}', 'username': uid or f'user{k[0]}'}, 'media': {'id': media}, **x})
    return A.process_pending(keys) if go else keys
def dm(text, uid, ig='100', **x):
    k[0] += 1
    return A.process_pending(store(ig, {'sender': {'id': uid}, 'recipient': {'id': ig}, 'timestamp': int(time.time() * 1000), 'message': {'mid': f'm{k[0]}', 'text': text}, **x}, 'messages'))
def tap(payload, uid):
    k[0] += 1
    return A.process_pending(store('100', {'sender': {'id': uid}, 'recipient': {'id': '100'}, 'timestamp': int(time.time() * 1000), 'postback': {'mid': f'm{k[0]}', 'title': 'Tap', 'payload': payload}}, 'messages'))
texts = lambda: [b['message'].get('text') or b['message']['attachment']['payload']['text'] for p, b in sent if 'message' in b and isinstance(b['message'], dict)]
due = lambda: run("update jobs set run_at = now() - interval '1 second' where status = 'queued'")
status = lambda target, kind='private_reply': [r['status'] for r in rows('select status from dm_log where target = ? and kind = ? order by id', (target, kind))]
last = lambda: f'9{k[0]:04}'
def fresh():
    for t in ('dm_log', 'jobs', 'account_guard', 'webhook_events', 'lead_state', 'leads', 'contacts', 'chat_messages', 'automations'):
        run(f'delete from {t}')
    sent.clear(); fail.clear(); fans.clear(); under.clear(); posts.clear()

# 1. Stopped in the middle: the comments we had not reached, and the one we were at, are answered on the next run.
rid = rule(); keys = comment(go=False) + comment(go=False) + comment(go=False)
fail['crash'] = True
try:
    A.process_pending(keys); assert False
except SystemExit:
    pass
fail.clear(); assert row('select count(*) as n from webhook_events where processed_at is null')['n'] == 2 and not sent
run("update webhook_events set processed_at = now() - interval '4 minutes' where processed_at is not null"); run("update dm_log set at = now() - interval '4 minutes'")
jobs.t_auto_events(); assert len(sent) == 3 and row('select count(*) as n from webhook_events where processed_at is null')['n'] == 0, sent
n = len(sent); jobs.t_auto_events(); A.process_pending(keys); assert len(sent) == n                                      # and nobody gets it twice
# An error is tried three times, then it stays for good. No time left: nothing is taken.
real, A.process_event = A.process_event, lambda ev: 1 / 0
key = comment(go=False); [A.process_pending() for _ in range(5)]; A.process_event = real
e = row('select processed_at, error from webhook_events where event_key = ?', key); assert e['processed_at'] and e['error'].startswith('ZeroDivision'), e
comment(go=False); assert A.process_pending(seconds=0) == [] and len(A.process_pending()) == 1

# 2. A 24-hour block: waiting replies are still there when it ends, other accounts go on, and a shorter pause never cuts it short.
fresh(); rid = rule(); rule(ig_user_id='101'); fail['100'] = {'code': 368, 'message': 'blocked'}
comment(); c = last(); assert status(c) == ['queued'] and not sent
until = row("select paused_until as t from account_guard where ig_user_id = '100'")['t']; A.pause_account(1, '100', 0.25, 'short'); g = row("select paused_until as t, pause_reason as r from account_guard where ig_user_id = '100'"); assert g['t'] == until and g['r'] != 'short'
for _ in range(60): due(); A.send_queued()
comment(ig='101'); assert status(c) == ['queued'] and len(sent) == 1
fail.clear(); run('delete from account_guard'); run("update jobs set created_at = now() - interval '26 hours'"); due(); A.send_queued(); assert status(c) == ['sent'] and len(sent) == 2
# Too old for Instagram: said so, not tried.
fail['100'] = {'code': 80002, 'message': 'limit'}; comment(); c = last(); assert A.paused(1, '100'); run('delete from account_guard'); fail.clear(); n = len(sent)
run("update jobs set created_at = now() - interval '8 days'"); due(); A.send_queued(); assert status(c) == ['skipped'] and len(sent) == n

# 3. A job that was running when we were stopped comes back; one that had already sent does not send again.
fresh(); rid = rule(); fail['100'] = {'code': 613, 'message': 'limit'}; comment(); a = last(); run('delete from account_guard'); comment(uid='zz'); b = last(); fail.clear(); run('delete from account_guard')
run("update jobs set status = 'running', run_at = now() - interval '4 minutes'"); run("update dm_log set status = 'sent' where target = ?", (b,)); A.send_queued(); assert status(a) == ['sent'] and len(sent) == 1

# 4. Three commenters refused with nobody reached in between: a break of 30 minutes, and all three get their message later. One refusal is only one person.
fresh(); rid = rule(); fail['100'] = {'code': 100, 'error_subcode': 2534001, 'message': 'archived'}
comment(); comment(); assert not A.paused(1, '100'); comment(); assert A.paused(1, '100') and [r['status'] for r in rows('select status from dm_log')] == ['queued'] * 3
assert row("select count(*) as n from jobs where status = 'queued'")['n'] == 3
fail.clear(); run('delete from account_guard'); due(); A.send_queued(); assert len(sent) == 3
fail['100'] = {'code': 100, 'error_subcode': 2534001}; comment(); fail.clear(); comment(); fail['100'] = {'code': 100, 'error_subcode': 2534001}; comment(); comment(); assert not A.paused(1, '100')
# "Maybe delivered" is never sent again.
fresh(); rid = rule(); fail['100'] = {'code': None, 'message': 'timed out'}; comment(); fail.clear(); due(); A.send_queued(); A.sweep(); assert not sent and status(last()) == ['failed']

# 5. Boosted post, both names of the comment id, the rule made for the post wins.
fresh(); rule(dm_text='any'); rule(media_ids=['p7'], dm_text='mine')
comment(media={'id': 'ad1', 'original_media_id': 'p7'}['id'], go=False); run('delete from webhook_events')
store('100', {'id': '555', 'text': 'link', 'from': {'id': 'x1', 'username': 'x1'}, 'media': {'id': 'ad1', 'ad_id': '1', 'original_media_id': 'p7'}}); A.process_pending(); assert texts() == ['mine']
store('100', {'comment_id': '556', 'text': 'link', 'from': {'id': 'x2', 'username': 'x2'}, 'media': {'id': 'p1'}}); A.process_pending(); assert texts() == ['mine', 'any'] and status('556') == ['sent']

# 6. A new follow: first "checking", a second look a minute later, then the message or the reminder. Stop ends it.
fresh(); rid = rule(opener=True, follow_gate=True, dm_text='Link for {username}'); comment(uid='riya'); chat = f'chat-{last()}'
assert row('select step from lead_state where user_id = ?', (chat,))['step'] == 'open'                                    # known under the id of the chat, so a typed "yes" works too
dm('yes please', chat); assert '@riya' in texts()[-1] and row('select step from lead_state where user_id = ?', (chat,))['step'] == 'follow'
tap(f'follow:{rid}', chat); assert texts()[-1] == A.CHECKING_TEXT; n = len(sent); tap(f'follow:{rid}', chat); assert len(sent) == n
A.follow_looks(); assert len(sent) == n                                                                                    # not before the minute is over
fans.add(chat); due(); A.follow_looks(); assert texts()[-1] == 'Link for @riya' and not row('select 1 as x from lead_state where user_id = ?', (chat,))
comment(uid='neel'); chat = f'chat-{last()}'; tap(f'open:{rid}', chat); tap(f'follow:{rid}', chat); due(); A.follow_looks(); assert texts()[-1] == A.NOT_FOLLOWING_TEXT
tap(f'follow:{rid}', chat); n = len(sent); assert dm('Stop', chat)[0][1] == ['stopped on request']; due(); A.follow_looks(); dm('hello', chat); assert len(sent) == n and not row('select 1 as x from lead_state where user_id = ?', (chat,))

# 7. Without a first message the typed contact is saved, with the name; phone numbers in every usual form.
fresh(); rid = rule(ask_contact=True, opener=False, dm_text='Here'); comment(uid='tara'); chat = f'chat-{last()}'; dm('+91 987 654 3210', chat)
l = row('select phone, username, user_id from leads'); assert l == {'phone': '9876543210', 'username': 'tara', 'user_id': chat} and texts()[-1].endswith('Here'), l

# 8. The public reply waits for the message it talks about, and is dropped when that never went out.
fresh(); rid = rule(public_replies=['Check your DMs']); fail['100'] = {'code': 613}; comment(); c = last(); fail.clear(); run("update jobs set run_at = now() - interval '1 second' where payload->>'kind' = 'public_reply'"); run('delete from account_guard')
A.send_queued(); assert not sent and status(c, 'public_reply') == ['queued']; due(); A.send_queued(); due(); A.send_queued(); assert [p for p, _ in sent] == ['100/messages', f'{c}/replies']
fail['100'] = {'code': 551}; comment(); fail.clear(); due(); A.send_queued(); assert not status(last(), 'public_reply') and len(sent) == 2
# Switched off: what waits is called off, not failed.
fail['100'] = {'code': 613}; comment(); c = last(); fail.clear(); run('delete from account_guard'); run('update automations set enabled = false'); due(); A.send_queued(); assert status(c) == ['skipped'] and len(sent) == 2

# 9. "Reply to older comments" keeps its word: comments seen before the rule existed, one message per person, nobody the owner answered. The count is what is sent.
fresh(); now_ = time.strftime('%Y-%m-%dT%H:%M:%S+0000', time.gmtime(time.time() - 3600)); posts.append({'id': '77', 'timestamp': now_})
comment('link', uid='a', media='77'); assert not sent
c = lambda i, u, t='link', **x: {'id': i, 'text': t, 'timestamp': now_, 'from': {'id': u, 'username': u}, **x}
under['77'] = [c(last(), 'a'), c('801', 'b'), c('802', 'b'), c('803', 'c', replies={'data': [{'from': {'id': '100'}}]}), c('804', 'd', 'nice'), c('805', '100')]
rid = rule(); rule(dm_text='other', media_ids=['77']); W = f'/api/automation/rules/{rid}/rewind'
s, p = api('POST', W, body={}); assert (p['matched'], p['runnable'], p['already_sent']) == (4, 2, 2) and not sent, p
s, p = api('POST', W, body={'dry_run': False}); assert p['queued_now'] == 2 and texts() == ['Here you go'] * 2, (p, sent)
assert api('POST', W, body={})[1]['runnable'] == 0 and api('POST', W, body={'dry_run': False})[1]['queued_now'] == 0 and len(sent) == 2
run('update automations set enabled = false where id = ?', (rid,)); assert api('POST', W, body={'dry_run': False})[0] == 409
# The sweep does the same: not where the owner has answered, not twice.
fresh(); posts.append({'id': '77', 'timestamp': now_}); rule(); under['77'] = [c('901', 'a'), c('902', 'b', replies={'data': [{'username': 'acct100'}]})]
A.sweep(); A.sweep(); assert len(sent) == 1 and status('901') == ['sent']
fail['media'] = {'code': 2, 'message': 'down'}; assert ('sweep', ['100: down']) in A.sweep(); fail.clear()

# 10. The connection ended: one refusal is checked, the account is marked, and after connecting again the comments are answered. A deleted comment does not end anything.
fail['100'] = {'code': 190, 'message': 'x'}; comment(); assert row("select status from ig_accounts where ig_user_id = '100'")['status'] == 'active'
fail['account'] = {'code': 190}; comment(); a = last(); assert row("select status from ig_accounts where ig_user_id = '100'")['status'] == 'expired'
comment(); b = last(); fail.clear(); run("update ig_accounts set status = 'active' where ig_user_id = '100'"); n = len(sent); A.after_reconnect('100'); A.process_pending(); assert status(b) == ['sent'] and status(a) == ['failed', 'sent'], (status(a), status(b))

# 11. One message per commenter in 24 hours; somebody who writes the word in a chat still gets an answer each time. Only first messages use the 500 an hour.
fresh(); os.environ['DM_DEDUPE_HOURS'] = ''; rid = rule(); rule(trigger='dm', keywords=['price'], dm_text='Prices')
comment(uid='same'); comment(uid='same'); comment(uid='new'); assert len(sent) == 2
dm('price', 'q'); dm('price', 'q'); assert len(sent) == 4 and A.sent_last_hour(1, '100') == 2
os.environ['DM_MAX_PER_HOUR'] = '2'; comment(uid='late'); assert status(last()) == ['queued']; dm('price', 'q'); assert len(sent) == 5; del os.environ['DM_MAX_PER_HOUR']

# 12. A rule waiting for the next post does not lose the comment when Instagram does not answer.
fresh(); rid = rule(); run("update automations set next_post_since = now() - interval '1 hour'"); fail['media'] = {'code': 2}; comment(media='88'); assert not sent and row('select processed_at from webhook_events')['processed_at'] is None
fail.clear(); posts.append({'id': '88', 'timestamp': now_}); run("update automations set next_post_since = now() - interval '3 hours'"); A.process_pending(); assert len(sent) == 1
assert list(jobs.TASKS)[:2] == ['automation.events', 'automation.sweep']
print('delivery database test OK')
