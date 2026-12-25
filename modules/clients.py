"""Clients: where every connected account of the team stands, in one cheap call. Saved data only, no Meta calls.

GET /api/clients   {month, clients: [{ig, username, name, picture, report, waiting_posts, score}]}
  month          the last finished month in India: the one whose report is due
  report         the newest report for that month whose link was not turned off: {state: sent, id, sent_at, opens, last_open_at, url} or {state: none}.
                 url is null once the link has expired
  waiting_posts  planned posts that wait for an OK, and since when the oldest of them waits
  score          the last profile check and the one before, or null
"""
from flask import Blueprint, g
from . import planner, reports
from .common import rows

bp = Blueprint('clients', __name__)


def report_of(r):
    if not r:
        return {'state': 'none'}
    f = reports.face(r)
    return {'state': 'sent', 'id': f['id'], 'sent_at': f['created_at'], 'opens': f['opens'], 'last_open_at': f['last_open_at'], 'url': f['url']}


@bp.get('/api/clients')
def clients():
    month = reports.last_month()
    accts = rows('select ig_user_id, username, name, picture from ig_accounts where workspace_id = ? order by connected_at', (g.ws,))
    sent = {r['ig_user_id']: r for r in rows(
        'select distinct on (ig_user_id) id, ig_user_id, month, nonce, created_at, expires_at, revoked_at, opens, last_open_at from client_reports '
        'where workspace_id = ? and month = ? and revoked_at is null order by ig_user_id, created_at desc, id desc', (g.ws, month))}
    only = accts[0]['ig_user_id'] if len(accts) == 1 else None
    waiting, checks = {}, {}
    for i in planner.last_moves(g.ws, 'in_review'):  # oldest first. A post without an account belongs to the only one there is
        waiting.setdefault(i['ig_user_id'] or only, []).append(i['since'])
    for c in rows("select username, at, score from (select username, at, round((data->>'overall_score')::numeric)::int as score, row_number() over (partition by username order by at desc) as k "
                  "from audit_runs where workspace_id = ? and username = any(?) and data->>'overall_score' is not null) t where k <= 2 order by at desc",
                  (g.ws, [(a['username'] or '').lower() for a in accts])):
        checks.setdefault(c['username'], []).append(c)
    out = []
    for a in accts:
        w, c = waiting.get(a['ig_user_id']) or [], checks.get((a['username'] or '').lower()) or []
        out.append({'ig': a['ig_user_id'], 'username': a['username'], 'name': a['name'], 'picture': a['picture'], 'report': report_of(sent.get(a['ig_user_id'])),
                    'waiting_posts': {'count': len(w), 'since': w[0].isoformat() if w else None},
                    'score': {'score': c[0]['score'], 'previous': c[1]['score'] if len(c) > 1 else None, 'at': c[0]['at'].isoformat()} if c else None})
    return {'month': month, 'clients': out}
