# META_API.md: Meta Graph API reference for Flowingo

Date: 2026-12-10. Written from Meta's public docs via fetch; paraphrased. Items I could not confirm are marked **UNVERIFIED**.

## URLs read (all under https://developers.facebook.com)
- /docs/graph-api, /overview, /get-started, /batch-requests
- /docs/graph-api/guides/debugging, /guides/error-handling, /guides/field-expansion
- /docs/graph-api/securing-requests, /reference, /overview/rate-limiting
- /docs/graph-api/changelog, /changelog/versions, /changelog/version25.0, /changelog/version26.0
- /docs/instagram-platform/instagram-api-with-facebook-login/business-discovery
- /docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery
- /docs/instagram-platform/api-reference/instagram-user/insights (IG User insights)
- /docs/instagram-platform/reference/instagram-media/insights (media insights)
- /docs/instagram-platform/instagram-api-with-facebook-login/insights
- /docs/instagram-platform/changelog (Instagram Platform changelog)
- Could not load (404): /changelog/version27.0, /instagram-platform/instagram-api-with-facebook-login/changelog, /reference/ig-user/insights, /api-reference/instagram-user/business_discovery. One web search for Business Discovery error codes.
- Note: the fetcher summarizes pages with a small model, so exact wording and some details may be lossy.

---

## 1. Versions

| Version | Released | Available until |
|---|---|---|
| v27.0 | Nov 4, 2026 (per changelog index) | TBD |
| v26.0 | Jul 29, 2026 | TBD |
| **v25.0 (ours)** | Feb 18, 2026 | **Jul 29, 2028** |
| v24.0 | Oct 8, 2025 | Feb 18, 2028 |
| v23.0 | May 29, 2025 | Oct 8, 2027 |
| v22.0 | Jan 21, 2025 | May 20, 2027 |
| v21.0 | Oct 2, 2024 | Jan 21, 2027 |

- Latest is **v27.0**. The /changelog/versions page I fetched still listed v26.0 as newest (probably stale), but /changelog and the reference/insights pages show v27.0.
- **v25.0 expires Jul 29, 2028.** The pattern is about two years after the next version ships. No urgency. Unversioned calls go to the oldest available version, so always keep `v25.0` in the path.
- **v26 changes** (page fetched):
  - Nothing on Business Discovery, IG insights or rate limits.
  - **Legacy protocol cleanup**: on v26+ `pretty` and `debug` are ignored, `date_format` errors, root `GET /?ids=` errors, and ETag / `If-None-Match` / 304 are removed. Older versions get this on **Oct 27, 2026**, which is already past. So on v25 `debug=all` and 304 caching probably no longer work (inference, not tested).
  - Removed: Commerce Order Management API; Instagram Explore ad placement (ads only, irrelevant).
- **v25 changes (already in effect)**: `metadata=1` no longer returns metadata (all versions since May 19, 2026). Page/Post/Video insight metrics are being removed "later in 2026" (Facebook Page metrics only, not Instagram).
- **v27 changes: UNVERIFIED.** The version page 404'd. The Instagram changelog says nothing about v27 specifics, though its examples now use v27.0.
- **Should we upgrade?** Low priority, low risk. Nothing in v26 touches our endpoints, and v25 is supported until 2028. The v27 notes are unread, so do not move until read. Steps when we do: read the v27 changelog page, bump `GRAPH_VERSION` in `.env` (local and Vercel) to v27.0, run `python engine.py test`, refresh one creator, check `/insights` and demographics, then deploy. The single config knob already exists. Meta's own examples now use v27.0, so a bump also removes doc/behavior mismatch.

## 2. Graph API basics we use

- Everything is HTTPS to `graph.facebook.com/vNN.N/...`. **Nodes** are objects with an ID, **edges** are collections hanging off a node (`/{ig-user-id}/media`), **fields** are properties. Reads are GET. The ID is always returned.
- `fields=` replaces the default set, so ask only for what we store. Complex params use JSON.
- **Field expansion**: `fields=business_discovery.username(x){followers_count,media.limit(25){id,like_count}}`. Per Meta, nesting depth has no limit. `.limit(n)` sets page size on any edge. `.as(alias)` renames (not on every node).
- **Paging**: the response has `paging` with cursors. Standard edges give `before`/`after` plus `next`/`previous` URLs, and `next` is just the URL to call. **Business Discovery's `media` has no `next`/`previous`**: Meta says to build the query yourself from the `after` cursor, i.e. `media.limit(25).after(CURSOR){...}` nested again. That matches our code. Stop when `after` is absent. `since`/`until` appear in some URLs but are not documented in the field-expansion guide.
- `summary` and `offset`: **not covered** in the pages read (UNVERIFIED for IG edges). Do not depend on them.
- **Keeping responses small**:
  - Request only the fields we use. Drop unused ones like `caption` when only metrics are needed, and request `media_url`/`thumbnail_url` only when saving images.
  - Use a smaller `.limit()` per page (see section 4).
  - `include_headers=false` in batches (section 3).
  - Cache and only refresh stale creators.
