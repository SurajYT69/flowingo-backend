"""Link-in-bio: one public page per connected account at /b/<slug>. Plain HTML from the server, so it opens fast inside Instagram's own browser.

GET  /api/bio?ig=                 the page being edited + visits and clicks (?days=)
PUT  /api/bio                     {ig, slug, title, bio, photo, color, dark, published, show_posts, form_on, form_title, links, posts}
POST /api/bio/preview             same body: the HTML as visitors would see it, nothing saved
GET  /b/<slug>                    public page
GET  /b/<slug>/go/<link id>       count, then open the link        /b/<slug>/p/<media id>  same for a post tile
POST /b/<slug>/hit/<link id>      count only (UPI buttons open an app, so a redirect cannot be used)
POST /b/<slug>/contact            contact form -> leads (source bio)
Counts are daily totals: no IP, no device, no visitor list.
"""
import base64, html, json, re, secrets, sys, urllib.parse
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, jsonify, redirect, request
from .common import base_url, row, rows, run, too_many

bp = Blueprint('bio', __name__)
IST = timezone(timedelta(hours=5, minutes=30))
EDITORS = ('owner', 'admin', 'member')
SLUG = re.compile(r'[a-z0-9][a-z0-9._-]{2,29}')
MAX_LINKS, GRID = 15, 9
CONTACTS_PER_DAY = 5
FIELDS = ('slug', 'title', 'bio', 'color', 'dark', 'published', 'show_posts', 'form_on', 'form_title')
e = html.escape


# ---------- links ----------

def web(url):
    """A safe http(s) address or None. 'shop.in/x' becomes https."""
    u = str(url or '').strip()
    if not re.match(r'[a-z][a-z0-9+.-]*:', u, re.I) or re.match(r'[\w.-]+:\d+(/|$)', u):
        u = 'https://' + u
    try:
        p = urllib.parse.urlsplit(u)
        host = p.hostname or ''
    except ValueError:
        return None
    ok = p.scheme in ('http', 'https') and re.fullmatch(r'[\w-]+(\.[\w-]+)+', host) and '@' not in p.netloc and not re.search(r'[\s<>"\\]', u) and len(u) <= 800
    return u if ok else None


def link_of(b):
    """One button from the editor -> ({kind, title, url}, error)."""
    from .automation import upi_url, whatsapp_url
    kind, title = b.get('kind') or 'link', ' '.join(str(b.get('title') or '').split())[:60]
    if not title:
        return None, 'Every button needs a name'
    if kind == 'whatsapp':
        digits = re.sub(r'\D', '', str(b.get('phone') or ''))
        url = whatsapp_url(digits, str(b.get('text') or '').strip()[:300]) if 10 <= len(digits) <= 15 else None
        err = f'“{title}” needs a WhatsApp number'
    elif kind == 'upi':
        vpa, amount = str(b.get('vpa') or '').strip(), b.get('amount')
        try:
            amount = None if amount in (None, '') else float(amount)
        except (TypeError, ValueError):
            return None, f'“{title}”: the amount must be a number'
        if amount is not None and not 0 < amount <= 100_000:
            return None, f'“{title}”: the amount must be between ₹1 and ₹1,00,000'
        url = upi_url(vpa, str(b.get('name') or '').strip()[:60], amount) if re.fullmatch(r'[\w.\-]{2,}@[A-Za-z][A-Za-z0-9.]+', vpa) else None
        err = f'“{title}” needs a UPI ID like shop@okaxis'
    elif kind == 'link':
        url, err = web(b.get('url')), f'“{title}” needs a web link'
    else:
        return None, 'kind must be link, whatsapp or upi'
    return ({'kind': kind, 'title': title, 'url': url}, None) if url else (None, err)


def fields_of(l):
    """The address back into what the editor shows."""
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(l['url']).query))
    if l['kind'] == 'whatsapp':
        return {'phone': urllib.parse.urlsplit(l['url']).path.strip('/'), 'text': q.get('text', '')}
    if l['kind'] == 'upi':
        return {'vpa': q.get('pa', ''), 'name': q.get('pn', ''), 'amount': q.get('am', '')}
    return {}


