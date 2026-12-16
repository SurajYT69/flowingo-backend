"""Flowingo MCP server (stdio, JSON-RPC 2.0, no extra packages).
Register in Claude Code:  claude mcp add flowingo -- python "D:\\TEST\\New folder\\instagram-discovery\\mcp_server.py"
Tools read and organise your Flowingo data. Nothing here posts, replies or messages on Instagram.
"""
import json, sys, traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import audit, engine, niche_ai, planner, youtube  # noqa: E402

SLIM = ('username', 'name', 'sub_niche', 'content_style', 'content_language', 'brand_safe', 'followers', 'er_median', 'views_median', 'posts_per_week', 'niches', 'languages', 'cities',
        'tier', 'last_post', 'sponsored_share', 'contact_email')


def slim(r):
    out = {k: r.get(k) for k in SLIM if r.get(k) not in (None, [], '')}
    out['risk'] = (r.get('risk') or {}).get('band')
    out['cost_inr'] = [(r.get('cost') or {}).get('low'), (r.get('cost') or {}).get('high')]
    out['reel_er'] = ((r.get('by_kind') or {}).get('reel') or {}).get('er')
    out['top_collabs'] = [c['handle'] for c in (r.get('collabs') or [])[:5]]
    return out


def t_search(query='', limit=10, sort='er_median'):
    res = engine.search(query, sort=sort)
    return {'understood_filters': {k: v for k, v in res['filters'].items() if v}, 'total': len(res['results']),
            'creators': [slim(r) for r in res['results'][:int(limit)]]}


def t_creator(username):
    c = engine.creator(username.lstrip('@'))
    if not c:
        return {'error': f'@{username} is not saved. Use add_creators first.'}
    m = c['metrics']
    return {**slim({**m, 'username': c['username'], 'name': c.get('name')}), 'biography': c.get('biography'),
            'risk_reasons': (m.get('risk') or {}).get('reasons'), 'by_format': m.get('by_kind'), 'collabs': m.get('collabs'),
            'growth_30d': m.get('growth_30d'), 'pipeline': c.get('pipeline'),
            'best_post': next((p['url'] for p in m['posts'] if p['id'] == m.get('best_post')), None)}


def t_add(handles):
    return [{'handle': h, 'ok': ok, 'note': msg} for h, ok, msg in engine.add(engine.handles_from_text(handles)[:30], delay=0.5)]


def t_brand(brand):
    return engine.brand_report(brand)


def t_suggestions(limit=20):
    return engine.suggestions()[:int(limit)]


def t_lists():
    return engine.lists()


def t_shortlist(list_name, usernames, client=''):
    lst = next((l for l in engine.lists() if l['name'].lower() == list_name.lower()), None)
    lid = lst['id'] if lst else engine.create_list(list_name, client)
    names = [u.strip().lstrip('@') for u in (usernames if isinstance(usernames, list) else str(usernames).replace(',', ' ').split()) if u.strip()]
    for u in names:
        engine.list_set(lid, u)
    return {'list_id': lid, 'added': names, 'report_url': f'http://127.0.0.1:8787/report.html?list={lid}'}


def t_campaign(campaign_id=None):
    if campaign_id is None:
        return engine.campaigns()
    r = engine.campaign_report(int(campaign_id))
    if r:
        for p in r['posts']:
            p.pop('snapshots', None)
    return r


def names_of(usernames):
    return [u.strip().lstrip('@').lower() for u in (usernames if isinstance(usernames, list) else str(usernames).replace(',', ' ').split()) if u.strip()]


def t_posts(username, limit=25):
    c = engine.creator(username.lstrip('@'))
    if not c:
        return {'error': f'@{username} is not saved. Use add_creators first.'}
    keep = ('date', 'kind', 'er', 'likes', 'comments', 'views', 'sponsored', 'url', 'caption')
    return [{k: p.get(k) for k in keep} for p in c['metrics']['posts'][:int(limit)]]


def t_compare(usernames):
    out = []
    for u in names_of(usernames)[:10]:
        c = engine.creator(u)
        out.append(slim({**c['metrics'], 'username': c['username'], 'name': c.get('name')}) if c else {'username': u, 'error': 'not saved'})
    return out


def t_refresh(usernames=''):
    names = names_of(usernames) or [r[0] for r in engine.db().execute('select username from creators')]
    return [{'handle': h, 'ok': ok, 'note': msg} for h, ok, msg in engine.add(names[:30], delay=0.5)]


def t_sheet(url):
    return t_add(' '.join(engine.handles_from_text(engine.sheet_csv(url))))


def t_export(query=''):
    path = Path(__file__).parent / 'exports' / f"creators-{engine.now_iso()[:10]}.csv"
    path.parent.mkdir(exist_ok=True)
    rows = engine.search(query)['results']
    path.write_text(engine.to_csv(rows), encoding='utf-8')
    return {'file': str(path), 'creators': len(rows)}


def t_unshortlist(list_name, usernames):
    lst = next((l for l in engine.lists() if l['name'].lower() == list_name.lower()), None)
    if not lst:
        return {'error': f'No shortlist named {list_name}'}
    for u in names_of(usernames):
        engine.list_set(lst['id'], u, on=False)
    return {'list_id': lst['id'], 'removed': names_of(usernames)}


