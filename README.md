<p align="center">
  <img src="logo/final/flowingo-horizontal.svg" alt="Flowingo" height="56">
</p>

<p align="center"><b>Instagram creator discovery and client audits for Indian brands and agencies.</b><br>
Zero budget. Official Meta Graph API only. No scraping. Read-only on Instagram.</p>

---

## What it does

| | |
|---|---|
| **Discover creators** | Search in plain Hinglish ("fitness creators in Pune under 50k"). Filter by niche, tier, city, language, engagement, fake-follower risk and estimated cost per reel. |
| **Creator profiles** | Contact sheet of recent posts, interactive per-post chart (engagement, views, likes, comments), collabs, EMV and a niche you can edit. |
| **Client audits** | Level 1 audits the whole public history: scores against researched benchmarks, compares competitors, shows month-on-month history and lists findings. Level 2 adds private insights once the client grants partner access. |
| **Winning formula** | Compares the top 10% of posts with the bottom 10% (format, IST time, hook, caption length, CTA, hashtags, collabs) and turns the difference into a recipe. |
| **Content calendar** | Saves a plan and matches it to live posts, marking each as posted, missed or upcoming, with adherence and planned-vs-unplanned ER. |
| **Agency workflow** | Shortlists, client reports (PDF), pipeline, campaigns with UTM links, CSV and Google Sheets import/export. |
| **MCP server** | 35 tools for Claude: local over stdio, or online over Streamable HTTP on Vercel. |

Flowingo never posts, replies, messages or edits profiles.

## Stack

- **Flask** for the web server and API (same app runs locally and on Vercel). Dependencies: `psycopg[binary]`, `flask` (`pip install -r requirements.txt`).
- **Supabase Postgres** (falls back to local SQLite if `DATABASE_URL` is not set).
- **Meta Graph API v25.0**, Business Discovery plus Instagram insights.
- **Gemini Flash Lite** for niche tagging, falling back to keyword rules.
- **Vercel** for the online MCP endpoint (`api/mcp.py`).
- **Next.js** for the app (`studio/`, static export served by `server.py`) and the landing page (`landing/`).

## Quick start

```bash
pip install -r requirements.txt
cp .env.example .env        # then fill in the values below
(cd studio && npm install && npm run build)   # build the app once
python server.py            # http://127.0.0.1:8787
```

`.env` keys:

| Key | What it is |
|---|---|
| `IG_USER_TOKEN` | Long-lived / system-user token with `instagram_basic`, `instagram_manage_insights`, `business_management` |
| `IG_USER_ID` | Your Instagram Business account id |
| `IG_APP_SECRET` | Optional; enables `appsecret_proof` signing |
| `GRAPH_VERSION` | e.g. `v25.0` |
| `DATABASE_URL` | Supabase transaction pooler URL (optional, SQLite otherwise) |
| `GEMINI_API_KEY` | Niche tagging (optional) |
| `YOUTUBE_API_KEY` | YouTube channel stats (optional) |
| `MCP_TOKEN` | Bearer token for the online MCP endpoint |

Business Discovery can only read **Business and Creator** accounts, looked up by exact handle. Personal accounts return "Invalid user id".

## Commands

```bash
python engine.py refresh              # refresh all saved creators
python niche_ai.py [--force]          # re-tag niches with Gemini
python audit.py run <handle> [competitors...]
python audit.py refresh               # nightly: clients + competitors snapshot
```

Self-checks:

```bash
python engine.py test && python features.py && python niche_ai.py test && \
python audit.py test && python planner.py test && python images.py && \
python youtube.py && python account.py && python api/mcp.py
```

On Windows, set `PYTHONIOENCODING=utf-8` before printing captions.

## API budget

Meta's limit is mostly **processing time** (`total_time`) rather than call count. To stay under it:

- Raw responses are cached in a `fetch_cache` table. Full history is read once, after which only the newest posts are merged in, and a full re-page happens every 30 days.
- Cached data is served up to these ages: audit 6 h, competitors 12 h, formula 24 h, calendar 3 h.
- Above 75% usage, or while Meta has paused the app, calls stop and cached data is served (marked as stale). App-level and BUC pauses are tracked separately.
- Handles that return "invalid user id" are skipped for 7 days. Error 341 also trips the breaker.
- The `api_usage` MCP tool shows the current state.

See [`META_API.md`](META_API.md) for the full Graph API digest.

## Project layout

```
server.py         web API + serves the app (studio/out, falls back to web/)
engine.py         fetch, cache, metrics, search, lists, campaigns, pipeline, DB layer
features.py       tier, fake-follower risk, collabs, language, city tier, cost, EMV
niche_ai.py       Gemini niche tagging (22 niches in config.json)
audit.py          client audits, competitors, benchmarks, profile-change tracking
planner.py        winning formula + content calendar
account.py        read-only insights for own / client accounts
images.py         caches expiring Instagram image URLs locally
youtube.py        YouTube channel stats
mcp_server.py     stdio MCP server (35 tools + prompts)
api/mcp.py        same tools over Streamable HTTP (Vercel)
config.json       niches, cost model, audit benchmarks (with sources)
studio/           the app (Next.js): Discover, profiles, lists, pipeline, campaigns, account, reports
web/              old app UI (fallback), brand kit
landing/          Next.js landing page (waitlist UI only)
logo/final/       logo kit: SVG masters, favicons, PWA icons, guidelines
```

## Online MCP (Vercel)

```bash
vercel deploy --prod --yes
```

Endpoint: `https://<project>.vercel.app/mcp`, using `Authorization: Bearer <MCP_TOKEN>`. Set the same `.env` keys as Vercel environment variables. `.vercelignore` is an allow-list, so secrets and the local DB are never uploaded.

## Docs

- [`SETUP.md`](SETUP.md): setup, daily refresh, MCP, and what needs Meta approval
- [`PLAN.md`](PLAN.md): roadmap and history
- [`DESIGN.md`](DESIGN.md): design system
- [`RESEARCH.md`](RESEARCH.md): competitor research
- [`logo/final/GUIDELINES.md`](logo/final/GUIDELINES.md): logo usage

## Security

- Secrets live only in `.env`, which is gitignored and never committed or logged.
- Supabase has RLS enabled with no policies, so the database is reachable only from the backend.
- Instagram access is read-only by design.

---

Private project · © Flowingo
