"""Winning formula (what works on an account) + content calendar (plan saved here, checked against what was posted).
Read-only on Instagram: nothing here posts. The client posts; the next check matches plan vs live posts.

CLI:
  python planner.py test
  python planner.py formula <handle>
"""
import json, re, statistics as st, sys
from collections import Counter
from datetime import date, datetime
import audit, engine

FORMATS = ('reel', 'carousel', 'photo', 'story')
WEEKEND = {5, 6}


# ---------- winning formula ----------
def hook_of(caption):
    first = (caption or '').strip().split('\n')[0].strip()
    m = re.match(r'(.{10,120}?[.!?])(\s|$)', first)
    return (m[1] if m else first[:120]).strip()


def features_of(p):
    cap = p.get('caption') or ''
    hook = hook_of(cap)
    t = audit.ist(p['ts'])
    n = len(cap)
    return {
        'format': p['kind'],
        'time_ist': audit.BLOCKS[t.hour // 3],
        'day': 'weekend' if t.weekday() in WEEKEND else 'weekday',
        'caption': 'short (<100)' if n < 100 else 'medium (100-500)' if n <= 500 else 'long (500+)',
        'hook_question': '?' in hook,
        'hook_number': bool(re.search(r'\d', hook)),
        'hook_you': bool(re.search(r'\b(you|your|aap|aapka|aapki|tum|tumhara)\b', hook.lower())),
        'hook_short (<=8 words)': 0 < len(hook.split()) <= 8,
        'cta_in_caption': any(re.search(rf'\b{c}', cap.lower()) for c in audit.CTA),
        'collab_or_mention': bool(p.get('mentions')),
        'sponsored': bool(p.get('sponsored')),
        'hashtags': len(re.findall(r'#\w+', cap)),
        'caption_chars': n,
        'hook': hook,
    }


def relative(posts, key):
    """Score each post against its own month's median, so a growing account's old posts aren't unfairly low."""
    months = {}
    for p in posts:
        if p.get(key):
            months.setdefault(p['date'][:7], []).append(p[key])
    meds = {k: st.median(v) for k, v in months.items()}
    return [(p, p[key] / meds[p['date'][:7]]) for p in posts if p.get(key) and meds.get(p['date'][:7])]


def compare_groups(top, bottom):
    pats = []
    keys = [k for k in top[0][1] if k not in ('hook', 'hashtags', 'caption_chars')]
    for k in keys:
        vals = {f[k] for _, f in top + bottom}
        for v in vals:
            if v is False:
                continue
            a = sum(f[k] == v for _, f in top) / len(top)
            b = sum(f[k] == v for _, f in bottom) / len(bottom)
            label = k if v is True else f'{k}: {v}'
            pats.append({'pattern': label, 'top_pct': round(a * 100), 'bottom_pct': round(b * 100), 'lift': round((a - b) * 100)})
    pats.sort(key=lambda x: -abs(x['lift']))
    num = {k: {'top_median': st.median([f[k] for _, f in top]), 'bottom_median': st.median([f[k] for _, f in bottom])} for k in ('hashtags', 'caption_chars')}
    return [p for p in pats if abs(p['lift']) >= 15][:12], num


def formula(handle, mf=None):
    """Top vs bottom posts by engagement relative to their month. Needs ~15 settled posts."""
    u = audit.clean(handle)
    if mf is None:
        raw = engine.fetch_all(u, audit.A['max_posts'], 30, 24)
        if 'error' in raw:
            return {'error': f"@{u}: {raw['error'].get('message')}"}
        mf = engine.metrics(raw)
    settled = [p for p in mf['posts'] if p['age_h'] >= engine.FRESH_HOURS and p.get('ts')]
    scored = sorted(relative(settled, 'er'), key=lambda x: -x[1])
    if len(scored) < 15:
        return {'username': u, 'error': f'Only {len(scored)} settled posts with engagement; need about 15 for a reliable formula.'}
    n = max(3, len(scored) // 10) if len(scored) >= 30 else len(scored) // 3
    top = [(p, features_of(p)) for p, _ in scored[:n]]
    bottom = [(p, features_of(p)) for p, _ in scored[-n:]]
    rel = dict((p['id'], r) for p, r in scored)
    pats, num = compare_groups(top, bottom)
    ex = lambda p, f: {'date': p['date'], 'format': p['kind'], 'hook': f['hook'], 'er_pct': audit.pct(p['er']), 'vs_month': round(rel[p['id']], 2),
                       'views': p.get('views'), 'url': p.get('url')}
    reels = sorted(relative([p for p in settled if p['kind'] == 'reel'], 'views'), key=lambda x: -x[1])
    recipe = [f"{p['pattern']} ({p['top_pct']}% of top posts vs {p['bottom_pct']}% of weakest)" for p in pats if p['lift'] > 0][:5]
    avoid = [f"{p['pattern']} ({p['bottom_pct']}% of weakest vs {p['top_pct']}% of top)" for p in pats if p['lift'] < 0][:3]
    return {'username': u, 'posts_analysed': len(scored), 'group_size': n,
            'method': f'Top {n} vs bottom {n} posts by engagement relative to the median of their own month (fair on growing accounts).',
            'recipe': recipe, 'avoid': avoid, 'patterns': pats, 'numbers': num,
            'best_times_ist_top_posts': [{'block_ist': k, 'top_posts': v} for k, v in Counter(f['time_ist'] for _, f in top).most_common(3)],
            'top_examples': [ex(p, f) for p, f in top[:8]], 'weakest_examples': [ex(p, f) for p, f in bottom[:5]],
            'top_reels_by_views': [{'date': p['date'], 'hook': hook_of(p.get('caption')), 'views': p['views'], 'vs_month': round(r, 2), 'url': p.get('url')} for p, r in reels[:5]],
            'chart': {'id': 'winning_patterns', 'title': 'What top posts do differently (% of top vs weakest posts)', 'rows': pats},
            'next': 'Use recipe + top_examples hooks + research (festivals, trends) to write the content calendar, then save_content_plan.'}


# ---------- content calendar ----------
def _client(handle, ws=1):
    cl = audit.client(handle, ws)
    if not cl:
        raise ValueError(f'@{audit.clean(handle)} is not a client. Use add_client first.')
    return cl


def save_plan(handle, posts, replace=False, ws=1):
    """posts: list of {date: YYYY-MM-DD, format, topic, hook, caption, hashtags, cta, notes}."""
    cl = _client(handle, ws)
    if isinstance(posts, str):
        posts = json.loads(posts)
    rows, warn = [], []
    for i, p in enumerate(posts):
        try:
            d = date.fromisoformat(str(p['date'])[:10]).isoformat()
        except (KeyError, ValueError):
            return {'error': f'post {i + 1}: date must be YYYY-MM-DD'}
        fmt = (p.get('format') or 'reel').lower().rstrip('s')
        if fmt not in FORMATS:
            return {'error': f'post {i + 1}: format must be one of {FORMATS}'}
        tags = p.get('hashtags') or ''
        tags = ' '.join(tags) if isinstance(tags, list) else tags
        if len(re.findall(r'#?\w+', tags)) > audit.A['hashtag_max']:
            warn.append(f"{d}: more than {audit.A['hashtag_max']} hashtags (Instagram cap)")
        rows.append([d, fmt, p.get('topic') or '', p.get('hook') or '', p.get('caption') or '', tags, p.get('cta') or '', p.get('notes') or ''])
    if not rows:
        return {'error': 'no posts given'}
    c = engine.db()
    if replace:
        c.execute('delete from client_calendar where workspace_id=? and username=? and date between ? and ?', (ws, cl['username'], min(r[0] for r in rows), max(r[0] for r in rows)))
    used = Counter()
    for d, *_ in rows:  # next free slot per day
        used[d] = used[d] or max([i for (i,) in c.execute('select idx from client_calendar where workspace_id=? and username=? and date=?', (ws, cl['username'], d))] or [0])
    for r in rows:
        used[r[0]] += 1
        c.execute('insert into client_calendar (workspace_id, username, date, idx, format, topic, hook, caption, hashtags, cta, notes, created) '
                  'values (?,?,?,?,?,?,?,?,?,?,?,?)', (ws, cl['username'], r[0], used[r[0]], *r[1:], engine.now_iso()))
    c.commit()
    return {'username': cl['username'], 'saved': len(rows), 'from': min(r[0] for r in rows), 'to': max(r[0] for r in rows), 'warnings': warn,
            'note': 'Flowingo never posts. The client posts; content_plan later checks what went live and how it did.'}


def clear_plan(handle, date_from, date_to='', ws=1):
    cl = _client(handle, ws)
    c = engine.db()
    c.execute('delete from client_calendar where workspace_id=? and username=? and date between ? and ?', (ws, cl['username'], date_from, date_to or date_from))
    c.commit()
    return {'username': cl['username'], 'cleared': [date_from, date_to or date_from]}


def match(plan, posts, today):
    """Planned item -> live post of the same format within +/-1 day (IST). Stories can't be checked (API)."""
    used, out = set(), []
    for it in plan:
        d = date.fromisoformat(it['date'])
        hit = None
        if it['format'] != 'story':
            for p in posts:
                pd = audit.ist(p['ts']).date()
                if p['id'] not in used and abs((pd - d).days) <= 1 and p['kind'] == it['format']:
                    hit = p
                    break
        if hit:
            used.add(hit['id'])
            status = 'posted'
        elif it['format'] == 'story':
            status = 'unverifiable (stories not in API)'
        else:
            status = 'planned' if d >= today else 'missed'
        out.append({**it, 'status': status, 'live': {k: hit.get(k) for k in ('date', 'kind', 'er', 'likes', 'comments', 'views', 'url')} if hit else None})
    return out, used


def plan_status(handle, month='', ws=1):
    """Plan for a month (YYYY-MM, default current) matched against live posts, with adherence and planned-vs-unplanned performance."""
    cl = _client(handle, ws)
    month = month or datetime.now(audit.account.IST).strftime('%Y-%m')
    cols = ['date', 'idx', 'format', 'topic', 'hook', 'caption', 'hashtags', 'cta', 'notes']
    plan = [dict(zip(cols, r)) for r in engine.db().execute(
        f"select {', '.join(cols)} from client_calendar where workspace_id=? and username=? and date like ? order by date, idx", (ws, cl['username'], month + '%'))]
    if not plan:
        return {'username': cl['username'], 'month': month, 'plan': [], 'note': 'No plan saved for this month. Run winning_formula, then save_content_plan.'}
    raw = engine.fetch_all(cl['username'], 100, budget_s=20, max_age_h=3)  # one call: the newest 100 posts cover a month
    if 'error' in raw:
        return {'error': raw['error'].get('message')}
    posts = engine.metrics(raw)['posts']
    today = datetime.now(audit.account.IST).date()
    items, used = match(plan, posts, today)
    due = [i for i in items if i['status'] in ('posted', 'missed')]
    in_month = [p for p in posts if p['date'][:7] == month and p['age_h'] >= engine.FRESH_HOURS and p['er'] is not None]
    med = lambda xs: audit.pct(st.median(xs)) if xs else None
    planned_er = med([p['er'] for p in in_month if p['id'] in used])
    other_er = med([p['er'] for p in in_month if p['id'] not in used])
    weeks = {}
    for i in items:
        w = date.fromisoformat(i['date']).isocalendar()
        r = weeks.setdefault(f'W{w[1]}', {'week': f'W{w[1]}', 'planned': 0, 'posted': 0, 'missed': 0})
        r['planned'] += 1
        r['posted'] += i['status'] == 'posted'
        r['missed'] += i['status'] == 'missed'
    return {'username': cl['username'], 'month': month, 'planned': len(items),
            'posted': sum(i['status'] == 'posted' for i in items), 'missed': sum(i['status'] == 'missed' for i in items),
            'upcoming': sum(i['status'] == 'planned' for i in items),
            'adherence_pct': round(100 * sum(i['status'] == 'posted' for i in due) / len(due)) if due else None,
            'unplanned_posts_this_month': len([p for p in posts if p['date'][:7] == month and p['id'] not in used]),
            'er_planned_posts_pct': planned_er, 'er_unplanned_posts_pct': other_er,
            'items': items, 'chart': {'id': 'plan_vs_posted', 'title': f'Planned vs posted per week, {month}', 'rows': list(weeks.values())}}


def _test():
    assert hook_of('Ye 3 galtiyan mat karna! Baaki caption\nline 2') == 'Ye 3 galtiyan mat karna!'
    assert hook_of('') == ''
    p = {'kind': 'reel', 'ts': '2026-12-06T13:00:00+0000', 'caption': 'Kya aap jaante ho? Shop now #a #b', 'mentions': ['x']}
    f = features_of(p)
    assert f['day'] == 'weekend' and f['time_ist'] == '18-21' and f['hook_question'] and f['hook_you'] and f['cta_in_caption'] and f['hashtags'] == 2, f
    rel = relative([{'date': '2026-11-01', 'er': 0.02}, {'date': '2026-11-02', 'er': 0.04}, {'date': '2026-12-01', 'er': 0.01}], 'er')
    assert [round(r, 2) for _, r in rel] == [0.67, 1.33, 1.0]
    top = [({}, {'format': 'reel', 'hook_question': True, 'hook': '', 'hashtags': 2, 'caption_chars': 50})] * 3
    bot = [({}, {'format': 'photo', 'hook_question': False, 'hook': '', 'hashtags': 9, 'caption_chars': 20})] * 3
    pats, num = compare_groups(top, bot)
    assert {'pattern': 'format: reel', 'top_pct': 100, 'bottom_pct': 0, 'lift': 100} in pats and num['hashtags']['bottom_median'] == 9
    posts = [{'id': '1', 'kind': 'reel', 'ts': '2026-12-02T05:00:00+0000', 'er': 0.01}, {'id': '2', 'kind': 'photo', 'ts': '2026-12-03T05:00:00+0000', 'er': 0.02}]
    plan = [{'date': '2026-12-01', 'format': 'reel'}, {'date': '2026-12-03', 'format': 'carousel'}, {'date': '2026-12-20', 'format': 'reel'}, {'date': '2026-12-05', 'format': 'story'}]
    items, used = match(plan, posts, date(2026, 12, 10))
    assert [i['status'] for i in items] == ['posted', 'missed', 'planned', 'unverifiable (stories not in API)'] and used == {'1'}, items
    print('planner self-check OK')


if __name__ == '__main__':
    cmd, args = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ('test', [])
    if cmd == 'test': _test()
    elif cmd == 'formula':
        r = formula(args[0])
        print(json.dumps({k: r.get(k) for k in ('posts_analysed', 'method', 'recipe', 'avoid', 'numbers', 'best_times_ist_top_posts', 'error')}, indent=1, ensure_ascii=False))