def t_shortlist_view(list_name):
    lst = next((l for l in engine.lists() if l['name'].lower() == list_name.lower()), None)
    if not lst:
        return {'error': f'No shortlist named {list_name}'}
    return {**lst, 'report_url': f"http://127.0.0.1:8787/report.html?list={lst['id']}", 'creators': [slim(r) for r in engine.search('', list_id=lst['id'])['results']]}


def t_pipeline(username=None, stage=None, email=None, phone=None, rate=None, notes=None):
    if not username:
        return {'stages': engine.STAGES, 'creators': [{k: v for k, v in r.items() if k != 'picture'} for r in engine.pipeline()]}
    return {'username': username.lstrip('@'), **engine.set_pipeline(username, stage=stage, email=email, phone=phone, rate=rate, notes=notes)}


def t_new_campaign(name, client='', brand='', budget=None):
    return {'campaign_id': engine.create_campaign(name, client, brand, budget)}


def t_campaign_post(campaign_id, url, username, cost=None):
    ok, note = engine.add_campaign_post(int(campaign_id), url, username, cost)
    return {'ok': ok, 'note': note}


def t_campaign_refresh(campaign_id):
    engine.refresh_campaign(int(campaign_id))
    return t_campaign(campaign_id)


def t_utm(url, campaign, creators):
    return {u: engine.utm(url, campaign, u) for u in names_of(creators)}


def t_niche(username, niches=''):
    clean = niche_ai.set_override(username.lstrip('@'), names_of(niches))
    return {'username': username.lstrip('@'), 'niches': clean or 'automatic (Gemini)', 'allowed': niche_ai.NICHES}


def t_retag(usernames='', force=False):
    return niche_ai.tag(set(names_of(usernames)) or None, force=bool(force))


def t_youtube(username, channel=''):
    if channel:
        return youtube.link(username.lstrip('@'), channel)
    return youtube.get(username.lstrip('@')) or {'error': 'No YouTube channel linked. Pass channel (e.g. @handle) to link one.'}


def t_add_client(handle, competitors='', token_env='', notes=''):
    return audit.add_client(handle, competitors, token_env, notes)


def t_clients():
    return [{k: v for k, v in c.items() if k != 'ig_id'} for c in audit.clients()]


def t_audit(handle, competitors='', save=True):
    return audit.audit(handle, competitors, bool(save))


def t_audit_history(handle):
    return audit.history(handle)


# ---------- workspace modules (planner, competitors): same code paths as the web API, acting as the workspace owner ----------
def ws_call(method, path, body=None):
    """Run a module endpoint in-process as owner of MCP_WORKSPACE (default 1). Returns its JSON (or CSV text)."""
    from flask import g, request
    import server
    with server.app.test_request_context(path, method=method, json=body):
        g.ws, g.role = int(engine.env().get('MCP_WORKSPACE') or 1), 'owner'
        g.user = {'id': 'mcp', 'email': '', 'name': 'Claude (MCP)', 'avatar': ''}
        resp = server.app.make_response(server.app.view_functions[request.url_rule.endpoint](**request.view_args))
        data = resp.get_json(silent=True)
        return data if data is not None else {'text': resp.get_data(as_text=True)}


def qs(**kw):
    from urllib.parse import urlencode
    q = urlencode({k: v for k, v in kw.items() if v not in (None, '')})
    return '?' + q if q else ''


def t_plan_list(ig='', date_from='', date_to='', status=''):
    return ws_call('GET', '/api/planner/items' + qs(ig=ig, **{'from': date_from, 'to': date_to}, status=status))


def t_plan_item(item_id):
    return ws_call('GET', f'/api/planner/items/{int(item_id)}')


def t_plan_add(items, ig=''):
    return ws_call('POST', '/api/planner/items', {'items': items if isinstance(items, list) else json.loads(items), 'ig': ig})


def t_plan_update(item_id, fields):
    return ws_call('PUT', f'/api/planner/items/{int(item_id)}', fields if isinstance(fields, dict) else json.loads(fields))


def t_plan_status(item_id, status, note='', permalink=''):
    return ws_call('POST', f'/api/planner/items/{int(item_id)}/status', {'status': status, 'note': note, 'permalink': permalink})


def t_plan_comment(item_id, body):
    return ws_call('POST', f'/api/planner/items/{int(item_id)}/comments', {'body': body})


def t_plan_delete(item_id):
    return ws_call('DELETE', f'/api/planner/items/{int(item_id)}')


def t_plan_summary(ig='', month=''):
    return ws_call('GET', '/api/planner/summary' + qs(ig=ig, month=month))


def t_plan_ideas(ig='', date_from='', date_to='', count=8, about='', language='English', save=False):
    return ws_call('POST', '/api/planner/ai/ideas', {'ig': ig, 'from': date_from, 'to': date_to, 'count': count, 'about': about,
                                                       'language': language, 'save': bool(save)})


def t_plan_write(item_id=None, topic='', format='reel', about='', language='English', tone='', emojis=False, apply=False):
    return ws_call('POST', '/api/planner/ai/write', {'item_id': item_id, 'topic': topic, 'format': format, 'about': about, 'language': language,
                                                       'tone': tone, 'emojis': bool(emojis), 'apply': bool(apply)})


def t_plan_match(ig=''):
    return ws_call('POST', '/api/planner/match' + qs(ig=ig))


def t_comp_list():
    return ws_call('GET', '/api/competitors')


