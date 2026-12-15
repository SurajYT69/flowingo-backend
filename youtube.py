"""YouTube Data API v3 module. Needs YOUTUBE_API_KEY in .env (free from Google Cloud Console).
channel(handle) -> subscribers, views, videos, recent video stats. Costs ~3 quota units per creator (free quota 10,000/day).
"""
import json, re, statistics as st, urllib.error, urllib.parse, urllib.request
import engine

API = 'https://www.googleapis.com/youtube/v3/'


def key():
    return engine.env().get('YOUTUBE_API_KEY', '').strip()


def _get(path, **p):
    p['key'] = key()
    try:
        with urllib.request.urlopen(API + path + '?' + urllib.parse.urlencode(p), timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return {'error': json.load(e).get('error', {})}


def find_handle(text):
    """YouTube handle or channel id from a bio/website: youtube.com/@name, youtube.com/channel/UC..."""
    m = re.search(r'youtube\.com/(@[\w.-]+|channel/UC[\w-]{22})', text or '', re.I)
    return m and m[1].replace('channel/', '')


def channel(handle):
    if not key():
        return {'error': {'message': 'Add YOUTUBE_API_KEY to .env to enable YouTube'}}
    h = handle.strip()
    q = {'id': h} if h.startswith('UC') else {'forHandle': h if h.startswith('@') else '@' + h}
    r = _get('channels', part='snippet,statistics,contentDetails', **q)
    if 'error' in r or not r.get('items'):
        return r if 'error' in r else {'error': {'message': f'No YouTube channel found for {h}'}}
    ch = r['items'][0]
    uploads = ch['contentDetails']['relatedPlaylists']['uploads']
    pl = _get('playlistItems', part='contentDetails', playlistId=uploads, maxResults=15)
    ids = [i['contentDetails']['videoId'] for i in pl.get('items', [])]
    vids = _get('videos', part='statistics,snippet,contentDetails', id=','.join(ids)).get('items', []) if ids else []
    vs = [{'id': v['id'], 'title': v['snippet']['title'], 'date': v['snippet']['publishedAt'][:10],
           'views': int(v['statistics'].get('viewCount', 0)), 'likes': int(v['statistics'].get('likeCount', 0)),
           'comments': int(v['statistics'].get('commentCount', 0)), 'short': 'PT' in v['contentDetails']['duration'] and
           not re.search(r'\d+M|\d+H', v['contentDetails']['duration'])} for v in vids]
    s = ch['statistics']
    return {'id': ch['id'], 'title': ch['snippet']['title'], 'handle': ch['snippet'].get('customUrl'),
            'subscribers': int(s.get('subscriberCount', 0)) if not s.get('hiddenSubscriberCount') else None,
            'views': int(s.get('viewCount', 0)), 'videos': int(s.get('videoCount', 0)),
            'median_views': st.median([v['views'] for v in vs]) if vs else None, 'recent': vs}


def link(username, handle):
    """Fetch the channel and store it under the Instagram creator."""
    c = engine.db()
    c.execute('create table if not exists youtube (username text primary key, data text, at text)')
    data = channel(handle)
    if 'error' not in data:
        c.execute('insert or replace into youtube values (?,?,?)', (username.lower(), json.dumps(data), engine.now_iso()))
        c.commit()
    return data


def get(username):
    c = engine.db()
    c.execute('create table if not exists youtube (username text primary key, data text, at text)')
    r = c.execute('select data, at from youtube where username=?', (username.lower(),)).fetchone()
    return {**json.loads(r[0]), 'fetched_at': r[1]} if r else None


if __name__ == '__main__':
    assert find_handle('Watch: https://youtube.com/@BBKiVines') == '@BBKiVines'
    assert find_handle('youtube.com/channel/UCqwUrj10mAEsqezcItqvwEw') == 'UCqwUrj10mAEsqezcItqvwEw'
    assert find_handle('no link here') is None
    print('youtube self-check OK', '(key set)' if key() else '(no key yet: add YOUTUBE_API_KEY to .env)')
