"""Read-only attention aggregator for the TopBar bell and Home 'Needs you' panel.

GET /api/attention -> {count, items: [{id, kind, severity, title, label, value, detail, progress?, count, action: {label, href}}]}
(title = one sentence for the bell/MCP; label/value/detail = the number-first row on Home)
Built solely from existing tables via read-only queries and existing helpers. Never raises.
"""
import sys
from datetime import date, datetime, timedelta, timezone
from flask import Blueprint, g, jsonify
from . import automation, influencers
from .common import row, rows

bp = Blueprint('attention', __name__)
IST = timezone(timedelta(hours=5, minutes=30))


def _dt_utc(v):
    if v is None:
        return None
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    dt = datetime.fromisoformat(str(v).replace('Z', '+00:00'))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _date(v):
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.astimezone(IST).date() if v.tzinfo else v.date()
    if isinstance(v, date):
        return v
    return date.fromisoformat(str(v)[:10])


def _plural(n, singular, plural=None):
    return singular if n == 1 else (plural or singular + 's')


def build_attention(*, dm_failed_rows=None, paused_rows=None, plan_items=None, alerts=None,
                    lookups=None, accounts=None, chats=None, flagged=0, proofs=None, now=None):
    """Pure: group, format, and sort attention items. Never raises."""
    now_utc = _dt_utc(now) or datetime.now(timezone.utc)
    now_ist = now_utc.astimezone(IST)
    items = []

    # 1. Failed DMs in last 24h, grouped by plain-English reason via automation.explain_error
    try:
        grouped = {}
        for e in dm_failed_rows or ():
            code, sub = e.get('error_code'), e.get('error_subcode')
            if (code, sub) == (100, 2534001):
                continue
            n = int(e.get('count', 1) or 0)
            if n <= 0:
                continue
            msg = e.get('sample_reason') or e.get('reason')
            cat, reason, _ = automation.explain_error({'code': code, 'error_subcode': sub, 'message': msg})
            key = reason
            slot = grouped.setdefault(key, {'count': 0, 'cat': cat, 'reason': reason, 'code': code, 'sub': sub})
            slot['count'] += n
        for idx, g_err in enumerate(grouped.values()):
            n = g_err['count']
            short_reason = g_err['reason'].rstrip('.')
            if len(short_reason) > 72:
                short_reason = short_reason[:69].rstrip() + '...'
            items.append({
                'id': f"dm_failed:{g_err['code'] or 'err'}:{g_err['sub'] or idx}",
                'kind': 'dm_failed',
                'severity': 'bad',
                'title': f"DM failed ({n}): {short_reason}",
                'label': 'DMs failed', 'value': str(n), 'detail': short_reason,
                'count': n,
                'action': {'label': 'Fix in Messages', 'href': '/automations/'},
            })
    except Exception:
        pass

    # 2. Paused accounts (paused_until in the future)
    try:
        for p in paused_rows or ():
            pu = _dt_utc(p.get('paused_until'))
            if not pu or pu <= now_utc:
                continue
            uname = p.get('username')
            who = f"@{uname}" if uname else f"account {p.get('ig_user_id') or ''}".strip()
            items.append({
                'id': f"account_paused:{p.get('ig_user_id') or uname or 'acct'}",
                'kind': 'account_paused',
                'severity': 'bad',
                'title': f"Messaging paused for {who}",
                'label': 'Messaging paused', 'value': '', 'detail': who,
                'count': 1,
                'action': {'label': 'View status', 'href': '/automations/'},
            })
    except Exception:
        pass

    # 3. Account token or connection issues (from DB state, no live Graph calls)
    try:
        for a in accounts or ():
            status = a.get('status')
            exp = _dt_utc(a.get('token_expires_at'))
            scopes = str(a.get('scopes') or '')
            bad_token = status != 'active' or (exp is not None and exp <= now_utc)
            webhooks_off = 'webhooks:off' in scopes
            if not (bad_token or webhooks_off):
                continue
            uname = a.get('username') or a.get('ig_user_id') or 'Instagram'
            title = f"@{uname} needs reconnection" if bad_token else f"@{uname} webhooks are off"
            items.append({
                'id': f"account_problem:{a.get('ig_user_id') or uname}",
                'kind': 'account_problem',
                'severity': 'bad',
                'title': title,
                'label': 'Reconnect needed' if bad_token else 'Webhooks off', 'value': '', 'detail': f"@{uname}",
                'count': 1,
                'action': {'label': 'Fix in Settings', 'href': '/settings/'},
            })
    except Exception:
        pass

    # 4. Plan items stuck in review or changes > 48h
    try:
        stuck_cutoff = now_utc - timedelta(hours=48)
        stuck = [
            it for it in (plan_items or ())
            if it.get('status') in ('in_review', 'changes')
            and _dt_utc(it.get('updated_at')) is not None
            and _dt_utc(it.get('updated_at')) < stuck_cutoff
        ]
        if stuck:
            n = len(stuck)
            items.append({
                'id': 'plan_stuck',
                'kind': 'plan_stuck',
                'severity': 'warn',
                'title': f"{n} {_plural(n, 'post')} waiting in review over 48 h",
                'label': 'Waiting for review', 'value': str(n), 'detail': 'over 48 h',
                'count': n,
                'action': {'label': 'Review posts', 'href': '/planner/'},
            })
    except Exception:
        pass

    # 5. Planned items whose date passed by more than 6 hours IST and not posted/skipped
    try:
        missed = []
        for it in plan_items or ():
            if it.get('status') in ('posted', 'skipped'):
                continue
            d = _date(it.get('date'))
            if d is None:
                continue
            end_grace_ist = datetime(d.year, d.month, d.day, tzinfo=IST) + timedelta(days=1, hours=6)
            if now_ist > end_grace_ist:
                missed.append(it)
        if missed:
            n = len(missed)
            items.append({
                'id': 'plan_missed',
                'kind': 'plan_missed',
                'severity': 'warn',
                'title': f"{n} planned {_plural(n, 'post')} missed",
                'label': 'Planned posts missed', 'value': str(n), 'detail': 'not live on their day',
                'count': n,
                'action': {'label': 'Open planner', 'href': '/planner/'},
            })
    except Exception:
        pass

    # 6. Unseen alerts (competitors / workspace alerts)
    try:
        unseen = [a for a in (alerts or ()) if a.get('seen_at') is None]
        if unseen:
            n = len(unseen)
            items.append({
                'id': 'alerts_unseen',
                'kind': 'alerts_unseen',
                'severity': 'warn',
                'title': f"{n} unseen competitor {_plural(n, 'alert')}",
                'label': 'Competitor alerts', 'value': str(n), 'detail': 'unseen',
                'count': n,
                'action': {'label': 'View alerts', 'href': '/competitors/'},
            })
    except Exception:
        pass

    # 7. Influencer lookups >= 80% of monthly limit
    try:
        if lookups and lookups.get('limit'):
            used_n = int(lookups.get('used') or 0)
            limit_n = int(lookups['limit'])
            if limit_n > 0 and used_n >= 0.8 * limit_n:
                pct = round(used_n / limit_n * 100)
                items.append({
                    'id': 'lookups_high',
                    'kind': 'lookups_high',
                    'severity': 'warn',
                    'title': f"Creator lookups at {pct}% ({used_n} of {limit_n})",
                    'label': 'Creator lookups', 'value': f"{pct}%", 'detail': f"{used_n} of {limit_n} this month",
                    'progress': round(used_n / limit_n, 3),
                    'count': 1,
                    'action': {'label': 'View usage', 'href': '/discover/'},
                })
    except Exception:
        pass

    # 8. People waiting for an answer, while Instagram still allows one
    try:
        n, soon = int((chats or {}).get('waiting') or 0), int((chats or {}).get('closing') or 0)
        if n > 0:
            items.append({
                'id': 'chats_waiting', 'kind': 'chats_waiting', 'severity': 'warn',
                'title': f"{n} {_plural(n, 'chat')} waiting for a reply" + (f", {soon} closing within 3 h" if soon else ''),
                'label': 'Chats waiting', 'value': str(n), 'detail': f"{soon} close within 3 h" if soon else 'inside the 24 h window',
                'count': n,
                'action': {'label': 'Open inbox', 'href': '/automations/?tab=inbox'},
            })
    except Exception:
        pass

    # 9. Comments the shield suggests hiding
    try:
        n = int(flagged or 0)
        if n > 0:
            items.append({
                'id': 'comments_flagged', 'kind': 'comments_flagged', 'severity': 'warn',
                'title': f"{n} {_plural(n, 'comment')} suggested to hide",
                'label': 'Comments to check', 'value': str(n), 'detail': 'suggested to hide',
                'count': n,
                'action': {'label': 'Check comments', 'href': '/automations/?tab=comments'},
            })
    except Exception:
        pass

    # 10. Insights screenshots creators sent, not checked yet
    try:
        n = int((proofs or {}).get('n') or 0)
        if n > 0:
            items.append({
                'id': 'proofs_waiting', 'kind': 'proofs_waiting', 'severity': 'warn',
                'title': f"{n} {_plural(n, 'screenshot')} from creators to check",
                'label': 'Creator screenshots', 'value': str(n), 'detail': 'numbers to confirm',
                'count': n,
                'action': {'label': 'Check numbers', 'href': f"/campaigns/?id={proofs['campaign_id']}"},
            })
    except Exception:
        pass

    sev_rank = {'bad': 0, 'warn': 1}
    items.sort(key=lambda it: (sev_rank.get(it.get('severity'), 2), -(it.get('count') or 0), it.get('id') or ''))
    return {'count': sum(int(it.get('count') or 0) for it in items), 'items': items}


