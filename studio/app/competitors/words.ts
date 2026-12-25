// What the Competitors page says. Pure functions: every sentence comes from the numbers, none is typed into a screen.
import { KIND, type Weekly } from "@/lib/clients";
import { plainError } from "@/lib/errors";
import { compact, dayName, istDay } from "@/lib/format";
import type { Alert, Benchmark } from "@/lib/v2";

export type Metric = "er_median_pct" | "followers" | "posts_per_week" | "views_median" | "followers_7d";
export interface Row {
  username: string; own: boolean; picture?: string | null; followers?: number | null; er_median_pct?: number | null; views_median?: number | null;
  posts_per_week?: number | null; last_post_days_ago?: number | null; followers_7d?: number | null;
}

/** `you`, `one`, `many`: the verb after "You", "rivalchai" and "2 of the other 3". `what`: what there can be more of. `missing`: why your number is not there, `dash`: why someone else's is not. */
export const METRICS: Record<Metric, { label: string; about: string; you: string; one: string; many: string; what: string; zero: string; missing: string; dash: string; show: (v: number) => string }> = {
  er_median_pct: { label: "Engagement", about: "Engagement on followers: out of 100 followers, how many like or comment", you: "get", one: "gets", many: "get", what: "engagement", zero: "Nobody gets likes or comments yet", missing: "Your own number is missing: a post counts once it is 2 days old", dash: "A dash means no post is 2 days old yet", show: (v) => `${v}%` },
  followers: { label: "Followers", about: "Followers: how many people follow each account", you: "have", one: "has", many: "have", what: "followers", zero: "Nobody has followers yet", missing: "Your own number is missing", dash: "A dash means we have not read the account yet", show: compact },
  posts_per_week: { label: "Posts a week", about: "Posts a week: the average of the last 4 weeks", you: "post", one: "posts", many: "post", what: "", zero: "Nobody posted in the last 4 weeks", missing: "Your own number is missing", dash: "A dash means we have not read the account yet", show: String },
  views_median: { label: "Usual reel views", about: "Usual reel views: half of the reels get more, half get less", you: "get", one: "gets", many: "get", what: "reel views", zero: "No reel has views yet", missing: "Your own number is missing: you have no reels with views yet", dash: "A dash means no reel with views yet", show: compact },
  followers_7d: { label: "Followers gained", about: "Followers gained: how many more people follow than 7 days ago", you: "gained", one: "gained", many: "gained", what: "followers", zero: "Nobody gained followers in the last 7 days", missing: "Your own number is missing: it needs a full week of saved days", dash: "A dash means we do not have a full week of days yet", show: (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + compact(Math.abs(v)) },
};

/** "a, b and c". */
export const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0] || "");

/** One sentence: where you stand on this number. Without your own number it says who leads. */
export function standing(rows: Row[], metric: Metric): string {
  const w = METRICS[metric], what = w.what && " " + w.what;
  const has = rows.filter((r) => r[metric] != null).sort((a, b) => b[metric]! - a[metric]!);
  if (!has.length) return "No numbers yet";
  const own = has.find((r) => r.own), others = has.length - 1;
  if (!others) return own ? "The others have no numbers yet" : `Only ${has[0].username} has numbers so far`;
  if (has[0][metric]! <= 0) return w.zero;
  if (!own) {
    const top = has.filter((r) => r[metric] === has[0][metric]);
    if (top.length > 1) return `${list(top.map((r) => r.username))} are level at the top`;
    return others === 1 ? `${has[0].username} ${w.one} more${what} than ${has[1].username}` : `${has[0].username} ${w.one} the most${what} of the ${has.length}`;
  }
  if (own[metric]! < 0) { // only followers can go down, and whoever lost fewer than you did not gain any
    const up = has.filter((r) => r[metric]! > 0);
    return `You lost followers, ${up.length === others && others > 1 ? `the other ${others}` : up.length === 1 ? `${others > 1 ? "only " : ""}${up[0].username}` : `${up.length} of the other ${others}`} gained some`;
  }
  const ahead = has.filter((r) => r[metric]! > own[metric]!);
  if (ahead.length === 1) return `${others === 1 ? "" : "Only "}${ahead[0].username} ${w.one} more${what} than you`;
  if (ahead.length) return ahead.length === others ? `The other ${others} ${w.many} more${what} than you` : `${ahead.length} of the other ${others} ${w.many} more${what} than you`;
  if (has[1][metric] === own[metric] && has[0][metric] === has[1][metric]) return `Nobody ${w.one} more${what} than you`; // level with someone
  return others === 1 ? `You ${w.you} more${what} than ${has[1].username}` : `You ${w.you} the most${what} of the ${has.length}`;
}

