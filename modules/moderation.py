"""AI Comment Shield (official Meta Graph API comment moderation + Hindi/Hinglish/English spam rules).

Endpoints:
  POST /api/moderation/check                  dry-run classify one or batch of comments
  POST /api/moderation/hide/<comment_id>      hide a comment on Instagram (POST /{comment_id}?hide=true)
  POST /api/moderation/unhide/<comment_id>    unhide a comment on Instagram (POST /{comment_id}?hide=false)

Uses existing instagram_manage_comments permission; no extra App Review scopes needed.
"""
import re, sys
from flask import Blueprint, g, jsonify, request
from .common import row
from .connections import graph_url, http, token_for

bp = Blueprint('moderation', __name__)

RULES = {
    'abuse_en': ('fuck', 'shit', 'bitch', 'asshole', 'idiot', 'moron', 'loser', 'kill yourself', 'die', 'stupid'),
    'abuse_hi': ('chutiya', 'madarchod', 'bhenchod', 'bhosdike', 'harami', 'kamina', 'gandu', 'bakwas', 'ghatiya', 'ullu', 'pagal', 'nalayak'),
    'spam_scam': ('scam', 'fraud', 'dhoka', 'thug', 'fake giveaway', 'guaranteed return', 'double your money', 'dm for crypto', 'earn daily',
                  'paise double', 'paisa double', 'double paise', 'double karo', 'daily kamao', 'ghar baithe kamao', 'work from home earn', 'investment plan', 'profit guaranteed', 'loan approved'),
    'gambling_crypto': ('betting', 'satta', 'aviator', '1xbet', 'dream11 trick', 'usdt', 'bitcoin profit', 'forex signal', 'telegram group'),
    'promo_links': ('whatsapp me at', 'check my bio for', 'click my profile', 'free followers', 'buy followers', 'promote it on'),
}
URL_RE = re.compile(r'(?:https?://|t\.me/|bit\.ly/|wa\.me/)', re.I)


def classify_comment(text, strictness='usual'):
    """Classify a comment for moderation. strictness: less | usual | more."""
    raw = (text or '').strip()
    low = raw.lower()
    cats = []
    for cat, words in RULES.items():
        if any(re.search(r'(?<!\w)' + re.escape(w) + r'(?!\w)', low) for w in words):
            cats.append(cat)
    has_url = bool(URL_RE.search(raw))
    if has_url and strictness in ('usual', 'more'):
        cats.append('external_link')
    if strictness == 'less':
        action_cats = [c for c in cats if c in ('abuse_hi', 'abuse_en', 'spam_scam')]
    elif strictness == 'more':
        action_cats = cats
    else:
        action_cats = [c for c in cats if c != 'external_link' or 'promo_links' in cats or 'gambling_crypto' in cats or 't.me/' in low]
    flag = bool(action_cats)
    return {
        'flag': flag,
        'categories': cats,
        'action': 'hide' if flag else 'keep',
        'strictness': strictness,
        'reason': ('Flagged: ' + ', '.join(action_cats)) if flag else 'Looks safe.',
    }


def _account_token(ig=None):
    want = str(ig or request.args.get('ig') or '').lstrip('@')
    if want:
        a = row("select ig_user_id, username from ig_accounts where workspace_id = ? and status = 'active' and (ig_user_id = ? or username = ?)",
                (g.ws, want, want))
    else:
        a = row("select ig_user_id, username from ig_accounts where workspace_id = ? and status = 'active' order by connected_at limit 1",
                (g.ws,))
    if not a:
        return None, None
    return a, token_for(g.ws, a['ig_user_id'])


@bp.post('/api/moderation/check')
def check():
    b = request.get_json(silent=True) or {}
    strict = b.get('strictness') if b.get('strictness') in ('less', 'usual', 'more') else 'usual'
    if isinstance(b.get('comments'), list):
        return {'results': [{**classify_comment(c.get('text') if isinstance(c, dict) else c, strict),
                             'id': c.get('id') if isinstance(c, dict) else None} for c in b['comments'][:100]]}
    return classify_comment(b.get('text') or '', strict)


def _set_hidden(comment_id, hide):
    if g.role not in ('owner', 'admin', 'member'):
        return jsonify(error='Viewers cannot moderate comments.'), 403
    b = request.get_json(silent=True) or {}
    a, tok = _account_token(b.get('ig'))
    if not a or not tok:
        return jsonify(error='Connect an Instagram account first.'), 400
    res, err = http(graph_url(f'{comment_id}', hide='true' if hide else 'false'), data={}, token=tok, method='POST')
    if err:
        return jsonify(error=err), 502
    return {'ok': True, 'comment_id': comment_id, 'hidden': hide, 'account': a['username'], 'result': res}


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
    assert classify_comment('https://example.com', 'less')['action'] == 'keep'
    assert classify_comment('https://example.com', 'more')['action'] == 'hide'
    print('moderation self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.moderation test')