def _safe(fn, default=None):
    try:
        return fn()
    except Exception:
        return default


@bp.get('/api/attention')
def get_attention():
    ws = g.ws
    dm_failed_rows = _safe(lambda: rows(
        "select error_code, error_subcode, count(*) as count, max(reason) as sample_reason "
        "from dm_log where workspace_id = ? and status = 'failed' and at > now() - interval '24 hours' "
        "group by error_code, error_subcode", (ws,)), [])
    paused_rows = _safe(lambda: rows(
        "select g.ig_user_id, g.pause_reason, g.paused_until, a.username "
        "from account_guard g left join ig_accounts a on a.workspace_id = g.workspace_id and a.ig_user_id = g.ig_user_id "
        "where g.workspace_id = ? and g.paused_until > now()", (ws,)), [])
    accounts = _safe(lambda: rows(
        "select ig_user_id, username, status, scopes, token_expires_at "
        "from ig_accounts where workspace_id = ?", (ws,)), [])
    plan_items = _safe(lambda: rows(
        "select id, date, time_ist, format, status, title, updated_at "
        "from plan_items where workspace_id = ? and status not in ('posted', 'skipped')", (ws,)), [])
    alerts = _safe(lambda: rows(
        "select id, module, kind, subject, title, seen_at "
        "from alerts where workspace_id = ? and seen_at is null", (ws,)), [])
    lookups = _safe(lambda: {'used': influencers.used(ws), 'limit': influencers.quota()}, None)
    chats = _safe(lambda: row(
        "select count(*) as waiting, count(*) filter (where last_inbound_at < now() - interval '21 hours') as closing from contacts "
        "where workspace_id = ? and done_at is null and last_from = 'them' and last_at is not null and last_inbound_at > now() - interval '24 hours'", (ws,)), None)
    flagged = (_safe(lambda: row("select count(*) as n from comment_flags where workspace_id = ? and status = 'suggested'", (ws,)), None) or {}).get('n')
    return jsonify(build_attention(
        chats=chats,
        flagged=flagged,
        proofs=_safe(lambda: row("select count(*) as n, min(d.campaign_id) as campaign_id from campaign_proofs p join inf_deliverables d on d.id = p.deliverable_id where p.workspace_id = ? and p.status = 'new'", (ws,)), None),
        dm_failed_rows=dm_failed_rows,
        paused_rows=paused_rows,
        plan_items=plan_items,
        alerts=alerts,
        lookups=lookups,
        accounts=accounts,
    ))


