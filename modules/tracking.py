"""Link clicks and the rule funnel (Phase 1, 2026-12-23).

GET /l/<code>                              public: count the click, then redirect to the real link
GET /api/automation/rules/<id>/funnel      sent -> tapped -> following -> lead -> clicked, counted in people

Tracking must never stop a DM: every write here is wrapped, and on any problem the message goes out with the
original link. Not tracked: upi:// links (a browser redirect can't open them reliably) and instagram.com links
(they open inside the app; a redirect would send people to a web page instead).
A click stores only its time. Link-preview bots are not counted.
"""
import copy, json, re, secrets, sys
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, has_request_context, jsonify, redirect, request
from .common import env, row, rows, run
from .known import funnel

bp = Blueprint('tracking', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
BOTS = re.compile(r'bot\b|crawler|spider|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp/|curl/|python-|headless', re.I)
MAX_CLICKS = 50  # rows per link: one person's button never needs more, and it caps abuse of a public URL
_started = False


def trackable(url):
    m = re.match(r'https?://([^/?#:]+)', str(url or ''), re.I)
    host = m.group(1).lower() if m else ''
    return bool(host) and not (host == 'instagram.com' or host.endswith('.instagram.com') or host == 'ig.me')


def is_bot(ua):
    return not ua or bool(BOTS.search(ua))


def link_base():
    """Public https origin for tracked links, or None (local runs, MCP, dry tests): then links stay untouched."""
    b = env('PUBLIC_URL') or ''
    if not b and env('VERCEL'):  # Flask may see http behind Vercel's proxy, so the scheme is set here
        host = env('VERCEL_PROJECT_PRODUCTION_URL') or (request.host if has_request_context() else '')
        b = 'https://' + host if host else ''
    return b.rstrip('/') if b.startswith('https://') else None


def swap(body, base, new_code=lambda: secrets.token_urlsafe(8)):
    """Pure: (body with tracked button URLs, [(code, url, title)]). The input is not changed."""
    out, made = copy.deepcopy(body), []
    for b in (((out.get('attachment') or {}).get('payload') or {}).get('buttons') or []):
        if b.get('type') == 'web_url' and trackable(b.get('url')):
            code = new_code()
            made.append((code, b['url'], b.get('title')))
            b['url'] = f'{base}/l/{code}'
    return out, made


def mark_start():
    """Remember when tracking began, so the funnel never compares old sends with taps nobody counted."""
    global _started
    if _started:
        return
    try:
        run("insert into job_runs (name, last_at, last_ok, last_note) values ('tracking.start', now(), true, 'rule funnel counts from here') "
            'on conflict (name) do nothing')
        _started = True
    except Exception as e:
        print('tracking start not saved:', type(e).__name__, flush=True)


def wrap(ws, ig, rule_id, log_id, recipient, body):
    """Body with tracked links saved and stored on the dm_log row, or the original body if anything goes wrong."""
    try:
        base = link_base()
        if not base or not rule_id:
            return body
        out, made = swap(body, base)
        if not made:
            return body
        run('insert into links (code, workspace_id, ig_user_id, automation_id, recipient_id, url, title) values '
            + ', '.join(['(?, ?, ?, ?, ?, ?, ?)'] * len(made)),
            tuple(x for code, url, title in made for x in (code, ws, ig, rule_id, recipient, url, title)))
        run('update dm_log set body = ? where id = ?', (json.dumps(out), log_id))
        return out
    except Exception as e:
        print('link tracking skipped:', type(e).__name__, flush=True)
        return body


def step(ws, ig, rule_id, user_id, name):
    if not user_id:
        return
    try:
        run('insert into rule_steps (workspace_id, automation_id, user_id, step, date, ig_user_id) values (?, ?, ?, ?, ?, ?) on conflict do nothing',
            (ws, rule_id, str(user_id), name, datetime.now(IST).date(), ig))
    except Exception as e:
        print('funnel step not saved:', type(e).__name__, flush=True)


def forget(ws, ig, user_id):
    """The person wrote delete or stop: drop their clicks and steps. Links already sent keep working but are never counted again."""
    try:
        run('delete from link_clicks where link_id in (select id from links where workspace_id = ? and ig_user_id = ? and recipient_id = ?)', (ws, ig, str(user_id)))
        run('update links set recipient_id = null where workspace_id = ? and ig_user_id = ? and recipient_id = ?', (ws, ig, str(user_id)))
        run('delete from rule_steps where workspace_id = ? and ig_user_id = ? and user_id = ?', (ws, ig, str(user_id)))
    except Exception as e:
        print('tracking not cleared:', type(e).__name__, flush=True)


@bp.get('/l/<code>')
def follow_link(code):
    ln = row('select id, url, recipient_id from links where code = ?', (code[:40],))
    if not ln:
        return 'This link is no longer available.', 404, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}
    if ln['recipient_id'] and request.method == 'GET' and not is_bot(request.headers.get('User-Agent', '')):
        try:
            run('insert into link_clicks (link_id) select ? where (select count(*) from link_clicks where link_id = ?) < ?', (ln['id'], ln['id'], MAX_CLICKS))
        except Exception as e:
            print('click not saved:', type(e).__name__, flush=True)
    r = redirect(ln['url'], 302)
    r.headers['Cache-Control'] = 'no-store'
    r.headers['X-Robots-Tag'] = 'noindex, nofollow'
    return r


