"""Our own small copies of creators' pictures (table creator_images).

Instagram's picture links die after some days and the disk on Vercel is emptied, so both are only a way to get a picture once.
Kept per creator: the profile picture, the 12 newest posts and the 3 best ones (client reports show those). A new fetch replaces them.
Saved right after a lookup (keep), and the job creators.photos tries again for what is missing while the links still live.
/img looks here first. Everything is deleted with the creator (influencers.DATA_TABLES).
Fill from the pictures on this PC: python -m modules.photos fill      Self-check: python -m modules.photos test
"""
import hashlib, sys, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from .common import row, rows, run

NEWEST, BEST = 12, 3
SIZE = {'face': (320, 320), 'post': (320, 569)}
LIVE_DAYS = 14  # older links are dead: the job leaves them alone


def key(url):
    """The picture behind a link. Instagram serves one picture from many hosts, so only the path counts."""
    return hashlib.sha1(urllib.parse.urlsplit(url).path.encode()).hexdigest()[:24]


def wanted(face, posts):
    """{key: (kind, url)} of the pictures we keep. posts: newest first, each with thumb, er, age_h."""
    best = sorted((p for p in posts if (p.get('age_h') or 0) >= 48), key=lambda p: p.get('er') or 0, reverse=True)[:BEST]
    out = {key(p['thumb']): ('post', p['thumb']) for p in posts[:NEWEST] + best if p.get('thumb')}
    if face:
        out[key(face)] = ('face', face)
    return out


def dead(url):
    """True when the link says itself that its time is over (oe = hex seconds)."""
    try:
        return int(urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)['oe'][0], 16) < time.time()
    except (KeyError, ValueError):
        return False


def small(kind, url):
    import images
    from .reports import shrink
    if dead(url) and not images.path_for(url).exists():
        return None
    f = images.get(url)
    return f and shrink(f.read_bytes(), SIZE[kind], 'JPEG')


def keep(u, face, posts, until=None):
    """Save what is missing for one creator, then drop what is no longer wanted. until: time.time() to stop at. -> number saved."""
    want = wanted(face, posts)
    have = {r['key'] for r in rows('select key from creator_images where username = ?', (u,))}
    todo = sorted((k for k in want if k not in have), key=lambda k: want[k][0] != 'face')  # the face first
    n = 0
    with ThreadPoolExecutor(6) as pool:
        for i in range(0, len(todo), 6):
            if until and time.time() > until:
                break
            part = todo[i:i + 6]
            for k, jpg in zip(part, pool.map(lambda k: small(*want[k]), part)):
                if jpg:
                    run('insert into creator_images (username, key, kind, jpeg) values (?, ?, ?, ?) on conflict (username, key) do nothing', (u, k, want[k][0], jpg))
                    n += 1
    run('delete from creator_images where username = ? and not key = any(?)', (u, list(want)))
    return n


def keep_new(u, seconds=6):
    """Right after a lookup, while the links are fresh. A picture that fails never spoils the lookup: the job tries again."""
    import json
    try:
        r = row('select raw, m from creators where username = ?', (u,))
        return keep(u, json.loads(r['raw']).get('profile_picture_url'), json.loads(r['m'])['posts'], time.time() + seconds) if r else 0
    except Exception as e:
        print('photos skipped:', type(e).__name__, e, file=sys.stderr)
        return 0


def creators(since=None):
    """(username, face, posts) with only the fields we need: the full rows are big and this runs often."""
    return [(r['username'], r['face'], r['posts'] or []) for r in rows(
        "select username, raw::json->>'profile_picture_url' as face, (select json_agg(json_build_object('thumb', p->'thumb', 'er', p->'er', 'age_h', p->'age_h') order by i) "
        "from json_array_elements(m::json->'posts') with ordinality as x(p, i)) as posts from creators where fetched_at >= ? order by fetched_at desc", (since or '',))]


def catch_up(seconds=12):
    """Job: creators fetched lately whose pictures are not all saved yet."""
    until, out = time.time() + seconds, []
    have = {}
    for r in rows('select username, key from creator_images'):
        have.setdefault(r['username'], set()).add(r['key'])
    for u, face, posts in creators((datetime.now(timezone.utc) - timedelta(days=LIVE_DAYS)).isoformat()):
        if time.time() > until:
            break
        if any(k not in have.get(u, ()) and not dead(url) for k, (_, url) in wanted(face, posts).items()):
            out.append(f'{u}:{keep(u, face, posts, until)}')
    return out


def find(url):
    """The saved picture behind an Instagram link, or None. Without the table (local SQLite) also None."""
    try:
        r = row('select jpeg from creator_images where key = ? limit 1', (key(url),))
        return bytes(r['jpeg']) if r else None
    except Exception:
        return None


def _test():
    a, b = 'https://scontent-bom5-1.cdninstagram.com/v/t51/1_n.jpg?oe=1&sig=a', 'https://scontent.fdel3-4.fna.fbcdn.net/v/t51/1_n.jpg?oe=2'
    assert key(a) == key(b) != key(a.replace('1_n', '2_n'))
    assert dead(a) and not dead(a.replace('oe=1', 'oe=FFFFFFFF')) and not dead('https://x.fbcdn.net/a.jpg')
    posts = [{'thumb': f'https://x.fbcdn.net/{i}.jpg', 'er': i, 'age_h': 24 * i} for i in range(25)] + [{'thumb': None, 'er': 99, 'age_h': 999}]
    w = wanted('https://x.fbcdn.net/me.jpg', posts)
    assert len(w) == 15 and [k for k, _ in w.values()].count('face') == 1, len(w)  # the best one by numbers has no picture
    assert wanted(None, []) == {}
    print('photos self-check OK')


if __name__ == '__main__':
    if sys.argv[1:] == ['fill']:
        done = [(u, keep(u, f, p)) for u, f, p in creators()]
        print(f'{sum(n for _, n in done)} pictures saved for {len(done)} creators')
    else:
        _test()
