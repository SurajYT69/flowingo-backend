"""Comment Shield: checks new comments against word lists (Hindi, Hinglish, English) and suggests which to hide. No AI, no text leaves us.

Every new comment on a connected account is checked as it arrives (webhook -> review). Only flagged ones are stored, as "suggested to hide";
a person decides Hide / Keep, and can undo. Auto-hide is a separate switch, off by default, and only acts on clear abuse and spam.
A complaint ("this is a fraud") is never suggested for hiding: hiding customers' complaints is misleading, answer them instead.

Endpoints:
  GET  /api/moderation/flags                  ?ig=&status=suggested|hidden|kept|all
  POST /api/moderation/flags/<id>             {action: hide | keep | undo}
  GET/PUT /api/moderation/settings            ?ig=  {enabled, auto_hide, strictness}
  POST /api/moderation/check                  dry-run classify one or batch of comments
  POST /api/moderation/hide/<comment_id>      hide a comment on Instagram (POST /{comment_id}?hide=true)
  POST /api/moderation/unhide/<comment_id>    unhide a comment on Instagram (POST /{comment_id}?hide=false)

Uses existing instagram_manage_comments permission; no extra App Review scopes needed.
"""
import re, sys
from flask import Blueprint, g, jsonify, request
from .common import row, rows, run


bp = Blueprint('moderation', __name__)

RULES = {
    'abuse_en': ('fuck', 'shit', 'bitch', 'asshole', 'idiot', 'moron', 'loser', 'kill yourself', 'stupid'),
    'abuse_hi': ('chutiya', 'madarchod', 'bhenchod', 'bhosdike', 'harami', 'kamina', 'gandu', 'nalayak'),
    'complaint': ('scam', 'fraud', 'dhoka', 'thug', 'bakwas', 'ghatiya'),
    'spam_scam': ('fake giveaway', 'guaranteed return', 'double your money', 'dm for crypto', 'earn daily',
                  'paise double', 'paisa double', 'double paise', 'double karo', 'daily kamao', 'ghar baithe kamao', 'work from home earn', 'investment plan', 'profit guaranteed', 'loan approved'),
    'gambling_crypto': ('betting', 'satta', 'aviator', '1xbet', 'dream11 trick', 'usdt', 'bitcoin profit', 'forex signal', 'telegram group'),
    'promo_links': ('whatsapp me at', 'check my bio for', 'click my profile', 'free followers', 'buy followers', 'promote it on'),
}
URL_RE = re.compile(r'(?:https?://|t\.me/|bit\.ly/|wa\.me/)', re.I)


# Words that leave no doubt. Only these may be hidden without a person looking.
CLEAR = ('fuck you', 'bitch', 'kill yourself', 'chutiya', 'madarchod', 'bhenchod', 'bhosdike', 'gandu', 'double your money', 'paise double', 'paisa double',
         'double paise', 'earn daily', 'daily kamao', 'ghar baithe kamao', 'guaranteed return', 'profit guaranteed', 'free followers', 'buy followers', '1xbet', 'satta', 'dm for crypto')
has = lambda words, low: any(re.search(r'(?<!\w)' + re.escape(w) + r'(?!\w)', low) for w in words)


def classify_comment(text, strictness='usual'):
    """Classify a comment for moderation. strictness: less | usual | more."""
    raw = (text or '').strip()
    low = raw.lower()
    cats = []
    for cat, words in RULES.items():
        if has(words, low):
            cats.append(cat)
    has_url = bool(URL_RE.search(raw))
    if has_url and strictness in ('usual', 'more'):
        cats.append('external_link')
    if strictness == 'less':
        action_cats = [c for c in cats if c in ('abuse_hi', 'abuse_en', 'spam_scam')]
    elif strictness == 'more':
        action_cats = [c for c in cats if c != 'complaint']
    else:
        action_cats = [c for c in cats if c not in ('external_link', 'complaint') or c == 'external_link' and ('promo_links' in cats or 'gambling_crypto' in cats or 't.me/' in low)]
    flag = bool(action_cats)
    return {
        'flag': flag,
        'categories': cats,
        'action': 'hide' if flag else 'keep',
        'strictness': strictness,
        'clear': flag and has(CLEAR, low),
        'reason': ('Flagged: ' + ', '.join(action_cats)) if flag else 'Reads like a complaint. Reply to it instead of hiding it.' if 'complaint' in cats else 'Looks safe.',
    }


