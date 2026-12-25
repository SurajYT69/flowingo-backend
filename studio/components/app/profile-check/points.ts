// A profile check in plain words. audit.py gives every point a fixed key; this one map turns the key into a title, a line of why and the next step.
// Suggestions only use what the check has read (name, bio, captions, hashtags). A key we do not know shows the check's own text.
import { KINDS, type AuditResult } from "@/lib/clients";

/** What the button does. `tip` copies the point itself: the only honest help for an account you cannot change. */
export type Act = { do: "name" | "tags" | "tip"; text: string } | { do: "bio" | "instagram" } | { do: "link" | "plan" | "posts"; href: string };
export interface Point { key: string; /** The check's own words, to find a point again. */ text: string; urgent: boolean; title: string; why: string | null; source: string | null; act: Act | null; /** The point written to the owner, ready to send. */ send: string }

interface Say { you: string; your: string; them: string; You: string; Your: string }
const MINE: Say = { you: "you", your: "your", them: "you", You: "You", Your: "Your" }, THEIRS: Say = { you: "they", your: "their", them: "them", You: "They", Your: "Their" };
interface Ctx extends Say { text: string; r: AuditResult | null; num: (re: RegExp) => number | null }
interface Words {
  /** How audit.py writes this point. Fixed points and older checks keep only that text, not the key. */
  was: RegExp;
  title: (c: Ctx) => string;
  why: (c: Ctx) => string;
  act?: (c: Ctx) => Act | null;
  /** The same point when it is in order: "what is already good" and "fixed since". */
  ok: (c: Ctx) => string;
}

/* ---------- a better name, from their own words ---------- */
const COMMON = new Set("viral viralreels viralpost trending trendingreels explore explorepage reels reel reelsinstagram reelkarofeelkaro reelitfeelit instagram insta instagood instadaily instareels photooftheday picoftheday fyp foryou foryoupage love like follow followme india indian new sale offer".split(" "));
/** A hashtag they use that also stands in their captions or bio. A glued one is read in two words: "masalachai" is "masala chai". */
export function searchWord(r: AuditResult | null): string | null {
  const p = r?.profile, letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  if (!p?.top_hashtags?.length) return null;
  const known = new Set([...(p.keywords_from_captions || []), ...(p.biography.toLowerCase().match(/[a-z]{4,}/g) || [])]);
  for (const tag of p.top_hashtags) {
    const t = tag.toLowerCase();
    if (COMMON.has(t) || letters(t) === letters(p.username || r!.username)) continue;
    const at = [...t].findIndex((_, i) => known.has(t.slice(0, i)) && known.has(t.slice(i)));
    const word = known.has(t) ? t : at > 0 ? `${t.slice(0, at)} ${t.slice(at)}` : null;
    if (word && !p.name.toLowerCase().includes(word)) return word;
  }
  return null;
}
/** "Chai & Code | Masala chai", if it stays within the 30 letters that are safe. */
function betterName(r: AuditResult | null): string | null {
  const w = searchWord(r), name = r?.profile.name.trim();
  const out = w && name ? `${name} | ${w[0].toUpperCase()}${w.slice(1)}` : null;
  return out && out.length <= 30 ? out : null;
}

const PLAN: Act = { do: "plan", href: "/planner/?new=1" }, BIO: Act = { do: "bio" }, IG: Act = { do: "instagram" };
const letters = (c: Ctx) => c.r?.profile.bio_chars ?? c.num(/(\d+)\/\d+ chars/) ?? 0;
/** 2.2 is "2 times a week", 2.8 is "2 to 3 times a week": rounding up would hide the problem. */
const often = (n: number) => (n < 1 ? "less than once a week" : n < 1.5 ? "once a week" : `${n % 1 >= 0.5 ? `${Math.floor(n)} to ${Math.ceil(n)}` : Math.floor(n)} times a week`);
const group = (basis: string, c: Say) => (/brand/i.test(basis) ? "brand accounts" : `accounts ${c.your} size`);

