"use client";
/* One shape for every period, so the screen does not care where a number comes from.
   Up to 30 days: live from Instagram, which counts each person once ("people").
   90 days and months: added up from the numbers saved every night. People cannot be added up (the same person comes on several days), so there the page speaks of views. */
import { useEffect, useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { fillDays, pinsOf, type Day, type Pin } from "@/components/charts/time-chart";
import { demoReport, prevMonth, useReportPreview, type Report, type ReportPost } from "@/lib/clients";
import { demoOverview, demoPosts } from "@/lib/demo";
import { istDay, shortDate } from "@/lib/format";
import { useOverview, usePosts, type Overview, type Post, type Posts, type Totals } from "@/lib/v2";
import { daysBefore, monthWord, type Period } from "./period";

export type MetricKey = "followers" | "reach" | "views" | "total_interactions" | "profile_views" | "follows" | "website_clicks" | "engagement";
export interface Change { text: string; dir: "up" | "down" | "same" }
export interface Metric {
  key: MetricKey; label: string; about: string; value: number | null; before: number | null;
  /** Followers only: how many more than when this time began. The others are compared with `before`. */
  grown?: Change;
  /** Day by day, where Instagram or our nightly save has it. */
  daily?: Day[]; dailyBefore?: (number | null)[];
  /** Why there is no number, in words. `loading`: it is still on its way. */
  missing?: string; loading?: boolean;
}
export interface Part { key: string; value: number }
export interface Results {
  unit: "people" | "views"; value: number | null; before: number | null;
  /** "than the 30 days before" */
  than: string;
  /** What the number leaves out ("Counts until 23 December"), and why nothing is compared. */
  note?: string; noCompare?: string;
  chart: Day[]; metrics: Metric[];
  /** Likes, comments, saves and shares apart. */
  reactions?: Part[];
  /** Views by type of post, and by who saw them. `partsOf` is set when they cover another time than the page. */
  types?: Part[]; people?: Part[]; partsOf?: string;
  /** Months: posts and usual engagement by type, from the monthly report. */
  typeResults?: { kind: string; posts: number; engagement: number | null }[];
  /** Now, live from Instagram. A month does not know it. */
  followers: number | null;
}
/** `note`: what the list leaves out. */
export interface PeriodPosts { posts: Post[]; pins: Pin[]; note?: string }

const WORDS: Record<MetricKey, [string, string]> = {
  followers: ["Followers", "How many people follow you now"],
  reach: ["People reached", "Each person counts once, however often they saw you"],
  views: ["Views", "Every time a post, reel or story was shown, repeats included"],
  total_interactions: ["Likes, comments, saves and shares", "Replies to your stories count too"],
  profile_views: ["Profile visits", "How often people opened your profile"],
  follows: ["New followers", "People who started to follow you. Those who left are not taken off"],
  website_clicks: ["Link taps", "Taps on the link in your bio"],
  engagement: ["Engagement on reach", "Out of 100 people who saw a post, how many liked, commented, saved or shared it. This is your usual post: half did better, half did worse"],
};
const metric = (key: MetricKey, value: number | null | undefined, more: Partial<Metric> = {}): Metric => ({ key, label: WORDS[key][0], about: WORDS[key][1], value: value ?? null, before: null, ...more });
/** Comes with the posts, which load on their own. */
type Engagement = number | null | "loading" | "failed";
const engagementOf = (v: Engagement) => typeof v === "string" ? metric("engagement", null, { loading: v === "loading", missing: "Your posts did not load, so this number is missing" }) : metric("engagement", v, { missing: "Shows once a post has reached 50 people" });
const sum = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
export const inFull = (n: number) => n.toLocaleString("en-IN");
const longDay = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long" });

/** A time counts as saved when 9 of 10 days are there: the monthly report uses the same limit. */
const nearly = (saved: number, of: number) => saved > 0 && saved >= 0.9 * of;
const savedNote = (saved: number, of: number, first: string, start: string) =>
  `Counts ${saved} of ${of} days. ${first > start ? `Flowingo saves your numbers every night since ${longDay(first)}` : "The others were not saved"}`;

/** A total: what counts is how many more than when this time began, in the words Home uses ("559 more"). */
function grown(now: number, then: number, since = ""): Change {
  const diff = now - then;
  return { text: (diff ? `${inFull(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"}` : "No change") + since, dir: !diff || then < 100 ? "same" : diff > 0 ? "up" : "down" };
}
function followersNow(o: Overview, days: number): Metric {
  const now = o.profile.followers_count, saved = (o.history || []).filter((h) => h.followers != null), first = saved[0];
  if (now == null || !first) return metric("followers", now);
  const then = first.followers!, late = first.date.slice(0, 10) > daysBefore(istDay(), days - 2);
  return metric("followers", now, { daily: fillDays(saved.map((h) => ({ date: h.date, value: h.followers })), days),
    grown: grown(now, then, late ? ` since ${shortDate(first.date.slice(0, 10))}` : ""), about: `${WORDS.followers[1]}. On ${longDay(first.date)} it was ${inFull(then)}` });
}

type SavedKey = "views" | "total_interactions" | "profile_views" | "website_clicks";
const SAVED: SavedKey[] = ["views", "total_interactions", "profile_views"];
const NEEDS_100 = "Instagram gives this number once 100 people follow you", NOT_SENT = "Instagram has not sent this number yet", NOT_SAVED = "Flowingo did not save it in this time";
const newFollowers = (all: number | null, value: number | null, daily: Day[]) => (all != null && all < 100 ? metric("follows", null, { missing: NEEDS_100 }) : metric("follows", value, { daily }));
/** No list and no total: Instagram has not sent it, which is not the same as "no views". */
const sent = (o: Overview, xs: Part[]) => (xs.length || o.insights.totals.views != null ? xs : undefined);

function fromDays(o: Overview, days: number, engagement: Engagement): Results {
  const t = o.insights.totals, b: Totals = o.previous || {}, followers = o.profile.followers_count ?? null, people = t.reach != null;
  const day = (k: SavedKey) => fillDays((o.history || []).map((h) => ({ date: h.date, value: h[k] ?? null })), days);
  return {
    unit: people ? "people" : "views", value: (people ? t.reach : t.views) ?? null, before: (people ? b.reach : b.views) ?? null, than: `than the ${days} days before`,
    chart: people ? o.insights.reach_daily : day("views"),
    metrics: [
      followersNow(o, days),
      metric("reach", t.reach, { before: b.reach ?? null, daily: o.insights.reach_daily, dailyBefore: (o.previous_reach_daily || []).map((d) => d.value) }),
      ...SAVED.map((k) => metric(k, t[k], { before: b[k] ?? null, daily: day(k) })),
      newFollowers(followers, sum(o.insights.new_followers_daily.map((d) => d.value)), o.insights.new_followers_daily),
      metric("website_clicks", t.website_clicks, { before: b.website_clicks ?? null, daily: day("website_clicks") }),
      engagementOf(engagement),
    ].map((m) => ({ missing: NOT_SENT, ...m })),
    reactions: ([["Likes", t.likes], ["Comments", t.comments], ["Saves", t.saves], ["Shares", t.shares]] as const).flatMap(([key, value]) => (value == null ? [] : [{ key, value }])),
    types: sent(o, o.insights.views_by_format), people: sent(o, o.insights.views_by_audience), followers,
  };
}

/** Longer than 30 days Instagram answers with the newest 30 only, so these numbers are the sum of the saved days. */
function fromSaved(o: Overview, days: number, engagement: Engagement): Results {
  const h = o.history || [], full = nearly(h.length, days), b: Totals = (full && o.previous) || {}, followers = o.profile.followers_count ?? null;
  const day = (k: SavedKey | "follower_change") => fillDays(h.map((x) => ({ date: x.date, value: x[k] ?? null })), days);
  const add = (k: SavedKey | "follower_change") => sum(h.map((x) => x[k]));
  return {
    unit: "views", value: add("views"), before: b.views ?? null, than: `than the ${days} days before`, chart: day("views"),
    note: full || !h.length ? undefined : savedNote(h.length, days, h[0].date, daysBefore(istDay(), days - 2)), noCompare: full ? undefined : "",
    metrics: [
      followersNow(o, days),
      metric("reach", null, { missing: "Instagram counts people for 30 days at most. Pick a shorter time to see them" }),
      ...SAVED.map((k) => metric(k, add(k), { before: b[k] ?? null, daily: day(k) })),
      newFollowers(followers, add("follower_change"), day("follower_change")),
      metric("website_clicks", add("website_clicks"), { before: b.website_clicks ?? null, daily: day("website_clicks") }),
      engagementOf(engagement),
    ].map((m) => ({ missing: NOT_SAVED, ...m })),
    types: sent(o, o.insights.views_by_format), people: sent(o, o.insights.views_by_audience), partsOf: "Last 30 days", followers,
  };
}

/** `old` = the month before. While a month is running, its days so far are compared with as many days of the month before, never with the whole of it. */
function fromMonth(r: Report, old: Report | undefined, oldState: "ok" | "loading" | "failed"): Results {
  const m = r.metrics, was = m?.previous, name = monthWord(prevMonth(r.month)), saved = m?.days_saved || 0;
  const passed = !r.running ? m?.days_in_month || 0 : r.through.startsWith(r.month) ? Number(r.through.slice(8)) : 0;
  const early = (old?.metrics?.daily || []).filter((d) => Number(d.date.slice(8)) <= passed), whole = passed >= (old?.metrics?.days_in_month || 28);
  const before = !r.running ? was?.views ?? null : nearly(saved, passed) && nearly(early.length, passed) ? sum(early.map((d) => d.views)) : null;
  // Every day so far, also the ones that were not saved: they are gaps in the line.
  const by = new Map((m?.daily || []).map((d) => [d.date, d])), dates = Array.from({ length: passed }, (_, i) => `${r.month}-${String(i + 1).padStart(2, "0")}`);
  const all = r.followers, then = all == null || m?.followers_gained == null ? null : all - m.followers_gained, fromStart = (m?.daily[0]?.date || "9") <= `${r.month}-03`;
  const line = (k: "views" | "reach") => dates.map((date) => ({ date, value: by.get(date)?.[k] ?? null })), views = line("views");
  return {
    unit: "views", value: m?.views ?? null, before, than: r.running && !whole ? `than in the first ${passed} days of ${name}` : `than in ${name}`, chart: views,
    note: saved && saved < passed ? savedNote(saved, passed, m!.daily[0].date, dates[0]) : r.running && saved ? `Counts until ${longDay(r.through)}` : undefined,
    noCompare: !nearly(saved, passed) || (r.running && oldState === "loading") ? "" : r.running && oldState === "failed" ? `${name} did not load, so there is nothing to compare with` : `${name} was not saved in full, so there is nothing to compare with`,
    metrics: [
      metric("followers", all, { grown: then == null ? undefined : grown(all!, then),
        about: `How many people followed you ${r.running ? "when Flowingo last counted" : `at the end of ${monthWord(r.month)}`}${then != null && fromStart ? `. When the month began it was ${inFull(then)}` : ""}` }),
      metric("reach", null, { daily: line("reach"), missing: "Instagram counts people for one day here. The same person can come on several days, so a sum would be too high" }),
      metric("views", m?.views, { before, daily: views }),
      metric("total_interactions", m?.total_interactions, { before: was?.total_interactions ?? null }),
      metric("profile_views", m?.profile_views, { before: was?.profile_views ?? null }),
      metric("website_clicks", m?.website_clicks, { before: was?.website_clicks ?? null }),
      engagementOf(r.posts?.engagement == null ? null : r.posts.engagement / 100),
    ].map((m) => ({ missing: NOT_SAVED, ...m })),
    typeResults: r.posts?.formats, followers: null,
  };
}

/** Instagram stamps posts in world time. A post from 1 am in India belongs to that day, not to the one before. */
export const inIndia = (p: Posts): Posts => ({ ...p, posts: p.posts.map((x: Post & { timestamp?: string }) => (x.timestamp ? { ...x, date: istDay(x.timestamp) } : x)) });
const NEWEST = 25; // how many posts modules/metrics.py reads
export const listOf = (p: Posts): PeriodPosts => ({ posts: p.posts, pins: pinsOf(p.posts), note: p.posts.length >= NEWEST ? `Flowingo reads your newest ${NEWEST} posts. Older ones are not listed` : undefined });

type Best = ReportPost & Partial<Record<"likes" | "comments" | "shares" | "saved", number | null>>;
const fromReport = (b: Best): Post => ({ id: b.media_id, url: b.url || "", thumb: b.thumb, kind: b.kind, date: b.date, caption: b.caption, views: b.views, reach: b.reach, likes: b.likes ?? null, comments: b.comments ?? null, shares: b.shares ?? null, saves: b.saved ?? null,
  interactions: b.interactions, engagement_on_reach: b.engagement == null ? null : b.engagement / 100 });
/** A month is cut out of the newest posts. When those do not reach back that far, the monthly report adds its strongest six. Without a report the list says what it may lack. */
function postsOfMonth(p: Posts, month: string, of: Report["posts"]): PeriodPosts {
  const mine = p.posts.filter((x) => x.date.startsWith(month));
  if (!of || mine.length >= of.count) return { posts: mine, pins: pinsOf(mine), note: !of && p.posts.every((x) => x.date >= month) ? listOf(p).note : undefined };
  const posts = [...mine, ...of.best.filter((b) => !mine.some((x) => x.id === b.media_id)).map(fromReport)].slice(0, of.count), known = new Map(posts.map((x) => [x.id, x]));
  return { posts, note: of.count > posts.length ? `These are ${posts.length} of the ${of.count} posts of ${monthWord(month)}` : undefined,
    pins: of.days.map((d) => ({ id: d.id, date: d.date, kind: d.kind, url: d.url || undefined, thumb: known.get(d.id)?.thumb, label: known.get(d.id)?.caption })) };
}

/** The sample report is always a finished month: the running one is cut at yesterday, and what has no daily numbers shrinks with it. */
function sampleMonth(month: string, today: string): Report {
  const r = demoReport(month, ["metrics", "posts"]), m = r.metrics, p = r.posts;
  if (month !== today.slice(0, 7) || !m || !p) return r;
  const daily = m.daily.filter((d) => d.date < today), views = sum(daily.map((d) => d.views)), days = p.days.filter((d) => d.date <= today);
  const cut = (v: number | null) => (v == null ? null : Math.round((v * (views || 0)) / (m.views || 1)));
  return { ...r, running: true, through: daysBefore(today, 1), posts: { ...p, days, count: days.length, best: p.best.filter((x) => x.date <= today) },
    metrics: { ...m, daily, days_saved: daily.length, previous: null, views, reach: cut(m.reach), total_interactions: cut(m.total_interactions), profile_views: cut(m.profile_views), website_clicks: cut(m.website_clicks), followers_gained: cut(m.followers_gained) } };
}

/** Remembers the last good answer in this browser. When loading fails and nothing is on screen, that answer comes back with its own time. Signing out clears it (fg_c_). */
function useKept<T>(id: string, q: UseQueryResult<T>) {
  const key = "fg_c_results_" + id, fresh = q.isPlaceholderData ? undefined : q.data;
  // A second try wipes the error at once. Its note, and the numbers under it, stay on screen until there is an answer.
  const [failed, setFailed] = useState<{ key: string; error: Error } | null>(null);
  if (q.error ? q.error !== failed?.error : failed && fresh !== undefined) setFailed(q.error && { key, error: q.error });
  const error = q.error ?? (fresh === undefined && q.isFetching && failed?.key === key ? failed.error : null), lost = !!error && fresh === undefined;
  useEffect(() => {
    if (fresh === undefined || q.isError) return;
    try { localStorage.setItem(key, JSON.stringify({ at: q.dataUpdatedAt, data: fresh })); } catch { /* full or blocked: only the safety copy is missing */ }
  }, [key, fresh, q.isError, q.dataUpdatedAt]);
  const old = useMemo(() => {
    if (!lost) return null;
    try { const k = JSON.parse(localStorage.getItem(key) || "null") as { at: number; data: T } | null; return k && istDay(k.at) > daysBefore(istDay(), 7) ? k : null; } catch { return null; }
  }, [lost, key]);
  return { data: fresh ?? old?.data, at: old ? old.at : q.dataUpdatedAt, error, fetching: q.isFetching, refetch: q.refetch };
}

/** Everything the page shows about one account in one period. */
export function useResults(ig: string | undefined, { key, days, month }: Period, demo: boolean) {
  const today = istDay(), running = month === today.slice(0, 7), live = demo ? undefined : ig;
  const ov = useOverview(month ? undefined : live, days || 30);
  const rep = useReportPreview(live, month || "", ["metrics", "posts"], !!month);
  const old = useReportPreview(live, month ? prevMonth(month) : "", ["metrics"], running);
  const ps = usePosts(live, undefined, month ? null : days);
  const main = useKept(`${ig}_${month || key}`, (month ? rep : ov) as UseQueryResult<Overview | Report>);
  const list = useKept(`${ig}_posts_${month ? "all" : key}`, ps);

  const raw = demo ? (month ? sampleMonth(month, today) : demoOverview(days)) : main.data;
  const rawPosts = useMemo(() => (demo ? demoPosts(month ? null : days) : list.data && inIndia(list.data)), [demo, month, days, list.data]);
  const before = demo ? (running && month ? demoReport(prevMonth(month), ["metrics"]) : undefined) : old.isPlaceholderData ? undefined : old.data;
  const report = raw && !("insights" in raw) ? raw : undefined;
  const engagement = rawPosts ? rawPosts.summary.median_engagement_on_reach : list.error ? "failed" : "loading";
  return {
    results: !raw ? undefined : "insights" in raw ? (days > 30 ? fromSaved : fromDays)(raw, days, engagement) : fromMonth(raw, before, before ? "ok" : old.isError ? "failed" : "loading"),
    posts: !rawPosts ? undefined : !month ? listOf(rawPosts) : report || main.error ? postsOfMonth(rawPosts, month, report?.posts) : undefined,
    /** As the server sent them: for the best times, and to know if there are any posts at all. */
    rawPosts, main, list,
    reload: () => { main.refetch(); list.refetch(); if (old.isError) old.refetch(); },
    /** Only what did not load. */
    retry: () => { if (main.error) main.refetch(); if (list.error) list.refetch(); },
  };
}
