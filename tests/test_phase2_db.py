"""Phase 2 against a throwaway Postgres: python tests/test_phase2_db.py postgresql://...@127.0.0.1:PORT/...
Old data sync, two workspaces that must not see each other, search, CSV, quota, quotes, campaign money, MCP tools."""
import json, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
sync = local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '', """
insert into creators values ('early', '{"username":"early","name":"Early"}', '{"followers":1,"posts":[]}', '2026-12-01T00:00:00+00:00');
insert into lists (name, client, created) values ('Diwali', 'C', '2026-12-10T10:00:00+00:00');
insert into list_items values (1, 'early', 'keep me', '2026-12-10T10:00:00+00:00');
insert into inf_pipeline (workspace_id, username, stage, updated_at) values (1, 'newer', 'declined', '2026-12-16'), (1, 'older', 'paid', '2026-12-22');
insert into pipeline values ('newer', 'confirmed', null, null, null, '', '2026-12-21T19:10:00+00:00'), ('older', 'contacted', null, null, null, '', '2026-12-20T00:00:00+00:00'),
  ('missing', 'replied', 'a@b.in', null, 500, 'n', '2026-12-20T00:00:00+00:00');
insert into campaigns (name, brand, budget, created) values ('Old camp', 'brand', 100, '2026-12-10T10:00:00+00:00');
insert into campaign_posts values (1, 'early', 'abcde', 'https://www.instagram.com/reel/abcde/', 50, '2026-12-10');
insert into niche_overrides values ('early', '["food"]', '');
""")
import engine, mcp_server, server
from modules import influencers as I
from modules.common import row, rows, run
api = lambda *a, **k: local_db.api(server, *a, **k)
P = '/api/influencers'

st = {r['username']: r['stage'] for r in rows('select username, stage from inf_pipeline where workspace_id = 1')}
assert st == {'newer': 'confirmed', 'older': 'paid', 'missing': 'replied'}, st   # the newer edit wins, both ways
assert row('select count(*) as n from inf_lists')['n'] == 1 and row('select note from inf_list_items')['note'] == 'keep me'
assert row('select count(*) as n from inf_deliverables')['n'] == 1 and row('select count(*) as n from inf_campaigns')['n'] == 1  # ran twice, one copy
assert row('select workspace_id as w from inf_lookups')['w'] == 1 and json.loads(row('select niches from inf_creator_extra')['niches']) == ['food']
for t in ('inf_deliverables', 'inf_campaigns', 'inf_lists', 'inf_pipeline', 'inf_lookups', 'inf_creator_extra', 'creators'):
    run(f'delete from {t}')

# Instagram is replaced by made-up creators; engine.save and everything after it is the real code.
now = datetime.now(timezone.utc)
def raw_of(u, followers=20000, cap='pasta recipe food'):
    return {'id': u, 'username': u, 'name': u.title(), 'biography': 'Food in Delhi', 'followers_count': followers, 'follows_count': 1, 'media_count': 9, 'profile_picture_url': '',
            'media': {'data': [{'id': f'{u}{i}', 'timestamp': (now - timedelta(days=i + 3)).strftime('%Y-%m-%dT%H:%M:%S+0000'), 'media_type': 'VIDEO', 'media_product_type': 'REELS',
                                'like_count': 400, 'comments_count': 20, 'view_count': 10000, 'permalink': f'https://www.instagram.com/reel/{u}{i}xx/', 'caption': cap} for i in range(9)]}}
CAPS, calls = {}, []
def fake_fetch(u, max_age_h=0):
    calls.append(u)
    return raw_of(u, cap=CAPS.get(u, 'pasta recipe food')) if u != 'ghost' else {'error': {'message': 'Invalid user id'}}
engine.fetch, engine.niche_ai.tag, engine.busy = fake_fetch, lambda *a, **k: None, lambda *a: False

s, r = api('POST', P + '/lookup', body={'handles': ['asha', 'ghost', '@Bina']})
assert [x['ok'] for x in r['results']] == [True, False, True] and r['used'] == 2, r     # a failed handle costs nothing
api('POST', P + '/lookup', ws=2, body={'handles': ['bina']})
assert len(calls) == 3 and api('GET', P + '/usage', ws=2)[1]['used'] == 1               # the fresh shared copy is reused, still one lookup
assert api('POST', P + '/lookup', role='viewer', body={'handles': ['x1']})[0] == 403
who = lambda ws, extra='': sorted(c['username'] for c in api('GET', P + '/creators?limit=500' + extra, ws=ws)[1]['results'])
assert who(1) == ['asha', 'bina'] and who(2) == ['bina']
assert who(1, '&niche=food&min_f=10000&min_er=1&tier=tier-1') == ['asha', 'bina'] and who(1, '&min_f=30000') == [] and who(1, '&niche=gaming') == []
assert api('GET', P + '/creators?min_f=abc')[0] == 400 and api('GET', P + '/creators?risk=none')[0] == 400
assert api('GET', P + '/creators/asha', ws=2)[0] == 404

