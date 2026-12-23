// Fixed deterministic sample dataset (section 12 of docs/dashboard-redesign.html).
// Used when Sample data mode is active so numbers agree across every screen and trigger every problem rule.
import type { AttentionResponse } from "./types";
import type { Alert, Benchmark, Competitor, CurveMetric, Health, LogRow, Overview, PlanItem, Post, PostCurve, Posts, Rule, RuleFunnel, RuleStats, RulesStatsSummary } from "./v2";

const DAY_MS = 864e5;
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const shift = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const weekStart = (d: Date) => shift(d, -((d.getDay() + 6) % 7));

export const FIXTURE_TOTALS = {
  followers: 12_480,
  followersPrev: 11_902,
  reach: 48_200,
  reachPrev: 41_000,
  profileVisits: 1_930,
  profileVisitsPrev: 2_140,
  postsInRange: 9,
  postsBefore: 7,
  erOnReach: 0.061,
  erOnReachPrev: 0.054,
  lookupsUsed: 262,
  lookupsLimit: 300,
  funnel: [
    { label: "Comments", count: 420, pctOfFirst: 100, dropPct: null as number | null },
    { label: "Opener taps", count: 260, pctOfFirst: 62, dropPct: -38 },
    { label: "Follow confirmed", count: 180, pctOfFirst: 43, dropPct: -31 },
    { label: "Leads", count: 64, pctOfFirst: 15, dropPct: -64 },
  ],
};

// Fixed 30-day series summing cleanly to 48,200 reach (first 7/14/30 slices stay deterministic).
const REACH_30 = [
  1120, 1280, 1340, 1410, 1190, 1360, 1450, 1520, 1390, 1480,
  1560, 1610, 1490, 1640, 1710, 1580, 1690, 1750, 1620, 1790,
  1840, 1710, 1890, 1920, 1760, 1950, 2010, 1830, 1960, 1940,
]; // sum = 48,200
const FOLLOWERS_30 = [
  14, 18, 16, 21, 15, 19, 22, 17, 20, 23,
  18, 22, 19, 24, 21, 16, 25, 22, 18, 23,
  26, 19, 21, 24, 17, 22, 20, 19, 18, 15,
]; // sum = 598 (approx net gain 578)