def t_comp_add(handles, ig='', notes=''):
    return ws_call('POST', '/api/competitors', {'handles': handles, 'ig': ig, 'notes': notes})


def t_comp_remove(username):
    return ws_call('DELETE', f'/api/competitors/{username.lstrip("@")}')


def t_comp_detail(username):
    return ws_call('GET', f'/api/competitors/{username.lstrip("@")}')


def t_comp_benchmark(ig=''):
    return ws_call('GET', '/api/competitors/benchmark' + qs(ig=ig))


def t_comp_collabs(days=30):
    return ws_call('GET', '/api/competitors/collabs' + qs(days=days))


def t_comp_alerts(unseen=True, mark_seen=False):
    out = ws_call('GET', '/api/competitors/alerts' + qs(unseen=1 if unseen else ''))
    if mark_seen and out.get('alerts'):
        ws_call('POST', '/api/competitors/alerts/seen', {'ids': [a['id'] for a in out['alerts']]})
    return out


I = '/api/influencers'


def t_inf_usage():
    return ws_call('GET', I + '/usage')


def t_inf_search(query='', limit=20, sort='er_median', list_id=None):
    return ws_call('GET', I + '/creators' + qs(q=query, limit=limit, sort=sort, list=list_id))


def t_inf_lookup(handles, refresh=False):
    return ws_call('POST', I + '/lookup', {'handles': handles, 'refresh': bool(refresh)})


def t_inf_profile(username):
    out = ws_call('GET', f'{I}/creators/{username.lstrip("@")}')
    if isinstance(out, dict) and out.get('metrics'):  # trim post captions to keep the reply small
        out['metrics']['posts'] = [{k: p.get(k) for k in ('date', 'kind', 'likes', 'comments', 'views', 'er', 'sponsored', 'mentions', 'url')}
                                   for p in out['metrics'].get('posts', [])]
    return out


def t_inf_rate(username):
    return ws_call('GET', f'{I}/creators/{username.lstrip("@")}/rate-card')


def t_inf_brief(username, campaign_id=None, goal='', offer='', language='English', sender=''):
    return ws_call('POST', f'{I}/creators/{username.lstrip("@")}/brief',
                   {'campaign_id': campaign_id, 'goal': goal, 'offer': offer, 'language': language, 'sender': sender})


def t_inf_suggestions():
    return ws_call('GET', I + '/suggestions')


def t_inf_brand(brand):
    return ws_call('GET', f'{I}/brands/{brand.lstrip("@")}')


def t_inf_lists(list_id=None, create_name='', client=''):
    if create_name:
        return ws_call('POST', I + '/lists', {'name': create_name, 'client': client})
    return ws_call('GET', f'{I}/lists/{int(list_id)}') if list_id else ws_call('GET', I + '/lists')


def t_inf_list_add(list_id, usernames, note=''):
    return ws_call('POST', f'{I}/lists/{int(list_id)}/items', {'usernames': usernames, 'note': note})


def t_inf_list_remove(list_id, username):
    return ws_call('DELETE', f'{I}/lists/{int(list_id)}/items/{username.lstrip("@")}')


def t_inf_pipeline(username='', **fields):
    if not username:
        return ws_call('GET', I + '/pipeline')
    return ws_call('PUT', f'{I}/pipeline/{username.lstrip("@")}', {k: v for k, v in fields.items() if v not in (None, '')})


def t_inf_campaigns(campaign_id=None):
    return ws_call('GET', f'{I}/campaigns/{int(campaign_id)}') if campaign_id else ws_call('GET', I + '/campaigns')


def t_inf_campaign_create(name, brand='', client='', budget=None, starts='', ends='', goal='', brief='', hashtags=''):
    return ws_call('POST', I + '/campaigns', {k: v for k, v in dict(name=name, brand=brand, client=client, budget=budget, starts=starts, ends=ends,
                                                                      goal=goal, brief=brief, hashtags=hashtags).items() if v not in (None, '')})


def t_inf_deliv_add(campaign_id, items):
    return ws_call('POST', f'{I}/campaigns/{int(campaign_id)}/deliverables', {'items': items if isinstance(items, list) else json.loads(items)})


def t_inf_deliv_update(deliverable_id, fields):
    return ws_call('PUT', f'{I}/deliverables/{int(deliverable_id)}', fields if isinstance(fields, dict) else json.loads(fields))


def t_inf_report(campaign_id, match=False):
    m = ws_call('POST', f'{I}/campaigns/{int(campaign_id)}/match') if match else None
    return {**ws_call('GET', f'{I}/campaigns/{int(campaign_id)}/report'), **({'match': m} if m else {})}