def clean(b, own):
    """Editor body -> (page fields, error). own = the account's username."""
    d = {}
    if 'slug' in b:
        d['slug'] = str(b['slug'] or '').strip().lower().lstrip('@')
        if not SLUG.fullmatch(d['slug']):
            return None, 'The address needs 3 to 30 letters, numbers, dots or dashes'
    for k, n in (('title', 60), ('bio', 200), ('form_title', 80)):
        if k in b:
            d[k] = str(b[k] or '').strip()[:n]
    if 'color' in b:
        d['color'] = str(b['color'] or '').upper()
        if not re.fullmatch(r'#[0-9A-F]{6}', d['color']):
            return None, 'Pick a colour'
    for k in ('dark', 'published', 'show_posts', 'form_on'):
        if k in b:
            d[k] = bool(b[k])
    return d, None


# ---------- page ----------

def ink_on(hexcolor):
    """White or near-black text, whichever reads better on the button colour."""
    lin = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, gr, b = (lin(int(hexcolor[i:i + 2], 16) / 255) for i in (1, 3, 5))
    l = 0.2126 * r + 0.7152 * gr + 0.0722 * b
    return '#FFFFFF' if 1.05 / (l + 0.05) >= (l + 0.05) / 0.056 else '#0F1426'


CSS = """*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:480px;margin:0 auto;padding:36px 20px 24px}header{margin-bottom:24px}
.photo{width:76px;height:76px;border-radius:50%;object-fit:cover;display:block;margin-bottom:16px}
h1{font-size:26px;line-height:32px;letter-spacing:-.025em;font-weight:600;margin:0;overflow-wrap:anywhere}.at{display:inline-flex;align-items:center;min-height:44px;margin:-6px 0 -8px;color:var(--mute);font-size:16px;text-decoration:none}
.bio{margin:8px 0 0;color:var(--ink2);white-space:pre-line;overflow-wrap:anywhere}
a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.links{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.b{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:58px;padding:12px 16px;border-radius:14px;background:var(--card);border:1px solid var(--line);color:var(--ink);text-decoration:none;font:inherit;font-weight:500;overflow-wrap:anywhere;transition:background-color .14s}
.b:hover{background:var(--soft)}.b svg{flex:none;width:20px;height:20px;color:var(--mute)}.first{background:var(--accent);border-color:transparent;color:var(--on)}.first:hover{background:var(--accent);filter:brightness(1.08)}.first svg{color:inherit}
.upi{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 4px 0 16px;color:var(--mute);font-size:15px;overflow-wrap:anywhere}.upi button{flex:none;border:0;background:none;color:var(--ink);font:inherit;font-weight:500;min-height:44px;padding:0 12px;cursor:pointer}
h2{font-size:18px;line-height:24px;letter-spacing:-.01em;font-weight:600;margin:32px 0 12px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.grid a{position:relative;display:block;aspect-ratio:4/5;border-radius:8px;overflow:hidden;background:var(--soft)}.grid img{width:100%;height:100%;object-fit:cover;display:block}
.tag{position:absolute;right:6px;top:6px;width:22px;height:22px;border-radius:50%;background:rgb(15 20 38/.6);color:#fff;display:grid;place-items:center}.tag svg{width:10px;height:10px}
form{padding:16px;border:1px solid var(--line);border-radius:14px;background:var(--card);margin-top:32px}form h2{margin:0 0 12px}
label{font-size:15px;color:var(--mute)}input[type=text]{display:block;width:100%;height:52px;margin-top:6px;padding:0 14px;border:1px solid var(--line2);border-radius:12px;background:var(--bg);color:var(--ink);font:inherit;font-size:17px}
.ok{display:flex;gap:12px;align-items:flex-start;margin:4px 0 8px;padding:10px 0;font-size:15px;line-height:21px}.ok input{width:24px;height:24px;margin:0;flex:none;accent-color:var(--accent)}
.send{width:100%;height:52px;border:0;border-radius:12px;background:var(--accent);color:var(--on);font:inherit;font-weight:500;cursor:pointer}.hp{position:absolute;left:-9999px}.note{margin:0 0 12px;font-size:16px;color:var(--ink)}
footer{margin-top:28px;display:flex;justify-content:space-between;gap:12px;font-size:15px}footer a{display:inline-flex;align-items:center;min-height:44px;color:var(--mute);text-decoration:none}footer a:hover{text-decoration:underline}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}"""
LIGHT = '--bg:#F7F8FC;--card:#FFFFFF;--soft:#EEF0F6;--ink:#0F1426;--ink2:#3A4157;--mute:#5F6780;--line:rgb(15 20 38/.10);--line2:rgb(15 20 38/.45)'
DARK = '--bg:#101115;--card:#191B21;--soft:#23252D;--ink:#F3F4F8;--ink2:#C9CCD8;--mute:#9BA0B2;--line:rgb(255 255 255/.12);--line2:rgb(255 255 255/.42)'
SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{}</svg>'
ICON = {'link': SVG.format('<path d="M7 17 17 7M8 7h9v9"/>'), 'whatsapp': SVG.format('<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'),
        'upi': SVG.format('<path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10"/>')}
