"""Pure known-totals math helpers shared between backend tests and API responses."""


def pct_change(cur, prev, min_base=5, decimals=1):
    """Percent change from prev to cur; returns None when prev is missing or < min_base so UI shows 'was N'."""
    if cur is None or prev is None or prev < min_base:
        return None
    return round((cur - prev) / prev * 100, decimals)


def pp_change(cur, prev, decimals=1):
    """Percentage-point difference (for rates such as engagement on reach)."""
    if cur is None or prev is None:
        return None
    return round(cur - prev, decimals)


def _step_pair(item, idx):
    if isinstance(item, dict):
        return str(item.get('label') or f'Step {idx + 1}'), int(item.get('count') or 0)
    if isinstance(item, (tuple, list)) and len(item) >= 2:
        return str(item[0]), int(item[1] or 0)
    return f'Step {idx + 1}', int(item or 0)


def funnel(steps):
    """Compute step counts, percent of step 1, and drop percent between consecutive steps."""
    parsed = [_step_pair(s, i) for i, s in enumerate(steps or ())]
    if not parsed:
        return {'steps': [], 'counts': [], 'pct_of_first': [], 'drops': [], 'worst_drop_index': None}
    first = parsed[0][1]
    out_steps, counts, pcts, drops = [], [], [], []
    prev_cnt = None
    worst_idx, worst_val = None, 0
    for i, (label, cnt) in enumerate(parsed):
        p1 = round(cnt / first * 100) if first > 0 else 0
        drop = None if i == 0 or not prev_cnt else round((cnt - prev_cnt) / prev_cnt * 100)
        out_steps.append({'label': label, 'count': cnt, 'pct_of_first': p1, 'drop_pct': drop})
        counts.append(cnt)
        pcts.append(p1)
        if i > 0:
            drops.append(drop)
            if drop is not None and drop < worst_val:
                worst_val = drop
                worst_idx = i
        prev_cnt = cnt
    return {
        'steps': out_steps,
        'counts': counts,
        'pct_of_first': pcts,
        'drops': drops,
        'worst_drop_index': worst_idx,
    }