export function fixtureOverview(days: number): Overview {
  const today = new Date();
  const n = Math.min(Math.max(days, 1), 30);
  const reachSlice = REACH_30.slice(30 - n);
  const folSlice = FOLLOWERS_30.slice(30 - n);
  const scale = n / 30;
  const reachTotal = n === 30 ? FIXTURE_TOTALS.reach : reachSlice.reduce((a, b) => a + b, 0);
  const reachPrev = Math.round(FIXTURE_TOTALS.reachPrev * scale);
  const profileViews = n === 30 ? FIXTURE_TOTALS.profileVisits : Math.round(FIXTURE_TOTALS.profileVisits * scale);
  const profileViewsPrev = Math.round(FIXTURE_TOTALS.profileVisitsPrev * scale);
  const views = Math.round(142_000 * scale);
  const viewsPrev = Math.round(118_000 * scale);
  const interactions = Math.round(3_420 * scale);
  const interactionsPrev = Math.round(2_980 * scale);
  const websiteClicks = Math.round(210 * scale);
  const websiteClicksPrev = Math.round(195 * scale);

  const avgReach = reachSlice.reduce((a, b) => a + b, 0) / Math.max(1, n);
  const shape = (v: number, i: number, k: number) => (v / avgReach) * (0.88 + 0.24 * (Math.sin(i * k) * 0.5 + 0.5));
  return {
    account: { ig_user_id: "demo", username: "chaiandcode", status: "active" },
    days,
    profile: {
      followers_count: FIXTURE_TOTALS.followers,
      followers_prev: FIXTURE_TOTALS.followersPrev,
      follows_count: 412,
      media_count: 148,
      username: "chaiandcode",
      name: "Chai & Code",
    },
    insights: {
      totals: {
        views,
        reach: reachTotal,
        accounts_engaged: Math.round(2_940 * scale),
        total_interactions: interactions,
        likes: Math.round(2_640 * scale),
        comments: Math.round(210 * scale),
        shares: Math.round(290 * scale),
        saves: Math.round(280 * scale),
        profile_views: profileViews,
        website_clicks: websiteClicks,
      },
      reach_daily: reachSlice.map((v, i) => ({ date: iso(shift(today, i - n + 1)), value: v })),
      new_followers_daily: folSlice.map((v, i) => ({ date: iso(shift(today, i - n + 1)), value: v })),
      views_by_format: [
        { key: "REEL", value: Math.round(views * 0.72) },
        { key: "CAROUSEL_ALBUM", value: Math.round(views * 0.19) },
        { key: "FEED", value: Math.round(views * 0.09) },
      ],
      views_by_audience: [
        { key: "NON_FOLLOWER", value: Math.round(views * 0.62) },
        { key: "FOLLOWER", value: Math.round(views * 0.38) },
      ],
    },
    previous: {
      views: viewsPrev,
      reach: reachPrev,
      total_interactions: interactionsPrev,
      profile_views: profileViewsPrev,
      website_clicks: websiteClicksPrev,
    },
    change: {
      reach: +((reachTotal - reachPrev) / reachPrev).toFixed(4),
      views: +((views - viewsPrev) / viewsPrev).toFixed(4),
      total_interactions: +((interactions - interactionsPrev) / interactionsPrev).toFixed(4),
      profile_views: +((profileViews - profileViewsPrev) / profileViewsPrev).toFixed(4),
      website_clicks: +((websiteClicks - websiteClicksPrev) / websiteClicksPrev).toFixed(4),
    },
    // Previous window, same length, day by day (a little lower and flatter than this one).
    previous_reach_daily: reachSlice.map((v, i) => ({ date: iso(shift(today, i - 2 * n + 1)), value: Math.round(v * 0.82 + ((i * 37) % 11) * 12) })),
    // Saved nightly history: per-day views, interactions, profile visits, web taps, followers.
    history: reachSlice.map((v, i) => ({
      date: iso(shift(today, i - n)),
      followers: FIXTURE_TOTALS.followers - folSlice.slice(i + 1).reduce((a, b) => a + b, 0),
      follower_change: folSlice[i],
      reach: v,
      // Follow reach's own shape (real accounts move together) with a little deterministic jitter.
      views: Math.round((views / n) * shape(v, i, 1.7)),
      total_interactions: Math.round((interactions / n) * shape(v, i, 2.3)),
      profile_views: Math.round((profileViews / n) * shape(v, i, 3.1)),
      website_clicks: Math.round((websiteClicks / n) * shape(v, i, 4.7)),
    })),
  };
}

const POST_ROWS = [
  { caption: "5 chai hacks for winter", kind: "reel", daysAgo: 2, reach: 6400, views: 13800, likes: 310, comments: 28, shares: 44, saves: 52, er: 0.0678 },
  { caption: "Our 2026 in numbers", kind: "carousel", daysAgo: 5, reach: 4900, views: null, likes: 224, comments: 19, shares: 22, saves: 41, er: 0.0624 },
  { caption: "Behind the counter", kind: "reel", daysAgo: 8, reach: 5800, views: 12100, likes: 268, comments: 21, shares: 31, saves: 34, er: 0.0610 },
  { caption: "Masala chai, the right way", kind: "reel", daysAgo: 11, reach: 7200, views: 16400, likes: 365, comments: 34, shares: 48, saves: 61, er: 0.0706 },
  { caption: "Founder Q&A", kind: "photo", daysAgo: 15, reach: 3100, views: null, likes: 132, comments: 14, shares: 9, saves: 15, er: 0.0548 },
  { caption: "Chai or coffee", kind: "reel", daysAgo: 18, reach: 5200, views: 10900, likes: 228, comments: 18, shares: 24, saves: 29, er: 0.0575 },
  { caption: "Studio playlist", kind: "carousel", daysAgo: 21, reach: 4200, views: null, likes: 182, comments: 12, shares: 16, saves: 31, er: 0.0574 },
  { caption: "Kadak vs light", kind: "reel", daysAgo: 24, reach: 6100, views: 12900, likes: 286, comments: 25, shares: 35, saves: 42, er: 0.0636 },
  { caption: "The 4 pm ritual", kind: "reel", daysAgo: 27, reach: 5300, views: 11200, likes: 245, comments: 19, shares: 26, saves: 33, er: 0.0609 },
  { caption: "Packaging day", kind: "reel", daysAgo: 42, reach: 4700, views: 9800, likes: 198, comments: 15, shares: 19, saves: 22, er: 0.0540 },
  { caption: "Monsoon blend", kind: "carousel", daysAgo: 55, reach: 3900, views: null, likes: 154, comments: 11, shares: 14, saves: 21, er: 0.0513 },
];

