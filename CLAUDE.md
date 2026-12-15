# Flowingo: where we stand (2026-12-09, evening)

Zero-budget, Instagram-only creator discovery + agency tool for India. Owner: Suraj (nyx._suraj). Talks in Hinglish, wants terse answers and whole jobs done. Saves money everywhere: no paid services, no scraping.

## Run it
- App: `python server.py` → http://127.0.0.1:8787 (threaded, stdlib only). Hard refresh (Ctrl+F5) after front-end edits.
- Stop old copies first (PowerShell): `Get-CimInstance Win32_Process -Filter "Name='python.exe'" | ? { $_.CommandLine -match 'server\.py' } | % { Stop-Process -Id $_.ProcessId -Force }`
- Self-checks: `python engine.py test`, `python features.py`, `python niche_ai.py test`, `python images.py`, `python youtube.py`, `python audit.py test`, `python planner.py test`, `python account.py`, `python api/mcp.py`
- Audit: `python audit.py run <handle> [competitors]` · daily client follower snapshot: `python audit.py refresh`
- Refresh all creators: `python engine.py refresh` · Re-tag niches: `python niche_ai.py [--force]`
- Windows: set `PYTHONIOENCODING=utf-8` when printing captions. Don't use `python -I` for project scripts (blocks local imports).

