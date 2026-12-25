// The words of a campaign: how a post stands, and the messages we get ready for WhatsApp. One place, so every screen says the same.
import { compact, dayName, inr, istDay } from "@/lib/format";
import type { Deliverable, Kind } from "@/lib/types";

export const KINDS: { value: Kind; label: string }[] = [{ value: "reel", label: "Reel" }, { value: "carousel", label: "Carousel" }, { value: "photo", label: "Photo" }, { value: "story", label: "Story" }];
export const kindWord = (k: Kind) => KINDS.find((x) => x.value === k)?.label || k;
export const plural = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
/** The exact amount, "₹12,750": what somebody is paid is never rounded. */
export const rupees = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
/** The short form where it is exact ("₹16.5K"), the full amount where rounding would change it. */
export const exact = (n: number) => (n % (n >= 1e7 ? 1e6 : n >= 1e5 ? 1e4 : 100) ? rupees(n) : inr(n));
/** "27 Dec" */
export const onDay = (d: string) => dayName(d).split(" ").slice(1).join(" ");
/** "today", "tomorrow", "yesterday" or "27 Dec" */
const nearDay = (d: string) => { const n = dayName(d, true); return /^(Today|Tomorrow|Yesterday)$/.test(n) ? n.toLowerCase() : onDay(d); };

/** "1 of 3 posts is live" */
export const liveWords = (live: number, all: number) =>
  !all ? "No creators yet" : all === 1 ? (live ? "The post is live" : "The post is not live yet") : live === all ? (all === 2 ? "Both posts are live" : `All ${all} posts are live`) : `${live} of ${all} posts ${live === 1 ? "is" : "are"} live`;

/** For the short answer about a campaign. Its total also counts cancelled posts, so it is only used when every post is live; otherwise the total is left out. */
export const liveShort = (live: number, all: number) => (!all || live === all ? liveWords(live, all) : live ? `${plural(live, "post")} ${live === 1 ? "is" : "are"} live` : "Nothing is live yet");

/** The same words after a comma: "Chai & Code, both posts are live". */
export const inline = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** What to say about one post, short enough for a phone. `long` adds the day it went live. */
export function postLine(d: Deliverable): { text: string; long?: string; late?: boolean } {
  const kind = kindWord(d.kind);
  if (d.status === "cancelled") return { text: `${kind}, cancelled` };
  if (d.status === "posted") {
    const numbers = d.views != null ? plural(d.views, "view").replace(/^[\d,]+/, compact(d.views)) : d.engagements != null ? `${compact(d.engagements)} likes and comments` : "no numbers yet";
    return { text: `${kind} is live, ${numbers}`, long: d.posted_at ? `${kind}, live since ${onDay(istDay(d.posted_at))}, ${numbers}` : undefined };
  }
  if (d.missed && d.due) return { text: `${kind} was due ${nearDay(d.due)}`, late: true };
  return { text: d.due ? `${kind} due ${nearDay(d.due)}` : `${kind}, no date yet` };
}

/** The rule of shortcode() in engine.py. A wrong link is explained here, in words, before anything is saved. */
export function postLink(text: string): string {
  const url = text.trim();
  if (url && !/instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/[\w-]+/i.test(url)) throw new Error("This is not the link of a post. Open the post on Instagram and copy its link there");
  return url;
}

/* ---------- messages: plain English, no emojis; the person reads them in WhatsApp before sending ---------- */
type For = { campaign: string; kind: Kind; due?: string | null };
const place = (k: Kind) => (k === "story" ? "the place for your screenshot" : "the place for your post link");
const isLate = (due?: string | null) => !!due && due.slice(0, 10) < istDay();
/** ", due on Sun 27 Dec." or, when the day has passed, ". It was due on Tue 22 Dec. When will it go out?" */
const dueWords = (due?: string | null) => (!due ? "." : isLate(due) ? `. It was due on ${dayName(due)}. When will it go out?` : `, due on ${dayName(due)}.`);
export const briefText = ({ campaign, kind, due }: For, url: string) =>
  `Hi, here is everything for your ${kindWord(kind).toLowerCase()} for ${campaign}${dueWords(due)} The brief and ${place(kind)}: ${url}`;
export const remindText = ({ campaign, kind, due }: For, url: string) =>
  `Hi, a small reminder about your ${kindWord(kind).toLowerCase()} for ${campaign}${dueWords(due)}${!due ? " When will it go out?" : isLate(due) ? "" : " Does the date still work for you?"} The brief and ${place(kind)}: ${url}`;
/** Nobody can tell whether they already have the brief: these words are right in both cases. */
export const writeText = ({ campaign, kind, due }: For, url: string) =>
  `Hi, this is about your ${kindWord(kind).toLowerCase()} for ${campaign}${dueWords(due)} The brief and ${place(kind)}: ${url}`;
export const numbersText = ({ campaign, kind }: For, url: string) =>
  `Hi, thank you for the ${kindWord(kind).toLowerCase()} for ${campaign}. Could you send a screenshot of its Insights? You can add it here: ${url}`;
