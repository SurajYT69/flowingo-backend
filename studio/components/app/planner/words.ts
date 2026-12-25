// Words, days and small sums of the planner. Days are Indian calendar days written YYYY-MM-DD, so no time zone can move a post.
import type { Tone } from "@/components/ui/badge";
import { cap, clock, dayName, istDay } from "@/lib/format";
import { stripDm, type Festival, type PlanItem, type PlanStatus, type Slot } from "@/lib/v2";

/* ---------- days ---------- */
const DAY = 864e5;
const ms = (day: string) => Date.parse(day + "T00:00:00Z");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const isDay = (s: string | null | undefined): s is string => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !Number.isNaN(ms(s!));
export const plusDays = (day: string, n: number) => iso(ms(day) + n * DAY);
/** Monday is 0, as in the best times from the server. */
export const weekdayOf = (day: string) => (new Date(ms(day)).getUTCDay() + 6) % 7;
export const monday = (day: string) => plusDays(day, -weekdayOf(day));
/** The first day of the month, n months away. */
export const monthStart = (day: string, n = 0) => iso(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + n, 1));
export const daysFrom = (from: string, to: string) => Array.from({ length: Math.round((ms(to) - ms(from)) / DAY) + 1 }, (_, i) => plusDays(from, i));

const month = (day: string, short?: boolean) => { const m = MONTHS[+day.slice(5, 7) - 1]; return short ? m.slice(0, 3) : m; };
/** "21 to 27 December", "28 December to 3 January". The year only when it is far away. */
export function weekWords(from: string, to: string, short?: boolean) {
  const year = Math.abs(ms(from) - ms(istDay())) > 180 * DAY ? " " + to.slice(0, 4) : "";
  return `${+from.slice(8)}${from.slice(0, 7) === to.slice(0, 7) ? "" : " " + month(from, short)} to ${+to.slice(8)} ${month(to, short)}${year}`;
}
export const monthWords = (day: string) => `${month(day)} ${day.slice(0, 4)}`;
/** "31 December" */
export const longDay = (day: string) => `${+day.slice(8)} ${month(day)}`;

/* ---------- one post ---------- */
export const TYPES = ["reel", "carousel", "photo", "story"] as const;
export const nameOf = (x: Pick<PlanItem, "title" | "hook" | "caption">) => x.title || x.hook || stripDm(x.caption || "").split("\n")[0] || "No title yet";
/** Its day is over and we have not seen it. Stories cannot be checked through Instagram, so there it stays a question. */
export const missed = (x: PlanItem) => !!x.late && x.status !== "posted" && x.status !== "skipped";
const hourIST = () => +new Date().toLocaleString("en-GB", { hour: "2-digit", timeZone: "Asia/Kolkata" });
/** Its day is over, but Flowingo cannot know (yet) if it went out: a story, a post without a connected account, or the first hours of the next day, before Instagram was read again. */
export const unsure = (x: PlanItem) => x.format === "story" || !x.ig_user_id || (x.date === plusDays(istDay(), -1) && hourIST() < 6);

const WORD: Record<PlanStatus, [word: string, short: string, tone: Tone]> = {
  idea: ["Draft", "Draft", "neutral"], draft: ["Draft", "Draft", "neutral"], in_review: ["Waiting for OK", "Waiting", "warn"], changes: ["Change asked", "Change asked", "warn"],
  approved: ["Approved", "Approved", "brand"], posted: ["Posted", "Posted", "good"], skipped: ["Skipped", "Skipped", "muted"],
};
/** Where a post stands, in words. `short` is for phones, where it says what to do. */
export function standOf(x: PlanItem): { word: string; short: string; tone: Tone } {
  const waits = x.status === "in_review" || x.status === "changes"; // why it did not go out matters more than that it did not
  const [word, short, tone]: [string, string, Tone] = missed(x) && !waits ? (unsure(x) ? ["Did it go out?", "Check", "warn"] : ["Did not go out", "Move", "bad"]) : WORD[x.status];
  return { word, short, tone };
}
/** "Reel, 7 pm". `late` says it in the line when the label beside it does not: on phones, and when it still waits for an OK. */
export function lineOf(x: PlanItem, late?: boolean) {
  const gone = missed(x) && !unsure(x) && (late || x.status === "in_review" || x.status === "changes");
  return [cap(x.format), gone ? "did not go out" : clock(x.time_ist).replace(/ /g, "\xa0")].filter(Boolean).join(", ");
}
/** "Reel, Fri 25 Dec, 7 pm". A date never breaks in the middle of a line. */
export const whenOf = (x: Pick<PlanItem, "format" | "date"> & { time_ist: string | null }) => [cap(x.format), dayName(x.date), clock(x.time_ist)].filter(Boolean).map((s) => s.replace(/ /g, "\xa0")).join(", ");
export const wordOf = (s: PlanStatus) => WORD[s][0];

