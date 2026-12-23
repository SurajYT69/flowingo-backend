"""Phase 5 against a throwaway Postgres: python tests/test_phase5_db.py postgresql://...@127.0.0.1:PORT/...
Brand voice in AI prompts, creator campaign pages with screenshots, link-in-bio. Instagram and Gemini are faked."""
import base64, io, json, os, sys, tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')
os.environ.setdefault('TOKEN_KEY', 'test-key')
import engine, images, mcp_server as M, server
from PIL import Image
from modules import automation, bio, brand, collab, influencers, jobs, planner, reports, webhooks
from modules.common import row, rows, run
api = lambda *a, **k: local_db.api(server, *a, **k)
now = datetime.now(timezone.utc)
UA = {'User-Agent': 'Mozilla/5.0 (iPhone) Instagram 350'}
web = server.app.test_client()

for ws, ig, u in ((1, '100', 'chai'), (1, '101', 'polo'), (2, '200', 'other')):
    run("insert into ig_accounts (workspace_id, ig_user_id, username, name, token_enc, status) values (?, ?, ?, ?, 'x', 'active')", (ws, ig, u, u.title()))
prompts, answer = [], {}
def gemini(prompt, schema, temperature=0.8, jpeg=None):
    prompts.append((prompt, jpeg))
    return json.loads(json.dumps(answer['v'])), 'fake'
