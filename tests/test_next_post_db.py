"""Which post a comment rule answers on, against a throwaway Postgres: python tests/test_next_post_db.py postgresql://...@127.0.0.1:PORT/..."""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')
import server
from modules import automation as A, planner
from modules.common import row, run
api = lambda *a, **k: local_db.api(server, *a, **k)
for ws, ig in ((1, '100'), (2, '200')):
    run("insert into ig_accounts (workspace_id, ig_user_id, username, token_enc, status) values (?, ?, ?, 'x', 'active')", (ws, ig, f'acct{ig}'))
now = datetime.now(timezone.utc); stamp = lambda m: (now + timedelta(minutes=m)).strftime('%Y-%m-%dT%H:%M:%S+0000')
feed, sent, calls, down = [{'id': 'old', 'timestamp': stamp(-600), 'media_type': 'VIDEO', 'media_product_type': 'REELS', 'caption': 'Old', 'media_url': 'v.mp4'}], [], [], []
def fake(ws, ig, path, body=None, method=None, **q):
    if path == f'{ig}/media':
        calls.append(q)
        return ({}, {'message': 'x', 'code': 4}) if down else ({'data': feed[:q['limit']], 'paging': {'cursors': {'after': 'CUR'}, 'next': 'https://secret?access_token=T'}}, None)
    if path == f'{ig}/messages':
        sent.append(body); return {'message_id': f'm{len(sent)}', 'recipient_id': '9'}, None
    return {'data': []}, None
A.call = fake
R = '/api/automation/rules'
base = {'trigger': 'comment', 'dm_text': 'Hi', 'keywords': ['link'], 'opener': False, 'enabled': True}
n = [0]
def comment(media, text='link'):
    n[0] += 1
    return A.handle_comment(1, '100', {'id': f'c{n[0]}', 'text': text, 'from': {'id': f'u{n[0]}', 'username': f'u{n[0]}'}, 'media': {'id': media}})
state = lambda i: row('select media_ids, next_post_since from automations where id = ?', (i,))

anyr = api('POST', R, body={**base, 'name': 'Any'})[1]['id']
assert comment('old') == [f'rule {anyr}: sent']
s, r = api('POST', R, body={**base, 'name': 'Picked', 'media_ids': ['old']})
picked = r['id']; assert s == 201 and 'answers instead of Any' in r['warnings'][0], r
assert comment('old') == [f'rule {picked}: sent'] and comment('other') == [f'rule {anyr}: sent']           # the rule made for the post wins, order of creation does not matter
api('PUT', f'{R}/{anyr}', body={'enabled': False}); assert comment('other') == ['no rule matched']

s, r = api('POST', '/api/automation/templates/comment_link', body={'ig': '100', 'vars': {'link': 'https://a.in'}, 'next_post': True, 'follow_gate': False, 'opener': False, 'keywords': ['new']})
nxt = r['id']; since = state(nxt)['next_post_since']
assert s == 201 and since and not state(nxt)['media_ids']
assert comment('old', 'new') == ['no rule matched'] and state(nxt)['next_post_since']                          # waiting: silent on old posts
assert api('POST', f'{R}/{nxt}/rewind', body={})[0] == 409
api('PUT', f'{R}/{nxt}', body={'name': 'N2', 'next_post': True, 'media_ids': None}); assert state(nxt)['next_post_since'] == since   # saving again keeps the start time
feed[:0] = [{'id': 'second', 'timestamp': stamp(9), 'media_type': 'IMAGE'}, {'id': 'first', 'timestamp': stamp(5), 'media_type': 'IMAGE', 'media_url': 'p.jpg'}]
assert comment('first', 'new') == [f'rule {nxt}: sent'] and state(nxt) == {'media_ids': ['first'], 'next_post_since': None}
assert comment('second', 'new') == ['no rule matched']                                                         # only the first new post, never the ones after
api('PUT', f'{R}/{nxt}', body={'next_post': True}); assert state(nxt)['next_post_since'] and state(nxt)['media_ids'] is None
feed.insert(0, {'id': 'third', 'timestamp': stamp(30), 'media_type': 'IMAGE'}); run("update automations set next_post_since = ? where id = ?", (now + timedelta(minutes=20), nxt))
A.sweep(); assert state(nxt)['media_ids'] == ['third']                                                          # the 5-minute job attaches it without a comment
run("insert into media_insights (workspace_id, ig_user_id, media_id, posted_at, product_type, caption) values (1, '100', 'old', ?, 'reel', 'Old')", (now - timedelta(hours=10),))
api('PUT', f'{R}/{nxt}', body={'next_post': True}); k = len(calls); comment('old', 'new'); assert len(calls) == k  # a known old post costs no call
planner.arm_dm_rule(1, '100', nxt, 'planned'); assert state(nxt) == {'media_ids': ['planned'], 'next_post_since': None}
api('PUT', f'{R}/{nxt}', body={'media_ids': None}); assert state(nxt) == {'media_ids': None, 'next_post_since': None}
api('PUT', f'{R}/{nxt}', body={'trigger': 'dm', 'media_ids': ['x'], 'next_post': True}); assert state(nxt) == {'media_ids': None, 'next_post_since': None}

s, r = api('POST', '/api/automation/templates/discount_code', body={'ig': '100', 'vars': {'code': 'S10', 'link': 'https://a.in'}, 'media_ids': ['old'], 'keywords': ['link'], 'dm_text': 'Take S10', 'follow_gate': False, 'public_replies': [], 'enabled': False})
assert s == 201 and r['enabled'] is False and r['dm_text'] == 'Take S10' and not r['public_replies'] and not r['follow_gate'] and r['warnings'] == [], r   # what the step-by-step guide sends
r = api('POST', '/api/automation/templates/comment_link', body={'ig': '100', 'vars': {'link': 'https://a.in'}, 'media_ids': ['old']})[1]
assert r['warnings'] and 'Picked' in r['warnings'][0], r

P = '/api/automation/posts'
s, r = api('GET', P + '?ig=100')
assert s == 200 and r['after'] == 'CUR' and 'secret' not in str(r) and next(p for p in r['posts'] if p['id'] == 'old') == {'id': 'old', 'date': stamp(-600), 'kind': 'reel', 'caption': 'Old', 'thumb': None}
api('GET', P + '?ig=100&after=CUR'); assert calls[-1]['after'] == 'CUR' and api('GET', P + '?ig=100&after=a%20b')[0] == 400
assert api('GET', P + '?ig=100', ws=2)[0] == 400
down.append(1); r = api('GET', P + '?ig=100')[1]; assert r['saved'] and [p['id'] for p in r['posts']] == ['old'] and api('GET', P + '?ig=100&after=CUR')[0] == 502
print('next post database test OK')