PLAY = '<span class="tag"><svg viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M2 1l7 4-7 4z"/></svg></span>'
JS = """document.addEventListener('click',function(ev){var t=ev.target.closest('[data-hit],[data-copy]');if(!t)return;
if(t.dataset.hit&&navigator.sendBeacon)navigator.sendBeacon(t.dataset.hit);
if(t.dataset.copy)navigator.clipboard.writeText(t.dataset.copy).then(function(){t.textContent='Copied'},function(){t.textContent='Hold the ID to copy'})})"""


def consent(username):
    return f'I agree that @{username} may contact me. To have my details deleted, I can message @{username} on Instagram.'


def render(p, username, links, posts, photo=None, nonce='', msg=''):
    """Pure. links = [{id, kind, title, url}], posts = [{media_id, src, caption, reel}], photo = image address."""
    root = '/b/' + p['slug']
    title = p['title'] or '@' + username
    btns = []
    for i, l in enumerate(links):
        cls = 'b first' if not i else 'b'
        if l['kind'] == 'upi':
            vpa = fields_of(l)['vpa']
            btns.append(f'<li><a class="{cls}" href="{e(l["url"])}" data-hit="{root}/hit/{l["id"]}">{e(l["title"])}{ICON["upi"]}</a>'
                        f'<div class="upi"><span>{e(vpa)}</span><button type="button" data-copy="{e(vpa)}">Copy UPI ID</button></div></li>')
        else:
            btns.append(f'<li><a class="{cls}" href="{root}/go/{l["id"]}" rel="noopener nofollow">{e(l["title"])}{ICON[l["kind"]]}</a></li>')
    tiles = ''.join(f'<a href="{root}/p/{e(x["media_id"])}" rel="noopener nofollow" aria-label="{e(x["caption"][:80] or "Instagram post")}"><img src="{e(x["src"])}" alt="" loading="lazy">{PLAY if x["reel"] else ""}</a>' for x in posts)
    form = ''
    if p['form_on']:
        form = (f'<form id="contact" method="post" action="{root}/contact"><h2>{e(p["form_title"] or "Get in touch")}</h2>' + (f'<p class="note" role="status">{e(msg)}</p>' if msg else '') +
                '<label>Email or phone number<input type="text" name="contact" required maxlength="120" autocomplete="email"></label>'
                '<div class="hp" aria-hidden="true"><label>Leave empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>'
                f'<label class="ok"><input type="checkbox" name="agree" value="1" required><span>{e(consent(username))} <a href="/privacy" style="color:inherit">Privacy</a></span></label>'
                '<button class="send" type="submit">Send</button></form>')
    desc = e((p['bio'] or f'Links from @{username}').replace('\n', ' ')[:160])
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)}</title><meta name="description" content="{desc}">'
            f'<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{desc}">' + (f'<meta property="og:image" content="{e(base_url() + photo)}">' if photo and photo.startswith('/') else '') +
            f'<meta name="theme-color" content="{"#101115" if p["dark"] else "#F7F8FC"}"><style>:root{{{DARK if p["dark"] else LIGHT};--accent:{p["color"]};--on:{ink_on(p["color"])}}}{CSS}</style></head><body><main><header>'
            + (f'<img class="photo" src="{e(photo)}" alt="">' if photo else '') + f'<h1>{e(title)}</h1><a class="at" href="https://www.instagram.com/{e(username)}/" rel="noopener">@{e(username)}</a>'
            + (f'<p class="bio">{e(p["bio"])}</p>' if p['bio'] else '') + '</header>' + (f'<ul class="links">{"".join(btns)}</ul>' if btns else '')
            + (f'<section><h2>Latest posts</h2><div class="grid">{tiles}</div></section>' if tiles else '') + form
            + f'<footer><a href="/">Made with Flowingo</a><a href="/privacy">Privacy</a></footer></main><script nonce="{nonce}">{JS}</script></body></html>')


