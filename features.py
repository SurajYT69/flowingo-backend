"""Derived features from stored creator data. No API calls here.
risk()      fake-follower risk band from public signals (signals, not proof)
collabs()   brands/accounts a creator tags, sponsored first
language()  caption languages from Unicode script + Hinglish word list
city_tier() tier-1 / tier-2 cities found in bio and captions
cost()      estimated cost per post range (INR) from config.json assumptions
snowball()  handles tagged by saved creators that are not saved yet
Run: python features.py  (self-check)
"""
import json, re, statistics as st
from pathlib import Path

CFG = json.loads((Path(__file__).parent / 'config.json').read_text())
MENTION = re.compile(r'(?<![\w.])@([a-z0-9._]{2,30})(?<!\.)', re.I)
SCRIPTS = {  # Unicode blocks
    'hindi/marathi': (0x0900, 0x097F), 'bengali': (0x0980, 0x09FF), 'punjabi': (0x0A00, 0x0A7F),
    'gujarati': (0x0A80, 0x0AFF), 'odia': (0x0B00, 0x0B7F), 'tamil': (0x0B80, 0x0BFF), 'telugu': (0x0C00, 0x0C7F),
    'kannada': (0x0C80, 0x0CFF), 'malayalam': (0x0D00, 0x0D7F), 'urdu': (0x0600, 0x06FF),
}
HINGLISH = {'hai', 'hain', 'kya', 'nahi', 'nahin', 'bhai', 'yaar', 'aur', 'mera', 'meri', 'tum', 'aap', 'kaise', 'kyun',
            'bahut', 'accha', 'acha', 'kar', 'karo', 'wala', 'wali', 'dekho', 'sabse', 'abhi', 'kuch', 'toh', 'bhi', 'ke', 'ki'}
TIER1 = ['mumbai', 'delhi', 'new delhi', 'bangalore', 'bengaluru', 'hyderabad', 'chennai', 'kolkata', 'pune', 'ahmedabad', 'gurgaon', 'gurugram', 'noida']
TIER2 = ['jaipur', 'lucknow', 'indore', 'chandigarh', 'surat', 'nagpur', 'bhopal', 'kochi', 'coimbatore', 'vadodara', 'patna',
         'ludhiana', 'goa', 'visakhapatnam', 'vizag', 'bhubaneswar', 'dehradun', 'ranchi', 'guwahati', 'mysore', 'mysuru',
         'kanpur', 'agra', 'varanasi', 'amritsar', 'rajkot', 'madurai', 'nashik', 'udaipur', 'jodhpur', 'raipur', 'thiruvananthapuram']


def tier(followers):
    for name, (lo, hi) in CFG['tiers'].items():
        if lo <= (followers or 0) < hi:
            return name
    return 'tiny'


def risk(m, history=()):
    """Score 0-100 from public signals. Returns band low/medium/high/unknown with plain reasons."""
    posts = [p for p in m.get('posts', []) if p.get('age_h', 0) >= 48]
    F = m.get('followers') or 0
    if F < CFG['min_reliable_followers'] or len(posts) < 6:
        return {'band': 'unknown', 'score': None, 'reasons': ['Not enough followers or posts to judge']}
    reasons, score = [], 0
    exp = CFG['expected_er_by_tier'].get(tier(F))
    er = m.get('er_median')
    if m.get('likes_hidden'):
        reasons.append('Hides like counts, so engagement cannot be checked')
    elif exp and er is not None and er < exp * 0.25:
        score += 35; reasons.append(f'Engagement {er:.2%} is far below the ~{exp:.1%} typical for this size')
    elif exp and er is not None and er < exp * 0.5:
        score += 15; reasons.append(f'Engagement {er:.2%} is below the ~{exp:.1%} typical for this size')
    likes = [p['likes'] for p in posts if p.get('likes')]
    comments = [p['comments'] or 0 for p in posts if p.get('likes')]
    if likes and st.median(likes) > 50:
        ratio = st.median(comments) / st.median(likes)
        if ratio < 0.002: score += 15; reasons.append('Almost no comments compared with likes')
        elif ratio > 0.25: score += 10; reasons.append('Unusually many comments per like, possible comment groups')
    lv = [p['likes'] / p['views'] for p in posts if p.get('views') and p.get('likes')]
    if len(lv) >= 3 and st.median(lv) < 0.005:
        score += 15; reasons.append('Views far above likes on reels, possible bought views')
    if (m.get('following') or 0) > F * 0.6 and F > 5000:
        score += 15; reasons.append('Follows a large share of its own follower count')
    hs = sorted(history, key=lambda h: h['date'])
    for a, b in zip(hs, hs[1:]):
        if a['followers'] and (b['followers'] - a['followers']) / a['followers'] > 0.2:
            score += 25; reasons.append(f"Followers jumped {((b['followers'] - a['followers']) / a['followers']):.0%} between {a['date']} and {b['date']}"); break
    if len(posts) < 10:
        reasons.append(f'Based on only {len(posts)} settled posts')
    score = min(score, 100)
    band = 'low' if score < 20 else 'medium' if score < 45 else 'high'
    if not [r for r in reasons if not r.startswith('Based on')]:
        reasons.insert(0, 'No warning signs in public numbers')
    return {'band': band, 'score': score, 'reasons': reasons}