S = lambda props, req=(): {'type': 'object', 'properties': props, 'required': list(req)}
STR = lambda d: {'type': 'string', 'description': d}
TOOLS = {
    'search_creators': (t_search, 'Search saved Instagram creators in plain English or Hinglish, e.g. "food creators in Delhi 10k-100k 3%+ low risk", "hinglish comedy", "@nike" (who tagged a brand). Returns engagement, risk band, estimated cost in INR.',
                        S({'query': STR('Plain-language search'), 'limit': {'type': 'integer', 'default': 10}, 'sort': STR('er_median, followers or views_median')})),
    'get_creator': (t_creator, 'Full analysis of one saved creator: engagement by format, authenticity reasons, tagged brands, growth, pipeline stage.',
                    S({'username': STR('Instagram handle')}, ['username'])),
    'add_creators': (t_add, 'Fetch creators from Instagram (Business/Creator accounts only) and save them. One API call each, max 30.',
                     S({'handles': STR('Handles or profile links, separated by spaces or commas')}, ['handles'])),
    'brand_collabs': (t_brand, 'Which saved creators tagged a brand in their captions, sponsored first.', S({'brand': STR('Brand handle')}, ['brand'])),
    'suggestions': (t_suggestions, 'Accounts that saved creators tag but are not saved yet: a way to discover new creators.', S({'limit': {'type': 'integer', 'default': 20}})),
    'list_shortlists': (t_lists, 'All shortlists with creator counts.', S({})),
    'add_to_shortlist': (t_shortlist, 'Add creators to a shortlist (created if missing). Returns the client report link.',
                         S({'list_name': STR('Shortlist name'), 'usernames': STR('Handles separated by spaces or commas'), 'client': STR('Client name, optional')}, ['list_name', 'usernames'])),
    'campaign_report': (t_campaign, 'Campaign results: views, engagements, estimated media value, cost per engagement. Omit campaign_id to list campaigns.',
                        S({'campaign_id': {'type': 'integer'}})),
    'creator_posts': (t_posts, "A saved creator's last posts: date, format, engagement, likes, comments, views (reels only), sponsored flag, link, caption.",
                      S({'username': STR('Instagram handle'), 'limit': {'type': 'integer', 'default': 25}}, ['username'])),
    'compare_creators': (t_compare, 'Side-by-side numbers for up to 10 saved creators.', S({'usernames': STR('Handles separated by spaces or commas')}, ['usernames'])),
    'refresh_creators': (t_refresh, 'Re-fetch saved creators from Instagram (all if none given, max 30). One API call each; the app limit is about 200 calls per hour.',
                         S({'usernames': STR('Handles, optional')})),
    'import_google_sheet': (t_sheet, 'Fetch and save every handle in a public Google Sheet (docs.google.com, shared as anyone with the link). Max 30.', S({'url': STR('Sheet link')}, ['url'])),
    'export_csv': (t_export, 'Save search results as a CSV file in the exports folder and return its path.', S({'query': STR('Search, empty for all')})),
    'view_shortlist': (t_shortlist_view, 'Creators in one shortlist plus its client report link.', S({'list_name': STR('Shortlist name')}, ['list_name'])),
    'remove_from_shortlist': (t_unshortlist, 'Remove creators from a shortlist (the creators stay saved).', S({'list_name': STR('Shortlist name'), 'usernames': STR('Handles')}, ['list_name', 'usernames'])),
    'pipeline': (t_pipeline, 'Outreach pipeline. With no username: list everyone and the stages. With a username: add or update stage, email, phone, rate (INR) or notes. Never contacts anyone.',
                 S({'username': STR('Handle, optional'), 'stage': STR('shortlisted, contacted, replied, negotiating, confirmed, posted, paid, declined'), 'email': STR(''), 'phone': STR(''), 'rate': {'type': 'number'}, 'notes': STR('')})),
    'create_campaign': (t_new_campaign, 'Create a campaign to track creator posts.', S({'name': STR('Campaign name'), 'client': STR(''), 'brand': STR('Brand handle'), 'budget': {'type': 'number'}}, ['name'])),
    'add_campaign_post': (t_campaign_post, "Track a creator's post or reel in a campaign (fetches its numbers now).",
                          S({'campaign_id': {'type': 'integer'}, 'url': STR('Instagram post/reel link'), 'username': STR('Creator handle'), 'cost': {'type': 'number', 'description': 'Amount paid, INR'}}, ['campaign_id', 'url', 'username'])),
    'refresh_campaign': (t_campaign_refresh, "Re-fetch a campaign's creators and return the updated report.", S({'campaign_id': {'type': 'integer'}}, ['campaign_id'])),
    'utm_links': (t_utm, 'One UTM-tagged link per creator for tracking website visits in Google Analytics.',
                  S({'url': STR('Landing page'), 'campaign': STR('Campaign name'), 'creators': STR('Handles')}, ['url', 'campaign', 'creators'])),
    'set_niche': (t_niche, "Correct a creator's niches (max 3 from the allowed list). Empty niches switches back to automatic.",
                  S({'username': STR('Handle'), 'niches': STR('Niches separated by spaces, e.g. "food travel"')}, ['username'])),
    'retag_niches': (t_retag, 'Run Gemini niche detection again (only creators whose posts changed, unless force).', S({'usernames': STR('Handles, optional'), 'force': {'type': 'boolean', 'default': False}})),
    'audit_account': (t_audit, 'Full Instagram audit of any Business/Creator account (whole account history, not just recent posts): overall + section scores, '
                      'profile & Instagram SEO checks (name, bio, keywords, link), content mix, posting rhythm, hashtags (cap 5), engagement and reel views vs '
                      'researched benchmarks, best times (IST), growth, authenticity, competitors, monthly history, findings with sources, chart-ready rows, '
                      'research_tasks for you to web-search, and a report outline. Clients with access also get private insights: reach, saves, shares, audience. '
                      'Saved for month-on-month comparison. Uses ~1 API call per 100 posts plus 1 per competitor.',
                      S({'handle': STR('Instagram handle'), 'competitors': STR('Up to 4 competitor handles; default = the client\'s saved competitors'),
                         'save': {'type': 'boolean', 'default': True}}, ['handle'])),
    'audit_history': (t_audit_history, 'Past audits of an account: score trend, follower trend, profile changes (name/bio/link) between audits, issues fixed since the first audit.',
                      S({'handle': STR('Instagram handle')}, ['handle'])),
    'compare_accounts': (audit.compare, 'Live side-by-side of up to 6 Instagram accounts (saved or not): followers, engagement, reel views, posting rate, reel share, '
                         'hashtags, keywords, profile score. One API call each.', S({'handles': STR('Handles separated by spaces or commas')}, ['handles'])),
    'add_client': (t_add_client, "Add or update a client account (multiple clients supported) with its competitors. Checks whether private insights (level 2) "
                   "are accessible and, if not, explains how the client grants access. token_env = name of the env variable holding the client's token, optional.",
                   S({'handle': STR('Client Instagram handle'), 'competitors': STR('Competitor handles'), 'token_env': STR('Optional, e.g. IG_TOKEN_GREYLONGG'), 'notes': STR('')}, ['handle'])),
    'list_clients': (t_clients, 'All client accounts with competitors, notes and any planned profile change.', S({})),
    'remove_client': (audit.remove_client, 'Remove a client (its past audits are kept).', S({'handle': STR('Client handle')}, ['handle'])),
    'plan_profile_change': (audit.plan_profile, "Save the recommended new name/bio/link for a client after the user approves it. Flowingo can't edit Instagram "
                            "profiles (the API doesn't allow it): the client applies it, and the next audit_account reports whether the live profile matches. "
                            "With only handle: show the saved plan.",
                            S({'handle': STR('Client handle'), 'name': STR('New name field (keep within 30 chars)'), 'bio': STR('New bio (max 150 chars)'),
                               'website': STR('New link'), 'note': STR('Why / other changes, e.g. highlights, pinned posts')}, ['handle'])),
    'winning_formula': (planner.formula, "What works on an account: top vs weakest posts (whole history, scored against each post's own month) compared on "
                        "format, time (IST), weekday/weekend, hook style (question, number, 'you', short), caption length, CTA, collabs, hashtags. "
                        "Returns a recipe, what to avoid, example hooks and top reels. Use it before writing a content calendar.",
                        S({'handle': STR('Instagram handle')}, ['handle'])),
    'save_content_plan': (planner.save_plan, "Save a client's content calendar (Flowingo never posts; the client does). posts = list of "
                          "{date YYYY-MM-DD, format reel|carousel|photo|story, topic, hook, caption, hashtags (max 5), cta, notes}. "
                          "replace=true first clears existing items in that date range.",
                          S({'handle': STR('Client handle'), 'posts': {'type': 'array', 'items': {'type': 'object'}}, 'replace': {'type': 'boolean', 'default': False}}, ['handle', 'posts'])),
    'content_plan': (planner.plan_status, "A client's calendar for a month matched against what was actually posted (same format within 1 day): posted / missed / "
                     "upcoming, adherence %, engagement of planned vs unplanned posts, weekly chart rows. Stories can't be verified.",
                     S({'handle': STR('Client handle'), 'month': STR('YYYY-MM, default this month')}, ['handle'])),
    'clear_content_plan': (planner.clear_plan, 'Delete calendar items for a client between two dates (inclusive).',
                           S({'handle': STR('Client handle'), 'date_from': STR('YYYY-MM-DD'), 'date_to': STR('YYYY-MM-DD, default = date_from')}, ['handle', 'date_from'])),
    # ----- Planner (connected accounts, per workspace; never posts) -----
    'plan_list': (t_plan_list, 'Planner calendar for connected accounts: items between two dates (default this month) with status, late flag and counts per status. '
                  'Statuses: idea, draft, in_review, changes, approved, posted, skipped.',
                  S({'ig': STR('Connected account username or id, e.g. monoshiri.ai'), 'date_from': STR('YYYY-MM-DD'), 'date_to': STR('YYYY-MM-DD'), 'status': STR('Comma-separated statuses, optional')})),
    'plan_item': (t_plan_item, 'One planner item with its full comment and status history.', S({'item_id': {'type': 'integer'}}, ['item_id'])),
    'plan_add': (t_plan_add, 'Add planner items (max 100). Each: {date YYYY-MM-DD, format reel|carousel|photo|story, title, pillar, occasion, hook, caption, '
                 'hashtags (max 5), cta, brief (shot list), notes, time_ist HH:MM, status idea|draft|in_review|approved}. Save only after the user approves the plan.',
                 S({'items': {'type': 'array', 'items': {'type': 'object'}}, 'ig': STR('Connected account username or id, e.g. monoshiri.ai')}, ['items'])),
    'plan_update': (t_plan_update, 'Edit a planner item. fields = any of date, time_ist, format, title, pillar, occasion, hook, caption, hashtags, cta, brief, notes, assignee, ig.',
                    S({'item_id': {'type': 'integer'}, 'fields': {'type': 'object'}}, ['item_id', 'fields'])),
    'plan_set_status': (t_plan_status, 'Move a planner item: idea, draft, in_review, changes (note required: what to change), approved, posted (optional permalink), skipped. '
                        'Approve only when the user says so.',
                        S({'item_id': {'type': 'integer'}, 'status': STR('New status'), 'note': STR('Reason / feedback'), 'permalink': STR('Instagram link, for posted')}, ['item_id', 'status'])),
    'plan_comment': (t_plan_comment, 'Add a comment to a planner item.', S({'item_id': {'type': 'integer'}, 'body': STR('Comment')}, ['item_id', 'body'])),
    'plan_delete': (t_plan_delete, 'Delete a planner item (prefer status skipped to keep history).', S({'item_id': {'type': 'integer'}}, ['item_id'])),
    'plan_summary': (t_plan_summary, 'Planned vs posted for a month: planned, posted, missed, upcoming, adherence %, items waiting for approval, missed items, '
                     'weekly chart rows, engagement on reach of planned vs unplanned posts.',
                     S({'ig': STR('Connected account username or id, e.g. monoshiri.ai'), 'month': STR('YYYY-MM, default this month')})),
    'plan_ideas': (t_plan_ideas, 'Gemini post ideas for a connected account and date window (max 45 days), using what works on the account. '
                   'Prefer your own web research for festivals and trends, then save with plan_add; save=true stores Gemini ideas directly as status idea.',
                   S({'ig': STR('Connected account username or id, e.g. monoshiri.ai'), 'date_from': STR('YYYY-MM-DD'), 'date_to': STR('YYYY-MM-DD'), 'count': {'type': 'integer', 'default': 8},
                      'about': STR('What the brand does, offers, audience'), 'language': STR('English, Hinglish or Hindi'), 'save': {'type': 'boolean', 'default': False}})),
    'plan_write': (t_plan_write, 'Gemini draft for a planner item or topic: 3 hooks, caption, hashtags (max 5), CTA, shot list. apply=true fills only empty fields of the item.',
                   S({'item_id': {'type': 'integer'}, 'topic': STR('If no item_id'), 'format': STR('reel, carousel, photo or story'), 'about': STR('Brand brief'),
                      'language': STR('English, Hinglish or Hindi'), 'tone': STR(''), 'emojis': {'type': 'boolean', 'default': False}, 'apply': {'type': 'boolean', 'default': False}})),
    'plan_match': (t_plan_match, 'Mark planner items posted now by matching them to live posts saved by the metrics job (same format, within 1 day). Runs hourly anyway.',
                   S({'ig': STR('Connected account username or id, e.g. monoshiri.ai')})),
    # ----- Competitors (tracked per workspace; public data) -----
    'competitors_list': (t_comp_list, "The workspace's tracked competitors: followers, change over 7/30 days, engagement, reel views, posts per week, unseen alerts.", S({})),
    'competitors_add': (t_comp_add, 'Track competitors (Business/Creator accounts; 1 API call per new handle; limit per workspace). ig = own connected account they compete with.',
                        S({'handles': STR('Handles separated by spaces or commas'), 'ig': STR('Own connected account, optional'), 'notes': STR('')}, ['handles'])),
    'competitors_remove': (t_comp_remove, 'Stop tracking a competitor.', S({'username': STR('Handle')}, ['username'])),
    'competitor_detail': (t_comp_detail, 'One tracked competitor: follower series since tracking began, format mix with engagement and views, posting days/times (IST), '
                          'top posts, brands/creators they tag, recent alerts.', S({'username': STR('Handle')}, ['username'])),
    'competitors_benchmark': (t_comp_benchmark, 'Own connected account vs tracked competitors vs Indian benchmarks (engagement by tier/brand, posts per week, reel share), '
                              'with own rank per metric and chart rows.', S({'ig': STR('Own connected account, optional')})),
    'competitor_collabs': (t_comp_collabs, 'Brands and creators the tracked competitors tag (likely collabs/partners), sponsored counts, which competitors, examples.',
                           S({'days': {'type': 'integer', 'default': 30}})),
    'competitor_alerts': (t_comp_alerts, 'Competitor alerts: posts taking off (engagement 2.5x or reel views 3x their usual), follower spikes, new collabs/sponsored posts.',
                          S({'unseen': {'type': 'boolean', 'default': True}, 'mark_seen': {'type': 'boolean', 'default': False}})),
    # ----- Influencers (workspace-scoped; prefer these over the older global creator tools) -----
    'influencer_usage': (t_inf_usage, 'Lookup quota this month for the workspace (used, limit, left) and how many creators it has.', S({})),
    'influencer_search': (t_inf_search, 'Search the workspace\'s own creators in plain English or Hinglish (e.g. "food creators in Delhi 10k-100k 3%+ low risk"). '
                          'Only creators this workspace looked up are searchable.',
                          S({'query': STR('Plain-language search'), 'limit': {'type': 'integer', 'default': 20}, 'sort': STR('er_median, followers, views_median or posts_per_week'),
                             'list_id': {'type': 'integer', 'description': 'Only creators in this shortlist'}})),
    'influencer_lookup': (t_inf_lookup, 'Fetch creators (Business/Creator accounts) and add them to the workspace. Each new handle or refresh counts toward the '
                          'monthly quota (default 300); creators already in the workspace are free. Max 30 per call.',
                          S({'handles': STR('Handles separated by spaces or commas'), 'refresh': {'type': 'boolean', 'default': False}}, ['handles'])),
    'influencer_profile': (t_inf_profile, 'Full profile of a workspace creator: metrics, engagement by format, authenticity/risk, collabs, growth, rate card, '
                           'shortlists, pipeline stage, campaigns.', S({'username': STR('Instagram handle')}, ['username'])),
    'influencer_rate_card': (t_inf_rate, 'Estimated INR fee range per deliverable (reel, carousel, photo, story) with the reasoning.', S({'username': STR('Instagram handle')}, ['username'])),
    'influencer_brief': (t_inf_brief, 'Gemini draft: outreach email + DM + creative brief + dos/donts for a creator (optionally for a campaign). Text only; Flowingo '
                         'sends nothing. Placeholders like [fee] are left for the user.',
                         S({'username': STR('Instagram handle'), 'campaign_id': {'type': 'integer'}, 'goal': STR(''), 'offer': STR('What the creator gets'), 'language': STR('English, Hinglish or Hindi'),
                            'sender': STR('Brand/agency name')}, ['username'])),
    'influencer_suggestions': (t_inf_suggestions, 'Accounts the workspace\'s creators tag that are not looked up yet (discovery by snowball).', S({})),
    'influencer_brand': (t_inf_brand, 'Which workspace creators tagged a brand, sponsored first.', S({'brand': STR('Brand handle')}, ['brand'])),
    'influencer_lists': (t_inf_lists, 'Workspace shortlists. No args: all lists. list_id: creators in it. create_name: make a new list.',
                         S({'list_id': {'type': 'integer'}, 'create_name': STR('Name for a new list'), 'client': STR('Client for a new list')})),
    'influencer_list_add': (t_inf_list_add, 'Add workspace creators to a shortlist (look them up first).',
                            S({'list_id': {'type': 'integer'}, 'usernames': STR('Handles'), 'note': STR('')}, ['list_id', 'usernames'])),
    'influencer_list_remove': (t_inf_list_remove, 'Remove a creator from a shortlist.', S({'list_id': {'type': 'integer'}, 'username': STR('Instagram handle')}, ['list_id', 'username'])),
    'influencer_pipeline': (t_inf_pipeline, 'Outreach pipeline of the workspace. No username: everyone + stage counts. With username: set stage (shortlisted, contacted, '
                            'replied, negotiating, confirmed, posted, paid, declined), email, phone, rate (INR), notes. Never contacts anyone.',
                            S({'username': STR('Handle, optional'), 'stage': STR(''), 'email': STR(''), 'phone': STR(''), 'rate': {'type': 'number'}, 'notes': STR('')})),
    'influencer_campaigns': (t_inf_campaigns, 'Workspace campaigns (no id) or one campaign with its deliverables.', S({'campaign_id': {'type': 'integer'}})),
    'influencer_campaign_create': (t_inf_campaign_create, 'Create a campaign. brand = the Instagram handle creators tag (used to find their posts automatically); '
                                   'hashtags = campaign hashtags that also count.',
                                   S({'name': STR('Campaign name'), 'brand': STR('Brand handle'), 'client': STR(''), 'budget': {'type': 'number'}, 'starts': STR('YYYY-MM-DD'),
                                      'ends': STR('YYYY-MM-DD'), 'goal': STR(''), 'brief': STR(''), 'hashtags': STR('')}, ['name'])),
    'influencer_deliverables_add': (t_inf_deliv_add, 'Add deliverables to a campaign: items = [{username, kind reel|carousel|photo|story, due YYYY-MM-DD, fee INR, notes}].',
                                    S({'campaign_id': {'type': 'integer'}, 'items': {'type': 'array', 'items': {'type': 'object'}}}, ['campaign_id', 'items'])),
    'influencer_deliverable_update': (t_inf_deliv_update, 'Update a deliverable: fields = any of status (planned, posted, cancelled), url (post link; marks posted), due, fee, kind, notes.',
                                      S({'deliverable_id': {'type': 'integer'}, 'fields': {'type': 'object'}}, ['deliverable_id', 'fields'])),
    'influencer_campaign_report': (t_inf_report, 'Campaign results: per deliverable views, engagements, CPV, CPE, EMV, missed; totals incl. CPM and budget left; chart rows. '
                                   'match=true first finds new creator posts that tag the brand (1 API call per creator, cached).',
                                   S({'campaign_id': {'type': 'integer'}, 'match': {'type': 'boolean', 'default': False}}, ['campaign_id'])),
    'api_usage': (engine.api_usage, "How much of Meta's API limit is used (Business Discovery hourly, client insights daily), whether calls are paused "
                  "and until when, and how many accounts are cached. Check it before big jobs (many audits/compares); cached accounts cost no calls.", S({})),
    'youtube': (t_youtube, "A creator's linked YouTube channel stats; pass channel to link one. Needs YOUTUBE_API_KEY.", S({'username': STR('Instagram handle'), 'channel': STR('YouTube @handle or channel id, optional')}, ['username'])),
}