# ---------- data ----------

def page_of(ws, ig):
    return row('select * from bio_pages where workspace_id = ? and ig_user_id = ?', (ws, ig))


def links_of(pid):
    return rows('select id, kind, title, url from bio_links where page_id = ? order by position, id', (pid,))


def refresh_posts(p):
    """Keep our own small copy of the newest posts' pictures. Saved data only, no Meta calls."""
    import images
    from .reports import shrink
    new = rows("select media_id, posted_at, permalink, caption, thumbnail, product_type from media_insights where workspace_id = ? and ig_user_id = ? and product_type <> 'STORY' and permalink is not null "
               'order by posted_at desc limit ?', (p['workspace_id'], p['ig_user_id'], GRID))
    have = {r['media_id'] for r in rows('select media_id from bio_posts where page_id = ?', (p['id'],))}
    added = 0
    for m in new:
        if m['media_id'] in have:
            continue
        f = images.get(m['thumbnail']) if m['thumbnail'] else None
        jpg = f and shrink(f.read_bytes(), (480, 854), 'JPEG')
        if jpg:
            run('insert into bio_posts (page_id, media_id, posted_at, permalink, caption, jpeg) values (?, ?, ?, ?, ?, ?) on conflict do nothing',
                (p['id'], m['media_id'], m['posted_at'], m['permalink'], (m['caption'] or '')[:200], jpg))
            added += 1
    run('delete from bio_posts where page_id = ? and media_id not in (select media_id from bio_posts where page_id = ? order by posted_at desc limit ?)', (p['id'], p['id'], GRID))
    return added


def refresh_all():
    return [f"{p['slug']}:{refresh_posts(p)}" for p in rows('select id, workspace_id, ig_user_id, slug from bio_pages where published and show_posts order by id')]


def posts_of(pid, src):
    return [{**p, 'reel': '/reel/' in (p['permalink'] or ''), 'src': src(p)} for p in
            rows('select media_id, permalink, caption, url, posted_at, jpeg from bio_posts where page_id = ? order by posted_at desc limit ?', (pid, GRID))]


def inline(b):
    return 'data:image/jpeg;base64,' + base64.b64encode(bytes(b)).decode() if b else None


def account(ig):
    from .reports import account as find
    return find(ig)


def stats(pid, days):
    since = datetime.now(IST).date() - timedelta(days=days - 1)
    ds = rows('select date, what, n from bio_daily where page_id = ? and date >= ? order by date', (pid, since))
    tot = {}
    for d in ds:
        tot[d['what']] = tot.get(d['what'], 0) + d['n']
    by_day = {d['date'].isoformat(): d['n'] for d in ds if d['what'] == 'view'}
    return {'days': days, 'views': tot.get('view', 0), 'clicks': sum(n for k, n in tot.items() if k[0] in 'lp' and k != 'lead'), 'contacts': tot.get('lead', 0),
            'links': {k[1:]: n for k, n in tot.items() if re.fullmatch(r'l\d+', k)}, 'posts': {k[1:]: n for k, n in tot.items() if re.fullmatch(r'p\d+', k)},
            'daily': [{'date': (d := (since + timedelta(days=i)).isoformat()), 'views': by_day.get(d, 0)} for i in range(days)]}


def full(a, p, days=30):
    if not p:
        name = a.get('name') or ''
        return {'account': a, 'exists': False, 'page': {'slug': a['username'], 'title': name, 'bio': '', 'color': '#1B36D1', 'dark': False, 'published': False, 'show_posts': True, 'form_on': False, 'form_title': '',
                                                         'photo': None}, 'links': [], 'posts': [], 'url': None, 'stats': None}
    return {'account': a, 'exists': True, 'page': {**{k: p[k] for k in FIELDS}, 'photo': inline(p['photo'])}, 'links': [{**l, **fields_of(l)} for l in links_of(p['id'])],
            'posts': [{'media_id': x['media_id'], 'caption': x['caption'], 'url': x['url'], 'permalink': x['permalink'], 'thumb': x['src']} for x in posts_of(p['id'], lambda x: inline(x['jpeg']))],
            'url': f"{base_url()}/b/{p['slug']}" if p['published'] else None, 'stats': stats(p['id'], days)}


