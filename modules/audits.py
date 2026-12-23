"""Audits of any Business or Creator account, saved per workspace (engine in audit.py).

GET    /api/audits                          every account audited or saved as a client, latest score first
POST   /api/audits                          {handle, competitors} run one now (public data; private insights if this workspace may read them)
GET    /api/audits/<username>               latest full audit + score history + what changed since the one before
GET    /api/audits/<username>/runs/<id>     one older audit
DELETE /api/audits/<username>               remove the account and its audits
PUT    /api/audits/<username>/client        {competitors, notes} save as a client
DELETE /api/audits/<username>/client        no longer a client; audits stay
"""
import sys
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, request
import audit
from .common import env, row, rows, run

bp = Blueprint('audits', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
EDITORS = ('owner', 'admin', 'member')
P = '/api/audits'


def deny(*roles):
    return None if g.role in (roles or EDITORS) else (jsonify(error='Your role can only read this.'), 403)


def daily_cap():
    return int(env('AUDITS_DAILY') or 20)


def left_today(ws):
    midnight = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    n = row('select count(*) as n from audit_runs where workspace_id = ? and at >= ?', (ws, midnight))['n']
    return max(0, daily_cap() - n)


def run_audit(ws, handle, competitors='', save=True):
    """The one way to run an audit (screen and Claude): daily limit, this workspace's Facebook/Instagram splits, saved result."""
    from . import splits
    if not left_today(ws):
        return {'error': f'All {daily_cap()} audits for today are used. The count starts again at midnight.', 'code': 'limit'}
    return audit.audit(handle, competitors, save, splits.saved(ws, audit.clean(handle)), ws)


def brief(r):
    d = r['data']
    m = d.get('metrics') or {}
    return {'id': r['id'], 'at': r['at'].isoformat(), 'score': d.get('overall_score'), 'sections': d.get('section_scores') or {}, 'level': d.get('level'),
            'followers': m.get('followers'), 'er_pct': audit.pct(m.get('er_median')), 'posts_per_week': m.get('posts_per_week'),
            'views_median': m.get('views_median'), 'problems': len(d['finding_keys'] if 'finding_keys' in d else d.get('findings') or [])}  # finding_keys leaves out "keep doing" points


@bp.get(P)
def list_audits():
    runs = {}
    for r in rows('select id, username, at, data from audit_runs where workspace_id = ? order by at desc', (g.ws,)):
        runs.setdefault(r['username'], []).append(brief(r))
    cl = {c['username']: c for c in audit.clients(g.ws)}
    pics = {r['username']: r['picture'] for r in rows(
        "select distinct on (username) username, result->>'picture' as picture from audit_runs where workspace_id = ? and result is not null order by username, at desc", (g.ws,))}
    out = [{'username': u, 'picture': pics.get(u), 'client': u in cl, 'competitors': cl[u]['competitors'] if u in cl else [],
            'audits': len(runs.get(u, [])), 'last': (runs.get(u) or [None])[0], 'previous': (runs.get(u) or [None, None])[1:2][0] if len(runs.get(u, [])) > 1 else None}
           for u in {**runs, **cl}]
    out.sort(key=lambda a: (a['last'] or {}).get('at') or '', reverse=True)
    return {'accounts': out, 'left_today': left_today(g.ws), 'daily_limit': daily_cap(),
            'connected': [r['username'] for r in rows("select username from ig_accounts where workspace_id = ? and status = 'active' order by connected_at", (g.ws,))]}


@bp.post(P)
def new_audit():
    if (stop := deny()):
        return stop
    b = request.get_json(silent=True) or {}
    h = audit.clean(str(b.get('handle') or ''))
    if not h or len(h) > 30 or not all(c.isalnum() or c in '._' for c in h):
        return jsonify(error='Type one Instagram handle, like chaiandcode.'), 400
    r = run_audit(g.ws, h, b.get('competitors') or '')
    if 'error' in r:
        return jsonify(error=r['error']), 429 if r.get('code') == 'limit' else 502
    return {'username': h, 'id': r['audit_id'], 'score': r['overall_score']}, 201


@bp.get(P + '/<username>')
def one(username):
    u = audit.clean(username)
    rs = rows('select id, at, data from audit_runs where workspace_id = ? and username = ? order by at desc limit 60', (g.ws, u))
    cl = audit.client(u, g.ws)
    if not rs and not cl:
        return jsonify(error=f'@{u} has not been audited here yet.'), 404
    full = row('select result from audit_runs where id = ?', (rs[0]['id'],))['result'] if rs else None
    h = audit.history(u, g.ws) if rs else {}
    return {'username': u, 'client': cl and {k: cl[k] for k in ('competitors', 'notes', 'plan')}, 'runs': [brief(r) for r in rs], 'result': full,
            'latest_findings': rs[0]['data'].get('findings') if rs else [],
            'since_last': h.get('since_last'), 'profile_changes': h.get('profile_changes') or [], 'sources': audit.SRC, 'left_today': left_today(g.ws)}


@bp.get(P + '/<username>/runs/<int:run_id>')
def one_run(username, run_id):
    r = row('select id, at, data, result from audit_runs where workspace_id = ? and username = ? and id = ?', (g.ws, audit.clean(username), run_id))
    if not r:
        return jsonify(error='No such audit.'), 404
    return {**brief(r), 'findings': r['data'].get('findings') or [], 'result': r['result'],
            'note': None if r['result'] else 'Only the summary of this older audit was kept.'}


@bp.delete(P + '/<username>')
def remove(username):
    if (stop := deny('owner', 'admin')):
        return stop
    u = audit.clean(username)
    audit.remove_client(u, g.ws)
    run('delete from audit_runs where workspace_id = ? and username = ?', (g.ws, u))
    return {'ok': True}


@bp.put(P + '/<username>/client')
def save_client(username):
    if (stop := deny()):
        return stop
    b = request.get_json(silent=True) or {}
    u, comps = audit.clean(username), [c for c in audit.names(b.get('competitors') or '') if c != audit.clean(username)][:10]
    r = audit.add_client(u, comps, notes=str(b.get('notes') or '')[:1000], ws=g.ws)
    if 'error' in r:
        return jsonify(error=r['error']), 502
    if 'competitors' in b and not comps:  # add_client keeps the old list when given none; an emptied field means none
        run("update audit_clients set competitors = '' where workspace_id = ? and username = ?", (g.ws, u))
        r['competitors'] = []
    return r


@bp.delete(P + '/<username>/client')
def drop_client(username):
    if (stop := deny()):
        return stop
    return audit.remove_client(username, g.ws)


def _test():
    r = brief({'id': 1, 'at': datetime(2026, 12, 1, tzinfo=timezone.utc), 'data': {'overall_score': 61, 'findings': ['a', 'b'], 'metrics': {'followers': 39, 'er_median': 0.1795}}})
    assert (r['score'], r['er_pct'], r['problems'], r['sections']) == (61, 17.95, 2, {}), r
    assert brief({'id': 1, 'at': datetime(2026, 12, 1, tzinfo=timezone.utc), 'data': {}})['score'] is None
    print('audits self-check OK')


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else print('usage: python -m modules.audits test')
