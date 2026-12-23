"""Facebook vs Instagram numbers for a post, typed in from the client's Insights screenshot (Phase 1, 2026-12-23).
Used by public audits: Meta's public view count adds Facebook views on crossposted reels, but its likes and comments don't.

GET    /api/splits?username=       saved entries
PUT    /api/splits/<post>          post = shortcode; body: username + any of ig_views, fb_views, ig_likes, fb_likes, ig_comments, fb_comments, note
DELETE /api/splits/<post>
"""
import re, sys
from flask import Blueprint, g, jsonify, request
from .common import rows, run

bp = Blueprint('splits', __name__)
NUMS = ('ig_views', 'fb_views', 'ig_likes', 'fb_likes', 'ig_comments', 'fb_comments')


def code_of(post):
    m = re.search(r'instagram\.com/(?:[\w.]+/)?(?:reel|reels|p|tv)/([\w-]+)', str(post or ''))
    s = m.group(1) if m else str(post or '').strip()
    return s if re.fullmatch(r'[\w-]{5,40}', s) else None


def clean(b):
    """Pure: ({column: value}, error)."""
    vals = {}
    for k in NUMS:
        v = b.get(k)
        if v in (None, ''):
            continue
        if isinstance(v, bool) or not re.fullmatch(r'\d{1,12}', str(v).replace(',', '').strip()):
            return None, f'{k} must be a whole number, 0 or more'
        vals[k] = int(str(v).replace(',', ''))
    return (vals, None) if vals else (None, 'give at least one number')


def saved(ws, u):
    """What the audit engine needs: one account's client-supplied numbers."""
    return rows('select shortcode, ' + ', '.join(NUMS) + ' from post_splits where workspace_id = ? and username = ?', (ws, u))


@bp.get('/api/splits')
def listing():
    u = (request.args.get('username') or '').strip().lstrip('@').lower()
    return jsonify([{**r, 'source': 'client'} for r in rows(
        'select shortcode, username, ' + ', '.join(NUMS) + ', note, updated_at from post_splits where workspace_id = ?'
        + (' and username = ?' if u else '') + ' order by updated_at desc limit 500', (g.ws, u) if u else (g.ws,))])


@bp.put('/api/splits/<post>')
def save(post):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers can only read.'), 403
    b = request.get_json(silent=True) or {}
    code, u = code_of(post), str(b.get('username') or '').strip().lstrip('@').lower()
    if not code or not re.fullmatch(r'[\w.]{1,30}', u):
        return jsonify(error='give the post (link or shortcode) and the account username'), 400
    vals, err = clean(b)
    if err:
        return jsonify(error=err), 400
    row_ = [vals.get(k) for k in NUMS]
    run('insert into post_splits (workspace_id, shortcode, username, ' + ', '.join(NUMS) + ', note, created_by) values (' + ', '.join('?' * 11) + ') '
        'on conflict (workspace_id, shortcode) do update set username = excluded.username, ' + ', '.join(f'{k} = excluded.{k}' for k in NUMS)
        + ', note = excluded.note, created_by = excluded.created_by, updated_at = now()',
        (g.ws, code, u, *row_, str(b.get('note') or '')[:300] or None, str(g.user.get('id') or '')))
    return {'shortcode': code, 'username': u, **dict(zip(NUMS, row_)), 'source': 'client'}


@bp.delete('/api/splits/<post>')
def remove(post):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers can only read.'), 403
    run('delete from post_splits where workspace_id = ? and shortcode = ?', (g.ws, code_of(post) or ''))
    return {'ok': True}


if __name__ == '__main__':  # self-check, no network
    assert code_of('https://www.instagram.com/reel/Dg98SccznoM/?x=1') == 'Dg98SccznoM' == code_of('Dg98SccznoM')
    assert code_of('https://www.instagram.com/name/p/DhFrXlKz2vq/') == 'DhFrXlKz2vq' and code_of('a b') is None
    assert clean({'ig_views': '3,406', 'fb_views': 53675}) == ({'ig_views': 3406, 'fb_views': 53675}, None)
    assert clean({})[1] and clean({'ig_views': -1})[1] and clean({'ig_views': True})[1] and clean({'fb_likes': 0})[0] == {'fb_likes': 0}
    print('splits self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.splits test')