NO_ACCOUNT = 'Connect the Instagram account in Settings first.'


@bp.get('/api/bio')
def get_bio():
    a = account(request.args.get('ig'))
    if not a:
        return jsonify(error=NO_ACCOUNT, code='no_account'), 404
    days = int(request.args['days']) if request.args.get('days') in ('7', '30', '90') else 30
    return full(a, page_of(g.ws, a['ig_user_id']), days)


def parts(b):
    """Checks shared by save and preview -> (links, posts, photo bytes | None, error)."""
    from .reports import shrink
    links = []
    for l in (b.get('links') or [])[:MAX_LINKS + 1]:
        d, err = link_of(l if isinstance(l, dict) else {})
        if err:
            return None, None, None, err
        links.append({**d, 'id': int(l['id']) if str(l.get('id') or '').isdigit() else None})
    if len(links) > MAX_LINKS:
        return None, None, None, f'{MAX_LINKS} buttons at most'
    posts = {}
    for x in (b.get('posts') or [])[:GRID]:
        u = web(x['url']) if x.get('url') else None
        if x.get('url') and not u:
            return None, None, None, 'A post tile has a link that is not a web address'
        posts[str(x.get('media_id'))] = u
    photo = None
    if b.get('photo'):
        m = re.fullmatch(r'data:image/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)', str(b['photo'])[:3_000_000])
        try:
            photo = shrink(base64.b64decode(m[1]), (400, 400), 'JPEG') if m else None
        except ValueError:
            pass
        if not photo:
            return None, None, None, 'Use a PNG, JPG or WebP photo under 2 MB'
    return links, posts, photo, None


@bp.put('/api/bio')
def save_bio():
    if g.role not in EDITORS:
        return jsonify(error='You can look at this, but not change it. Ask an owner or admin of your team.'), 403
    b = request.get_json(silent=True) or {}
    a = account(b.get('ig'))
    if not a:
        return jsonify(error=NO_ACCOUNT, code='no_account'), 404
    d, err = clean(b, a['username'])
    links, posts, photo, err2 = parts(b)
    if err or err2:
        return jsonify(error=err or err2), 400
    p = page_of(g.ws, a['ig_user_id'])
    slug = d.get('slug') or (p and p['slug']) or a['username']
    if not SLUG.fullmatch(slug):
        return jsonify(error='The address needs 3 to 30 letters, numbers, dots or dashes'), 400
    if row('select 1 as x from bio_pages where slug = ? and not (workspace_id = ? and ig_user_id = ?)', (slug, g.ws, a['ig_user_id'])) or (
            slug != a['username'] and row('select 1 as x from ig_accounts where username = ?', (slug,))):
        return jsonify(error='That address is taken. Try another one'), 409
    d['slug'] = slug
    if 'photo' in b:
        d['photo'] = photo
    elif not p and a.get('picture'):
        import images
        from .reports import shrink
        f = images.get(a['picture'])
        d['photo'] = f and shrink(f.read_bytes(), (400, 400), 'JPEG')
    cols = ['workspace_id', 'ig_user_id', *d]
    pid = row(f"insert into bio_pages ({', '.join(cols)}) values ({', '.join('?' * len(cols))}) on conflict (workspace_id, ig_user_id) do update set "
              + ', '.join(f'{k} = excluded.{k}' for k in d) + ', updated_at = now() returning id as x', (g.ws, a['ig_user_id'], *d.values()))['x']
    if 'links' in b:
        old = {l['id'] for l in links_of(pid)}
        keep = {l['id'] for l in links} & old
        for i in old - keep:
            run('delete from bio_links where id = ? and page_id = ?', (i, pid))
        for n, l in enumerate(links):
            if l['id'] in keep:  # same id, so its clicks stay with it
                run('update bio_links set kind = ?, title = ?, url = ?, position = ? where id = ? and page_id = ?', (l['kind'], l['title'], l['url'], n, l['id'], pid))
                keep.discard(l['id'])
            else:
                run('insert into bio_links (page_id, kind, title, url, position) values (?, ?, ?, ?, ?)', (pid, l['kind'], l['title'], l['url'], n))
    p = page_of(g.ws, a['ig_user_id'])
    if p['show_posts']:
        refresh_posts(p)
    for mid, u in posts.items():
        run('update bio_posts set url = ? where page_id = ? and media_id = ?', (u, pid, mid))
    return full(a, p)