CUES = {'by', 'custom', 'wearing', 'wears', 'wore', 'from', 'with', 'x', 'ft', 'feat', 'featuring', 'styled', 'styling', 'stylist',
        'makeup', 'mua', 'hair', 'outfit', 'jewellery', 'jewelry', 'earrings', 'bag', 'shoes', 'saree', 'lehenga', 'dress', 'shot',
        'dop', 'edit', 'edited', 'collab', 'partner', 'partnered', 'thanks', 'thank', 'courtesy', 'venue', 'decor', 'photography', 'video'}
COMMON = {'today', 'outfit', 'custom', 'beautiful', 'amazing', 'wedding', 'tonight', 'morning', 'evening', 'weekend', 'favourite',
          'favorite', 'something', 'everyone', 'everything', 'because', 'actually', 'finally', 'literally', 'happened', 'birthday',
          'thanks', 'thankyou', 'reels', 'instagram', 'collection', 'available', 'shopping', 'bitches', 'already', 'pictures'}
TOKEN = re.compile(r"(#?)([a-z0-9][a-z0-9._]*[a-z0-9])")
SUFFIXES = ('official', 'india', 'store', 'studio', 'studios', 'makeup', 'mua', 'hair', 'jewels', 'jewellery', 'jewelry', 'label',
            'couture', 'beauty', 'skincare', 'foods', 'kitchen', 'cafe', 'films', 'media', 'designs', 'creations', 'clothing',
            'boutique', 'wear', 'fashion', 'hq', 'world', 'club', 'co', 'by', 'stylist', 'styling', 'photography', 'events')
PREFIXES = ('shop', 'the', 'houseof', 'by', 'team', 'wearethe', 'its', 'iam')
TLDS = ('.com', '.in', '.co', '.org', '.net', '.io', '.shop', '.store', '.app', '.me')


def handles(caption):
    """Instagram's API strips '@' from captions, so credits arrive as plain words ('outfit is custom jigarmaliofficial').
    Accept: real @x; words with a dot/underscore/digit (not hashtags, not multi-part web addresses); long words after a
    credit cue that look like brand handles (suffix/prefix). Unverified until fetched."""
    cap = (caption or '').lower()
    found = [h.lower() for h in MENTION.findall(cap)]
    toks = TOKEN.findall(cap)
    words = [w for _, w in toks]
    for i, (hashed, w) in enumerate(toks):
        if hashed or w.startswith(('http', 'www')) or len(w) > 30:
            continue
        if w.count('.') >= 2 and w.endswith(TLDS) or '..' in w or re.search(r'\.(mp4|mov|jpg|jpeg|png|gif|pdf)$', w):
            continue  # web addresses, ellipses, file names
        if w in SUFFIXES or w in PREFIXES or w in COMMON:
            continue
        shaped = len(w) >= 5 and re.search(r'[._\d]', w) and re.search(r'[a-z]{3}', w) and not re.fullmatch(r'[\d.]+[a-z]{0,2}', w)
        brandish = len(w) >= 8 and w not in COMMON and (w.endswith(SUFFIXES) or w.startswith(PREFIXES))
        cued = i > 0 and words[i - 1] in CUES or (i > 1 and words[i - 2] in CUES)
        if shaped or (brandish and cued):
            found.append(w)
    return list(dict.fromkeys(found))


def same_account(a, b):
    norm = lambda s: re.sub(r'[._]', '', s.lower())
    return norm(a) == norm(b) or norm(a).startswith(norm(b)) and len(norm(b)) >= 6