export function fixturePosts(days?: number | null): Posts {
  const today = new Date();
  const filtered = days != null ? POST_ROWS.filter((p) => p.daysAgo <= days) : POST_ROWS;
  const posts = filtered.map((p, i) => ({
    id: "fx" + (i + 1),
    url: "#",
    thumb: null,
    kind: p.kind,
    date: iso(shift(today, -p.daysAgo)),
    caption: p.caption,
    views: p.views,
    reach: p.reach,
    likes: p.likes,
    comments: p.comments,
    shares: p.shares,
    saves: p.saves,
    interactions: p.likes + p.comments + p.shares + p.saves,
    engagement_on_reach: p.er,
    watch_s: p.kind === "reel" ? 6.4 : null,
    // One crossposted reel, so the split can be seen; the rest have no Facebook numbers, like most real reels.
    facebook_views: p.caption === "Masala chai, the right way" ? 9_900 : null,
    instagram_views: p.caption === "Masala chai, the right way" ? 6_500 : null,
  }));
  const count = posts.length;
  return {
    posts,
    range_days: days ?? null,
    total_posts_all_time: POST_ROWS.length,
    summary: {
      posts: count,
      median_views: count ? 12500 : null,
      median_reach: count ? 5300 : null,
      median_engagement_on_reach: count ? FIXTURE_TOTALS.erOnReach : null,
    },
    best_times: {
      posts_analysed: count,
      posts_used: count,
      enough: count >= 8,
      slots: count
        ? [
            { weekday: 4, block: 6, posts: 2, median_engagement: 430 },
            { weekday: 6, block: 6, posts: 2, median_engagement: 390 },
            { weekday: 2, block: 5, posts: 2, median_engagement: 355 },
            { weekday: 0, block: 6, posts: 1, median_engagement: 310 },
            { weekday: 3, block: 4, posts: 1, median_engagement: 280 },
            { weekday: 5, block: 7, posts: 1, median_engagement: 250 },
          ]
        : [],
    },
  };
}

export function fixturePlan(): PlanItem[] {
  const w = weekStart(new Date());
  const mk = (d: number, format: string, title: string, status: PlanItem["status"], time = "", late = false): PlanItem => ({
    id: 9000 + d,
    ig_user_id: "demo",
    date: iso(shift(w, d)),
    time_ist: time,
    format,
    status,
    title,
    pillar: "",
    occasion: "",
    hook: "",
    caption: "",
    hashtags: "",
    cta: "",
    brief: "",
    notes: "",
    assignee: "",
    permalink: null,
    late,
  });
  return [
    mk(0, "reel", "Masala chai, the right way", "posted", "19:00"),
    mk(1, "reel", "Winter brew behind the scenes", "approved", "19:00", true),
    mk(2, "reel", "5 chai hacks for winter", "in_review", "18:30"),
    mk(3, "carousel", "Our 2026 in numbers", "in_review", "12:00"),
    mk(5, "reel", "Behind the counter", "draft"),
    mk(6, "story", "Poll: next flavour", "idea"),
  ];
}

export const FIXTURE_COMPETITORS: Competitor[] = [
  { username: "rivalchai", followers: 61_200, followers_7d: 2_140, er_median_pct: 2.6, views_median: 51_000, posts_per_week: 6.0, last_post_days_ago: 1, unseen_alerts: 1 },
  { username: "bluebrew.in", followers: 38_900, followers_7d: 310, er_median_pct: 1.9, views_median: 22_000, posts_per_week: 3.5, last_post_days_ago: 2, unseen_alerts: 0 },
  { username: "kadakcafe", followers: 22_400, followers_7d: -40, er_median_pct: 2.2, views_median: 17_000, posts_per_week: 0, last_post_days_ago: 82, unseen_alerts: 0 },
];

export const FIXTURE_ALERTS: Alert[] = [
  { id: 1, kind: "post_spike", subject: "rivalchai", title: "@rivalchai: a reel is taking off", body: "3.4× their usual views", created_at: new Date(Date.now() - 3 * 3600_000).toISOString(), seen_at: null },
];