@bp.post('/api/bio/preview')
def preview():
    b = request.get_json(silent=True) or {}
    a = None if b.get('sample') else account(b.get('ig'))
    username = a['username'] if a else 'chaiandcode'
    d, _ = clean({k: v for k, v in b.items() if k not in ('slug', 'color')}, username)
    color = str(b.get('color') or '').upper()
    links = [{**l, 'id': 0} for l in (link_of(x)[0] or {'kind': 'link', 'title': str(x.get('title') or 'Untitled')[:60], 'url': 'https://example.com'} for x in (b.get('links') or [])[:MAX_LINKS] if isinstance(x, dict))]
    pg = {'slug': 'preview', 'title': '', 'bio': '', 'form_title': '', 'dark': False, 'show_posts': True, 'form_on': False, **d, 'color': color if re.fullmatch(r'#[0-9A-F]{6}', color) else '#1B36D1'}
    p = a and page_of(g.ws, a['ig_user_id'])
    photo = b['photo'] if re.match(r'data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$', str(b.get('photo') or '')) else None if 'photo' in b else p and inline(p['photo'])
    return {'html': render(pg, username, links, posts_of(p['id'], lambda x: inline(x['jpeg'])) if p and pg['show_posts'] else [], photo)}


# ---------- public ----------

def live(slug):
    return row('select p.*, a.username from bio_pages p join ig_accounts a on a.workspace_id = p.workspace_id and a.ig_user_id = p.ig_user_id where p.slug = ? and p.published', (slug[:40].lower(),))


def count(pid, what):
    from .tracking import is_bot
    if what != 'lead' and is_bot(request.headers.get('User-Agent', '')):
        return
    try:
        run('insert into bio_daily (page_id, date, what, n) values (?, ?, ?, 1) on conflict (page_id, date, what) do update set n = bio_daily.n + 1', (pid, datetime.now(IST).date(), what))
    except Exception as x:  # counting must never break the page
        print('bio count not saved:', type(x).__name__, flush=True)


def missing():
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not available</title><style>:root{{{LIGHT}}}{CSS}</style></head>'
            '<body><main><h1>This page is not available</h1><p class="bio">The link may be old, or the page is turned off. Look for a newer link in the Instagram profile.</p></main></body></html>',
            404, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'})


@bp.get('/b/<slug>')
@bp.get('/b/<slug>/')
def public(slug):
    p = live(slug)
    if not p:
        return missing()
    if request.method == 'GET' and not request.args.get('sent'):
        count(p['id'], 'view')
    root, nonce = '/b/' + p['slug'], secrets.token_urlsafe(12)
    msg = {'1': 'Thank you. We have your details.', '0': 'That is not an email or an Indian mobile number. Please check it.', 'x': 'Too many messages from this network today. Please send a DM instead.'}.get(request.args.get('sent'), '')
    body = render(p, p['username'], links_of(p['id']), posts_of(p['id'], lambda x: f"{root}/img/{x['media_id']}") if p['show_posts'] else [],
                  f"{root}/photo?v={int(p['updated_at'].timestamp())}" if p['photo'] else None, nonce, msg)
    return body, 200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
                       'Content-Security-Policy': f"default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-{nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}


def jpeg(b):
    return (bytes(b), 200, {'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff'}) if b else (b'', 404)


@bp.get('/b/<slug>/photo')
def photo_of(slug):
    p = live(slug)
    return jpeg(p and p['photo'])


@bp.get('/b/<slug>/img/<media_id>')
def post_image(slug, media_id):
    p = live(slug)
    m = p and row('select jpeg from bio_posts where page_id = ? and media_id = ?', (p['id'], media_id))
    return jpeg(m and m['jpeg'])


def away(url):
    r = redirect(url, 302)
    r.headers['Cache-Control'] = 'no-store'
    r.headers['X-Robots-Tag'] = 'noindex, nofollow'
    return r


@bp.get('/b/<slug>/go/<int:i>')
def go(slug, i):
    p = live(slug)
    l = p and row("select url from bio_links where id = ? and page_id = ? and kind <> 'upi'", (i, p['id']))
    if not l:
        return missing()
    count(p['id'], f'l{i}')
    return away(l['url'])