/** "1 of 2 posts went out, 4 to come". Stories we could not check are left out: not knowing is not missing. */
export function storyOf(items: PlanItem[]) {
  const today = istDay(), plan = items.filter((x) => x.status !== "skipped");
  const out = plan.filter((x) => x.status === "posted").length, not = plan.filter((x) => missed(x) && !unsure(x)).length, due = out + not;
  const next = plan.filter((x) => x.status !== "posted" && x.date >= today).length;
  if (!due) return next ? `${next} ${next === 1 ? "post" : "posts"} planned` : "";
  return (due === 1 ? (out ? "1 post went out" : "1 post did not go out") : `${out} of ${due} posts went out`) + (next ? `, ${next} to come` : "");
}
/** Posts of one day by the clock, those without a time last. */
export const byTime = (a: PlanItem, b: PlanItem) => (a.time_ist || "99").localeCompare(b.time_ist || "99");
/** Festivals of these days that nobody has planned a post for. The past cannot be planned. */
export const openFestivals = (fests: Festival[], items: PlanItem[]) => fests.filter((f) => f.date >= istDay() && !items.some((x) => x.status !== "skipped" && (x.date === f.date || x.occasion === f.name)));

/* ---------- colours ---------- */
/** Light enough for small words on them (at least 4.5 : 1), on white and on the grey page alike. */
export const SOFT = { warn: "bg-[color-mix(in_srgb,var(--warn)_7%,var(--card))]", bad: "bg-[color-mix(in_srgb,var(--bad)_7%,var(--card))]", good: "bg-[color-mix(in_srgb,var(--good)_7%,var(--card))]" };
export const BAD_INK = "text-[color-mix(in_srgb,var(--bad)_86%,var(--ink))]";
/** The look of a badge in the planner: the design's corners and the tints above. */
export const pill = (t: Tone) => "rounded-md " + (t === "warn" ? SOFT.warn : t === "good" ? SOFT.good : t === "bad" ? `${SOFT.bad} ${BAD_INK}` : "");

/** The same tones as a small dot, where there is no room for words. */
export const DOT: Record<Tone, string> = { neutral: "bg-faint", muted: "bg-line-strong", warn: "bg-warn", bad: "bg-bad", brand: "bg-brand", good: "bg-good", dark: "bg-ink", outline: "bg-line-strong" };

/* ---------- best time ---------- */
const PLURAL = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const hour = (h: number) => (h % 24 ? clock(`${h}:00`) : "midnight");
/** "Fridays, 6 to 9 pm" */
export function slotWords(s: Slot) {
  const a = hour(s.block * 3), b = hour(s.block * 3 + 3), same = a.slice(-2) === b.slice(-2) && /[ap]m$/.test(a) && /[ap]m$/.test(b);
  return `${PLURAL[s.weekday]}, ${same ? a.slice(0, -3) : a} to ${b}`;
}
/** The next day and hour that fit this slot: an hour into it, today only if that is still to come. */
export function slotNext(s: Slot, now = new Date()) {
  const today = istDay(now), h = s.block * 3 + 1, time = String(h).padStart(2, "0") + ":00";
  const clockNow = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  const off = (s.weekday - weekdayOf(today) + 7) % 7;
  return { date: plusDays(today, off || (time > clockNow ? 0 : 7)), time_ist: time };
}
export const inSlot = (s: Slot, date: string, time: string) => isDay(date) && weekdayOf(date) === s.weekday && !!time && Math.floor(+time.slice(0, 2) / 3) === s.block;

/* ---------- who may do what (the server checks it again) ---------- */
const MEMBER: Partial<Record<PlanStatus, PlanStatus[]>> = { idea: ["draft", "in_review", "skipped"], draft: ["in_review", "skipped"], in_review: ["draft", "skipped"], changes: ["draft", "in_review", "skipped"], approved: ["posted", "in_review"], skipped: ["draft"] };
export const mayMove = (manager: boolean, from: PlanStatus, to: PlanStatus) => from !== to && (manager || !!MEMBER[from]?.includes(to));