export const FIXTURE_BENCHMARK: Benchmark = {
  rows: [
    { username: "chaiandcode", own: true, followers: FIXTURE_TOTALS.followers, er_median_pct: 4.8, views_median: 12_500, posts_per_week: 3.5, last_post_days_ago: 2 },
    ...FIXTURE_COMPETITORS.map((c) => ({
      username: c.username,
      own: false,
      followers: c.followers!,
      er_median_pct: c.er_median_pct!,
      views_median: c.views_median!,
      posts_per_week: c.posts_per_week!,
      last_post_days_ago: c.last_post_days_ago ?? null,
    })),
  ],
  benchmark: { er_pct: 1.5, er_basis: "micro creators", posts_per_week: [3, 5] },
  own_rank: { er_median_pct: "1 of 4", followers: "4 of 4" },
};

export const FIXTURE_ATTENTION: AttentionResponse = {
  count: 6,
  items: [
    {
      id: "dm_failed:200:2534041",
      kind: "dm_failed",
      severity: "bad",
      title: "DM failed (1): Permissions error", label: "DMs failed", value: "1", detail: "Permissions error",
      count: 1,
      action: { label: "Fix in Messages", href: "/automations/" },
    },
    {
      id: "plan_stuck",
      kind: "plan_stuck",
      severity: "warn",
      title: "2 posts waiting in review over 48 h", label: "Waiting for review", value: "2", detail: "over 48 h",
      count: 2,
      action: { label: "Review posts", href: "/planner/" },
    },
    {
      id: "alerts_unseen",
      kind: "alerts_unseen",
      severity: "warn",
      title: "1 unseen competitor alert", label: "Competitor alerts", value: "1", detail: "unseen",
      count: 1,
      action: { label: "View alerts", href: "/competitors/" },
    },
    {
      id: "lookups_high",
      kind: "lookups_high",
      severity: "warn",
      title: "Creator lookups at 87% (262 of 300)", label: "Creator lookups", value: "87%", detail: "262 of 300 this month", progress: 0.873,
      count: 1,
      action: { label: "View usage", href: "/discover/" },
    },
    {
      id: "plan_missed",
      kind: "plan_missed",
      severity: "warn",
      title: "1 planned post missed", label: "Planned posts missed", value: "1", detail: "not live on their day",
      count: 1,
      action: { label: "Open planner", href: "/planner/" },
    },
  ],
};

export const FIXTURE_RULES: Rule[] = [
  {
    id: 101,
    ig_user_id: "demo",
    name: "Comment LINK",
    trigger: "comment",
    keywords: ["link", "recipe"],
    match: "word",
    enabled: true,
    dm_text: "Here is the masala chai recipe and guide.",
    follow_gate: true,
    ask_contact: true,
    opener: true,
    public_replies: ["Sent you a DM", "Check your inbox"],
    buttons: [{ title: "Open guide", url: "https://example.com/guide" }],
    created_at: "2026-11-20T10:00:00Z",
  },
  {
    id: 102,
    ig_user_id: "demo",
    name: "Story reply: menu",
    trigger: "story_reply",
    keywords: ["menu"],
    match: "word",
    enabled: true,
    dm_text: "Here is our winter menu.",
    follow_gate: false,
    ask_contact: false,
    opener: false,
    public_replies: [],
    buttons: [{ title: "View menu", url: "https://example.com/menu" }],
    created_at: "2026-12-01T10:00:00Z",
  },
];

export const FIXTURE_RULES_STATS: RuleStats[] = [
  { rule_id: 101, sent: 440, queued: 0, failed: 1, private_replies: 180, dms: 260, public_replies: 140, messages: 440, leads: 64 },
  { rule_id: 102, sent: 3, queued: 0, failed: 0, private_replies: 0, dms: 3, public_replies: 0, messages: 3, leads: 0 },
];

export const FIXTURE_RULES_SUMMARY: RulesStatsSummary = {
  days: 30,
  messages: 443,
  public_replies: 140,
  leads: 64,
  removed_rules: { messages: 8, public_replies: 2, leads: 0 },
  total_messages: 451,
  total_public_replies: 142,
  total_leads: 64,
};