/** What is normal, for the numbers where we have a source. Null: we have none, so we say nothing. */
export function usual(b: Benchmark["benchmark"] | undefined, metric: Metric, own: boolean): string | null {
  if (!b) return null;
  if (metric === "er_median_pct") return own ? `${/brand/i.test(b.er_basis) ? "Brand accounts" : "Accounts your size"} usually get ${b.er_pct}%. Small accounts often get more than big ones` : null;
  if (metric === "posts_per_week" && b.posts_per_week?.length === 2) return `Most accounts do best with ${b.posts_per_week[0]} to ${b.posts_per_week[1]} posts a week`;
  return null;
}

/** 3.5 is "3 to 4 posts a week", 0.5 is "2 posts in 4 weeks": nobody posts half a post. */
export function rhythm(perWeek: number | null | undefined): string | null {
  if (perWeek == null) return null;
  if (perWeek < 1) { const n = Math.round(perWeek * 4); return n ? `${n} ${n === 1 ? "post" : "posts"} in 4 weeks` : "no posts in 4 weeks"; }
  const lo = Math.floor(perWeek), hi = Math.ceil(perWeek);
  return lo === hi ? `${lo} ${lo === 1 ? "post" : "posts"} a week` : `${lo} to ${hi} posts a week`;
}
/** "61.2K followers, 6 posts a week", or how long it has been quiet there. */
export function about(r: Row): string {
  const d = r.last_post_days_ago, quiet = d != null && d > 7 ? `quiet for ${d < 21 ? `${d} days` : `${Math.round(d / 7)} weeks`}` : null;
  return [r.followers != null && `${compact(r.followers)} ${r.followers === 1 ? "follower" : "followers"}`, quiet || rhythm(r.posts_per_week)].filter(Boolean).join(", ") || "No numbers yet";
}

/* ---------- what they did ---------- */
const NAME = /@([\w.]*\w)/; // a name never ends with a dot, a sentence does
const bare = (s: string) => s.replace(/@([\w.]*\w)/g, "$1").trim().replace(/\.$/, "");

/** "14 to 20 December", "28 November to 4 December". */
export const range = (from: string, to: string) => {
  const [a, b] = [from, to].map((d) => new Date(d + "T00:00:00")), month = (d: Date) => d.toLocaleDateString("en-IN", { month: "long" });
  return `${a.getDate()}${a.getMonth() === b.getMonth() ? "" : ` ${month(a)}`} to ${b.getDate()} ${month(b)}`;
};