INSTRUCTIONS = """Flowingo: Instagram creator discovery and client account audits for Indian brands and agencies. Read-only on Instagram: it never posts, replies, messages or edits profiles.
For an audit or "full insights" request:
1. Call audit_account (it covers the whole account history). For a client, competitors come from add_client unless given.
2. Research it yourself: run every item in research_tasks with web search, plus anything the findings raise. Cite links. Benchmarks in benchmark_sources are a baseline; prefer fresher sources you find.
3. Write the report as a Claude Doc (or an artifact if Docs is unavailable), following report_outline. Draw interactive charts from charts[].rows (one chart per decision, finding in the title).
4. Profile & SEO: write 2-3 options for name field (within 30 chars) and bio (within 150 chars) using the keywords and your research. When the user picks one, save it with plan_profile_change; the next audit checks if it is live.
5. Content calendar. For a CONNECTED account (Flowingo workspace) use the planner tools: plan_list / plan_summary to see what exists, research festivals and trends, write the plan, and after the user approves save it with plan_add (status draft, or approved if they said so); plan_write drafts captions. For any other client handle: run winning_formula (also inside audit_account), research festivals/trends/sales for the dates, then write the plan (date, format, topic, hook, caption, max 5 hashtags, CTA) as a Claude Doc table; after the user approves, save it with save_content_plan. Later, content_plan shows what was posted vs missed and how planned posts performed.
6. Competitors of a connected account: competitors_benchmark, competitor_detail, competitor_collabs and competitor_alerts read saved data (refreshed every 12 h), so they cost no API calls; competitors_add costs 1 call per new handle.
7. Influencer marketing: use the influencer_* tools (workspace-scoped: search only covers creators this workspace looked up; influencer_lookup spends the monthly quota). The older search_creators/get_creator/add_creators tools are the legacy global set.
8. Say what the data can't show (stories, highlights, category, contact buttons; carousels have no views) instead of guessing. Level 1 = public data; level 2 = private insights after the client grants access (how_to_connect)."""

