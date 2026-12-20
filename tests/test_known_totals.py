"""Known-totals verification against tests/fixtures/known_totals.json using modules.known."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from modules.known import funnel, pct_change, pp_change


def main():
    fx_path = ROOT / 'tests' / 'fixtures' / 'known_totals.json'
    fx = json.loads(fx_path.read_text(encoding='utf-8'))
    m = fx['metrics']
    exp = fx['expected']

    assert pct_change(m['reach_unique']['current'], m['reach_unique']['previous']) == exp['reach_pct'] == 17.6
    assert pct_change(m['followers']['current'], m['followers']['previous']) == exp['followers_pct'] == 4.9
    assert pct_change(m['profile_visits']['current'], m['profile_visits']['previous']) == exp['profile_visits_pct'] == -9.8
    assert pct_change(m['posts_in_range']['current'], m['posts_in_range']['previous']) == exp['posts_pct'] == 28.6
    assert pp_change(m['engagement_on_reach_pct']['current'], m['engagement_on_reach_pct']['previous']) == exp['engagement_on_reach_pp'] == 0.7

    # Base under 5 returns None so UI renders 'was 1' instead of a misleading percent
    sr = fx['story_reply_rule']
    assert pct_change(sr['messages']['current'], sr['messages']['previous']) is None
    assert pct_change(0, 4) is None
    assert pct_change(10, 5) == 100.0

    f = funnel(fx['comment_link_rule']['funnel'])
    assert f['counts'] == exp['funnel_counts'] == [420, 260, 180, 64]
    assert f['pct_of_first'] == exp['funnel_pct_of_first'] == [100, 62, 43, 15]
    assert f['drops'] == exp['funnel_drops'] == [-38, -31, -64]
    assert f['worst_drop_index'] == exp['worst_drop_index'] == 3

    lu = fx['lookups']
    assert round(lu['used'] / lu['limit'] * 100) == exp['lookups_pct'] == 87

    att = fx['attention']
    bell_total = (
        sum(x['count'] for x in att['failed_dm_24h'])
        + len(att['planned_reel_missed'])
        + len(att['items_in_review_over_48h'])
        + len(att['unseen_competitor_alerts'])
        + (1 if lu['used'] / lu['limit'] >= 0.8 else 0)
    )
    assert bell_total == exp['bell_count'] == 6
    print('known_totals test OK')


if __name__ == '__main__':
    main()
