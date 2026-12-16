# Flowingo v2 plan (approved 2026-12-16)
All-in-one Instagram tool for brands, agencies, creators and social media managers. Invite-only beta.
Modules: 0 Foundation (done) · 1 Own metrics (done) · 5 DM automation (done, live-tested) · 4 Planner (built 2026-12-17) · 2 Competitors (built 2026-12-17) · 3 Influencer upgrades (built 2026-12-17) · frontend pass · Meta App Review.
Rules: official API only; DMs/replies only to people who interacted; no auto-publishing yet; bot texts English, no emojis.
Research behind it: market/API report (owner's file, 2026-12-16): compete on agency analytics + benchmarks + discovery in INR; workspace-scoped lookups to avoid Meta Platform Terms 3.a.v; leave Vercel Hobby before paid users.

# Instagram creator discovery: zero-budget plan

Saved 2026-11-25. Status: planning, nothing built. Instagram only.

## Resume here
**Business Discovery works (tested 2026-12-09)** in development mode, Standard Access, no Facebook Page.
Setup that worked: Meta app "Flowingo" (Business type, owned by business portfolio "Suraj Pandit") -> Instagram product -> **API setup with Unified login** -> Facebook Login for Business configuration (system-user token, never expires) with `instagram_manage_insights` and `business_management` added to the template's permissions -> IG account nyx._suraj (id 17841414424050877) added as Instagram Tester -> Generate token.
- Without `instagram_manage_insights` in the configuration: error 10 "Application does not have permission".
- Facebook Page creation failed ("Page policies") and plain Instagram Login isn't offered to new apps; Unified login avoids both.
- Token and IG id live in `.env` (gitignored). `test_discovery.py <handles>` prints followers, posts, recent post fields and engagement rate.
- Fields returned: username, name, biography, website, followers_count, follows_count, media_count; posts: caption, like_count, comments_count, view_count, timestamp, media_type, permalink.
- **Rotate the token** after testing: it was pasted in chat.
**Built 2026-12-09:** `engine.py` (fetch 25 posts, median engagement excluding posts <48h, per-format stats, posts/week, sponsored share, niche/city tags, Hinglish query parser, SQLite `flowingo.db`; `python engine.py test` self-check) · `server.py` (local only, http://127.0.0.1:8787) · `web/` app (Discover, profile sheet with contact sheet, Add creators) · `web/brand.html` brand kit · `web/logos/` 3 concepts, concept 1 (loupe) in use.
Run: `python server.py`. Add creators: Add creators page, or `python engine.py add handle1 handle2`.
Brand: warm graphite neutrals, flamingo marker #D93A52 (small text #B8263F), Instrument Sans + Geist Mono, Instrument Serif for marketing headlines only; signature = hand-drawn marker ring, one per view.
**All 4 phases built 2026-12-09** (see SETUP.md for everything, RESEARCH.md for market): risk band, collabs from captions (API strips "@"), suggestions, shortlists + client report PDF, CSV/Sheets import-export, language/city-tier filters, cost estimate in lakh/crore, campaigns + UTM, pipeline with email/WhatsApp links, own-account insights (30-day profile + per post; comment replies and scheduler removed by owner), YouTube module (needs YOUTUBE_API_KEY), MCP server (mcp_server.py, not registered yet).
Gemini niches added 2026-12-09 (niche_ai.py, lite models only per owner: save cost; manual override > Gemini > keywords).
Next: owner picks the logo; rotate Gemini key; regenerate token; add YouTube key; register MCP; more creator handles; hosting when others need access.

## Decision
Internal tool for the agency first, about 2,000 creators in chosen niches. Not a Modash copy. Budget: zero.

**Must stay expandable** (owner requirement, 2026-12-09): Meta offers many more permissions and features, and the app will grow into them.
- Request only the permissions a feature needs now; add more per feature later (App Review justifies each one with a screencast).
- Keep each data source (Business Discovery, creator login, Creator Marketplace, later others) as its own small module feeding one creator table, so adding a source doesn't touch search or UI.
- Store which permission/source each field came from and when, so new data can be added and old data deleted on request.

**End goal: expose it as an MCP server for Claude / ChatGPT** (owner, 2026-12-09). Candidate tools: lookup_creator, compare_creators, search_creators, my_insights, reply_comment, publish_post. Write actions (publish, comment, DM) must ask the user to confirm. All features share one rate limit (~200 calls/hour per user).
In development mode the owner grants themselves all needed permissions at once for testing: instagram_basic, instagram_manage_insights, pages_show_list, pages_read_engagement, business_management, instagram_manage_comments, instagram_content_publish, instagram_manage_messages, pages_manage_metadata, instagram_creator_marketplace_discovery (test data until approved). App Review later still requests per feature.

Meta app setup (2026-12-09): use case **Other** (old experience), app type **Business**, no business portfolio yet, then Instagram product with **API setup with Facebook login**.

## Free Instagram data (Meta docs, read 2026-11-25)
| Source | Gives | Catch |
|---|---|---|
| Creator Marketplace API `/<IG_USER_ID>/creator_marketplace_creators` | Search by country, followers, interests, username; `similar_to_creators`; reach; engaged-audience age, gender, top countries and cities; email; recent media; past partners | Advanced Access via App Review, eligible brand, Page token. Standard access = test data only. India support and cost not stated. 5000 calls/user/hour |
| Business Discovery `business_discovery.username(<handle>)` | followers_count, media_count, media with like_count, comments_count, some view_count | Handle must be known. Business/Creator accounts only, age-gated excluded. Access level **not stated**: test it. Caption/timestamp not confirmed |
| Creator login (opt-in) | follower_demographics (100+ followers) and engaged_audience_demographics (100+ engagements): age, gender, city, country | Advanced Access for accounts not owned or managed. Top 45 values, up to 48 h delay |
| Hashtag search | Posts for 30 unique hashtags / 7 days | App Review (Instagram Public Content Access). Username not shown in docs |

Business Discovery limit: 200 x users calls per rolling hour. One user, 2,000 creators = about 10 hours.

Meta Platform Terms: no selling or licensing Platform Data (3.a.iv); no processing without valid user consent to build or augment user profiles (3.a.v); delete on request (3.d). Keep it internal, store little. Before SaaS: opt-in creators or legal advice. The internal database itself should also be checked against 3.a.v.

## Stack (free, on this PC)
SQLite + FTS5; multilingual embeddings on the RTX 3050; rules for followers/city/gender then a small local model; one Python backend, one web page, run locally.

## Steps
1. Meta developer app; link the IG professional account to a Facebook Page.
2. Test Business Discovery on one known creator (decides the plan).
3. Hand-list 200 handles: client campaigns, tagged posts, public lists.
4. Week 2: fetch stats; compute engagement and posting frequency.
5. Week 3: search, filters, profile page.
6. Week 4: creator join form and login for real audience data.
7. In parallel: Creator Marketplace eligibility + App Review.

Skip for now: fake-follower scores, lookalikes, email, campaign tracking, payments.

## Product edge
Hinglish search that catches cities; audience vs creator kept separate; visible message when filters were not applied.

## Rules
- No scraping.
- Keep `modash-recon` material, code and trial data out of this project (Modash terms restrict reverse engineering; risk is higher if competing).
- `modash-recon/build-plan.md` is superseded by this file (it suggested YouTube first).

## Sources
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery/
- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/creator-marketplace
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search/
- https://developers.facebook.com/documentation/instagram-platform/api-reference/instagram-user/insights
- https://developers.facebook.com/docs/graph-api/overview/rate-limiting/
- https://developers.facebook.com/terms/