def settings(ws, ig):
    return row('select enabled, auto_hide, strictness from shield_settings where workspace_id = ? and ig_user_id = ?', (ws, ig)) or {'enabled': True, 'auto_hide': False, 'strictness': 'usual'}


def set_on_instagram(ws, ig, comment_id, hide):
    from .automation import call
    return call(ws, ig, str(comment_id), {}, method='POST', hide='true' if hide else 'false')[1]


def review(ws, ig, v):
    """One new comment from the webhook. Stores it only when the shield stops at it."""
    from .automation import own_username
    who, cid, text = v.get('from') or {}, str(v.get('id') or ''), v.get('text') or ''
    if not cid.isdigit() or who.get('id') == ig or (who.get('username') and who['username'] == own_username(ws, ig)):
        return []
    s = settings(ws, ig)
    res = classify_comment(text, s['strictness']) if s['enabled'] else {'flag': False}
    if not res['flag']:
        return []
    new = rows('insert into comment_flags (workspace_id, ig_user_id, comment_id, media_id, user_id, username, text, categories) values (?, ?, ?, ?, ?, ?, ?, ?) '
               'on conflict (workspace_id, comment_id) do nothing returning id as fid', (ws, ig, cid, (v.get('media') or {}).get('id'), who.get('id'), who.get('username'), text[:2200], res['categories']))
    if not new:
        return []
    if s['auto_hide'] and res['clear'] and not set_on_instagram(ws, ig, cid, True):
        run("update comment_flags set status = 'hidden', auto = true, decided_at = now() where id = ?", (new[0]['fid'],))
        return ['shield: hidden']
    return ['shield: suggested']


def _ig():
    from .automation import account_arg
    return account_arg(request.get_json(silent=True) or {} if request.method != 'GET' else None)


@bp.get('/api/moderation/flags')
def flags():
    a, st = _ig(), request.args.get('status', 'suggested')
    if not a:
        return {'flags': [], 'counts': {}}
    if st not in ('suggested', 'hidden', 'kept', 'all'):
        return jsonify(error='status must be suggested, hidden, kept or all'), 400
    fs = rows("select f.id, f.comment_id, f.username, f.text, f.categories, f.status, f.auto, f.created_at, f.decided_at, m.permalink, m.caption from comment_flags f "
              "left join media_insights m on m.workspace_id = f.workspace_id and m.media_id = f.media_id where f.workspace_id = ? and f.ig_user_id = ? "
              "and (f.status = ? or (? = 'all' and f.status <> 'gone')) order by f.created_at desc limit 200", (g.ws, a['ig_user_id'], st, st))
    counts = {r['status']: r['n'] for r in rows('select status, count(*) as n from comment_flags where workspace_id = ? and ig_user_id = ? group by status', (g.ws, a['ig_user_id']))}
    iso = lambda v: v.isoformat() if hasattr(v, 'isoformat') else v
    return {'flags': [{**{k: iso(v) for k, v in f.items()}, 'caption': (f['caption'] or '')[:80]} for f in fs], 'counts': counts}


