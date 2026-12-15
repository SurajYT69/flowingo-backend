# Flowingo: run, set up, extend

## Run
```
cd "D:\TEST\New folder\instagram-discovery"
python server.py          # http://127.0.0.1:8787
```
Self-checks: `python engine.py test`, `python features.py`, `python account.py`, `python youtube.py`.

## What each part does
| Area | Where | Notes |
|---|---|---|
| Discover, filters, Hinglish search, @brand search | Discover | Risk, language, city tier, cost estimate per creator |
| Niche detection | Profile header, filters, search | Gemini (cheapest lite model) reads bio + captions: niches, sub-niche, style, language, brand safety. Manual 'Edit niche' wins. Falls back to keywords without GEMINI_API_KEY |
| Fake-follower risk band | Profile → Authenticity | Public signals only, not proof |
| Tagged brands / collabs | Profile → Tagged accounts | Read from captions (API strips "@"), unverified until fetched |
| Suggestions (snowball discovery) | Suggestions | Accounts your saved creators tag |
| Shortlists + client report PDF | Shortlists → Client report → Print or save as PDF | CSV for Google Sheets |
| Import from Sheets / CSV | Add creators | Sheet must be shared "Anyone with the link" |
| Pipeline + outreach | Pipeline | Email and WhatsApp open with a ready message (click-to-chat, free) |
| Campaign tracking + report | Campaigns | Paste live post links; numbers snapshot on every refresh; UTM links per creator |
| Own account insights | My account | 30-day totals, daily reach, views by format and audience, interactions, audience, best time, per-post views/reach/likes/comments/shares/saves/watch time. Read-only |
| YouTube | Profile → YouTube | Needs a free API key (below) |
| MCP for Claude / ChatGPT | mcp_server.py | Read and organise only; never posts |

## Gemini niches
- Key in `.env` as `GEMINI_API_KEY` (from Google AI Studio). It was pasted in chat on 2026-12-09: rotate it.
- Models in `config.json`: `gemini_model` / `gemini_fallback_model` (both lite = lowest cost). Batches of 20 creators, re-run only when a creator's text changes; busy errors retry after 5/15/30 s.
- Re-tag manually: `python niche_ai.py` (changed only) or `python niche_ai.py --force` (everyone).
- Free-tier data may be used by Google to improve its products; creators' posts are public.

## Daily refresh (follower growth history)
Run once a day: `python engine.py refresh` (1 API call per creator). To automate on Windows, create a Task Scheduler task:
```
schtasks /Create /SC DAILY /ST 09:00 /TN "Flowingo refresh" /TR "python \"D:\TEST\New folder\instagram-discovery\engine.py\" refresh"
```

## YouTube (free)
1. console.cloud.google.com → new project → APIs & Services → enable **YouTube Data API v3**.
2. Credentials → Create credentials → API key. Restrict it to YouTube Data API v3.
3. Add a line to `.env`: `YOUTUBE_API_KEY=...` and restart server.py.
Quota: 10,000 units/day free; one creator costs about 3.

## MCP (Claude Code)
```
claude mcp add flowingo -- python "D:\TEST\New folder\instagram-discovery\mcp_server.py"
```
23 tools: search, get/compare creators, creator posts, add/refresh creators, Google Sheet import, CSV export, shortlists (add, view, remove), suggestions, brand collabs, pipeline, campaigns (create, add post, refresh, report), UTM links, niche override and re-tag and YouTube. Your own account's insights are not exposed (app only). Nothing posts, replies or messages anyone; nothing deletes creators, lists or campaigns.

Then ask Claude: "search my Flowingo creators for Delhi food creators with 3%+ engagement and add the top 5 to a Diwali shortlist".

## Needs your accounts or Meta approval (not built yet, by design)
- **Creator opt-in (real audience data of other creators):** creators log in through Unified login with your Flowingo app. Needs a public HTTPS redirect URL (hosting), then App Review for Advanced Access (instagram_manage_insights) + Business Verification.
- **Creator Marketplace API (discover new creators with audience data):** App Review for `instagram_creator_marketplace_discovery`; brand must be eligible for Instagram's creator marketplace.
- **Hashtag search:** App Review for Instagram Public Content Access.
- **WhatsApp Business Cloud API (send from the tool, templates, replies):** Meta Business verification, a phone number, per-conversation charges. Until then, the free wa.me click-to-chat links in Pipeline work.
- **Shopify discount codes per creator:** needs a Shopify store connection (Admin API token) for a D2C client.
- **Creator payouts (Razorpay / Cashfree Payouts):** business KYC, payouts product activation, TDS handling. Keep manual until the rest is in use.
- **Comment replies and post scheduling:** removed for now (2026-12-09). The token already has the permissions if they come back.
- **Hosting (so others can log in and daily refresh runs without your PC):** a small VPS or Render/Fly free tier + a domain.

## Security
- `.env` holds a never-expiring token. It was pasted in chat on 2026-12-09: regenerate it in Meta (Instagram → API setup with Unified login → Generate token) and replace it in `.env`.
- server.py listens on 127.0.0.1 only. Don't expose it to the internet without adding login.
- `flowingo.db` contains creators' public contact details. Delete a creator's data on request.

## Assumptions to edit
`config.json`: expected engagement by tier, ₹ per 1,000 views for cost estimates, media value rates, minimum followers for comparisons.