# Own niches: workspace 2's edit changes nothing for workspace 1.
assert api('PUT', P + '/creators/bina/niches', ws=2, body={'niches': ['tech']})[0] == 200
n = lambda ws: api('GET', P + '/creators/bina', ws=ws)[1]['metrics']
assert (n(1)['niches'], n(2)['niches'], n(2)['niche_source']) == (['food'], ['tech'], 'manual') and n(1)['cost'] != n(2)['cost']
assert who(2, '&niche=tech') == ['bina'] and who(1, '&niche=tech') == []
assert api('PUT', P + '/creators/bina/niches', body={'niches': ['nope']})[0] == 400 and api('PUT', P + '/creators/asha/niches', ws=2, body={'niches': ['tech']})[0] == 404
api('PUT', P + '/creators/bina/niches', ws=2, body={'niches': []})
assert n(2)['niches'] == ['food']

# Lists: notes survive adding again; another workspace sees and changes nothing.
lid = api('POST', P + '/lists', body={'name': 'L'})[1]['id']
api('POST', f'{P}/lists/{lid}/items', body={'usernames': ['asha'], 'note': 'good'})
r = api('POST', f'{P}/lists/{lid}/items', body={'usernames': ['asha', 'bina', 'ghost']})[1]
assert r['added'] == ['asha', 'bina'] and r['not_in_workspace'] == ['ghost']
assert {c['username']: c['note'] for c in api('GET', f'{P}/lists/{lid}')[1]['creators']} == {'asha': 'good', 'bina': ''}
assert who(1, f'&list={lid}') == ['asha', 'bina'] and api('GET', f'{P}/creators?list={lid}', ws=2)[0] == 404 and api('GET', f'{P}/lists/{lid}', ws=2)[0] == 404
assert api('POST', f'{P}/lists/{lid}/items', ws=2, body={'usernames': ['bina']})[0] == 404 and api('GET', P + '/lists', ws=2)[1]['lists'] == []
api('DELETE', f'{P}/lists/{lid}', ws=2)
assert api('GET', f'{P}/lists/{lid}')[0] == 200
s, csv = api('GET', f'{P}/export.csv?list={lid}&name=Diwali%20list')
assert s == 200 and len(csv.strip().splitlines()) == 3 and api('GET', f'{P}/export.csv?list={lid}', ws=2)[0] == 404

# Pipeline
api('PUT', P + '/pipeline/asha', body={'stage': 'confirmed', 'notes': 'x'})
api('PUT', P + '/pipeline/asha', body={'stage': 'posted'})
p = api('GET', P + '/pipeline')[1]['creators']
assert len(p) == 1 and (p[0]['stage'], p[0]['notes'], p[0]['followers']) == ('posted', 'x', 20000) and p[0]['cost'] and api('GET', P + '/pipeline', ws=2)[1]['creators'] == []
assert api('PUT', P + '/pipeline/asha', ws=2, body={'stage': 'paid'})[0] == 404

# Quote
q = api('POST', P + '/creators/asha/quote', body={'fee': 10_00_000})[1]
assert q['verdict'] == 'above' and q['cost_per_view_inr'] == 100 and api('POST', P + '/creators/asha/quote', body={'fee': 0})[0] == 400
assert api('POST', P + '/creators/asha/quote', ws=2, body={'fee': 5000})[0] == 404 and api('GET', P + '/creators/asha/rate-card', ws=2)[0] == 404

# Campaign: auto-match, #ad check, and money that only counts live posts with views.
CAPS['asha'] = 'love this @brandx dal #ad'
CAPS['bina'] = 'brandx dal #adventure'
cid = api('POST', P + '/campaigns', body={'name': 'C', 'brand': '@brandx', 'budget': 50000, 'starts': (now - timedelta(days=30)).date().isoformat()})[1]['id']
yday = (now - timedelta(days=2)).date().isoformat()
s, r = api('POST', f'{P}/campaigns/{cid}/deliverables', body={'items': [
    {'username': 'asha', 'kind': 'reel', 'fee': 5000}, {'username': 'bina', 'kind': 'reel', 'fee': 3000}, {'username': 'bina', 'kind': 'story', 'fee': 1000, 'due': yday}]})