/** `day`: when it happened, for the list of all news. Empty when `sub` already says it. */
export interface News { id: number; kind: string; who: string; title: string; sub: string; day: string; lines?: string[]; url?: string; post?: string; at: string; seen: boolean }
/** An alert in plain words. "views 3.4x their usual" is "3.4 times their usual views". */
export function news(a: Alert): News {
  const base = { id: a.id, kind: a.kind, who: a.subject, url: a.data?.url, at: a.created_at, seen: !!a.seen_at, day: dayName(istDay(a.created_at), true) };
  const day = /Posted (\d{4}-\d\d-\d\d)/.exec(a.body)?.[1], posted = day ? `Posted ${dayName(day)}` : "";
  if (a.kind === "post_spike") {
    const post = /a (\w+) is taking off/.exec(a.title)?.[1] || "post";
    const views = /views ([\d.]+)x/.exec(a.body)?.[1] || /([\d.]+)[x×] their usual views/.exec(a.body)?.[1], likes = /engagement ([\d.]+)x/.exec(a.body)?.[1];
    const more = [views && `${views} times their usual views`, likes && (views ? `${likes} times the likes and comments` : `${likes} times their usual likes and comments`)].filter(Boolean).join(", ");
    return { ...base, post, title: `A ${KIND[post] ? post : "post"} by ${a.subject} is taking off`, sub: more || posted || bare(a.body), day: posted || base.day };
  }
  if (a.kind === "follower_spike") {
    const m = /gained ([\d,]+) followers in (\d+)/.exec(a.title);
    return { ...base, title: m ? `${a.subject} gained ${m[1]} followers in ${m[2] === "1" ? "a day" : `${m[2]} days`}` : bare(a.title), sub: "Much faster than usual for them" };
  }
  if (a.kind === "collab") {
    const m = /: (paid partnership|collab) with (.+)$/.exec(a.title), with_ = m && list(bare(m[2]).split(/,\s*/));
    return { ...base, post: "post", title: m ? (m[1] === "collab" ? `${a.subject} posted with ${with_}` : `${a.subject} has a paid post with ${with_}`) : bare(a.title), sub: posted, day: posted ? "" : base.day };
  }
  if (a.kind === "weekly") {
    const m = /(\d+) posts? from (\d+)/.exec(a.title), w = a.data as { from?: string; to?: string } | undefined;
    return { ...base, title: m ? `${m[1]} ${m[1] === "1" ? "post" : "posts"} from ${m[2]} ${m[2] === "1" ? "account" : "accounts"} in a week` : bare(a.title), sub: "", day: w?.from && w.to ? range(w.from, w.to) : base.day, lines: a.body.split(/(?<=\.)\s+(?=[@A-Z])/).filter(Boolean).map((l) => weekLine(l).text) };
  }
  return { ...base, title: bare(a.title), sub: bare(a.body.split(" https")[0]) };
}

/** One sentence of the weekly summary, without agency words, and the account it is about. */
export function weekLine(l: string, cards: Weekly["competitors"] = []): { text: string; who: string | null; url?: string } {
  const t = bare(l), who = NAME.exec(l)?.[1] || null;
  const quiet = /^Quiet all week: (.+)$/.exec(t);
  if (quiet) return { text: `${list(quiet[1].split(/,\s*/))} did not post`, who };
  const best = /^Strongest post: an? (\w+) by (\S+) with ([\d,]+) likes and comments$/.exec(t);
  if (best) return { text: `Strongest post: a ${best[1]} by ${best[2]}, ${best[3]} likes and comments`, who, url: cards.find((c) => c.username === best[2])?.top_post?.url };
  const paid = /^Paid posts: (.+)$/.exec(t)?.[1].split(/,\s*/).map((x) => x.split(" "));
  if (paid) return { text: `Paid posts: ${paid.map(([u, n]) => `${u} ${n}`).join(", ")}`, who };
  return { text: t.replace(/, against (\d+) the week before$/, ", $1 the week before").replace("accounts you track", "accounts you follow"), who };
}

/** Why a name could not be added, in words. */
export function addError(e: string): string {
  if (/already tracked/i.test(e)) return "You already follow this account";
  if (/your own/i.test(e)) return "This is your own account";
  if (/^limit of/i.test(e)) return "Your list is full. Stop following one account first";
  if (/asked to be removed/i.test(e)) return "This account asked not to be shown in Flowingo";
  if (/invalid user id|not a business|cannot be found|does not exist/i.test(e)) return "Not found. Check the spelling. It has to be a business or creator account";
  return plainError(new Error(e)).replace(/\.$/, "");
}