def _test():
    now = datetime(2026, 12, 21, 10, 15, tzinfo=IST)
    now_utc = now.astimezone(timezone.utc)

    # 1. FX1 scenario -> bell count == 6
    fx_res = build_attention(
        dm_failed_rows=[
            {'error_code': 200, 'error_subcode': 2534041, 'count': 1, 'sample_reason': 'Permissions error'},
            {'error_code': 100, 'error_subcode': 2534001, 'count': 5, 'sample_reason': 'skip'},
        ],
        plan_items=[
            {'id': 1, 'date': date(2026, 12, 16), 'status': 'approved', 'updated_at': now_utc - timedelta(hours=12)},
            {'id': 2, 'date': date(2026, 12, 22), 'status': 'in_review', 'updated_at': now_utc - timedelta(hours=54)},
            {'id': 3, 'date': date(2026, 12, 23), 'status': 'changes', 'updated_at': now_utc - timedelta(hours=60)},
        ],
        alerts=[{'id': 10, 'seen_at': None}, {'id': 11, 'seen_at': now_utc}],
        lookups={'used': 262, 'limit': 300},
        now=now,
    )
    assert fx_res['count'] == 6, fx_res
    assert fx_res['items'][0]['severity'] == 'bad' and fx_res['items'][0]['kind'] == 'dm_failed'
    assert [it['kind'] for it in fx_res['items']] == ['dm_failed', 'plan_stuck', 'alerts_unseen', 'lookups_high', 'plan_missed'], fx_res
    assert all(it['action']['href'].startswith('/') and it['action']['href'].endswith('/') for it in fx_res['items'])

    # 2. Ordering: bad before warn, then descending count; paused + expired account
    res = build_attention(
        dm_failed_rows=[
            {'error_code': 200, 'error_subcode': 2534041, 'count': 3, 'sample_reason': 'Permissions error'},
            {'error_code': 190, 'error_subcode': None, 'count': 1, 'sample_reason': 'Token expired'},
        ],
        paused_rows=[
            {'ig_user_id': '1', 'username': 'brand.a', 'paused_until': now_utc + timedelta(hours=4)},
            {'ig_user_id': '2', 'username': 'brand.b', 'paused_until': now_utc - timedelta(hours=1)},
        ],
        accounts=[
            {'ig_user_id': '3', 'username': 'brand.c', 'status': 'expired', 'scopes': 'webhooks:on'},
            {'ig_user_id': '1', 'username': 'brand.a', 'status': 'active', 'scopes': 'webhooks:on'},
        ],
        plan_items=[
            {'id': 4, 'date': date(2026, 12, 20), 'status': 'draft', 'updated_at': now_utc - timedelta(hours=10)},
            {'id': 5, 'date': date(2026, 12, 21), 'status': 'approved', 'updated_at': now_utc - timedelta(hours=2)},
            {'id': 6, 'date': date(2026, 12, 10), 'status': 'posted', 'updated_at': now_utc - timedelta(hours=100)},
        ],
        lookups={'used': 200, 'limit': 300},  # < 80%, should not trigger
        now=now,
    )
    assert res['count'] == 7, res
    sevs = [it['severity'] for it in res['items']]
    assert sevs == ['bad', 'bad', 'bad', 'bad', 'warn'], sevs
    assert res['items'][0]['count'] == 3
    assert 'lookups_high' not in [it['kind'] for it in res['items']]

    # 3. 6-hour IST grace period check
    grace_ok = build_attention(plan_items=[{'id': 7, 'date': date(2026, 12, 20), 'status': 'approved'}],
                               now=datetime(2026, 12, 21, 5, 30, tzinfo=IST))
    grace_past = build_attention(plan_items=[{'id': 7, 'date': date(2026, 12, 20), 'status': 'approved'}],
                                 now=datetime(2026, 12, 21, 6, 30, tzinfo=IST))
    assert grace_ok['count'] == 0 and grace_past['count'] == 1

    # 4. Never raises on malformed inputs
    safe_res = build_attention(dm_failed_rows=['bad'], paused_rows='bad', plan_items=['bad'],
                               alerts=[{'id': 1, 'seen_at': None}], lookups='bad', accounts='bad', now=now)
    assert safe_res['count'] == 1 and safe_res['items'][0]['kind'] == 'alerts_unseen'
    assert build_attention() == {'count': 0, 'items': []}
    w = build_attention(chats={'waiting': 3, 'closing': 1}, flagged=2)
    assert w['count'] == 5 and [i['kind'] for i in w['items']] == ['chats_waiting', 'comments_flagged'] and '1 close' in w['items'][0]['detail']
    assert build_attention(chats={'waiting': 0}, flagged=None)['count'] == 0
    assert build_attention(proofs={'n': 2, 'campaign_id': 7})['items'][0]['action']['href'] == '/campaigns/?id=7' and build_attention(proofs={'n': 0, 'campaign_id': None})['count'] == 0
    print('attention self-check OK')


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else print('usage: python -m modules.attention test')