planner.gemini = gemini
def png(w=300, h=600):
    b = io.BytesIO(); Image.new('RGB', (w, h), 'navy').save(b, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

# ---------- brand voice ----------
V = '/api/brand/voice'
assert api('GET', V + '?ig=chai')[1]['saved'] is False
s, r = api('PUT', V, body={'ig': 'chai', 'tone': 'warm, short', 'avoid': 'cheap, sasta', 'language': 'hinglish', 'products': 'Masala chai 250 g'})
assert s == 200 and r['voice']['avoid'] == ['cheap', 'sasta'], r
api('PUT', V, body={'ig': 'chai', 'emojis': True})
v = api('GET', V + '?ig=chai')[1]['voice']
assert v['tone'] == 'warm, short' and v['emojis'] and v['language'] == 'Hinglish'                       # a partial save keeps the rest
assert not api('GET', V + '?ig=polo')[1]['saved'] and api('GET', V + '?ig=chai', ws=2)[0] == 404       # per account, per workspace
assert api('PUT', V, role='viewer', body={'ig': 'chai', 'tone': 'x'})[0] == 403
answer['v'] = {'hooks': ['Sasta chai?'], 'caption': 'Garam chai', 'hashtags': ['#chai'], 'cta': 'DM', 'brief': 'x'}
d = api('POST', '/api/planner/ai/write', body={'topic': 'winter', 'ig': 'chai'})[1]['draft']
p = prompts[-1][0]
assert d['language'] == 'Hinglish' and d['avoid_hits'] == ['sasta'] and 'Roman letters' in p and 'at most 3' in p and 'Masala chai' in p and '"sasta"' in p
d = api('POST', '/api/planner/ai/write', body={'topic': 'winter', 'ig': 'chai', 'language': 'English', 'emojis': False})[1]['draft']
assert d['language'] == 'English' and 'No emojis' in prompts[-1][0]
api('POST', '/api/planner/ai/write', body={'topic': 'winter', 'ig': 'polo'})
assert 'Masala' not in prompts[-1][0] and 'sasta' not in prompts[-1][0]
answer['v'] = [{'date': (planner.today() + timedelta(days=2)).isoformat(), 'format': 'reel', 'title': 'cheap trick', 'pillar': 'p', 'hook': 'h', 'why': 'w'}]
r = api('POST', '/api/planner/ai/ideas', body={'ig': 'chai'})[1]
assert r['avoid_hits'] == ['cheap'] and 'Masala chai' in prompts[-1][0]
assert api('POST', V + '/suggest', body={'ig': 'chai'})[0] == 409
for i in range(12):
    run("insert into media_insights (workspace_id, ig_user_id, media_id, posted_at, media_type, product_type, caption, permalink, thumbnail) values (1, '100', ?, ?, 'x', ?, ?, ?, ?)",
        (str(900 + i), now - timedelta(days=i), 'STORY' if i == 0 else 'reel', f'Subah ki chai number {i} ki kahani', f'https://www.instagram.com/reel/S{i}/', f'https://x.cdninstagram.com/{i}.jpg'))
answer['v'] = {'about': 'Chai shop', 'audience': 'Students', 'tone': 'Friendly', 'products': '', 'language': 'Hinglish', 'emojis': False}
r = api('POST', V + '/suggest', body={'ig': 'chai'})[1]
assert r['posts_read'] == 11 and r['voice']['about'] == 'Chai shop' and api('GET', V + '?ig=chai')[1]['voice']['about'] == ''   # nothing saved

# ---------- creator page ----------
for u in ('riya', 'aman'):
    run("insert into inf_lookups (workspace_id, username, source) values (1, ?, 't')", (u,))
I = '/api/influencers'
c = api('POST', I + '/campaigns', body={'name': 'Diwali', 'client': 'SECRETCLIENT', 'brand': 'chai', 'budget': 99999, 'goal': 'SECRETGOAL', 'brief': 'Show the pack', 'hashtags': '#chaidrop'})[1]['id']
ds = api('POST', f'{I}/campaigns/{c}/deliverables', body={'items': [{'username': 'riya', 'kind': 'reel', 'fee': 5000, 'notes': 'SECRETNOTE'}, {'username': 'riya', 'kind': 'story', 'fee': 1000}, {'username': 'aman', 'kind': 'reel', 'fee': 7000}]})[1]['deliverables']
reel, story, other = (d['id'] for d in ds)
assert api('POST', f'{I}/campaigns/{c}/pages', body={'username': 'nobody'})[0] == 400 and api('POST', f'{I}/campaigns/{c}/pages', ws=2, body={'username': 'riya'})[0] == 404
assert api('POST', f'{I}/campaigns/{c}/pages', role='viewer', body={'username': 'riya'})[0] == 403
s, pg = api('POST', f'{I}/campaigns/{c}/pages', body={'username': '@riya', 'message': 'Hi Riya'})
assert s == 201 and pg['state'] == 'live' and pg['url'].startswith('https://flow.test/creator-brief/?t='), pg
T = '/api/public/creator-brief/' + pg['url'].split('t=')[1]
r = web.get(T); t = r.get_data(as_text=True)
assert r.status_code == 200 and 'Show the pack' in t and not any(x in t for x in ('SECRET', '99999', '5000', 'aman')), t   # no budget, goal, client, notes, fee or other creators
assert web.get(T[:-1] + ('A' if T[-1] != 'A' else 'B')).status_code == 404 and web.get(T.replace('creator-brief/', 'client-report/')).status_code == 404
post = lambda path, **b: web.post(T + path, json=b)
assert post('/link', deliverable_id=other, url='https://www.instagram.com/reel/AAA/').status_code == 404                      # someone else's post
assert post('/link', deliverable_id=reel, url='https://evil.in/reel/AAA/').status_code == 400 and post('/link', deliverable_id=story, url='https://www.instagram.com/reel/AAA/').status_code == 400
r = post('/link', deliverable_id=reel, url='https://www.instagram.com/reel/ABC123/?igsh="><script>').get_json()
assert r['deliverables'][0]['url'] == 'https://www.instagram.com/reel/ABC123/' and r['deliverables'][0]['status'] == 'posted' and r['deliverables'][0]['can_change'], r
assert post('/link', deliverable_id=reel, url='https://www.instagram.com/reel/ABC124/').status_code == 200                    # own link, not checked yet: may be fixed
run('update inf_deliverables set stats_at = now(), likes = 100, comments = 10, views = 4000 where id = ?', (reel,))
assert post('/link', deliverable_id=reel, url='https://www.instagram.com/reel/ZZZ/').status_code == 409
assert post('/proof', deliverable_id=story, image='data:image/svg+xml;base64,AAAA').status_code == 400 and post('/proof', deliverable_id=story, image='data:image/png;base64,AAAA').status_code == 400
assert post('/proof', deliverable_id=other, image=png()).status_code == 404
for i in range(4):
    assert post('/proof', deliverable_id=story, image=png()).status_code == 201
assert post('/proof', deliverable_id=story, image=png()).status_code == 409
post('/proof', deliverable_id=reel, image=png())
L = api('GET', f'{I}/campaigns/{c}/pages')[1]
assert len(L['proofs']) == 5 and L['pages'][0]['opens'] == 1
ids = [x['id'] for x in L['proofs'] if x['deliverable_id'] == story]
at = api('GET', '/api/attention')[1]
assert next(x for x in at['items'] if x['kind'] == 'proofs_waiting')['count'] == 5
assert api('GET', L['proofs'][0]['image'], ws=2)[0] == 404 and api('GET', L['proofs'][0]['image'])[0] == 200
answer['v'] = {'is_insights': True, 'views': '12.3K', 'reach': '10,120', 'likes': '45%'}
r = api('POST', f'{I}/proofs/{ids[0]}/read')[1]['read']
assert r == {'is_insights': True, 'numbers': {'views': 12300, 'reach': 10120}, 'rounded': ['views']} and prompts[-1][1][:2] == b'\xff\xd8', r
n = len(prompts); api('POST', f'{I}/proofs/{ids[0]}/read'); assert len(prompts) == n                                          # read once, quota spent once
rep = lambda: api('GET', f'{I}/campaigns/{c}/report')[1]
assert rep()['totals']['views'] == 4000 and rep()['status']['posted'] == 1                                                    # a reading alone changes nothing
assert api('POST', f'{I}/proofs/{ids[0]}/confirm', ws=2, body={'numbers': {'views': 1}})[0] == 409 and api('POST', f'{I}/proofs/{ids[0]}/confirm', body={'numbers': {}})[0] == 400
assert api('POST', f'{I}/proofs/{ids[0]}/confirm', body={'numbers': {'views': 12345, 'reach': 10120}})[0] == 200
assert api('POST', f'{I}/proofs/{ids[0]}/confirm', body={'numbers': {'views': 1}})[0] == 409
r = rep(); st_ = next(d for d in r['deliverables'] if d['id'] == story)
assert st_['status'] == 'posted' and st_['views'] == 12345 and st_['from_creator'] == ['views'] and r['totals']['views'] == 16345 and r['totals']['fee_posted'] == 6000, st_
rp = next(x['id'] for x in L['proofs'] if x['deliverable_id'] == reel)
api('POST', f'{I}/proofs/{rp}/confirm', body={'numbers': {'views': 9000, 'saves': 40}})
r = next(d for d in rep()['deliverables'] if d['id'] == reel)
assert r['views'] == 4000 and r['insights']['saves'] == 40 and r['from_creator'] == []                                       # the public number wins
api('POST', f'{I}/proofs/{ids[1]}/reject')
assert row('select jpeg from campaign_proofs where id = ?', (ids[1],))['jpeg'] is None
run("update campaign_proofs set decided_at = now() - interval '31 days' where id = ?", (ids[0],)); run("update campaign_proofs set created_at = now() - interval '91 days' where id = ?", (ids[2],))
assert collab.cleanup() == ['2 screenshots deleted']
assert row('select count(*) as n from campaign_proofs where jpeg is not null')['n'] == 2 and rep()['totals']['views'] == 16345
old = T; pg2 = api('POST', f'{I}/campaigns/{c}/pages', body={'username': 'riya', 'show_fee': True})[1]
assert web.get(old).status_code == 404
T = '/api/public/creator-brief/' + pg2['url'].split('t=')[1]
assert '5000' in web.get(T).get_data(as_text=True)
api('POST', f"{I}/pages/{pg2['id']}/revoke"); assert web.get(T).status_code == 404
pg2 = api('POST', f'{I}/campaigns/{c}/pages', body={'username': 'riya'})[1]; T = '/api/public/creator-brief/' + pg2['url'].split('t=')[1]
run('update campaign_pages set expires_at = now()'); assert web.get(T).status_code == 404
influencers.remove_creator('riya')
assert row("select count(*) as n from campaign_proofs where username = 'riya'")['n'] == 0 and row('select insights from inf_deliverables where id = ?', (reel,))['insights'] is None
assert api('POST', f'{I}/campaigns/{c}/pages', body={'username': 'riya'})[0] == 403
c2 = api('POST', '/api/influencers/campaigns', body={'name': 'x'})[1]['id']
assert [x for x in rows('select id from campaign_pages where campaign_id = ?', (c2,))] == []

# ---------- link in bio ----------
tmp = Path(tempfile.mkdtemp()) / 'a.jpg'; Image.new('RGB', (900, 1200), 'teal').save(tmp)
images.get = lambda u: tmp
B = '/api/bio'
r = api('GET', B + '?ig=chai')[1]
assert r['exists'] is False and r['page']['slug'] == 'chai'
body = {'ig': 'chai', 'title': 'Chai & <Co>', 'bio': 'Garam chai', 'published': True, 'form_on': True,
        'links': [{'kind': 'link', 'title': 'Shop', 'url': 'shop.in'}, {'kind': 'whatsapp', 'title': 'Chat', 'phone': '9876543210'}, {'kind': 'upi', 'title': 'Pay', 'vpa': 'chai@okaxis'}]}
assert api('PUT', B, role='viewer', body=body)[0] == 403 and api('PUT', B, body={**body, 'links': [{'title': 'x', 'url': 'javascript:alert(1)'}]})[0] == 400
s, r = api('PUT', B, body=body)
assert s == 200 and r['url'] == 'https://flow.test/b/chai' and len(r['posts']) == 9 and r['posts'][0]['media_id'] == '901', r['url']     # story left out
shop, chat, pay = (l['id'] for l in r['links'])
assert api('PUT', B, body={'ig': 'polo', 'slug': 'chai'})[0] == 409 and api('PUT', B, body={'ig': 'polo', 'slug': 'other'})[0] == 409   # taken page, someone's username
r = web.get('/b/chai', headers=UA); t = r.get_data(as_text=True)
assert r.status_code == 200 and '<Co>' not in t and '/b/chai/go/' in t and "frame-ancestors 'none'" in r.headers['Content-Security-Policy'] and 'Set-Cookie' not in r.headers
web.get('/b/chai', headers={'User-Agent': 'facebookexternalhit/1.1'})
r = web.get(f'/b/chai/go/{shop}', headers=UA); assert r.status_code == 302 and r.headers['Location'] == 'https://shop.in'
assert web.get(f'/b/chai/go/{pay}', headers=UA).status_code == 404 and web.post(f'/b/chai/hit/{pay}', headers=UA).status_code == 204
assert web.post(f'/b/chai/hit/{shop}', headers=UA).status_code == 204                                                           # not a UPI button: not counted
assert web.get('/b/chai/p/901', headers=UA).headers['Location'] == 'https://www.instagram.com/reel/S1/'
assert web.get('/b/chai/img/901').data[:2] == b'\xff\xd8' and web.get('/b/polo').status_code == 404 and web.get('/b/nope').status_code == 404
lead = lambda c_, **k: web.post('/b/chai/contact', data={'contact': c_, 'agree': '1', **k}, headers=UA).headers['Location']
assert 'sent=1' in lead('A@b.in') and 'sent=1' in lead('A@b.in') and 'sent=0' in lead('hello') and 'sent=1' in lead('bot@b.in', website='x')
assert 'sent=0' in web.post('/b/chai/contact', data={'contact': 'c@b.in'}, headers=UA).headers['Location']                       # no consent
ls = rows("select * from leads where source = 'bio'"); assert len(ls) == 1 and ls[0]['email'] == 'a@b.in' and '@chai' in ls[0]['consent_text'], ls
for i in range(3): lead(f'x{i}@b.in')
assert 'sent=x' in lead('z@b.in') and row('select count(*) as n from public_hits')['n'] == 2 and '127.0.0.1' not in str(rows('select who from public_hits'))
st = api('GET', B + '?ig=chai')[1]['stats']
assert (st['views'], st['clicks'], st['contacts']) == (1, 3, 4) and st['links'] == {str(shop): 1, str(pay): 1} and st['posts'] == {'901': 1} and len(st['daily']) == 30, st
assert automation._load_rule_stats(1)[1]['total_leads'] == 0 and reports.dm_numbers(1, '100', now.date() - timedelta(days=2), now.date() + timedelta(days=2))['leads'] == 0
r = api('PUT', B, body={'ig': 'chai', 'links': [{'id': pay, 'kind': 'upi', 'title': 'Pay', 'vpa': 'chai@okaxis'}, {'id': shop, 'title': 'Shop now', 'url': 'shop.in'}, {'title': 'New', 'url': 'x.in'}], 'posts': [{'media_id': '901', 'url': 'shop.in/1'}]})[1]
assert [l['id'] for l in r['links']][:2] == [pay, shop] and len(r['links']) == 3 and r['page']['title'] == 'Chai & <Co>'        # ids, order and clicks survive an edit
assert web.get('/b/chai/p/901', headers=UA).headers['Location'] == 'https://shop.in/1'
before = row('select count(*) as n from bio_pages')['n']
h = api('POST', B + '/preview', body={'ig': 'polo', 'title': 'Draft', 'links': [{'title': '', 'url': ''}], 'color': '#FFD23F'})[1]['html']
assert 'Draft' in h and row('select count(*) as n from bio_pages')['n'] == before
assert api('DELETE', f"/api/automation/leads/{ls[0]['id']}", ws=2)[0] == 200 and row("select count(*) as n from leads where source = 'bio'")['n'] == 4
api('DELETE', f"/api/automation/leads/{ls[0]['id']}"); assert row("select count(*) as n from leads where source = 'bio'")['n'] == 3
api('PUT', B, body={'ig': 'chai', 'published': False}); assert web.get('/b/chai').status_code == 404 and web.get('/b/chai/photo').status_code == 404
api('PUT', B, body={'ig': 'chai', 'published': True})
assert jobs.run_task('bio.posts')['ok'] and jobs.run_task('collab.cleanup')['ok']

# ---------- MCP + data deletion ----------
assert M.t_brand_voice('chai')['voice']['tone'] == 'warm, short' and 'photo' not in M.t_bio_page('chai')['page']
webhooks._signed = lambda: {'user_id': '100'}
api('POST', '/api/meta/data-deletion')
assert row("select (select count(*) from bio_pages where ig_user_id = '100') + (select count(*) from bio_links) + (select count(*) from bio_daily) + (select count(*) from brand_voices) as n")['n'] == 0
assert web.get('/b/chai').status_code == 404
print('phase 5 database test OK')