PROMPTS = {'client_audit': ('Full Instagram audit report for a client, with live research and charts in a Claude Doc.',
                            [{'name': 'handle', 'description': 'Instagram handle', 'required': True},
                             {'name': 'competitors', 'description': 'Competitor handles, optional', 'required': False}]),
           'content_calendar': ('30-day content calendar for a client, built from its winning formula plus live research.',
                                [{'name': 'handle', 'description': 'Client Instagram handle', 'required': True},
                                 {'name': 'month', 'description': 'Month, e.g. January 2027', 'required': False}])}


def prompt_text(handle, competitors='', month='', name='client_audit'):
    if name == 'content_calendar':
        return (f'Make a content calendar for @{handle.lstrip("@")}' + (f' for {month}' if month else ' for the next 30 days') +
                '. Run Flowingo winning_formula first, research Indian festivals, sales and trends for those dates on the web, then write '
                'the plan as a Claude Doc table (date, format, topic, hook, caption, max 5 hashtags, CTA) following the recipe. '
                'After I approve, save it with save_content_plan.')
    return (f'Run a full Instagram audit of @{handle.lstrip("@")}' + (f' against {competitors}' if competitors else '') +
            ' with Flowingo audit_account. Then do every research task on the web, and write a Claude Doc report following report_outline: '
            'scores, interactive charts from the chart rows, profile & SEO rewrite options (name + bio), content and posting plan, competitors, '
            'live research with links, and a 30-day action plan. Hinglish-friendly, client-ready.')