## Data source (works, free)
- Meta app **Flowingo** (id 1472127644399406, Development mode, type Business), **Unified login** (no Facebook Page; Page creation was blocked). Business portfolio "Suraj Pandit". Config id 1168533045672178 with `instagram_manage_insights` + `business_management` (without them Business Discovery fails with error 10).
- System-user token, never expires. IG user id 17841414424050877. Graph v25.0.
- Business Discovery reads only Business/Creator accounts by exact handle (personal = "Invalid user id"). One call = profile + last 25 posts. App limit ~200 calls/hour ("Application request limit reached" #4); Meta dashboard shows usage.
- **API budget (2026-12-10):** Meta's limit is mostly `total_time` (processing time), not call count: big 100-post pages hit it first (call_count was 30% when total_time hit 102%). So `engine.fetch/fetch_all` cache raw data in Supabase `fetch_cache`: full history read once (older pages without image links), then only the newest 25/100 posts per fetch merged in; full re-page every 30 days. Audit serves cache ≤6 h, competitors ≤12 h, formula ≤24 h, calendar ≤3 h; `engine.add` (creator refresh) stays fresh. Per Meta's rate-limit doc: Business Discovery = app-level limit (200 × daily users / rolling hour, header `X-App-Usage`, errors 4/17/32/613); client insights = Instagram BUC (4800 × impressions / 24 h, header `X-Business-Use-Case-Usage` with `estimated_time_to_regain_access`, error 80002). Separate pauses (`__limit_app__` 30 min, `__limit_buc__` = Meta's ETA) and shared usage (`__usage__`) live in `fetch_cache`; above 75% or while paused, calls stop and cache is served (stale note). The dashboard meter shows call_count only; `total_time` is the real bottleneck (93% while dashboard said 70% left). Fetch threads capped at 2 (no spikes). MCP tool `api_usage` shows it all. `python audit.py refresh` nightly updates clients + competitors so daytime audits cost ~0 calls.
- `META_API.md` (2026-12-10): Graph API + Instagram docs digest. v25.0 works until 2028-07-29 (latest v27.0, notes unread). Error 341 joins the breaker; 'Invalid user id' (#110) handles are skipped for 7 days (`engine.dead`, failures table); `appsecret_proof` is sent when `IG_APP_SECRET` is in .env/Vercel.
- Views come only for reels/videos. Captions arrive without "@", so handles are guessed (features.handles).
- Instagram image links expire in ~1 day → `images.py` saves copies to `cache/`, served at `/img?u=` (only cdninstagram.com / fbcdn.net).

## Files
- `engine.py` fetch, metrics, enrich, search (Hinglish parser), lists, CSV/Sheets, campaigns, UTM, pipeline. DB = **Supabase Postgres** (project flowingo.in, ref algqmdbhdzebyuxlrhsd, Mumbai) when `DATABASE_URL` is set; `engine.PG` wraps psycopg sqlite3-style (translates `?`, `insert or replace`, lastrowid). Without it, falls back to SQLite `flowingo.db` (now a stale backup, 2026-12-09). Schema changes: Supabase MCP `apply_migration` (+ add to `engine.TABLES`). RLS on, no policies (API closed).
- `features.py` tier, fake-follower risk band, collabs, language, city tier, cost estimate, snowball, EMV. Cost (2026-12-09, from Indian 2026 rate-card research): per reel = median reel views/1000 × tier rate (₹600–1,200) × primary-niche × engagement (0.8–1.25 vs tier ER) × tier-2/3 city 0.85 × regional language 0.85, clamped to tier floor/cap, shown as mid ×0.6–1.8. All numbers in config.json `cost_model`; computed last in `engine.enrich`. Excludes usage rights/whitelisting/exclusivity.
- `niche_ai.py` Gemini niches: `gemini-flash-lite-latest`, fallback `gemini-3.5-flash-lite` (cheapest only, owner's rule). Batch 20, trimmed text, re-runs only when text changes, retries 429/5xx. Order: manual override > Gemini > keywords. 22 niches in config.json.
- `account.py` insights (read-only) for the owner's account or any client (`ig_id` + `token_env` = env var name holding a client token).
- `audit.py` (2026-12-10) client audits: multiple clients (`clients` table: competitors, planned profile change), level 1 public audit of the whole account (`engine.fetch_all`, 100 posts/call, 30 s budget) scored on the recent 25 vs researched benchmarks in config.json `audit` (with sources), lifetime/monthly history, competitors, findings, chart rows, `research_tasks` for Claude to web-search; level 2 adds private insights when the client grants partner access. Saved in `audits` for month-on-month. Profiles can't be edited via API: `plan_profile_change` saves the approved name/bio and the next audit checks it.
- `planner.py` (2026-12-10) winning formula (top vs bottom 10% posts by ER relative to their own month: format, IST time, weekend, hook style, caption length, CTA, collabs, hashtags → recipe/avoid/example hooks; also inside audit_account) + content calendar (`calendar` table, clients only; plan matched to live posts by format ±1 day IST → posted/missed/upcoming, adherence, planned-vs-unplanned ER; stories unverifiable). Never posts.
- `youtube.py` (needs YOUTUBE_API_KEY). `images.py`.
- `server.py` web API. `mcp_server.py` stdio MCP, 35 tools + `client_audit` and `content_calendar` prompts + server `instructions` (audit → web research → Claude Doc report with charts). Audit tools: audit_account, audit_history, compare_accounts, add_client, list_clients, remove_client, plan_profile_change, winning_formula, save_content_plan, content_plan, clear_content_plan. Rule: backend + MCP only, owner said don't touch frontend for these. `api/mcp.py` same tools over Streamable HTTP (stateless) on **Vercel** project `flowingo` (team flowingoin-9304, region bom1): https://flowingo-ten.vercel.app/mcp, Bearer `MCP_TOKEN`. Deploy: `vercel deploy --prod --yes`. `.vercelignore` is an allow-list (keeps .env/db/docs off Vercel). Vercel env: DATABASE_URL, MCP_TOKEN, IG_*, GRAPH_VERSION, GEMINI_API_KEY. Vercel Hobby = non-commercial (owner's choice).
- `web/` index.html, app.js, app.css, brand.html (brand kit), report.html (client PDF), logos/ (concept 1 "loupe" in use).
- `PLAN.md` plan/history, `SETUP.md` setup + what needs approval, `RESEARCH.md` competitors.
- `DESIGN.md` design system for the landing page + future React app (tokens, type, components, motion).
- `logo/final/` logo kit: SVG masters, `web/` favicon + PWA icons + head snippet, IG avatar, board, `source/build_final.py` regenerates all. `logo/concepts`, `logo/a-refine` = earlier rounds.
- `landing-preview/palettes.html` palette comparison page (serve with `python -m http.server 8790` in that folder).
- `landing/` new Next.js landing page (local only for now: `npm run dev` → http://localhost:3000). Waitlist form is UI only (saves nothing yet).
- `.env` (gitignored): IG_USER_TOKEN, IG_USER_ID, GRAPH_VERSION, GEMINI_API_KEY, DATABASE_URL (Supabase transaction pooler :6543), MCP_TOKEN. Only dependency: `psycopg[binary]`.

## Built
Discover (search, filters, risk, cost, niches), creator profile (contact sheet, interactive per-post chart: engagement/views/likes/comments, Edit niche), suggestions, add creators (handles or Google Sheet), shortlists + client report, pipeline, campaigns + UTM, My account (7/14/30-day range, metric-switch cards, crosshair chart, hover bars, sortable posts), brand kit. 30 creators saved (Supabase), 11 failed handles.

Removed on purpose: comment replies and post scheduler (owner asked). The app and MCP must never post, reply or message on Instagram.

## Brand
**2026-12-10: owner dislikes the current frontend and Pop Candy. Wants Apple-style minimal premium SaaS (no pop/colourful). Redesign on hold: don't change frontend until they say go.** Below is the old direction.
New brand (2026-12-09), full rules in `DESIGN.md`. Pop Candy: violet `#6B4EFF` (violet text on lilac: `#5A3FE6`), lilac `#F3EEFF`, ink `#14121F`, accents sun `#FFD23F` / mint `#3DDC97` / coral `#FF6B6B` (fills only, ink text on them). Gelica (headings) + Sofia Pro Soft (body) via Adobe Fonts web project "Flowingo", kit `icn5lzn`. Logo "Flow f" (f with a wave crossbar, custom wordmark) in `logo/final/` (see GUIDELINES.md). Old casting-desk kit (graphite/flamingo, Instrument Sans) is retired; `web/` still uses it until rebuilt. No flamingo imagery (owner said no).

## Next
1. **Online MCP**: live and working in claude.ai (connector "Flowingo", sign-in method API key → Authorization: Bearer, added 2026-12-09). Verified in chat "Instagram insights via flowingo plugin": per-post insights (the.customizers.in, webspidersolutions) and influencer discovery for Greylongg (₹50k budget; added 20 handles, 10 fetched, 10 failed as non-business/wrong handles). Lessons: the.customizers.in really has 11 followers / 7 posts (Claude web wrongly called it stale), carousels have no views (API), adding many handles at once nears Vercel's 60 s limit (keep batches ≤15). Open: Claude web offered a "Greylongg" shortlist + 15–20 smaller polo/menswear creators, owner hasn't answered. Next: React frontend on Vercel (images → Supabase Storage). Free Supabase pauses after 7 idle days: keep daily refresh.
2. **Landing page** (Next.js in `landing/`, plan approved 2026-12-09): local only, waitlist UI only. Hosting (Cloudflare Pages suggested; Vercel Hobby is non-commercial) and a Supabase `waitlist` table need owner approval later.
3. Owner to-dos: **rotate IG token and Gemini key** (both pasted in chat); add YOUTUBE_API_KEY; set daily refresh task (SETUP.md); trademark search for the Flowingo logo before launch.
4. Later, needs Meta approval/hosting: creator opt-in audience data, Creator Marketplace, hashtag search.

## Rules
- Secrets only in `.env`. Never print or echo them. For a new token, owner clicks Meta's Copy and says "copied"; read from clipboard into .env.
- Ask before outward or account-changing actions (Meta settings, registering connectors, hosting).
- Plan/research first for new big features, then build after go-ahead. Keep `modash-recon/` material out of this project.