const POINTS: Record<string, Words> = {
  name_set: { was: /^name field empty/i, title: (c) => `${c.Your} name is empty`, why: (c) => `Instagram search reads it. Write the brand and what ${c.you} sell`, act: () => IG, ok: (c) => `${c.Your} name is filled in` },
  name_keyword: {
    was: /^name field has no/i, title: (c) => `People cannot find ${c.them} by what ${c.you} sell`,
    why: (c) => `Add ${searchWord(c.r) ? `a word like “${searchWord(c.r)}”` : `what ${c.you} sell`} to ${c.your} name${c.r?.profile.name ? `. Now it says only “${c.r.profile.name}”` : ""}`,
    act: (c) => { const n = betterName(c.r); return n ? { do: "name", text: n } : IG; }, ok: (c) => `${c.Your} name says what ${c.you} sell`,
  },
  name_length: { was: /^name is \d+ chars/i, title: (c) => `${c.Your} name is long`, why: (c) => `It has ${c.r?.profile.name_chars ?? c.num(/is (\d+)/) ?? "many"} letters. Up to 30 is the safe length`, act: () => IG, ok: (c) => `${c.Your} name is short enough` },
  username_clean: { was: /^username @/i, title: (c) => `${c.Your} @name is hard to type`, why: (c) => `Numbers and double signs lead to typing mistakes. A new @name also breaks old links to ${c.your} profile, so decide first`, act: () => IG, ok: (c) => `${c.Your} @name is easy to type` },
  bio_length: {
    was: /^bio uses/i, title: (c) => `${c.Your} bio is ${!letters(c) ? "empty" : letters(c) < 40 ? "almost empty" : letters(c) < 60 ? "very short" : "too long"}`,
    why: (c) => `It uses ${letters(c)} of 150 letters. Say what ${c.you} sell, where ${c.you} deliver and how to order`, act: () => BIO, ok: (c) => `${c.Your} bio has a good length`,
  },
  bio_keyword: { was: /^bio has no search/i, title: (c) => `${c.Your} bio does not say what ${c.you} sell`, why: (c) => (searchWord(c.r) ? `Use words people search for, like “${searchWord(c.r)}”` : "Use the words people type when they search"), act: () => BIO, ok: (c) => `${c.Your} bio says what ${c.you} sell` },
  bio_cta: { was: /^no call to action/i, title: (c) => `${c.Your} bio does not say what to do next`, why: () => "Add one line, like “Order on WhatsApp” or “Tap the link”", act: () => BIO, ok: (c) => `${c.Your} bio says what to do next` },
  bio_contact: { was: /^no email\/phone/i, title: (c) => `There is no phone number or email in ${c.your} bio`, why: (c) => `If ${c.your} profile has a Contact button, skip this. We cannot see that button`, act: () => BIO, ok: (c) => `There is a phone number or email in ${c.your} bio` },
  location: { was: /^no city/i, title: (c) => `${c.Your} bio does not name ${c.your} city`, why: () => "People nearby and brands look for it", act: () => BIO, ok: (c) => `${c.Your} bio names ${c.your} city` },
  website: { was: /^no link in bio/i, title: (c) => `There is no link in ${c.your} bio`, why: () => "People who want to buy have nowhere to tap", act: () => ({ do: "link", href: "/bio/" }), ok: (c) => `There is a link in ${c.your} bio` },
  profile_picture: { was: /^no profile picture/i, title: () => "There is no profile picture", why: () => "Use a logo or a face that is clear when it is small", act: () => IG, ok: () => "There is a profile picture" },
  posting_frequency: {
    was: /times\/week|posts per week/i,
    title: (c) => { const n = c.num(/([\d.]+) (?:times\/week|posts per week)/); return n ? `${c.You} post ${often(n)}` : `${c.You} did not post in the last 4 weeks`; },
    why: (c) => { const m = /(\d+) ?(?:-|to) ?(\d+)/.exec(c.text); return `Most accounts do best with ${m ? `${m[1]} to ${m[2]}` : "3 to 5"} posts a week`; }, act: () => PLAN, ok: (c) => `${c.You} post often enough`,
  },
  active: { was: /^last post/i, title: (c) => { const n = c.num(/(\d+) days ago/); return n == null ? "There are no posts yet" : `${c.Your} last post was ${n} days ago`; }, why: (c) => `Someone who opens ${c.your} profile looks for something new`, act: () => PLAN, ok: (c) => `${c.You} posted in the last 7 days` },
  consistency: { was: /^longest gap/i, title: (c) => { const n = c.num(/posts (\d+) days/); return n == null ? "There are too few posts to see a rhythm" : `There was a break of ${n} days between posts`; }, why: () => "Plan two or three posts ahead, so there is no long break", act: () => PLAN, ok: () => "There are no long breaks between posts" },
  reel_share: { was: /% reels/i, title: (c) => { const n = Math.round(c.num(/([\d.]+)% reels/) ?? 0); return n ? `Only ${n}% of ${c.your} posts are reels` : `None of ${c.your} last posts is a reel`; }, why: () => "On other brand accounts it is about 40%", act: () => PLAN, ok: (c) => `${c.You} post enough reels` },
  format_variety: { was: /^formats used/i, title: (c) => `${c.You} post only one kind of post`, why: () => "Mix reels, photos and carousels, and see what people like", act: () => PLAN, ok: (c) => `${c.You} mix different kinds of posts` },
  hashtag_cap: {
    was: /hashtags/i, title: (c) => { const m = /^(\d+) of (\d+)/.exec(c.text); return m ? `${m[1]} of ${c.your} last ${m[2]} posts have more than 5 hashtags` : `${c.Your} posts have more than 5 hashtags`; },
    why: () => "Instagram allows 5. Keep the ones people search for", act: (c) => { const t = c.r?.profile.top_hashtags || []; return t.length < 5 ? PLAN : { do: "tags", text: t.slice(0, 5).map((x) => "#" + x).join(" ") }; }, ok: (c) => `${c.You} use 5 hashtags or fewer`,
  },
  captions_written: { was: /^median caption/i, title: (c) => `${c.Your} captions are very short`, why: (c) => `Usually ${Math.round(c.num(/caption ([\d.]+)/) ?? 0)} letters. Instagram search reads captions, so say what is in the post`, act: () => PLAN, ok: (c) => `${c.Your} captions tell search what is in the post` },
  er_benchmark: {
    was: /^ER [\d.]+%/, title: () => "Few followers like or comment",
    why: (c) => { const m = /ER ([\d.]+)% is below the ([\d.]+)% benchmark \((.*)\)/.exec(c.text); return m ? `Engagement on followers is ${m[1]}%. ${m[2]}% is usual for ${group(m[3], c)}` : "Look at what worked before and do more of it"; }, act: () => ({ do: "posts", href: "/analytics/" }), ok: () => "Enough followers like and comment",
  },
  reel_views: {
    was: /views per follower/i, title: (c) => `${c.Your} reels get few views`,
    why: (c) => { const m = /get ([\d.]+) views per follower \(benchmark ~([\d.]+)\)/.exec(c.text); return m ? `About ${Math.round(+m[1] * 100)} views for every 100 followers. ${Math.round(+m[2] * 100)} is usual` : "Show the best moment in the first second"; }, act: () => PLAN, ok: (c) => `${c.Your} reels get enough views`,
  },
  non_followers: { was: /non-followers/i, title: (c) => `New people rarely see ${c.your} posts`, why: (c) => `Only ${Math.round(c.num(/([\d.]+)% of views/) ?? 0)}% of views come from people who do not follow ${c.them}`, act: () => PLAN, ok: (c) => `New people see ${c.your} posts` },
  best_format: { was: /^best format/i, title: (c) => { const k = /engagement: (\w+)/.exec(c.text)?.[1] || ""; return `${KINDS[k] || "Some posts"} work best for ${c.them}`; }, why: () => "They get the most likes and comments, so make more of them", ok: () => "" },
};
const keyOf = (text: string) => Object.keys(POINTS).find((k) => POINTS[k].was.test(text));
const ctx = (say: Say, text: string, r: AuditResult | null): Ctx => ({ ...say, text, r, num: (re) => { const m = re.exec(text); return m ? Number(m[1]) : null; } });

