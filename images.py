"""Local copies of Instagram images. Instagram's image links expire after about a day; a saved copy keeps working.
Only Instagram/Facebook CDN hosts are fetched (no open proxy).
"""
import hashlib, os, threading, urllib.parse, urllib.request
from pathlib import Path

CACHE = Path('/tmp/flowingo-img') if os.environ.get('VERCEL') else Path(__file__).parent / 'cache'  # Vercel: only /tmp is writable
ALLOWED = ('.cdninstagram.com', '.fbcdn.net')


def allowed(url):
    try:
        u = urllib.parse.urlsplit(url)
    except ValueError:
        return False
    return u.scheme == 'https' and (u.hostname or '').endswith(ALLOWED)


def path_for(url):
    # the link's path identifies the image; the query (signature, expiry) changes on every fetch
    u = urllib.parse.urlsplit(url)
    return CACHE / (hashlib.sha1((u.hostname + u.path).encode()).hexdigest()[:24] + '.jpg')


def get(url):
    """Return the local file for this image, downloading it once. None if not allowed or unreachable."""
    if not allowed(url):
        return None
    p = path_for(url)
    if p.exists() and p.stat().st_size:
        return p
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=20) as r:
            if not r.headers.get('Content-Type', '').startswith('image/'):
                return None
            data = r.read(8_000_000)
        CACHE.mkdir(exist_ok=True)
        tmp = p.with_suffix('.part')
        tmp.write_bytes(data)
        tmp.replace(p)
        return p
    except Exception:
        return None


def prefetch(urls):
    """Save images in the background so they survive link expiry."""
    todo = [u for u in dict.fromkeys(urls) if u and allowed(u) and not path_for(u).exists()]
    if todo:
        threading.Thread(target=lambda: [get(u) for u in todo], daemon=True).start()


if __name__ == '__main__':
    assert allowed('https://scontent-del1-1.cdninstagram.com/v/t51/abc.jpg?oe=1')
    assert allowed('https://scontent.xx.fbcdn.net/x.jpg')
    assert not allowed('http://scontent.cdninstagram.com/x.jpg') and not allowed('https://evil.com/x.cdninstagram.com')
    assert not allowed('https://cdninstagram.com.evil.com/x.jpg')
    assert path_for('https://a.cdninstagram.com/p/1.jpg?oe=1&sig=a') == path_for('https://a.cdninstagram.com/p/1.jpg?oe=2&sig=b')
    print('images self-check OK')