export const FIXTURE_HEALTH: Health[] = [
  {
    ig_user_id: "demo",
    username: "chaiandcode",
    status: "active",
    sent_last_hour: 12,
    hourly_cap: 500,
    paused_until: null,
    queued: 0,
    rules: 2,
    health: {
      score: 76,
      band: "watch",
      breakdown: {
        dm_success: 12,
        automation_health: 10,
        velocity: 15,
        meta_api: 15,
        queue_backlog: 15,
        message_quality: 9,
        token_health: 10,
      },
    },
    errors: [
      {
        code: 200,
        subcode: 2534041,
        count: 1,
        last_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
        category: "permissions",
        reason: "Permissions error",
        fix: "Turn on Connected tools in Instagram Settings -> Messages.",
        resolved: false,
      },
    ],
    checks: {
      token_active: true,
      has_messages_scope: true,
      has_comments_scope: true,
      connected_tools_ok: false,
      routing_ok: true,
      warnings: [],
    },
  },
];

export function fixtureLog(): LogRow[] {
  const now = Date.now();
  return [
    { id: 1, kind: "dm", target: "t1", recipient_username: "asha.m", status: "failed", reason: "Permissions error (#200)", error_code: 200, at: new Date(now - 2 * 3600_000).toISOString(), automation_id: 101 },
    { id: 2, kind: "dm", target: "t2", recipient_username: "neel.k", status: "sent", text: "Here is the masala chai recipe and guide.", at: new Date(now - 3 * 3600_000).toISOString(), automation_id: 101 },
    { id: 3, kind: "private_reply", target: "t3", recipient_username: "riya.s", status: "sent", text: "Tap below to get the guide.", at: new Date(now - 5 * 3600_000).toISOString(), automation_id: 101 },
    { id: 4, kind: "public_reply", target: "t4", recipient_username: "riya.s", status: "sent", text: "Sent you a DM", at: new Date(now - 5 * 3600_000).toISOString(), automation_id: 101 },
    { id: 5, kind: "dm", target: "t5", recipient_username: "tanvi.b", status: "sent", text: "Here is our winter menu.", at: new Date(now - DAY_MS).toISOString(), automation_id: 102 },
  ];
}

export const FIXTURE_LEADS = 64;

export const FIXTURE_USAGE = {
  used: FIXTURE_TOTALS.lookupsUsed,
  limit: FIXTURE_TOTALS.lookupsLimit,
  left: FIXTURE_TOTALS.lookupsLimit - FIXTURE_TOTALS.lookupsUsed,
  creators: 187,
  month: "2026-12",
};

/** Sample growth curve: fast first days, then flat, ending on the post's own number. Carousels and photos show the "not enough yet" state. */
export function fixtureCurve(post: Post, metric: CurveMetric): PostCurve {
  const end = (metric === "views" ? post.views ?? post.reach : metric === "reach" ? post.reach : post.interactions) ?? 0;
  const age = Math.max(0, Math.floor((Date.now() - new Date(post.date + "T00:00:00").getTime()) / 864e5));
  const usualEnd = { views: 12_100, reach: 5_800, interactions: 354 }[metric];
  const at = (total: number, d: number, last: number) => Math.round((total * (1 - Math.exp(-(d + 1) / 2.6))) / (1 - Math.exp(-(last + 1) / 2.6)));
  const enough = post.kind === "reel";
  const last = Math.min(age, 30);
  const days = Array.from({ length: last + 1 }, (_, d) => ({ day: d, value: at(end, d, last), usual: enough ? at(usualEnd, d, 30) : null }));
  const l = days[last];
  return {
    days, compared_posts: enough ? 8 : 2, needs: 8, enough,
    latest: enough && l.usual ? { day: last, value: l.value, usual: l.usual, times: Math.round((l.value / l.usual) * 10) / 10 } : null,
  };
}

export function fixtureFunnel(id: number): RuleFunnel {
  const steps: [string, string, number][] = id === 101
    ? [["sent", "Sent", 180], ["tapped", "Tapped", 131], ["following", "Following", 104], ["lead", "Shared contact", 64], ["clicked", "Opened link", 49]]
    : [["sent", "Sent", 3], ["clicked", "Opened link", 2]];
  return {
    rule_id: id, since: shift(new Date(), -30).toISOString(),
    steps: steps.map(([key, label, count], i) => ({ key, label, count, pct_of_first: Math.round((count / steps[0][2]) * 100), drop_pct: i ? Math.round(((count - steps[i - 1][2]) / steps[i - 1][2]) * 100) : null })),
  };
}