def collabs(m, self_handle=''):
    agg = {}
    for p in m.get('posts', []):
        for h in set(p.get('mentions') or handles(p.get('caption') or '')):
            h = h.lower()
            if self_handle and same_account(h, self_handle):
                continue
            a = agg.setdefault(h, {'handle': h, 'posts': 0, 'sponsored': 0, 'last': p['date']})
            a['posts'] += 1
            a['sponsored'] += bool(p.get('sponsored'))
            a['last'] = max(a['last'], p['date'])
    return sorted(agg.values(), key=lambda a: (-a['sponsored'], -a['posts'], a['handle']))[:15]


def language(text):
    counts = {k: 0 for k in SCRIPTS}
    latin = 0
    for ch in text:
        o = ord(ch)
        if ch.isascii() and ch.isalpha():
            latin += 1
            continue
        for k, (lo, hi) in SCRIPTS.items():
            if lo <= o <= hi:
                counts[k] += 1
                break
    total = latin + sum(counts.values()) or 1
    langs = [k for k, v in sorted(counts.items(), key=lambda x: -x[1]) if v / total > 0.08]
    words = re.findall(r'[a-z]+', text.lower())
    if words and sum(w in HINGLISH for w in words) / len(words) > 0.04:
        langs.append('hinglish')
    if latin / total > 0.3 and 'hinglish' not in langs:
        langs.append('english')
    return langs[:3]


def city_tier(text):
    t = text.lower()
    has = lambda c: re.search(rf'(?<![a-z]){re.escape(c)}(?![a-z])', t)
    c1, c2 = [c for c in TIER1 if has(c)], [c for c in TIER2 if has(c)]
    return {'tier1': c1, 'tier2': c2, 'tier': 'tier-2/3' if c2 and not c1 else 'tier-1' if c1 else None}


REGIONAL = {'bengali', 'punjabi', 'gujarati', 'odia', 'tamil', 'telugu', 'kannada', 'malayalam'}


def cost(m):
    """Per-reel fee estimate (INR) from reel views, tier rate, niche, engagement, city and language. See config cost_model."""
    cm, f = CFG['cost_model'], m.get('followers') or 0
    _, rate, floor, cap, share = next(b for b in cm['bands'] if f < b[0])
    views, why = m.get('views_median'), []
    if views:
        why.append(f'{int(views):,} median reel views')
    else:
        views = f * share
        why.append(f'no reel views, assumed {share:.0%} of followers')
    why.append(f'₹{rate}/1k views')
    mult = 1.0
    niche = next((n for n in m.get('niches') or [] if n in cm['niche']), None)  # primary niche
    if niche and cm['niche'][niche] != 1:
        mult *= cm['niche'][niche]; why.append(f'{niche} ×{cm["niche"][niche]}')
    exp, er = CFG['expected_er_by_tier'].get(tier(f), CFG['expected_er_by_tier']['nano']), m.get('er_median')
    if er:
        e = min(max(er / exp, cm['engagement_clamp'][0]), cm['engagement_clamp'][1])
        mult *= e; why.append(f'engagement ×{e:.2f}')
    if (m.get('city') or {}).get('tier') == 'tier-2/3':
        mult *= cm['tier23_city']; why.append(f'tier-2/3 city ×{cm["tier23_city"]}')
    if (m.get('languages') or [''])[0] in REGIONAL:
        mult *= cm['regional_language']; why.append(f'regional language ×{cm["regional_language"]}')
    mid = views / 1000 * rate * mult
    if mid < floor:
        mid = floor; why.append(f'tier minimum ₹{floor:,}')
    elif mid > cap:
        mid = cap; why.append(f'capped at tier rate-card ₹{cap:,}')
    r = lambda x: int(round(x / 500.0) * 500) if x >= 1000 else int(round(x, -2))
    low, high = r(mid * cm['range'][0]), r(mid * cm['range'][1])
    return {'low': low, 'high': high, 'small': high < 1000, 'basis': ', '.join(why),
            'note': 'Per reel, before agency fee. Usage rights, whitelisting, exclusivity extra. Rates in config.json cost_model'}


