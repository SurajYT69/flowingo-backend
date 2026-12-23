"""Phase 1 against a real, throwaway Postgres (never the live one): python tests/test_phase1_db.py postgresql://...@127.0.0.1:PORT/...
Runs every migration, then: DM sent with a tracked link -> click -> funnel; post history -> curve; splits; workspace isolation."""
import json, os, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')

import server
from modules import automation as A, metrics as M, tracking as T
from modules.common import row, rows, run

IST = M.IST
sent, following = [], {'u1'}
def fake_call(ws, ig, path, body=None, method=None, **q):
    if body is not None:
        sent.append(body['message'])
        return {'message_id': 'm'}, None
    return {'is_user_follow_business': path in following}, None
A.call = fake_call
A.uname_of = lambda ws, ig, uid: 'ana'
A.own_username = lambda ws, ig: 'shop'


def api(*a, **k):
    return local_db.api(server, *a, **k)


for ws, ig in ((1, 'ig1'), (2, 'ig2')):
    run("insert into ig_accounts (workspace_id, ig_user_id, username, status, token_enc) values (?, ?, ?, 'active', 'x') on conflict do nothing", (ws, ig, 'a' + ig))
rid = rows("insert into automations (workspace_id, ig_user_id, name, trigger, keywords, dm_text, buttons, follow_gate, opener, enabled) "
           "values (1, 'ig1', 'r', 'comment', '{link}', 'Here', ?, true, true, true) returning id as x",
           (json.dumps([{'title': 'Shop', 'url': 'https://shop.in/a?b=1'}, {'title': 'Pay', 'url': 'upi://pay?pa=x'}]),))[0]['x']

assert api('GET', f'/api/automation/rules/{rid}/funnel')[1]['since'] is None
# 3 people comment, 2 tap, 1 already follows and gets the link; the other follows later.
for i in (1, 2, 3):
    A.handle_comment(1, 'ig1', {'id': f'c{i}', 'text': 'link', 'from': {'id': f'p{i}', 'username': f'n{i}'}, 'media': {'id': 'm'}})
A.handle_comment(1, 'ig1', {'id': 'c1', 'text': 'link', 'from': {'id': 'p1', 'username': 'n1'}, 'media': {'id': 'm'}})  # duplicate webhook
tap = lambda uid, mid, p: A.handle_message(1, 'ig1', {'sender': {'id': uid}, 'postback': {'mid': mid, 'payload': f'{p}:{rid}', 'title': 'x'}})
tap('u1', 't1', 'open'); tap('u2', 't2', 'open'); tap('u2', 't3', 'follow')
assert not rows("select 1 as x from links where recipient_id = 'u2'"), 'no link before the follow is confirmed'
following.add('u2'); tap('u2', 't4', 'follow')
links = rows('select code, url, recipient_id from links order by id')
assert [(l['url'], l['recipient_id']) for l in links] == [('https://shop.in/a?b=1', 'u1'), ('https://shop.in/a?b=1', 'u2')], links
btns = sent[-1]['attachment']['payload']['buttons']
assert btns[0]['url'] == f"https://flow.test/l/{links[1]['code']}" and btns[1]['url'].startswith('upi://'), btns
assert links[1]['code'] in json.dumps(row('select body from dm_log order by id desc limit 1')['body'])

cl = server.app.test_client()
ua = {'User-Agent': 'Mozilla/5.0 (iPhone) Instagram 350.0'}
for h in (ua, ua, {'User-Agent': 'facebookexternalhit/1.1'}):
    r = cl.get('/l/' + links[0]['code'], headers=h)
    assert r.status_code == 302 and r.headers['Location'] == 'https://shop.in/a?b=1' and r.headers['Cache-Control'] == 'no-store'
assert cl.head('/l/' + links[1]['code'], headers=ua).status_code == 302 and cl.get('/l/nope', headers=ua).status_code == 404
assert row('select count(*) as n from link_clicks')['n'] == 2
for _ in range(60):
    cl.get('/l/' + links[0]['code'], headers=ua)