- `ids=a,b,c` multi-read exists as a root feature, but `GET /?ids=` at the root errors on v26+ and Business Discovery is a nested field of our own user node anyway, so it does not apply.

## 3. Batch requests

- `POST https://graph.facebook.com/` with form fields `access_token` (top-level fallback), `batch` (JSON array). Each item: `method`, `relative_url`, optional `name`, `body` (POST/PUT, URL-query encoded), optional own `access_token`. Response is an array in the same order, each `{code, headers, body}` where `body` is a JSON string.
- **Max 50 requests per batch.** Large batches may time out with a partial result: failed or unfinished items come back `null` and can be retried.
- **Each sub-request counts separately** toward rate and resource limits. A batch saves HTTP round trips only, not quota.
- Dependent operations: name a request and reference it as `{result=name:$.path}` (the page does not document `depends_on` or `omit_response_on_success`: UNVERIFIED). A failed item does not abort the rest.
- **Does it help Flowingo?** Marginally. Our bottleneck is `total_time`, which batching does not reduce, and 15 sequential-looking Business Discovery calls inside one batch each cost full price. The only real gain is fewer HTTP round trips and one call under Vercel's 60 s function limit, which also makes timeouts worse because a slow batch can partly fail. Treat batching as optional. If used, keep batches to about 5 to 10 competitors and `include_headers=false`.

