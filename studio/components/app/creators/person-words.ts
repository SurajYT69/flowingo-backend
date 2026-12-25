// The words for a creator, the same on Find, on their own page and in the save sheet.
import { plainError } from "@/lib/errors";
import { istDay } from "@/lib/format";
import type { CreatorRow, RiskBand } from "@/lib/types";

export const pageOf = (u: string) => `/creator/?u=${encodeURIComponent(u)}`;
export const nameOf = (c: { name?: string | null; username: string }) => c.name?.trim() || "@" + c.username;

/** "Tara" for a button or a message. Names on Instagram are often slogans, then the @name is safer. */
export function shortName(c: { name?: string | null; username: string }) {
  const w = (c.name || "").trim().split(/\s+/)[0];
  return /^\p{L}{3,}$/u.test(w) && !/^(the|team|its|official|house|chef|mrs|miss|shri|smt)$/i.test(w) ? w : "@" + c.username;
}

/** "new delhi" is also found as "delhi": then the longer name is enough. */
export const cityNames = (all: string[]) => all.filter((c) => c !== "delhi" || !all.includes("new delhi")).map((c) => c.replace(/\b[a-z]/g, (x) => x.toUpperCase()));
export const placesOf = (m: Pick<CreatorRow, "city">) => cityNames([...(m.city?.tier1 || []), ...(m.city?.tier2 || [])]);
export const placeOf = (m: Pick<CreatorRow, "city">) => placesOf(m)[0] || "";

/** Fake followers are a risk read from public numbers. Never a verdict. `long`: where nothing else says what the risk is. `fill`: for a badge, light enough that the words stay readable (4.5 : 1). */
export const RISK: Record<RiskBand, { word: string; long: string; ink: string; fill: string }> = {
  low: { word: "Low risk", long: "Low risk of fake followers", ink: "text-up", fill: "bg-up/7" },
  medium: { word: "Some risk", long: "Some risk of fake followers", ink: "text-warn", fill: "bg-warn/7" },
  high: { word: "High risk", long: "High risk of fake followers", ink: "text-[color-mix(in_oklab,var(--bad)_88%,black)]", fill: "bg-down/8" },
  unknown: { word: "Not known", long: "Risk of fake followers not known", ink: "text-muted-foreground", fill: "" },
};

/** Every month has room for a number of new creators. This is what to say when it is full, with the day it starts again. */
export function noneLeft() {
  const [y, m] = istDay().split("-").map(Number);
  return `No new creators left this month. It starts again on ${new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}`;
}

/** Why there are no numbers for a name, and what to check. Instagram's own words are codes. */
export function lookupProblem(message: string) {
  if (/invalid user id|personal account|wrong handle|cannot be found|does not exist/i.test(message)) return "This is a personal or private account, or the name is spelled differently";
  if (/asked to be removed/i.test(message)) return "They asked not to be shown in Flowingo";
  if (/monthly lookup limit/i.test(message)) return noneLeft();
  return plainError(new Error(message)).replace(/\.$/, "");
}

const PAGES = ["p", "reel", "reels", "tv", "stories", "highlights", "explore", "accounts", "direct"]; // instagram.com/p/… is a post, not a person
/** The @name in "@tara.eats", "tara.eats", "(@tara.eats):" or a link to a profile. Null when there is none: two words, an email, another website, a link to a post. */
export function readName(text: string) {
  const t = text.trim(), found = t.match(/instagram\.com\/(?:stories\/)?@?([\w.]+)/i) || t.match(/(?:^|\W)@([\w.]+)/);
  if (/\s/.test(t) || (!found && /[@/\\]|^www\./i.test(t))) return null;
  const h = (found?.[1] ?? t.replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_]+$/gu, "")).replace(/^\.+|\.+$/g, "").toLowerCase();
  return /^[a-z0-9._]{2,30}$/.test(h) && !PAGES.includes(h) ? h : null;
}

/** A pasted text in parts: `names`, the `plain` words among them that may be something else ("Tara Menon (@tara.eats)"), and the `rest` that cannot be a name.
    List numbers, amounts like "48K" and lone signs are none of these. */
export function readMany(text: string) {
  const names = new Set<string>(), plain: string[] = [], rest = new Set<string>();
  for (const w of text.replace(/(instagram\.com\/)@/gi, "$1").replace(/(\W)@/g, "$1 @").split(/[\s,;|]+|:(?!\/)/)) {
    const at = w.includes("@");
    if (!/[\p{L}\p{N}]/u.test(w) || (!at && /^\W*\d{1,3}([.,]\d+)?(k|m|l|cr|lakh|%)?\W*$/i.test(w))) continue;
    const h = readName(w);
    if (!h || (!at && /^\d+$/.test(h))) rest.add(w);
    else if (!names.has(h)) { names.add(h); if (!at && /^[a-z]+$/.test(h) && !w.includes("/")) plain.push(h); }
  }
  return { names: [...names], plain: plain.length < names.size ? plain : [], rest: [...rest] };
}
