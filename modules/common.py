"""Shared helpers for modules: env, database rows, token encryption, signed state, base URL."""
import base64, hashlib, hmac, json, time
from flask import request
import engine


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


def unsign(s):
    try:
        body, mac = s.split('.', 1)
        want = _b64(hmac.new(env('TOKEN_KEY').encode(), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(mac, want):
            return None
        data = json.loads(_unb64(body))
        return data if data.get('exp', 0) > time.time() else None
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
