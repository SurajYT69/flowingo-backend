"""Shared helpers for modules: env, database rows, role refusals, token encryption, signed state, base URL."""
import base64, hashlib, hmac, json, re, time
from datetime import datetime, timedelta, timezone
from flask import g, jsonify, request
import engine

LOOK_ONLY = 'You can look at this, but not change it. Ask an owner or admin of your team.'


def refuse(who='an owner or admin', see=False):
    """403 in plain words, for people who may only look and for steps that need a higher role. see: a list they may not even open, so "you can look at this" would be wrong."""
    if see:
        return jsonify(error=f'Only {who} of your team can see this.'), 403
    return jsonify(error=LOOK_ONLY if g.get('role') == 'viewer' else f'Only {who} of your team can do this.'), 403


def env(k, default=''):
    return (engine.env().get(k) or default).strip()


def rows(sql, params=()):
    cur = engine.db().execute(sql, params)
    cols = [d[0] for d in cur.description] if cur.description else []
    return [dict(zip(cols, r)) for r in cur.fetchall()] if cols else []


def row(sql, params=()):
    r = rows(sql, params)
    return r[0] if r else None


def run(sql, params=()):
    engine.db().execute(sql, params)


def fernet():
    from cryptography.fernet import Fernet
    k = env('TOKEN_KEY')
    if not k:
        raise RuntimeError('TOKEN_KEY is not set')
    return Fernet(k.encode())


def encrypt(s):
    return fernet().encrypt(s.encode()).decode()


def decrypt(s):
    return fernet().decrypt(s.encode()).decode()


def _b64(b):
    return base64.urlsafe_b64encode(b).decode().rstrip('=')


def _unb64(s):
    return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def sign(data, ttl=600):
    """Signed, expiring blob (OAuth state). Key = TOKEN_KEY."""
    body = _b64(json.dumps({**data, 'exp': int(time.time()) + ttl}).encode())
    mac = _b64(hmac.new(env('TOKEN_KEY').encode(), body.encode(), hashlib.sha256).digest())
    return f'{body}.{mac}'


def unsign(s, even_expired=False):
    """The data of a blob we signed, or None. even_expired: only to say where someone came from, never to let them do anything."""
    try:
        body, mac = s.split('.', 1)
        want = _b64(hmac.new(env('TOKEN_KEY').encode(), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(mac, want):
            return None
        data = json.loads(_unb64(body))
        return data if even_expired or data.get('exp', 0) > time.time() else None
    except Exception:
        return None


def parse_signed_request(sr, secret):
    """Meta's signed_request (deauthorize / data deletion callbacks). Returns the payload or None."""
    try:
        sig, payload = sr.split('.', 1)
        want = hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()
        return json.loads(_unb64(payload)) if hmac.compare_digest(_unb64(sig), want) else None
    except Exception:
        return None


def base_url():
    """Public origin for redirect links: PUBLIC_URL if set, else the request's own origin."""
    return (env('PUBLIC_URL') or request.host_url).rstrip('/')



def link_token(kind, rid, nonce):
    """Private link: <id>.<signature over kind + id + nonce>. Changing the nonce kills the link."""
    mac = hmac.new(env('TOKEN_KEY').encode(), f'{kind}:{rid}:{nonce}'.encode(), hashlib.sha256).digest()
    return f'{rid}.' + base64.urlsafe_b64encode(mac[:24]).decode()


def by_link_token(kind, table, tok):
    """The table row a private link belongs to, or None. The caller checks expiry and revocation."""
    m = re.fullmatch(r'(\d{1,18})\.[\w-]{32}', tok or '')
    r = row(f'select * from {table} where id = ?', (int(m[1]),)) if m and env('TOKEN_KEY') else None
    return r if r and hmac.compare_digest(link_token(kind, r['id'], r['nonce']), tok) else None


def too_many(what, limit):
    """Count one public request from this network today; True above the limit. Stores a keyed hash that changes daily, not the IP."""
    ip = (request.headers.get('X-Real-Ip') or request.headers.get('X-Forwarded-For', '').split(',')[0] or request.remote_addr or '').strip()[:64]
    day = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    who = hmac.new(env('TOKEN_KEY').encode(), f'{what}:{day}:{ip}'.encode(), hashlib.sha256).hexdigest()[:32]
    r = row('insert into public_hits (who, day, n) values (?, ?, 1) on conflict (who, day) do update set n = public_hits.n + 1 returning n', (who, day))
    return r['n'] > limit