/** What to fix, most useful first, the way the check ordered it. `own`: we talk to the owner ("your bio"), otherwise about them ("their bio"). */
export function pointsOf(r: AuditResult, own: boolean): Point[] {
  const nameless = r.findings.some((f) => f.key === "name_set"); // an empty name is one point, not three
  return r.findings.filter((f) => f.impact !== "opportunity" && !(nameless && ["name_keyword", "name_length"].includes(f.key))).map((f) => {
    const w = POINTS[f.key], c = ctx(own ? MINE : THEIRS, f.issue, r), me = ctx(MINE, f.issue, r);
    if (!w) return { key: f.key, text: f.issue, urgent: f.impact === "high", title: f.issue, why: null, source: f.basis, act: null, send: f.issue };
    return { key: f.key, text: f.issue, urgent: f.impact === "high", title: w.title(c), why: w.why(c), source: f.basis, act: w.act?.(c) ?? null, send: `${w.title(me)}. ${w.why(me)}` };
  });
}

/** Older checks keep their points and their praise in one list of texts: this is a point. */
export const isPoint = (text: string) => keyOf(text) !== "best_format";
/** A point from an older check, where only its text was kept. */
export function pointText(text: string, own: boolean): string { const k = keyOf(text); return k ? POINTS[k].title(ctx(own ? MINE : THEIRS, text, null)) : text; }
/** A point that is solved: "There is a link in your bio". */
export function doneText(text: string, own: boolean): string { const k = keyOf(text); return (k && POINTS[k].ok(ctx(own ? MINE : THEIRS, text, null))) || text; }

/** What is already good: the big things first, then every single line of the check that passed. */
export function goodOf(r: AuditResult, own: boolean): { title: string; why?: string }[] {
  const c = ctx(own ? MINE : THEIRS, "", r), e = r.engagement, up = r.growth?.growth_30d, out: { title: string; why?: string }[] = [];
  if (e.er_median_pct != null && e.benchmark_er_pct != null && e.er_median_pct >= e.benchmark_er_pct) out.push({ title: "More followers like and comment than usual", why: `Engagement on followers is ${e.er_median_pct}%. ${e.benchmark_er_pct}% is usual for ${group(e.benchmark_basis, c)}` });
  for (const f of r.findings) if (f.impact === "opportunity") { const w = POINTS[f.key], x = ctx(own ? MINE : THEIRS, f.issue, r); out.push(w ? { title: w.title(x), why: w.why(x) } : { title: f.issue }); }
  if (r.section_scores.authenticity === 100) out.push({ title: `${c.Your} followers look real`, why: "The risk of fake followers is low" });
  if (up != null && up > 0) out.push({ title: `${c.You} gained followers`, why: `${+(up * 100).toFixed(1)}% more in the last 30 days` });
  for (const k of [...(r.profile_checks || []), ...(r.content_checks || [])]) if (k.ok && POINTS[k.check] && !["name_set", "profile_picture"].includes(k.check)) out.push({ title: POINTS[k.check].ok(c) });
  return out;
}