def handle(msg):
    method, mid = msg.get('method'), msg.get('id')
    if mid is None:  # notification
        return None
    if method == 'initialize':
        return {'protocolVersion': msg.get('params', {}).get('protocolVersion', '2025-06-18'),
                'capabilities': {'tools': {}, 'prompts': {}}, 'serverInfo': {'name': 'flowingo', 'version': '0.4.0'}, 'instructions': INSTRUCTIONS}
    if method == 'prompts/list':
        return {'prompts': [{'name': n, 'description': d, 'arguments': a} for n, (d, a) in PROMPTS.items()]}
    if method == 'prompts/get':
        name, args = msg['params']['name'], msg['params'].get('arguments') or {}
        if name not in PROMPTS:
            raise KeyError(f'Unknown prompt {name}')
        return {'description': PROMPTS[name][0], 'messages': [{'role': 'user', 'content': {'type': 'text', 'text': prompt_text(name=name, **args)}}]}
    if method == 'ping':
        return {}
    if method == 'tools/list':
        return {'tools': [{'name': n, 'description': d, 'inputSchema': s} for n, (_, d, s) in TOOLS.items()]}
    if method == 'tools/call':
        name, args = msg['params']['name'], msg['params'].get('arguments') or {}
        if name not in TOOLS:
            raise KeyError(f'Unknown tool {name}')
        try:
            out = TOOLS[name][0](**args)
            return {'content': [{'type': 'text', 'text': json.dumps(out, ensure_ascii=False, default=str)}], 'isError': isinstance(out, dict) and 'error' in out}
        except Exception as e:
            return {'content': [{'type': 'text', 'text': f'{type(e).__name__}: {e}'}], 'isError': True}
    raise KeyError(f'Method not found: {method}')


def rpc(msg):
    """One JSON-RPC message in, reply dict out (None for notifications). Shared by stdio and HTTP (api/mcp.py)."""
    try:
        res = handle(msg)
        return None if res is None else {'jsonrpc': '2.0', 'id': msg['id'], 'result': res}
    except Exception as e:
        print(traceback.format_exc(), file=sys.stderr)
        return {'jsonrpc': '2.0', 'id': msg.get('id'), 'error': {'code': -32601 if isinstance(e, KeyError) else -32603, 'message': str(e)}}


def main():
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue
        reply = rpc(msg)
        if reply is not None:
            sys.stdout.write(json.dumps(reply, ensure_ascii=False) + '\n')
            sys.stdout.flush()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