def snowball(creators):
    """creators: list of (username, metrics). Returns handles tagged by saved creators, ranked by how many tag them."""
    saved = {u.lower() for u, _ in creators}
    seen = {}
    for u, m in creators:
        for c in collabs(m, u):
            if c['handle'] in saved:
                continue
            s = seen.setdefault(c['handle'], {'handle': c['handle'], 'tagged_by': [], 'posts': 0, 'sponsored': 0})
            s['tagged_by'].append(u)
            s['posts'] += c['posts']
            s['sponsored'] += c['sponsored']
    return sorted(seen.values(), key=lambda s: (-len(s['tagged_by']), -s['posts']))[:100]


def emv(views, engagements):
    return int(views * CFG['emv_per_1000_views_inr'] / 1000 + engagements * CFG['emv_per_engagement_inr'])


if __name__ == '__main__':
    base = {'followers': 50000, 'following': 400, 'likes_hidden': False, 'views_median': 20000,
            'posts': [{'age_h': 100, 'likes': 1000, 'comments': 40, 'views': 20000, 'date': f'2026-11-{10 + i}',
                       'caption': 'with @nike #ad' if i < 3 else 'day out @friend_one', 'sponsored': i < 3} for i in range(12)]}
    base['er_median'] = 0.0208
    assert risk(base)['band'] == 'low', risk(base)
    bad = {**base, 'er_median': 0.002, 'following': 40000, 'posts': [{**p, 'likes': 100, 'comments': 0, 'views': 60000} for p in base['posts']]}
    rb = risk(bad, [{'date': '2026-11-01', 'followers': 30000}, {'date': '2026-11-05', 'followers': 50000}])
    assert rb['band'] == 'high' and rb['score'] >= 80, rb
    assert risk({**base, 'followers': 500})['band'] == 'unknown'
    cb = collabs(base, 'me')
    assert cb[0] == {'handle': 'nike', 'posts': 3, 'sponsored': 3, 'last': '2026-11-12'}, cb
    h = handles('get ready with me 💋 outfit is custom jigarmaliofficial bag is custom jigarmaliofficial earrings shopkitakaturi ishakhannamakeup kamysharmahair')
    assert h == ['jigarmaliofficial', 'shopkitakaturi', 'ishakhannamakeup'], h  # kamysharmahair: plain word, cue too far back
    assert handles('i become a garden fairy after 5pm & this is my date outfit at the fairy treehouse') == []
    assert handles('shot by the.wedding_story and edit by studio23') == ['the.wedding_story', 'studio23']
    assert handles('price 1.5k for 2.5L views #diwali2026 #bhaidooj2026 meal plan at forms.veganricha.com') == []
    assert handles('meeting with investors carefully at the airport') == []
    assert handles('dress from rubans.in') == ['rubans.in']
    assert same_account('thecustomizers.in', 'the.customizers.in')
    assert handles('2 years ago..life goes on, video experiences.mp4 by official jewellery') == []
    assert 'hindi/marathi' in language('आज का खाना बहुत अच्छा था') and 'hinglish' in language('bhai ye recipe bahut accha hai yaar')
    assert language('Morning routine and skincare tips')[0] == 'english'
    assert city_tier('Based in Indore, MP')['tier'] == 'tier-2/3' and city_tier('Mumbai | Jaipur')['tier'] == 'tier-1'
    cb0 = cost(base)  # micro, 20k views x ₹600/1k x engagement 0.0208/0.025=0.832 -> mid 9,984
    assert (cb0['low'], cb0['high']) == (6000, 18000) and 'engagement ×0.83' in cb0['basis'], cb0
    cf = cost({**base, 'niches': ['food', 'finance'], 'city': {'tier': 'tier-2/3'}, 'languages': ['tamil']})
    assert 'food ×0.9' in cf['basis'] and 'tier-2/3' in cf['basis'] and 'regional' in cf['basis'] and cf['high'] < cb0['high'], cf
    tiny = cost({'followers': 11, 'views_median': 300, 'er_median': 0.6})  # floor applies, engagement capped
    assert (tiny['low'], tiny['high']) == (900, 2500) and 'minimum' in tiny['basis'], tiny
    assert 'assumed 25%' in cost({'followers': 40000})['basis']
    big = cost({'followers': 20_000_000, 'views_median': 4_000_000})  # viral mega creator hits the card cap
    assert (big['low'], big['high']) == (900000, 2700000) and 'capped' in big['basis'], big
    sb = snowball([('a', base), ('b', base), ('nike', base)])
    assert sb[0]['handle'] == 'friend_one' and len(sb[0]['tagged_by']) == 3 and all(s['handle'] != 'nike' for s in sb), sb
    print('features self-check OK')
