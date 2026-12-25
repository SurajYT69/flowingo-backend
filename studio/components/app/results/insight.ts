/* The words around the numbers: what helped, and the one thing to do next. Everything here says only what the numbers can carry; below the limits it stays quiet. */
import { KINDS } from "@/lib/clients";
import { compact, istDay, pct } from "@/lib/format";
import type { Post, Posts, Slot } from "@/lib/v2";
import type { Change, PeriodPosts, Results } from "./data";
import { daysBefore } from "./period";

/** Under 500 views a share is about a handful of people. The best of one or two posts is not a best. Under 100 people reached nothing has "helped" yet. */
export const LIMITS = { views: 500, posts: 3, reach: 100 };

export const TYPE: Record<string, string> = { REEL: "Reels", REELS: "Reels", CAROUSEL_ALBUM: "Carousels", CAROUSEL_CONTAINER: "Carousels", FEED: "Posts", POST: "Posts", STORY: "Stories", AD: "Ads" };

export interface Fact { kind: "type" | "best" | "people"; text: string; post?: Post; type?: string }

/** Without totals (`r`) only the posts can say something. */
export function facts(r: Results | undefined, p: PeriodPosts | undefined): Fact[] {
  const out: Fact[] = [], total = (xs?: { value: number }[]) => (r?.partsOf ? 0 : (xs || []).reduce((n, x) => n + x.value, 0));
  const types = (r?.types || []).filter((x) => x.value > 0).sort((a, b) => b.value - a.value), all = total(types);
  if (all >= LIMITS.views && types.length > 1 && TYPE[types[0].key]) out.push({ kind: "type", type: TYPE[types[0].key], text: `${TYPE[types[0].key]} brought ${Math.round((types[0].value / all) * 100)}% of your views` });
  // A month has no views by type. It has the usual engagement of each type instead.
  const kinds = (r?.typeResults || []).filter((x) => x.engagement != null && x.posts >= LIMITS.posts).sort((a, b) => b.engagement! - a.engagement!);
  if (kinds.length > 1) out.push({ kind: "type", type: KINDS[kinds[0].kind], text: `${KINDS[kinds[0].kind] || "Posts"} did best, with ${kinds[0].engagement}% engagement on reach` });

  const known = (p?.posts || []).filter((x) => x.reach != null), best = known.reduce<Post | undefined>((a, b) => (a && a.reach! >= b.reach! ? a : b), undefined);
  if (best && known.length >= LIMITS.posts && best.reach! >= LIMITS.reach) out.push({ kind: "best", text: `Your best post reached ${compact(best.reach)} people`, post: best });

  const seen = total(r?.people), share = (key: string) => Math.round(((r?.people?.find((x) => x.key === key)?.value ?? 0) / seen) * 100), fresh = share("NON_FOLLOWER"), old = share("FOLLOWER");
  if (seen >= LIMITS.views) out.push({ kind: "people", ...(fresh >= old ? { text: `${fresh}% of views came from new people` } : { type: "Followers", text: `${old}% of views came from your followers` }) });
  return out;
}

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = ["midnight to 3 am", "3 to 6 am", "6 to 9 am", "9 am to 12 noon", "12 noon to 3 pm", "3 to 6 pm", "6 to 9 pm", "9 pm to midnight"];
export const slotWords = (s: Slot) => `${WEEK[s.weekday]}, ${HOURS[s.block]}`;

export interface Tip { title: string; why: string; href: string }

/** The next day with one of these times that is still to come, and an hour inside it. */
function planLink(slots: Slot[]) {
  const today = istDay(), now = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7, hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const next = slots.map((s) => { const d = (s.weekday - now + 7) % 7; return { ...s, days: d || hour < s.block * 3 + 1 ? d : 7 }; }).sort((a, b) => a.days - b.days)[0];
  return `/planner/?new=1&date=${daysBefore(today, -next.days)}&time=${String(next.block * 3 + 1).padStart(2, "0")}:00`;
}

function bestTime(t: Posts["best_times"]): Tip | null {
  if (!t.enough || !t.slots.length) return null;
  const n = t.posts_used ?? t.posts_analysed ?? 0, sure = t.slots.filter((s) => s.posts > 1), top = sure[0] || t.slots[0];
  // A second day only when it is nearly as good, at the same hours: "Friday or Sunday, 6 to 9 pm".
  const twin = sure.find((s) => s !== top && s.block === top.block && s.median_engagement >= 0.75 * top.median_engagement), slots = twin ? [top, twin].sort((a, b) => a.weekday - b.weekday) : [top];
  return { title: `Post on ${slots.map((s) => WEEK[s.weekday]).join(" or ")}, ${HOURS[top.block]}`, href: planLink(slots),
    why: sure.length ? `Your last ${n} posts did best then` : "Your strongest post went out then. More posts will make this surer" };
}

const NEEDED = 8; // posts, before account.py calls a time the best one
export const missingPosts = (t: Posts["best_times"]) => Math.max(1, NEEDED - (t.posts_used ?? 0));

/** One tip: the best time if it is known (from this period, else from all posts), else the most useful next step. */
export function tip(now: Posts | undefined, all: Posts | undefined): Tip | null {
  const best = (now && bestTime(now.best_times)) || (all && bestTime(all.best_times));
  if (best || !all) return best || null;
  const href = "/planner/?new=1", last = all.posts.reduce((d, p) => (p.date > d ? p.date : d), "");
  const quiet = last ? Math.round((+new Date(istDay()) - +new Date(last)) / 864e5) : 0;
  if (quiet >= 10) return { title: `Your last post went out ${quiet} days ago`, why: "New posts are how new people find you", href };
  const n = all.best_times.posts_used ?? all.posts.length, more = missingPosts(all.best_times);
  return { title: `Post ${more} more ${more === 1 ? "time" : "times"} to see your best time`, why: n ? `You have ${n} ${n === 1 ? "post" : "posts"} so far. After ${NEEDED} we can tell you` : `After ${NEEDED} posts we can tell you when to post`, href };
}

/** "18% more", "3 fewer", "the same": small numbers get the plain difference, a percentage would shout. */
export function change(value: number | null, before: number | null): Change | null {
  if (value == null || before == null) return null;
  const diff = value - before;
  if (!diff) return { text: "The same", dir: "same" };
  const by = before < 100 ? compact(Math.abs(diff)) : `${Math.round((Math.abs(diff) / before) * 100).toLocaleString("en-IN")}%`;
  return { text: `${by} ${diff > 0 ? "more" : "fewer"}`, dir: before < 100 ? "same" : diff > 0 ? "up" : "down" };
}

/** Engagement on reach is stored as a fraction: 0.061 is 6.1%. */
export const rate = (v: number | null) => pct(v, 1);