@bp.get('/b/<slug>/p/<media_id>')
def go_post(slug, media_id):
    p = live(slug)
    m = p and p['show_posts'] and row('select url, permalink from bio_posts where page_id = ? and media_id = ?', (p['id'], media_id))
    if not m:
        return missing()
    count(p['id'], f'p{media_id}')
    return away(m['url'] or m['permalink'])


@bp.post('/b/<slug>/hit/<int:i>')
def hit(slug, i):
    p = live(slug)
    if p and row("select 1 as x from bio_links where id = ? and page_id = ? and kind = 'upi'", (i, p['id'])):
        count(p['id'], f'l{i}')
    return '', 204


@bp.post('/b/<slug>/contact')
def contact(slug):
    from .automation import EMAIL, PHONE
    p = live(slug)
    if not p or not p['form_on']:
        return missing()
    back = lambda x: redirect(f"/b/{p['slug']}?sent={x}#contact", 303)
    if request.form.get('website'):  # a hidden box only bots fill in
        return back(1)
    text = str(request.form.get('contact') or '')[:120].strip()
    em, ph = EMAIL.fullmatch(text), PHONE.fullmatch(text)
    if not (em or ph) or not request.form.get('agree'):
        return back(0)
    if too_many('contact', CONTACTS_PER_DAY):
        return back('x')
    em, ph = em and em[0].lower(), ph and re.sub(r'\D', '', ph[1])
    if not row("select 1 as x from leads where workspace_id = ? and ig_user_id = ? and source = 'bio' and (email = ? or phone = ?)", (p['workspace_id'], p['ig_user_id'], em, ph)):
        run("insert into leads (workspace_id, ig_user_id, email, phone, consent_text, source) values (?, ?, ?, ?, ?, 'bio')", (p['workspace_id'], p['ig_user_id'], em, ph, consent(p['username'])))
        count(p['id'], 'lead')
    return back(1)


def _test():
    assert web('shop.in/x') == 'https://shop.in/x' and web('http://a.co.in:8080/') and web('shop.in:8080/a') == 'https://shop.in:8080/a'
    for bad in ('javascript:alert(1)', 'data:text/html,x', 'ftp://a.in', 'https://', 'localhost', 'https://a@b.in', 'https://a.in/"><script>', '', 'https://[::1'):
        assert web(bad) is None, bad
    wa, _ = link_of({'kind': 'whatsapp', 'title': 'Chat', 'phone': '98765 43210', 'text': 'Hi & hello'})
    assert wa['url'].startswith('https://wa.me/919876543210?text=') and fields_of(wa) == {'phone': '919876543210', 'text': 'Hi & hello'}
    up, _ = link_of({'kind': 'upi', 'title': 'Pay', 'vpa': 'shop@okaxis', 'name': 'Shop & Co', 'amount': '499'})
    assert fields_of(up) == {'vpa': 'shop@okaxis', 'name': 'Shop & Co', 'amount': '499.00'}, up
    assert link_of({'kind': 'upi', 'title': 'Pay', 'vpa': 'a@b.com"><x'})[1] and link_of({'kind': 'whatsapp', 'title': 'C', 'phone': '123'})[1] and link_of({'title': ''})[1] and link_of({'kind': 'upi', 'title': 'P', 'vpa': 'a1@upi', 'amount': 'nan'})[1]
    assert ink_on('#1B36D1') == '#FFFFFF' and ink_on('#FFD23F') == '#0F1426'
    assert clean({'slug': '../x'}, 'a')[1] and clean({'slug': '@My.Shop'}, 'a')[0]['slug'] == 'my.shop' and clean({'color': 'red'}, 'a')[1]
    from flask import Flask
    with Flask('t').test_request_context('/'):
        h = render({'slug': 's', 'title': '<b>x', 'bio': '"q"', 'color': '#1B36D1', 'dark': False, 'form_on': True, 'form_title': ''}, 'me', [{'id': 1, **up}, {'id': 2, **wa}],
                   [{'media_id': '9', 'src': '/i', 'caption': '"><script>', 'reel': True}], '/b/s/photo')
    assert '<b>x' not in h and '"><script>' not in h and '/b/s/go/2' in h and 'data-hit="/b/s/hit/1"' in h and 'href="upi://pay?' in h
    print('bio self-check OK')


if __name__ == '__main__':
    _test() if sys.argv[1:] == ['test'] else print('usage: python -m modules.bio test')