assert s == 201 and api('POST', f'{P}/campaigns/{cid}/deliverables', body={'username': 'nobody'})[0] == 400
m = api('POST', f'{P}/campaigns/{cid}/match')[1]
rep = api('GET', f'{P}/campaigns/{cid}/report')[1]
t = rep['totals']
assert (m['matched'], rep['status']['posted'], rep['status']['missed']) == (2, 2, 1), (m, rep['status'])
assert (t['fee'], t['fee_posted'], t['budget_left'], t['views'], t['cpm'], t['cpe']) == (9000, 8000, 41000, 20000, 400.0, round(8000 / 840, 2)), t
assert [d['disclosure'] for d in rep['deliverables'] if d['status'] == 'posted'] == ['properly_disclosed', 'unclear'] and rep['ad_label']['missing'] == 1
assert api('GET', f'{P}/campaigns/{cid}/report', ws=2)[0] == 404 and api('POST', f'{P}/campaigns/{cid}/match', ws=2)[0] == 404 and api('GET', P + '/campaigns', ws=2)[1]['campaigns'] == []
did = rep['deliverables'][0]['id']
assert api('PUT', f'{P}/deliverables/{did}', ws=2, body={'fee': 1})[0] == 404

# Reading handles costs nothing.
r = api('POST', P + '/handles', body={'text': 'Name,Email,Handle\nA,a@gmail.com,@asha\nB,b@x.in,newone'})[1]
assert (r['handles'], r['already']) == (['asha', 'newone'], ['asha']) and api('POST', P + '/handles', body={'sheet': 'http://127.0.0.1/x'})[0] == 400
assert api('GET', P + '/utm?url=shop.in/x&campaign=Diwali%20Drop&creator=asha')[1]['url'].endswith('utm_campaign=diwali-drop&utm_content=asha')

# MCP: the older names work on the same data; other workspaces and read-only connections are kept out.
M = mcp_server
assert M.t_search('')['total'] == 2 and M.t_creator('asha')['username'] == 'asha' and len(M.t_compare('asha bina')) == 2 and M.t_posts('asha', 3)[0]['views'] == 10000
r = M.t_shortlist('L', 'asha')
assert r['list_id'] == lid and r['report_url'] == f'https://flow.test/report/?list={lid}' and len(M.t_shortlist_view('l')['creators']) == 2
M.t_shortlist('Brand new', 'bina')
assert [l['name'] for l in M.t_lists()] == ['L', 'Brand new'] and M.t_unshortlist('Brand new', 'bina')['removed'] == ['bina']
assert M.t_pipeline()['counts']['posted'] == 1 and M.t_pipeline('asha', stage='paid')['stage'] == 'paid'
c2 = M.t_new_campaign('MCP camp')['campaign_id']
r = M.t_campaign_post(c2, 'https://www.instagram.com/reel/asha0xx/', 'asha', 700)
assert r['ok'] and r['deliverable']['kind'] == 'reel' and M.t_campaign(c2)['totals']['views'] == 10000 and len(M.t_campaign()) == 2
assert M.t_niche('asha', 'food travel')['niches'] == ['food', 'travel'] and M.t_inf_quote('asha', 100)['verdict'] == 'below'
old_ctx = M.current_auth
M.current_auth = lambda: {'ws': 2, 'uid': 'u', 'role': 'viewer', 'scope': 'read'}
assert M.t_search('')['total'] == 1 and 'error' in M.t_creator('asha') and M.t_lists() == []
M.current_auth = lambda: {'ws': 2, 'uid': 'u', 'role': 'owner', 'scope': 'read'}
assert 'read-only' in M.t_inf_lists(create_name='x')['error'] and M.t_lists() == []
M.current_auth = old_ctx
assert not M.can_call('create_campaign', 'owner', 'read')[0] and M.can_call('list_shortlists', 'viewer', 'read')[0]

# Old write routes are gone, nothing reached the old tables.
cl = server.app.test_client()
def signed_in():
    local_db_g.ws, local_db_g.role = 1, 'owner'
from flask import g as local_db_g
server.auth.gate = signed_in
assert cl.post('/api/lists', json={'name': 'x'}).status_code == 410 and row('select count(*) as n from lists')['n'] == 1

# Removal request and retention also clear what this phase added.
I.remove_creator('asha')
assert not row("select 1 as x from inf_creator_extra where username = 'asha'") and who(1) == ['bina']
api('PUT', P + '/creators/bina/niches', ws=2, body={'niches': ['tech']})
run("update inf_lookups set last_at = now() - interval '100 days'")
I.retention()
assert who(2) == [] and not row('select 1 as x from inf_creator_extra where workspace_id = 2') and who(1) == ['bina']  # workspace 1 keeps bina in a list
print('phase 2 database test OK')