Example (post as form data; `batch` is a JSON string):
```
access_token=<SYSTEM_USER_TOKEN>
include_headers=false
batch=[
 {"method":"GET","name":"a","relative_url":"v25.0/17841414424050877?fields=business_discovery.username(handle_a){followers_count,media_count,media.limit(25){id,timestamp,like_count,comments_count,view_count}}"},
 {"method":"GET","name":"b","relative_url":"v25.0/17841414424050877?fields=business_discovery.username(handle_b){followers_count,media_count,media.limit(25){id,timestamp,like_count,comments_count,view_count}}"}
]
```
If `appsecret_proof` is enabled, send it as a top-level param (Meta's batch example does).

## 4. Rate limits

- **App-level (Platform) limit**: `200 x number of users` calls per rolling hour, where users means unique daily actives; a dev-mode app with few users therefore gets a small budget. That fits the ~200 calls/hour we see. **Business Discovery and Hashtag Search are Platform-limited, not BUC-limited** (per Meta).
- **Instagram BUC** (`4,800 x impressions` per 24 h per app-user pair) applies to other Instagram Platform calls, which likely includes our own-account `/insights`. Error code 80002.
- **Headers**: `X-App-Usage` = `{call_count, total_cputime, total_time}`, each a percent of the allowance in the rolling hour. Throttling can start when `total_cputime` or `total_time` hits 100. `X-Business-Use-Case-Usage` adds `estimated_time_to_regain_access` (minutes).
- **Error codes**: 4 (app limit), 17 (user limit), 32 (Pages), 613 (custom limit), 80002 (Instagram BUC).
- **Best practices (Meta)**: stop calling as soon as limited, since continued calls extend the wait; spread requests evenly; use filters; combining IDs does not cut the count; watch the usage headers.
- **For our `total_time` problem** (inference; Meta does not publish per-call costs): cost is processing time, so a `media.limit(100)` page with many fields is expensive. Prefer `limit(25)` to `limit(50)` with trimmed fields, fetch more pages only for creators that need them, and slow down when `total_time` passes ~70%, sleeping until the hour rolls rather than retrying.

## 5. Errors

Error object: `message`, `type` (e.g. OAuthException), `code`, `error_subcode`, `error_user_title`, `error_user_msg`, `fbtrace_id` (log it; it expires quickly). **`is_transient`: not on the page (UNVERIFIED)**. Use the code table instead.

| Code / subcode | Meaning | Action |
|---|---|---|
| 1, 2 | Unknown / service down | Wait, retry with backoff |
| 4, 17, 341 | Too many calls (app / user / app limit) | Stop, wait, reduce volume (section 4) |
| 368 | Temporarily blocked for policy | Wait, retry |
| 613 | Custom rate limit | Wait |
| 80002 | Instagram BUC limit | Wait, spread calls |
| 3 | Missing capability | Check app has the feature |
| 10, 200-299 | Permission missing or removed | Fix permissions; do not retry. For Business Discovery error 10 we saw: add `instagram_manage_insights` and `business_management` to the config |
| 102, 190 | Session / token expired | New token (system-user tokens should not hit this) |
| subcodes 458, 459, 460, 463, 464, 467, 492 | User-token login states | Mostly N/A for system user |
| 100 | Invalid parameter | Fix the request |
| **110 "Invalid user id"** | Business Discovery: handle not found, or target is not a Business/Creator account | Mark handle failed, do not retry |
| 110 + subcode 2207013 | Seen in developer threads: "username cannot be found" (UNVERIFIED, forum only) | Same |

- Meta's docs list no Business Discovery error codes. 110 for personal accounts and wrong handles matches our observed "Invalid user id" (our own finding, UNVERIFIED in the docs). Age-gated accounts are simply not returned.
- Retry only 1, 2, 4, 17, 341, 368, 613 (with backoff). Never retry 10, 100, 110, 190, 2xx.
- In batches, each item carries its own error; check each `code`.

## 6. Debugging

- `debug=all|info|warning` adds a `__debug__.messages[]` array (`message`, `type`, `link`). **On v26+ and (since Oct 27, 2026) all versions `debug` is reportedly ignored** (per the v26 changelog); the debug guide itself does not mention that. Do not rely on it.
- Response headers worth logging: `facebook-api-version` (the version that actually answered), `x-fb-trace-id`, `x-fb-rev`, `x-fb-debug` (meaning not documented; only needed for bug reports), `X-App-Usage`.
- **Graph API Explorer** (developers.facebook.com/tools/explorer) runs requests with a chosen token and version. It is good for testing field strings, "Get Code" gives cURL, and user tokens expire in about an hour.
- Access Token Debugger was not mentioned on the debug page (UNVERIFIED); `/debug_token` is listed as a root edge in the reference.

## 7. Securing requests

- **appsecret_proof** = HMAC-SHA256 of the access token, keyed with the app secret, hex output (lowercase hex per the PHP `hash_hmac` example). Send as `appsecret_proof=<hex>` on every call. Python: `hmac.new(secret.encode(), token.encode(), hashlib.sha256).hexdigest()`.
- **Require App Secret** (App Dashboard > App Settings > Advanced > Security): when on, every call must carry a valid proof or it fails, so client-side calls must go through a backend.
- Do we need it with a system-user token? The docs pages read do not say system-user tokens are exempt (UNVERIFIED). Recommendation: our token lives only server-side (Vercel env, `.env`), so it is optional hardening. It is cheap to add (a few lines), and it makes a leaked token useless without the secret, which matters because the token never expires. Add it before turning Require App Secret on, and keep the app secret in `.env` and Vercel only.
- Token types: user, app, Page, and system-user (Business Integration System User) tokens. Our Unified Login setup uses a system-user token with `instagram_basic` and `instagram_manage_insights` (per the insights reference). The securing page does not describe token types (UNVERIFIED).
- A server allow list is available in login security settings (not detailed on the page).
- TLS 1.2 or 1.3 required.

## 8. Instagram specifics

**Business Discovery** (`GET /{ig-user-id}?fields=business_discovery.username(handle){...}`)
- Reads other Business/Creator accounts only. Age-gated accounts are not returned. Read-only.
- Documented fields: account `followers_count`, `media_count`, `media`, `id`; media `id`, `comments_count`, `like_count`, `view_count`, plus others from the IG User/IG Media references.
- `view_count` came to Reels in Jun 2025, covers paid plus organic, and since Apr 22, 2026 includes crossposted Facebook views (conflicts with a Dec 2025 entry saying it does not; UNVERIFIED which is current).
- **`media_url` is omitted** (since Jul 30, 2026) for video with copyrighted or licensed audio and for reels whose owner disabled downloads. Treat it as optional; fall back to `permalink` or `thumbnail_url`. Relevant for `images.py`.
- Media found through Business Discovery cannot be fetched directly (`GET /{media-id}` fails); only nested requests work.
- No insights, demographics or reach for others' media.
- **Max items per page and any hard page limit are not documented** (UNVERIFIED). Our experience says 100 works but is costly.
- Reference lists the Facebook Login permission set (`instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`); our Unified Login config id also works.

**User insights** (`/{ig-user-id}/insights`), current in v25-v27

| Metric | Notes |
|---|---|
| `reach` | day; `total_value` or `time_series`; breakdowns `media_product_type`, `follow_type` |
| `views` | new, replaces impressions; breakdowns `follower_type`, `media_product_type` |
| `accounts_engaged`, `likes`, `comments`, `shares`, `saves`, `replies`, `reposts`, `total_interactions` | day, `total_value` only |
| `profile_links_taps` | breakdown `contact_button_type` |
| `follows_and_unfollows` | breakdown `follow_type`; not returned under 100 followers |
| `follower_demographics`, `engaged_audience_demographics` | lifetime; see below |

- **Removed**: `impressions` (all versions, Apr 21, 2025; use `views`), `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count`, `video_views` (removed in 2024-25). `profile_views` and `follower_count` appeared in an older example; their status is UNVERIFIED. Check before using.
- Breakdowns work only with `metric_type=total_value`. Asking an unsupported breakdown returns "An unknown error has occurred", so query metrics one at a time.
- `since`/`until` are inclusive UNIX timestamps; default window is 24 h; no maximum range was stated (UNVERIFIED). Data can lag up to 48 h. Unavailable data returns an empty set, not 0.
- **follower_demographics**: needs 100+ followers; `timeframe` required with `last_14_days`, `last_30_days`, `last_90_days`, `prev_month`, `this_month` (last 30 days) or `this_week` (last 7 days). However, the same page says the `last_*` and `prev_month` values are not supported from v20.0, so use `this_month` or `this_week`. Breakdown one of `age`, `city`, `country`, `gender`. Only the top 45 results come back, `since`/`until` are ignored, and sums can be below the follower count.

**Media insights** (`/{media-id}/insights`, own account only)
- Feed: `reach`, `views`, `likes`, `comments`, `saved`, `shares`, `reposts`, `total_interactions`, `follows`, `profile_visits`, `profile_activity`. Reels: the same plus `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time` (in development), `reels_skip_rate`. Stories: `reach`, `views`, `replies`, `link_clicks`, `navigation`; available for 24 h only.
- `impressions` is deprecated for media created after Jul 2, 2024. Period is `lifetime`. Carousel children have no insights.
- Error 10 "Not enough viewers" for stories below 5 viewers. `crossposted_views` and `facebook_views` throw if the media was not shared to Facebook.
- Newer fields: `reposts_count`, `saved_count`, `shares_count` on media (Apr 2026), `is_ai_generated` (Jun 2026), `media_audio_type` (Jun 2026).

## 9. Action items for Flowingo (priority order)

1. **Cut Business Discovery cost**: use `media.limit(25)` (or 30) with only the fields we persist, page further only when a creator needs it. Reason: `total_time` is a processing-time budget (section 4). Doc: /docs/graph-api/overview/rate-limiting.
2. **Read `X-App-Usage` on every response and throttle**: pause fetches when any value passes ~70-80%, resume next hour; never retry on codes 4, 17, 341 until the window passes. Reason: continued calls extend the wait. Doc: rate-limiting, error-handling.
3. **Handle `media_url` missing and error 110** gracefully: treat `media_url` as optional, store `permalink`/`thumbnail_url`; classify 110 as a permanent "not a business account or wrong handle" instead of retrying. Docs: instagram business-discovery page, Instagram changelog (Jul 30, 2026).
4. **Replace any `impressions`, `plays`, `video_views` usage** in `account.py` with `views` and `reach`; use `follower_demographics` with `timeframe=this_month` only. Reason: removed metrics error out. Doc: IG User insights reference.
5. **Query insights metrics separately** when using breakdowns. Reason: one bad breakdown fails the whole call with "unknown error".
6. **Add `appsecret_proof`** (HMAC-SHA256 hex) in the request helper, then consider turning on Require App Secret. Reason: the token never expires. Doc: /docs/graph-api/securing-requests.
7. **Log `fbtrace_id`, `facebook-api-version` and `x-fb-trace-id`** on failures and do not depend on `debug=all` or ETag/304 (ignored since v26 and, from Oct 27, 2026, older versions). Docs: debugging, v26 changelog.
8. **Keep `GRAPH_VERSION=v25.0` for now** (supported to Jul 29, 2028). Before upgrading to v27.0, read its changelog page (UNVERIFIED here), then test on one creator. Doc: /changelog/versions.
9. **Optional**: batch up to ~10 handles per call to save round trips on Vercel's 60 s limit; it does not reduce quota. Doc: /docs/graph-api/batch-requests.
10. Check no code uses root `GET /?ids=` or `date_format` (errors on v26+).
