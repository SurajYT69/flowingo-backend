"""Our own copies of creators' pictures, against a throwaway Postgres: python tests/test_photos_db.py postgresql://...@127.0.0.1:PORT/...
Instagram is faked; no address on the network is called."""
import io, json, sys, tempfile, time, urllib.parse
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_db
local_db.ready(sys.argv[1] if len(sys.argv) > 1 else '')
import engine, images, server
from PIL import Image
from modules import influencers as I, jobs, photos as P
from modules.common import row, rows, run

images.CACHE = Path(tempfile.mkdtemp())
images.prefetch = lambda urls: None
down, asked = set(), []
def fake_get(url):
    """Instagram: gives a picture unless the link is dead or it is down. Nothing stays on the disk, as on Vercel."""
    asked.append(url)
    if 'all' in down or P.dead(url):
        return None
    f = images.CACHE / 'x.jpg'
    buf = io.BytesIO(); Image.new('RGB', (1080, 1350), 'navy').save(buf, 'JPEG'); f = images.CACHE / (P.key(url) + '.jpg'); f.write_bytes(buf.getvalue())
    return f
images.get = fake_get
img = lambda url: server.app.view_functions['r_img']
def ask(url):
    with server.app.test_request_context('/img?u=' + urllib.parse.quote(url, safe='')):
        return server.app.make_response(server.app.view_functions['r_img']())
live, gone = f'{int(time.time()) + 86400 * 3:X}', f'{int(time.time()) - 60:X}'
link = lambda name, oe=live, host='scontent-bom5-1.cdninstagram.com': f'https://{host}/v/{name}.jpg?oe={oe}'
def fetched(u, face, n=25, tag='a'):
    now = time.time()
    return {'username': u, 'name': u, 'biography': '', 'followers_count': 1000, 'follows_count': 1, 'media_count': n, 'profile_picture_url': face, 'media': {'data': [
        {'id': f'{tag}{i}', 'media_type': 'IMAGE', 'media_url': link(f'{u}-{tag}{i}'), 'permalink': f'https://www.instagram.com/p/{tag}{i}/', 'caption': 'x', 'like_count': 100 + i, 'comments_count': 1,
         'timestamp': datetime.fromtimestamp(now - 86400 * (i + 3), timezone.utc).strftime('%Y-%m-%dT%H:%M:%S+0000')} for i in range(n)]}}
world = {'asha': fetched('asha', link('asha')), 'ravi': fetched('ravi', link('ravi'))}
engine.fetch = lambda h, max_age_h=0: json.loads(json.dumps(world[h]))
engine.niche_ai.tag = lambda *a, **k: None
I.quota = lambda: 300
kept = lambda u, kind=None: rows('select key, kind, jpeg from creator_images where username = ?' + (' and kind = ?' if kind else ''), (u, kind) if kind else (u,))

# a lookup saves the pictures at once: the face, 12 newest and 3 best
assert I.lookup(1, ['asha'])['results'][0]['ok']
assert len(kept('asha', 'face')) == 1 and len(kept('asha', 'post')) == 15, [r['kind'] for r in kept('asha')]
assert all(max(Image.open(io.BytesIO(bytes(r['jpeg']))).size) <= 569 and Image.open(io.BytesIO(bytes(r['jpeg']))).width <= 320 for r in kept('asha'))

# the link has died and the disk is empty: the picture still shows, also when Instagram names another server
down.add('all'); asked.clear()
for u in (link('asha', gone), link('asha', gone, 'scontent.fdel3-4.fna.fbcdn.net'), link('asha-a0', gone)):
    r = ask(u); assert r.status_code == 200 and r.mimetype == 'image/jpeg' and 'private' in r.headers['Cache-Control'], (u, r.status)
assert not asked
assert ask(link('unknown', gone)).status_code == 404 and ask('https://evil.com/v/asha.jpg').status_code == 404

# Instagram's pictures fail during a lookup: the lookup is fine, the job saves them later, and asks nothing when all is there
assert I.lookup(1, ['ravi'])['results'][0]['ok'] and not kept('ravi')
down.clear()
r = jobs.run_task('creators.photos'); assert r['ok'] and r['note'] == ['ravi:16'], r
asked.clear(); assert jobs.run_task('creators.photos')['note'] == [] and not asked
run("delete from creator_images where username = 'ravi'"); run("update creators set fetched_at = '2026-01-01T00:00:00+00:00' where username = 'ravi'")
assert P.catch_up() == [] and not asked  # links that old are dead
P.keep_new('ravi')

# a refresh with a new face and new posts replaces the old ones
world['asha'] = fetched('asha', link('asha2'), tag='b')
assert I.lookup(1, ['asha'], refresh=True)['results'][0]['ok']
assert [r['key'] for r in kept('asha', 'face')] == [P.key(link('asha2'))] and len(kept('asha')) == 16
assert P.key(link('asha-a0')) not in {r['key'] for r in kept('asha')}

# gone with the creator
I.remove_creator('asha'); assert not kept('asha') and kept('ravi')
run('delete from inf_lookups'); I.retention(); assert not rows('select 1 as x from creator_images')

# a database without the table: pictures fall back to Instagram's link, a lookup still works
run('alter table creator_images rename to away')
assert ask(link('ravi')).status_code == 200 and P.keep_new('ravi') == 0
print('photos DB test OK')