def funnel_steps(rule, counts):
    """Pure: only the steps this rule really has, in the order a person meets them."""
    btns = rule.get('buttons') or []
    btns = json.loads(btns) if isinstance(btns, str) else btns
    out = [('sent', 'Sent', counts['sent'])]
    if rule['trigger'] == 'comment' and rule.get('opener') is not False:
        out.append(('tapped', 'Tapped', counts['tapped']))
    if rule.get('follow_gate'):
        out.append(('following', 'Following', counts['following']))
    if rule.get('ask_contact'):
        out.append(('lead', 'Shared contact', counts['lead']))
    if any(trackable(b.get('url')) for b in btns):
        out.append(('clicked', 'Opened link', counts['clicked']))
    done = funnel([(label, n) for _, label, n in out])
    return [{'key': k, **s} for (k, _, _), s in zip(out, done['steps'])]


@bp.get('/api/automation/rules/<int:rid>/funnel')
def rule_funnel(rid):
    try:
        days = int(request.args.get('days') or 30)
    except ValueError:
        days = 0
    if not 1 <= days <= 730:
        return jsonify(error='days must be between 1 and 730'), 400
    r = row('select * from automations where id = ? and workspace_id = ?', (rid, g.ws))
    if not r:
        return jsonify(error='not found'), 404
    began = (row("select last_at from job_runs where name = 'tracking.start'") or {}).get('last_at')
    if not began:
        return {'rule_id': rid, 'days': days, 'since': None, 'steps': []}
    since = max(began, datetime.now(timezone.utc) - timedelta(days=days))
    one = lambda sql, p: (row(sql, p) or {}).get('n') or 0
    st = {x['step']: x['n'] for x in rows('select step, count(distinct user_id) as n from rule_steps where workspace_id = ? and automation_id = ? '
                                          'and at >= ? group by step', (g.ws, rid, since))}
    counts = {
        'sent': one("select count(distinct coalesce(recipient_id, target)) as n from dm_log where workspace_id = ? and automation_id = ? and kind = ? "
                    "and status = 'sent' and at >= ?", (g.ws, rid, 'private_reply' if r['trigger'] == 'comment' else 'dm', since)),
        'tapped': st.get('tapped', 0), 'following': st.get('following', 0),
        'lead': one('select count(distinct user_id) as n from leads where workspace_id = ? and automation_id = ? and captured_at >= ?', (g.ws, rid, since)),
        'clicked': one('select count(distinct l.recipient_id) as n from links l join link_clicks c on c.link_id = l.id '
                       'where l.workspace_id = ? and l.automation_id = ? and c.at >= ?', (g.ws, rid, since)),
    }
    return {'rule_id': rid, 'days': days, 'since': since.isoformat(), 'steps': funnel_steps(r, counts)}


if __name__ == '__main__':  # self-check, no network
    assert trackable('https://shop.in/a') and trackable('https://wa.me/9198') and not trackable('upi://pay?pa=x')
    assert not trackable('https://www.instagram.com/a/') and not trackable('https://INSTAGRAM.com') and trackable('https://notinstagram.com') and not trackable(None)
    assert is_bot('facebookexternalhit/1.1') and is_bot('WhatsApp/2.23') and is_bot('')
    assert not is_bot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0.0')
    import os
    from flask import Flask
    keep = {k: os.environ.pop(k, None) for k in ('PUBLIC_URL', 'VERCEL', 'VERCEL_PROJECT_PRODUCTION_URL')}
    with Flask('t').test_request_context('/', base_url='http://flow.vercel.app'):
        local = link_base()
        os.environ['VERCEL'] = '1'
        assert (local, link_base()) == (None, 'https://flow.vercel.app')
        os.environ['VERCEL_PROJECT_PRODUCTION_URL'] = 'prod.vercel.app'
        assert link_base() == 'https://prod.vercel.app'
    for k, v in keep.items():
        os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
    src = {'attachment': {'payload': {'buttons': [{'type': 'web_url', 'url': 'https://shop.in/a', 'title': 'Shop'}, {'type': 'postback', 'payload': 'open:1', 'title': 'x'},
                                                  {'type': 'web_url', 'url': 'https://www.instagram.com/me/', 'title': 'Visit'}]}}}
    out, made = swap(src, 'https://f.app', lambda: 'C1')
    bs = out['attachment']['payload']['buttons']
    assert bs[0]['url'] == 'https://f.app/l/C1' and made == [('C1', 'https://shop.in/a', 'Shop')] and bs[2]['url'].endswith('/me/')
    assert src['attachment']['payload']['buttons'][0]['url'] == 'https://shop.in/a'
    assert swap({'text': 'hi'}, 'https://f.app') == ({'text': 'hi'}, [])
    c = {'sent': 100, 'tapped': 60, 'following': 40, 'lead': 20, 'clicked': 10}
    full = funnel_steps({'trigger': 'comment', 'opener': True, 'follow_gate': True, 'ask_contact': True, 'buttons': [{'url': 'https://a.in'}]}, c)
    assert [s['key'] for s in full] == ['sent', 'tapped', 'following', 'lead', 'clicked'] and full[1]['pct_of_first'] == 60 and full[4]['drop_pct'] == -50
    assert [s['key'] for s in funnel_steps({'trigger': 'dm', 'opener': True, 'buttons': '[]'}, c)] == ['sent']
    print('tracking self-check OK' if sys.argv[1:] == ['test'] else 'usage: python -m modules.tracking test')
