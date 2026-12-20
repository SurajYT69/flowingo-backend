<p align="center">
  <img src="logo/final/flowingo-horizontal.svg" alt="Flowingo" height="56">
</p>

<p align="center"><b>Zero-budget, all-in-one Instagram platform for Indian brands, creators, and agencies.</b><br>
Official Meta Graph API v25.0 only · No scraping · No cold DMs · No auto-publishing.</p>

---

## Modules & Capabilities

| Module | What it does |
|---|---|
| **Own Metrics** (`modules/metrics.py`, `account.py`) | Account & post insights (`reach`, `views`, `likes`, `comments`, `shares`, `saves`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `ig_reels_skip_rate`, `crossposted_views`, `facebook_views`, `total_views`, `total_likes`, `total_comments`), **3-hour Story archival** before 24h expiry, **Tagged Media (`/{ig}/tags`)**, audience demographics (100+ followers), IST best posting times, daily growth history, monthly comparison reports, and a **7-day plain-English Weekly Brief**. |
| **Competitors** (`modules/competitors.py`) | Track up to 10 handles per workspace on a shared official-API cache, daily deltas, **post-spike / follower-spike / collab alerts**, Indian benchmark comparison, and rank badges. |
| **Influencer Marketing** (`modules/influencers.py`, `modules/optin.py`, `features.py`) | Workspace-scoped creator lookups (300/mo quota, 90-day retention), Hinglish NL search, INR reel cost model (city tier & language factors), fake-follower risk & authenticity breakdown, India CPV & real ER benchmarks, **ASCI `#ad` compliance checker**, quote verifier, **TDS u/s 194C + GST payout calculator**, shortlists, pipeline CRM, campaigns & deliverables, Gemini outreach briefs, **verified Creator Opt-in Media Kit links** (`/creator-opt-in/<code>`), and verified **Creator Removal** (`/creator-removal`). |
| **Content Planner** (`modules/planner.py`) | Calendar & approval workflow (`idea -> draft -> in_review -> changes -> approved -> posted`), auto-matching to live posts, **signed expiring external client review links** (no login seat), **`[DM:<rule_id>]` bridge** that arms DM rules when a post goes live, **2026–2027 Indian festival calendar**, and Gemini Flash Lite idea/caption writer. |
| **DM Automation** (`modules/automation.py`) | Official Messaging API triggers (`comment`, `dm`, `story_reply`, `story_mention`, `live_comments`), chained **opener -> verified follow gate -> lead capture (with DPDP consent)**, 9 plain-English templates, **generic link cards**, **0–100 Account Health Score** + next-slot queue monitor, **7-day Comment Rewind**, **Ice Breakers & Persistent Menu**, **viral-post public-reply tapering** + Hinglish negative filter, rule conflict warnings, **Brand Collab DM triage**, `wa.me` / `upi://` builders, 500/hr cap, immediate `368/1404169` block pause, `613` backoff, and 7-day plain-language Meta error table. |
| **AI Comment Shield** (`modules/moderation.py`) | Hindi, Hinglish, and English spam, abuse, scam, gambling, and link-spam classifier (`less` / `usual` / `more` strictness) + official Graph API comment `hide` / `unhide`. |
| **Remote & Stdio MCP** (`mcp_server.py`, `api/mcp.py`, `modules/mcp_oauth.py`) | **106 tools** across all modules, **OAuth 2.1 + PKCE S256 + RFC 7591 Dynamic Client Registration** (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/register`, `/oauth/authorize`, `/oauth/token`), per-member roles & `read`/`write` scopes, tool `annotations`, and `_meta.quota` in every call (legacy `MCP_TOKEN` supported). |
| **Client Audits & Legacy Tools** (`audit.py`, `planner.py`) | Level 1 public account audits against researched benchmarks, month-on-month history, winning-formula analysis, and legacy global discovery tools. |

---

## Stack & Architecture

- **Backend:** Flask (`server.py`, `api/app.py`) with modular blueprints in `modules/` (`auth`, `connections`, `webhooks`, `legal`, `jobs`, `metrics`, `competitors`, `influencers`, `planner`, `automation`, `moderation`, `optin`, `mcp_oauth`).
- **Database:** Supabase Postgres (`DATABASE_URL`, transaction pooler) with `engine.PG` wrapper and RLS enabled across tables (falls back to SQLite `flowingo.db` locally if `DATABASE_URL` is unset). Schema migrations in `migrations/`.
- **Meta Integration:** Graph API **v25.0** via **Unified login** (Facebook Login for Business, `config_id` `1478281450486208`), Fernet-encrypted system-user tokens (`TOKEN_KEY`), and 7 subscribed Instagram webhook fields (`comments`, `messages`, `messaging_postbacks`, `messaging_seen`, `story_insights`, `mentions`, `live_comments`).
- **Background Jobs:** `modules/jobs.py` (`POST /api/jobs/run` via `X-Cron-Secret`), triggered every 5 minutes by Supabase `pg_cron`.
- **Frontend (`studio/`):** Next.js 16 static export + TypeScript + Tailwind CSS v4 + TanStack Query + Motion, using the **Cobalt `#1B36D1`** design system (`studio/out` copied to `public/` on deploy).
- **AI:** Google Gemini (`gemini-flash-lite-latest`, fallback `gemini-3.5-flash-lite`).

---

## Quick Start

```bash
pip install -r requirements.txt
cp .env.example .env          # fill in required keys (never commit .env)
cd studio && npm install && npm run build && cd ..
python server.py              # http://127.0.0.1:8787
```

For Next.js frontend dev with hot reload (proxies `/api` and `/img` to `:8787`):

```bash
python server.py              # terminal 1
cd studio && npm run dev      # terminal 2 -> http://localhost:3000
```

### Environment Variables (`.env`, gitignored)

| Key | Purpose |
|---|---|
| `DATABASE_URL` | Supabase Postgres transaction pooler URL (optional locally; SQLite fallback) |
| `IG_USER_TOKEN`, `IG_USER_ID`, `GRAPH_VERSION` | Meta Graph API system-user token, IG Business ID, version (`v25.0`) |
| `IG_APP_SECRET`, `META_APP_ID`, `META_LOGIN_CONFIG_ID` | Unified login OAuth, webhook `X-Hub-Signature-256`, and `appsecret_proof` |
| `TOKEN_KEY` | Fernet encryption key for stored Instagram tokens + HMAC signing |
| `WEBHOOK_VERIFY_TOKEN` | Meta webhook verification token |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OWNER_EMAILS` | Invite-only Supabase Auth (Google login) + workspace owner bootstrap |
| `DASHBOARD_KEY` | Fallback owner login key (`/api/login?key=...`) |
| `CRON_SECRET` | Secret header (`X-Cron-Secret`) for `POST /api/jobs/run` |
| `MCP_TOKEN`, `MCP_WORKSPACE` | Optional legacy Bearer token & default workspace for static MCP auth |
| `GEMINI_API_KEY`, `YOUTUBE_API_KEY` | Gemini niche/planner/brief AI and optional YouTube channel stats |
| `AUTOMATION_DRY_RUN`, `DM_MAX_PER_HOUR`, `DM_DEDUPE_HOURS` | DM dry-run (`1`), hourly cap (default `500`), per-rule dedupe window |

---

## Commands & Self-Checks

```bash
# Core & module self-checks
python engine.py test
python features.py
python audit.py test
python planner.py test
python -m modules.automation test
python -m modules.moderation test
python -m modules.metrics test
python -m modules.planner test
python -m modules.competitors test
python -m modules.influencers test
python -m modules.optin test
python -m modules.mcp_oauth test
python api/mcp.py

# Operational jobs & CLI
python -m modules.jobs run [task]
python engine.py refresh
python niche_ai.py [--force]
python audit.py run <handle> [competitors...]
python audit.py refresh
```

On Windows, set `PYTHONIOENCODING=utf-8` when printing Instagram captions.

---

## Project Layout

```text
server.py                     Flask app + local static server (studio/out -> web/)
engine.py                     Business Discovery fetch, cache, metrics, search, Postgres/SQLite layer
features.py                   Tiers, risk bands, collabs, language, city tiers, INR cost model, EMV
account.py                    Read-only insights for connected accounts & opted-in creators
audit.py                      Client audits, competitor comparison, benchmarks
planner.py                    Legacy client winning formula + calendar
niche_ai.py                   Gemini Flash Lite niche classifier (22 niches in config.json)
images.py / youtube.py        Local image cache (/img) and YouTube channel stats
mcp_server.py / api/mcp.py    106-tool stdio & Streamable HTTP MCP server (OAuth 2.1 + legacy Bearer)
modules/                      Workspace-scoped Flask blueprints (metrics, competitors, influencers,
                              planner, automation, moderation, optin, mcp_oauth, auth, connections,
                              webhooks, legal, jobs)
migrations/                   Supabase Postgres SQL migrations
studio/                       Next.js 16 dashboard (#1B36D1 Cobalt design system)
landing/                      Next.js marketing landing page
logo/final/                   SVG masters, favicons, PWA icons, brand guidelines
```

---

## Deploy (Vercel)

```bash
cd studio && npm run build && cd ..
# Copy studio/out into public/ (gitignored), then:
npx vercel deploy --prod --yes
```

- **App & API:** `https://flowingo-ten.vercel.app` (region `bom1`)
- **MCP Endpoint:** `https://flowingo-ten.vercel.app/mcp` (OAuth 2.1 discovery at `/.well-known/oauth-protected-resource`)
- **Public Legal / Trust Pages:** `/privacy`, `/ai-privacy`, `/terms`, `/data-deletion`, `/creator-removal`, `/creator-opt-in/<code>`

---

## Security & Compliance

- Secrets stay strictly in `.env` and Vercel environment variables (`.vercelignore` is an allow-list).
- Supabase RLS is enabled on all tables; `creator_optins` and `ig_accounts` tokens are Fernet-encrypted at rest.
- OAuth 2.1 MCP tokens are stored only as SHA-256 hashes with mandatory PKCE `S256`.
- Official Meta APIs only: no scraping, no session-cookie interception, no cold DMs, and verified creator data removal on request.

---

Private project · © Flowingo