assert row('select count(*) as n from link_clicks')['n'] == T.MAX_CLICKS
_, f = api('GET', f'/api/automation/rules/{rid}/funnel?days=30')
assert [(s['key'], s['count']) for s in f['steps']] == [('sent', 3), ('tapped', 2), ('following', 2), ('clicked', 1)], f
assert api('GET', f'/api/automation/rules/{rid}/funnel', ws=2)[0] == 404 and api('GET', f'/api/automation/rules/{rid}/funnel?days=x')[0] == 400

# "delete" clears the person's clicks and steps; the sent link still opens but is no longer counted.
A.handle_message(1, 'ig1', {'sender': {'id': 'u1'}, 'message': {'mid': 'del1', 'text': 'delete'}})
assert row('select count(*) as n from link_clicks')['n'] == 0 and not rows("select 1 as x from rule_steps where user_id = 'u1'")
assert cl.get('/l/' + links[0]['code'], headers=ua).status_code == 302 and row('select count(*) as n from link_clicks')['n'] == 0
cl.get('/l/' + links[1]['code'], headers=ua)
assert row('select count(*) as n from link_clicks')['n'] == 1

# Broken tracking must still send the original link.
real, T.run = T.run, lambda *a: (_ for _ in ()).throw(RuntimeError('db'))
n = len(sent); A.send(1, 'ig1', {'id': rid}, 'dm', 'zz', 'u9', 'z', 'Hi', [{'title': 'Shop', 'url': 'https://shop.in/a'}])
T.run = real
assert len(sent) == n + 1 and sent[-1]['attachment']['payload']['buttons'][0]['url'] == 'https://shop.in/a'

# Post history: 9 reels, 3 days of readings.
now = datetime.now(IST).replace(hour=12, minute=0, second=0, microsecond=0)
post = lambda i, v, r: {'id': f'x{i}', 'timestamp': (now - timedelta(days=2)).isoformat(), 'kind': 'reel', 'caption': '', 'url': '', 'thumb': '', 'views': v, 'reach': r,
                        'likes': 1, 'comments': 0, 'shares': 0, 'saves': 0, 'interactions': 1, 'watch_s': None}
for d in range(3):
    M.save_daily(1, 'ig1', [post(i, 100 * (d + 1) * (3 if i == 0 else 1), 50) for i in range(9)], now=now - timedelta(days=2 - d))
M.save_posts(1, 'ig1', [post(i, 300 * (3 if i == 0 else 1), 50) for i in range(9)])
M.save_posts(1, 'ig1', [post(0, None, 50)])  # failed insights call
assert row("select views from media_insights where media_id = 'x0'")['views'] == 900 and row("select count(*) as n from media_daily")['n'] == 27
assert M.save_daily(1, 'ig1', [{**post(0, 5, 5), 'timestamp': (now - timedelta(days=31)).isoformat()}]) == 0
s, cv = api('GET', '/api/metrics/posts/x0/curve')
assert s == 200 and [(x['day'], x['value'], x['usual']) for x in cv['days']] == [(0, 300, 100), (1, 600, 200), (2, 900, 300)] and cv['latest']['times'] == 3.0, cv
assert api('GET', '/api/metrics/posts/x0/curve', ws=2)[0] == 404 and api('GET', '/api/metrics/posts/x0/curve?metric=bad')[0] == 400

# Splits
assert api('PUT', '/api/splits/Dg98SccznoM', body={'username': '@Shop', 'ig_views': 3406, 'fb_views': '53,675'})[0] == 200
assert api('PUT', '/api/splits/Dg98SccznoM', body={'username': 'shop', 'ig_views': -4})[0] == 400
assert api('PUT', '/api/splits/Dg98SccznoM', role='viewer', body={'username': 'shop', 'ig_views': 4})[0] == 403
assert api('GET', '/api/splits?username=shop')[1][0]['fb_views'] == 53675 and api('GET', '/api/splits', ws=2)[1] == []
import mcp_server
assert mcp_server.t_split_set('https://www.instagram.com/reel/Dg98SccznoM/', 'shop', ig_views=10)['ig_views'] == 10
assert api('DELETE', '/api/splits/Dg98SccznoM')[0] == 200 and api('GET', '/api/splits')[1] == []
print('phase 1 database test OK')
