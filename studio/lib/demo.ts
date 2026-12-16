// Sample data for demo mode (labelled "Sample data" on screen). A fictional account, @chaiandcode.
import type { Alert, Benchmark, Competitor, Health, LogRow, Overview, PlanItem, Posts } from "./v2";
import { addDays, isoDay, startOfWeek } from "./v2";

let s = 7;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const series = (n: number, base: number, vol: number, trend: number) => {
  const raw = Array.from({ length: n + 4 }, (_, i) => Math.max(0, base * (1 + (trend * i) / n) + (rnd() - 0.5) * vol * base));
  return raw.slice(4).map((_, i) => Math.round((raw[i] + raw[i + 1] * 2 + raw[i + 2] * 3 + raw[i + 3] * 2 + raw[i + 4]) / 9));
};

export function demoOverview(days: number): Overview {
  const today = new Date();
  const reach = series(days, 18000, 0.45, 0.5);
  const fol = series(days, 60, 0.9, 0.4);
  return {
    account: { ig_user_id: "demo", username: "chaiandcode", status: "active" }, days,
    profile: { followers_count: 48210, follows_count: 412, media_count: 386, username: "chaiandcode", name: "Chai & Code" },
    insights: {
      totals: { views: 1420000, reach: reach.reduce((a, b) => a + b, 0), accounts_engaged: 31200, total_interactions: 58400, likes: 46100, comments: 3120, shares: 5230, saves: 8906, profile_views: 9840, website_clicks: 1260 },
      reach_daily: reach.map((v, i) => ({ date: isoDay(addDays(today, i - days + 1)), value: v })),
      new_followers_daily: fol.map((v, i) => ({ date: isoDay(addDays(today, i - days + 1)), value: v })),
      views_by_format: [{ key: "REEL", value: 1030000 }, { key: "CAROUSEL_ALBUM", value: 240000 }, { key: "FEED", value: 150000 }],
      views_by_audience: [{ key: "NON_FOLLOWER", value: 890000 }, { key: "FOLLOWER", value: 530000 }],
    },
    change: { reach: 0.18, views: 0.26, total_interactions: 0.12, profile_views: -0.04, saves: 0.09, shares: 0.21, accounts_engaged: 0.07 },
  };
}

const caps = ["5 chai hacks for winter", "Our 2026 in numbers", "Behind the counter", "Masala chai, the right way", "Founder Q&A", "Chai or coffee", "Office tour", "Studio playlist", "Kadak vs light", "The 4 pm ritual", "Team intro", "Packaging day"];
export function demoPosts(): Posts {
  const today = new Date();
  const posts = caps.map((c, i) => {
    const kind = ["reel", "carousel", "reel", "reel", "photo", "reel", "carousel", "reel", "reel", "photo", "carousel", "reel"][i];
    const reach = Math.round((kind === "reel" ? 42000 : 16000) * (0.5 + rnd() * 1.2));
    const inter = Math.round(reach * (0.03 + rnd() * 0.07));
    return { id: "d" + i, url: "#", thumb: null, kind, date: isoDay(addDays(today, -i * 2 - 1)), caption: c, views: kind === "reel" ? Math.round(reach * 2.3) : null, reach, likes: Math.round(inter * 0.78), comments: Math.round(inter * 0.06), shares: Math.round(inter * 0.07), saves: Math.round(inter * 0.09), interactions: inter, engagement_on_reach: +(inter / reach).toFixed(4) };
  });
  return {
    posts, summary: { posts: posts.length, median_views: 61000, median_reach: 38000, median_engagement_on_reach: 0.061 },
    best_times: { enough: true, slots: [{ weekday: 4, block: 6, posts: 4, median_engagement: 3900 }, { weekday: 6, block: 6, posts: 3, median_engagement: 3400 }, { weekday: 2, block: 5, posts: 3, median_engagement: 3100 }, { weekday: 0, block: 6, posts: 2, median_engagement: 2700 }, { weekday: 3, block: 4, posts: 2, median_engagement: 2300 }, { weekday: 5, block: 7, posts: 2, median_engagement: 2100 }] },
  };
}

export function demoPlan(): PlanItem[] {
  const w = startOfWeek(new Date());
  const mk = (d: number, format: string, title: string, status: PlanItem["status"], time = ""): PlanItem =>
    ({ id: 9000 + d, ig_user_id: "demo", date: isoDay(addDays(w, d)), time_ist: time, format, status, title, pillar: "", occasion: "", hook: "", caption: "", hashtags: "", cta: "", brief: "", notes: "", assignee: "", permalink: null });
  return [mk(0, "reel", "Masala chai, the right way", "posted", "19:00"), mk(1, "reel", "5 chai hacks for winter", "approved", "19:00"), mk(3, "carousel", "Our 2026 in numbers", "in_review"), mk(5, "reel", "Behind the counter", "draft"), mk(6, "story", "Poll: next flavour", "idea")];
}

export const demoCompetitors: Competitor[] = [
  { username: "rivalchai", followers: 61200, followers_7d: 2140, er_median_pct: 2.6, views_median: 51000, posts_per_week: 6, unseen_alerts: 1 },
  { username: "bluebrew.in", followers: 38900, followers_7d: 310, er_median_pct: 1.9, views_median: 22000, posts_per_week: 3.1, unseen_alerts: 1 },
  { username: "kadakcafe", followers: 22400, followers_7d: -40, er_median_pct: 2.2, views_median: 17000, posts_per_week: 2.5, unseen_alerts: 0 },
];
export const demoAlerts: Alert[] = [
  { id: 1, kind: "post_spike", subject: "rivalchai", title: "@rivalchai: a reel is taking off", body: "3.4× their usual views", created_at: new Date().toISOString(), seen_at: null },
  { id: 2, kind: "collab", subject: "bluebrew.in", title: "@bluebrew.in: paid partnership with @dollysingh", body: "Posted yesterday", created_at: new Date().toISOString(), seen_at: null },
  { id: 3, kind: "follower_spike", subject: "rivalchai", title: "@rivalchai gained 2,140 followers in 1 day", body: "Much faster than their usual pace", created_at: new Date().toISOString(), seen_at: null },
];
export const demoBenchmark: Benchmark = {
  rows: [{ username: "chaiandcode", own: true, followers: 48210, er_median_pct: 4.8, views_median: 38000, posts_per_week: 4.2 }, ...demoCompetitors.map((c) => ({ username: c.username, own: false, followers: c.followers!, er_median_pct: c.er_median_pct!, views_median: c.views_median!, posts_per_week: c.posts_per_week! }))],
  benchmark: { er_pct: 1.5, er_basis: "micro creators", posts_per_week: [3, 5] }, own_rank: { er_median_pct: "1 of 4", followers: "2 of 4" },
};
export const demoHealth: Health[] = [{ ig_user_id: "demo", username: "chaiandcode", status: "active", sent_last_hour: 14, hourly_cap: 90, paused_until: null, queued: 0, rules: 5 }];
export const demoLog = (): LogRow[] => Array.from({ length: 1284 }, (_, i) => ({ id: i, kind: i % 9 === 0 ? "public_reply" : "dm", target: "t" + i, status: "sent", created_at: addDays(new Date(), -Math.floor(i / 43)).toISOString() }));
export const demoLeads = 312;