@bp.post('/api/moderation/flags/<int:i>')
def decide(i):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers cannot moderate comments.'), 403
    act = (request.get_json(silent=True) or {}).get('action')
    f = row('select * from comment_flags where id = ? and workspace_id = ?', (i, g.ws))
    if not f:
        return jsonify(error='comment not found'), 404
    if act not in ('hide', 'keep', 'undo'):
        return jsonify(error='action must be hide, keep or undo'), 400
    if act == 'hide' or f['status'] == 'hidden':  # keep / undo on a hidden comment shows it again
        err = set_on_instagram(g.ws, f['ig_user_id'], f['comment_id'], act == 'hide')
        if err and (err.get('code'), err.get('error_subcode')) == (100, 33):
            run("update comment_flags set status = 'gone', text = null, decided_at = now() where id = ?", (i,))
            return {'ok': True, 'status': 'gone', 'note': 'This comment was already deleted on Instagram.'}
        if err:
            return jsonify(error='Instagram refused: ' + str(err.get('message'))), 502
    st = {'hide': 'hidden', 'keep': 'kept', 'undo': 'suggested'}[act]
    run('update comment_flags set status = ?, auto = false, decided_by = ?, decided_at = now() where id = ?', (st, str((g.user or {}).get('id') or ''), i))
    return {'ok': True, 'status': st}


@bp.route('/api/moderation/settings', methods=['GET', 'PUT'])
def shield_settings():
    a = _ig()
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    s = settings(g.ws, a['ig_user_id'])
    if request.method == 'PUT':
        if g.role not in ('owner', 'admin'):
            return jsonify(error='Only owners and admins can change the shield.'), 403
        b = request.get_json(silent=True) or {}
        if b.get('strictness', 'usual') not in ('less', 'usual', 'more') or any(not isinstance(b.get(k, True), bool) for k in ('enabled', 'auto_hide')):
            return jsonify(error='enabled and auto_hide are true or false; strictness is less, usual or more'), 400
        s = {k: b.get(k, v) for k, v in s.items()}
        run('insert into shield_settings (workspace_id, ig_user_id, enabled, auto_hide, strictness) values (?, ?, ?, ?, ?) on conflict (workspace_id, ig_user_id) '
            'do update set enabled = excluded.enabled, auto_hide = excluded.auto_hide, strictness = excluded.strictness, updated_at = now()',
            (g.ws, a['ig_user_id'], s['enabled'], s['auto_hide'], s['strictness']))
    return {'account': a, **s}


def _set_hidden(comment_id, hide):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers cannot moderate comments.'), 403
    a = _ig()
    if not a:
        return jsonify(error='Connect an Instagram account first.'), 400
    if not comment_id.isdigit():
        return jsonify(error='comment_id must be a number'), 400
    err = set_on_instagram(g.ws, a['ig_user_id'], comment_id, hide)
    if err:
        return jsonify(error='Instagram refused: ' + str(err.get('message'))), 502
    run('update comment_flags set status = ?, decided_at = now() where workspace_id = ? and comment_id = ?', ('hidden' if hide else 'kept', g.ws, str(comment_id)))
    return {'ok': True, 'comment_id': comment_id, 'hidden': hide, 'account': a['username']}


@bp.post('/api/moderation/hide/<comment_id>')
def hide_comment(comment_id):
    return _set_hidden(comment_id, True)


@bp.post('/api/moderation/unhide/<comment_id>')
def unhide_comment(comment_id):
    return _set_hidden(comment_id, False)


if __name__ == '__main__':
    assert classify_comment('Nice reel bhai!')['action'] == 'keep'
    assert classify_comment('chutiya scammer')['action'] == 'hide'
    assert 'spam_scam' in classify_comment('bhai paise double karo, join kar t.me/fastcash')['categories']
    assert classify_comment('join my telegram group t.me/abc')['action'] == 'hide'
    assert classify_comment('this brand is a fraud')['action'] == 'keep' and 'complaint' in classify_comment('fraud', 'more')['categories'] and not classify_comment('fraud', 'more')['flag']
    assert classify_comment('to die for, pagal ho gaya!')['action'] == 'keep'
    assert classify_comment('free followers here')['clear'] and not classify_comment('you idiot')['clear'] and classify_comment('you idiot')['flag'] and not classify_comment('nice')['clear']
    assert classify_comment('https://example.com', 'less')['action'] == 'keep'
    assert classify_comment('https://example.com', 'more')['action'] == 'hide'
    print('moderation self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.moderation test')
