"""Business Discovery smoke test. Reads the token from .env; never prints it.
Usage: python test_discovery.py handle1 handle2 ...
"""
import json, sys, urllib.parse, urllib.request, urllib.error
from pathlib import Path

env = dict(l.split('=', 1) for l in (Path(__file__).parent / '.env').read_text().splitlines() if '=' in l and not l.startswith('#'))
TOKEN, VER = env['IG_USER_TOKEN'].strip(), env.get('GRAPH_VERSION', 'v25.0').strip()

def get(path, **params):
    params['access_token'] = TOKEN
    url = f'https://graph.facebook.com/{VER}/{path}?{urllib.parse.urlencode(params)}'
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return {'error': json.load(e).get('error', {})}

def scrub(o):  # keep tokens out of output
    if isinstance(o, dict): return {k: ('<hidden>' if 'token' in k else scrub(v)) for k, v in o.items()}
    if isinstance(o, list): return [scrub(v) for v in o]
    return o

if env.get('IG_USER_ID', '').strip():  # Unified login: IG account id known, no Page
    ig = get(env['IG_USER_ID'].strip(), fields='id,username,followers_count,media_count')
    print('OWN ACCOUNT:', json.dumps(scrub(ig)))
    if 'error' in ig:
        sys.exit('Token cannot read the IG account.')
else:  # Facebook login: find the IG account through a Page
    pages = get('me/accounts', fields='name,instagram_business_account{id,username}')
    print('PAGES:', json.dumps(scrub(pages), indent=1))
    ig = next((p['instagram_business_account'] for p in pages.get('data', []) if p.get('instagram_business_account')), None)
    if not ig:
        sys.exit('No Instagram professional account linked to a Page this token can see.')
print('Using IG account:', ig.get('username'))

FIELDS = ('business_discovery.username({h}){{username,name,followers_count,follows_count,media_count,biography,website,'
          'media.limit(5){{caption,like_count,comments_count,view_count,timestamp,media_type,permalink}}}}')
for h in sys.argv[1:] or ['nike']:
    r = get(ig['id'], fields=FIELDS.format(h=h))
    if 'error' in r:
        print(f'\n@{h}: ERROR', r['error'].get('code'), r['error'].get('message'))
        continue
    bd = r['business_discovery']
    media = bd.get('media', {}).get('data', [])
    likes = [m.get('like_count') for m in media if m.get('like_count') is not None]
    comments = [m.get('comments_count') or 0 for m in media]
    er = (sum(likes) + sum(comments)) / len(media) / bd['followers_count'] if likes and bd.get('followers_count') else None
    print(f"\n@{bd['username']}: followers={bd.get('followers_count')} following={bd.get('follows_count')} posts={bd.get('media_count')}")
    print('  fields returned:', sorted(k for k in bd if k != 'media'))
    print('  post fields returned:', sorted({k for m in media for k in m}))
    print('  engagement rate (last %d posts): %s' % (len(media), f'{er:.2%}' if er is not None else 'n/a (likes hidden?)'))
