"use client";
// Audits, client reports, share of voice and the weekly competitor summary: types, hooks and sample data.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "./api";
import { toast } from "@/components/ui/toast";
import { plainError } from "./errors";
import { clock, compact, dayName, istDay } from "./format";

/* ---------- types ---------- */
export type Impact = "high" | "medium" | "opportunity";
export interface AuditBrief { id: number; at: string; score: number | null; sections: Record<string, number | null>; level: number | null; followers: number | null; er_pct: number | null; posts_per_week: number | null; views_median: number | null; problems: number }
export interface AuditAccount { username: string; picture: string | null; client: boolean; competitors: string[]; audits: number; last: AuditBrief | null; previous: AuditBrief | null }
export interface AuditList { accounts: AuditAccount[]; left_today: number; daily_limit: number; connected: string[] }
export interface AuditPost { id: string; date: string; kind: string; url: string; thumb: string | null; likes: number | null; comments: number | null; views: number | null; er_pct: number | null }
export interface AuditRival { username: string; error?: string; followers?: number | null; er_median_pct?: number | null; reel_views_median?: number | null; posts_per_week?: number | null; reel_share?: number | null }
/** One line of the check, passed or not: the passed ones are "what is already good". */
export interface AuditCheck { check: string; ok: boolean; detail: string; area: string; weight: number }
export interface AuditResult {
  username: string; audited_at: string; level: number; account_type_guess: "brand" | "creator"; name: string | null; picture: string | null;
  overall_score: number | null; section_scores: Record<string, number | null>;
  profile: { name: string; name_chars: number; biography: string; bio_chars: number; website: string | null; username?: string; keywords_from_captions?: string[]; top_hashtags?: string[] };
  profile_checks?: AuditCheck[]; content_checks?: AuditCheck[];
  engagement: { er_median_pct: number | null; benchmark_er_pct: number | null; benchmark_basis: string };
  findings: { key: string; area: string; issue: string; impact: Impact; basis: string | null }[];
  posts: AuditPost[]; competitors: AuditRival[];
  winning_formula?: { recipe?: string[]; avoid?: string[]; error?: string };
  best_times_ist?: { weekday: string; block_ist: string; posts: number; er_pct: number }[];
  crossposts?: { possible: number; client_supplied: number };
  profile_plan?: { planned_at: string; fields: Record<string, { planned: string; live: string | null; applied: boolean }> } | null;
  growth?: { followers_now: number | null; growth_30d: number | null };
}
export interface AuditDetail {
  username: string; client: { competitors: string[]; notes: string } | null; runs: AuditBrief[]; result: AuditResult | null; latest_findings: string[];
  since_last: { fixed: string[]; new: string[] } | null; profile_changes: { date: string; field: string; before: string | null; after: string | null }[]; left_today: number;
}

export const SECTIONS = ["metrics", "posts", "plan", "dms", "competitors"] as const;
export type Section = (typeof SECTIONS)[number];
export interface ReportPost { media_id: string; date: string; kind: string; url: string | null; caption: string; thumb: string | null; views: number | null; reach: number | null; engagement: number | null; interactions: number | null }
export type Totals = Record<"views" | "reach" | "total_interactions" | "profile_views" | "website_clicks", number | null>;
export interface Report {
  month: string; username: string; name: string | null; picture?: string | null; followers: number | null; running: boolean; through: string; sections: Section[]; summary: string[];
  metrics?: Totals & { followers: number | null; followers_gained: number | null; days_saved: number; days_in_month: number; previous: Totals | null; daily: { date: string; views: number | null; reach: number | null }[] };
  posts?: { count: number; stories: number; engagement: number | null; formats: { kind: string; posts: number; engagement: number | null; views: number | null }[]; best: ReportPost[]; days: { date: string; kind: string; id: string; url: string | null }[] };
  plan?: { planned: number; posted: number; missed: number; upcoming: number; missed_items: { date: string; format: string; title: string }[] };
  dms?: { messages: number; people: number; public_replies: number; leads: number; link_opens: number };
  competitors?: Voice;
}
export interface Brand { name: string; logo: string | null }
export interface SavedReport { id: number; month: string; created_at: string; expires_at: string; state: "live" | "expired" | "off"; opens: number; last_open_at: string | null; url: string | null }
export interface PublicReport { report: Report; note: string; brand: Brand; expires_at: string; made_at: string }
export interface ReportDetail extends SavedReport { note: string; brand: Brand; report: Report }
/** One connected account on the Clients page: last month's report, posts that wait for an OK, the profile score. */
export interface Client {
  ig: string; username: string; name?: string | null; picture: string | null;
  report: { state: "sent" | "none"; id?: number; sent_at?: string; opens?: number; last_open_at?: string | null; url?: string | null };
  waiting_posts: { count: number; since: string | null }; score: { score: number; previous: number | null; at: string } | null;
}
export interface ClientList { month: string; clients: Client[] }

export type VoiceKey = "interactions" | "posts" | "views";
export interface VoiceRow { username: string; own: boolean; picture?: string | null; at_least: boolean; posts: number; interactions: number; views: number;
  interactions_share: number | null; posts_share: number | null; views_share: number | null; interactions_change: number | null; posts_change: number | null; views_change: number | null }
export interface Voice { from: string; to: string; accounts: VoiceRow[]; compared: boolean; notes: string[] }
export interface Weekly { from: string; to: string; lines: string[]; competitors: { username: string; posts: number; posts_before: number | null; followers_gained: number | null; top_post: { url: string; kind: string; caption: string; interactions: number } | null }[] }

/* ---------- words ---------- */
export const KIND: Record<string, string> = { reel: "Reel", carousel: "Carousel", photo: "Photo", video: "Video", story: "Story" };
export const KINDS: Record<string, string> = { reel: "Reels", carousel: "Carousels", photo: "Photos", video: "Videos", story: "Stories" };
export const AREA: Record<string, string> = { profile: "Profile", content: "Content", engagement: "Engagement", growth: "Growth", authenticity: "Real followers", reach: "People reached" };
const SHARE: Record<string, string> = { hook_question: "Opens with a question", hook_number: "Opens with a number", hook_you: "Speaks to the reader", "hook_short (<=8 words)": "Opens in eight words or fewer",
  cta_in_caption: "Asks people to do something", collab_or_mention: "Mentions another account", sponsored: "Paid partnership" };
/** A three-hour block, Indian time: "18-21" is "6 to 9 pm", "09-12" is "9 am to 12 noon". */
export function hours(block: string) {
  const [a, b] = block.split("-").map((h) => (Number(h) % 24 ? clock(`${Number(h)}:00`) : "midnight"));
  return `${/[ap]m$/.test(a) && a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`;
}
/** The Instagram names in what someone typed or pasted: "@rivalchai, instagram.com/kadakcafe" is two names. */
export const igNames = (text: string) =>
  [...new Set(text.toLowerCase().split(/[\s,]+/).map((w) => w.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/[/?].*$/, "").replace(/\.+$/, "")).filter(Boolean))];
/** The engine's pattern keys in plain words: "time_ist: 18-21 (62% of top posts vs 20% of weakest)" -> "Posted 6 to 9 pm (62% ...)". */
export function patternText(s: string) {
  const m = s.match(/^(.*) (\(\d+(?:\.\d+)?% of .*\))$/), key = m ? m[1] : s, rest = m ? " " + m[2].replace(" vs ", ", ") : "";
  const [k, v] = key.split(/: (.*)/);
  const words = k === "time_ist" ? `Posted ${hours(v)}` : k === "day" ? `Posted on a ${v === "weekend" ? "weekend" : "weekday"}` : k === "format" ? `${KINDS[v] || v}`
    : k === "caption" ? `${v.split(" (")[0].replace(/^./, (c) => c.toUpperCase())} caption` : SHARE[key] || SHARE[k] || key.replace(/_/g, " ");
  return words + rest;
}
export const monthName = (m: string, short = false) => new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: short ? "short" : "long", year: "numeric" });
export const prevMonth = (m: string) => { const d = new Date(m + "-01T00:00:00"); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const longDate = (d: string) => new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** "November": the month without its year. */
export const monthWord = (m: string) => monthName(m).split(" ")[0];
/** A number and its word stay on one line. */
const count = (n: number, one: string, more = one + "s") => `${compact(n)}\u00a0${n === 1 ? one : more}`;
/** "opened 4 times", "opened once", "not opened yet". */
export const openedWord = (n?: number) => (!n ? "not opened yet" : n === 1 ? "opened once" : `opened ${n} times`);
/** "today", "yesterday", "Tuesday", "12 Dec": how people say when something happened. */
export function dayWord(at: string) {
  const d = istDay(at), off = Math.round((+new Date(istDay() + "T00:00:00Z") - +new Date(d + "T00:00:00Z")) / 864e5);
  if (off <= 0) return "today";
  if (off === 1) return "yesterday";
  return off < 7 ? new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" }) : dayName(d).split(" ").slice(1).join(" ");
}
/** The day a report went out: "today", "yesterday", "21 Dec". It is looked up later, so a date says more than a weekday. */
export const sentDay = (at: string) => { const w = dayWord(at); return w === "today" || w === "yesterday" ? w : dayName(istDay(at)).split(" ").slice(1).join(" "); };
/** A month next to the one before: "12% up". Small numbers get the plain difference, because a percentage shouts. Null: nothing to compare with. */
export function versus(cur: number | null | undefined, prev: number | null | undefined) {
  if (cur == null || prev == null) return null;
  const diff = cur - prev, pc = prev >= 100 ? Math.round((100 * Math.abs(diff)) / prev) : null;
  if (!diff || pc === 0) return "about the same";
  return pc == null ? `${compact(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"}` : `${pc.toLocaleString("en-IN")}% ${diff > 0 ? "up" : "down"}`;
}
/** The month in plain sentences, written from the report's own numbers, so links sent long ago read the same as new ones.
    `fits`: can a caption be shown here? The PDF has no Hindi letters, it then names the post without its caption. */
export function reportWords(r: Report, fits: (caption: string) => boolean = () => true): { views?: string; followers?: string; posts?: string; dms?: string } {
  const m = r.metrics, p = r.posts, d = r.dms, was = monthWord(prevMonth(r.month)), out: ReturnType<typeof reportWords> = {};
  if (m?.views != null) {
    const v = versus(m.views, (m.previous?.views ?? 0) >= 100 ? m.previous?.views : null);
    out.views = `${count(m.views, "view")} in ${monthWord(r.month)}${r.running ? " so far" : ""}` + (!v ? "" : v === "about the same" ? `, about the same as in ${was}` : `, ${v.replace("up", "more").replace("down", "fewer")} than in ${was}`);
  }
  if (m?.followers_gained != null && m.followers != null) {
    const g = m.followers_gained;
    out.followers = g ? `${compact(Math.abs(g))} ${g > 0 ? "new" : "fewer"} ${Math.abs(g) === 1 ? "follower" : "followers"}, ${compact(m.followers)} in total` : `Followers stayed at ${compact(m.followers)}`;
  }
  if (p) {
    const top = p.best[0], cap = (top?.caption || "").trim();
    const name = !fits(cap) ? "" : cap.length > 60 ? cap.slice(0, 60).replace(/\s+\S*$/, "") + "…" : cap;
    out.posts = !p.count ? "No posts went out" : `${count(p.count, "post")} went out` + (p.count > 1 && top?.interactions ? `. The strongest was the ${(KIND[top.kind] || "post").toLowerCase()}${name ? ` “${name}”` : ""} on ${longDate(top.date).replace(/ \d{4}$/, "").replace(" ", "\u00a0")}` : "");
  }
  if (d?.messages) out.dms = `${count(d.messages, "message")} went to ${count(d.people, "person", "people")}` + (d.leads ? `, ${compact(d.leads)} left a contact` : "");
  return out;
}

/* ---------- hooks ---------- */
const e = encodeURIComponent;
export const useAudits = (on = true) => useQuery({ queryKey: ["audits"], queryFn: () => call<AuditList>("/api/audits"), enabled: on, staleTime: 60_000 });
export const useAudit = (u: string, on = true) => useQuery({ queryKey: ["audit", u], queryFn: () => call<AuditDetail>(`/api/audits/${e(u)}`), enabled: on && !!u, staleTime: 60_000, retry: false });
export const useAuditRun = (u: string, id: number | null, on = true) =>
  useQuery({ queryKey: ["audit-run", u, id], queryFn: () => call<{ result: AuditResult | null; findings: string[]; note: string | null } & AuditBrief>(`/api/audits/${e(u)}/runs/${id}`), enabled: on && !!u && id != null, staleTime: Infinity });
export function useAuditMutations() {
  const qc = useQueryClient();
  const done = () => { qc.invalidateQueries({ queryKey: ["audits"] }); qc.invalidateQueries({ queryKey: ["audit"] }); };
  const fail = (x: Error) => toast(plainError(x));
  return {
    // A failed check is explained on the page, beside the button that started it.
    run: useMutation({ mutationFn: (b: { handle: string }) => call<{ username: string; id: number; score: number | null }>("/api/audits", { method: "POST", body: b }), onSuccess: done }),
    client: useMutation({ mutationFn: (b: { u: string; competitors: string; notes?: string }) => call(`/api/audits/${e(b.u)}/client`, { method: "PUT", body: { competitors: b.competitors, notes: b.notes } }),
      onSuccess: (_, b) => { done(); toast(b.competitors ? "Saved. The next check compares with these accounts" : "Saved"); }, onError: fail }),
    remove: useMutation({ mutationFn: (u: string) => call(`/api/audits/${e(u)}`, { method: "DELETE" }), onSuccess: () => { done(); toast("Removed"); }, onError: fail }),
  };
}

const RQ = (ig: string | undefined, month: string, s: Section[]) => `/api/reports/preview?ig=${ig}&month=${month}&sections=${s.join(",")}`;
export const useReports = (ig?: string, on = true) => useQuery({ queryKey: ["reports", ig], queryFn: () => call<{ reports: SavedReport[]; brand: Brand }>(`/api/reports?ig=${ig}`), enabled: on && !!ig, staleTime: 30_000 });
export const useReportPreview = (ig: string | undefined, month: string, s: Section[], on = true) =>
  useQuery({ queryKey: ["report-preview", ig, month, s.join()], queryFn: () => call<Report>(RQ(ig, month, s)), enabled: on && !!ig && s.length > 0, staleTime: 60_000, placeholderData: (p, q) => (q?.queryKey[1] === ig ? p : undefined) });
/** One saved report with its frozen numbers and its note: exactly what the link shows. */
export const useReport = (id?: number) => useQuery({ queryKey: ["reports", "one", id], queryFn: () => call<ReportDetail>(`/api/reports/${id}`), enabled: id != null, staleTime: Infinity });
export const useClients = (on = true) => useQuery({ queryKey: ["clients"], queryFn: () => call<ClientList>("/api/clients"), enabled: on, staleTime: 30_000 });
export function useReportMutations(ig?: string) {
  const qc = useQueryClient();
  // Clients and Home count the reports too.
  const done = () => { for (const k of [["reports", ig], ["clients"], ["attention"]]) qc.invalidateQueries({ queryKey: k }); };
  const onError = (x: Error) => toast(plainError(x));
  const post = (path: string, body?: unknown) => call<SavedReport>(path, { method: "POST", body: body ?? {} });
  return {
    /** No toast on failure: the button that makes the link says it. */
    create: useMutation({ mutationFn: (b: { month: string; sections: Section[]; note: string; days: number }) => post("/api/reports", { ig, ...b }), onSuccess: done }),
    renew: useMutation({ mutationFn: (b: { id: number; days: number }) => post(`/api/reports/${b.id}/link`, { days: b.days }), onSuccess: () => { done(); toast("New link made. The old one no longer works"); }, onError }),
    revoke: useMutation({ mutationFn: (id: number) => post(`/api/reports/${id}/revoke`), onSuccess: () => { done(); toast("The link is off. Nobody can open the report any more"); }, onError }),
    remove: useMutation({ mutationFn: (id: number) => call(`/api/reports/${id}`, { method: "DELETE" }), onSuccess: () => { done(); toast("Report deleted"); }, onError }),
    brand: useMutation({ mutationFn: (b: { name?: string; logo?: string | null }) => call<Brand>("/api/reports/brand", { method: "PUT", body: { ig, ...b } }), onSuccess: done, onError }),
  };
}
export const useVoice = (ig: string | undefined, days: number, on = true) =>
  useQuery({ queryKey: ["competitors", "voice", ig, days], queryFn: () => call<Voice & { note: string }>(`/api/competitors/voice?days=${days}${ig ? `&ig=${ig}` : ""}`), enabled: on, staleTime: 300_000, placeholderData: (p) => p });
export const useWeekly = (on = true) => useQuery({ queryKey: ["competitors", "weekly"], queryFn: () => call<Weekly>("/api/competitors/weekly"), enabled: on, staleTime: 300_000 });

/* ---------- sample data (same shop as every other sample screen: @chaiandcode) ---------- */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const back = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const share = (rows: [string, boolean, number, number, number, number][]): VoiceRow[] => {
  const t = [2, 3, 4].map((k) => rows.reduce((s, r) => s + (r[k] as number), 0));
  const p = (v: number, i: number) => Math.round((1000 * v) / t[i]) / 10;
  return rows.map(([username, own, interactions, posts, views, ch]) => ({ username, own, at_least: false, posts, interactions, views,
    interactions_share: p(interactions, 0), posts_share: p(posts, 1), views_share: p(views, 2), interactions_change: ch, posts_change: 0, views_change: ch }))
    .sort((a, b) => b.interactions - a.interactions);
};
export const demoVoice: Voice = {
  from: iso(back(28)), to: iso(back(0)), compared: true, notes: [],
  accounts: share([["chaiandcode", true, 8_400, 9, 118_000, 3.2], ["rivalchai", false, 38_200, 24, 1_224_000, -4.1], ["bluebrew.in", false, 10_300, 14, 308_000, 0.9], ["kadakcafe", false, 0, 0, 0, 0]]),
};
export function demoWeekly(): Weekly {
  const mon = back(((new Date().getDay() + 6) % 7) + 7), sun = new Date(mon); sun.setDate(sun.getDate() + 6);
  return { from: iso(mon), to: iso(sun), competitors: [], lines: ["@rivalchai posted most: 6 posts, against 5 the week before.", "Strongest post: a reel by @rivalchai with 4,120 likes and comments.", "@rivalchai gained the most followers: 2,140.", "Quiet all week: @kadakcafe."] };
}
const POSTS: [string, string, number, number, number][] = [["reel", "How we brew cutting chai at 4 am", 41_200, 9.8, 2_140], ["carousel", "Five snacks that go with masala chai", 12_900, 7.4, 940], ["reel", "The one spice most people skip", 28_300, 6.9, 1_180],
  ["photo", "Rainy evening at the counter", 6_100, 5.1, 310], ["reel", "Ask us anything about tea leaves", 15_700, 4.6, 480], ["carousel", "New winter menu", 9_800, 4.2, 390]];
export function demoReport(month: string, sections: Section[]): Report {
  const start = new Date(month + "-01T00:00:00"), days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const at = (n: number) => iso(new Date(start.getFullYear(), start.getMonth(), n));
  const wave = Array.from({ length: days }, (_, i) => 3_900 + i * 45 + Math.round(1_300 * Math.sin(i * 0.9)) + (i % 7 === 5 ? 1_400 : 0));
  const k = 142_000 / wave.reduce((a, b) => a + b, 0);
  const when = [4, 9, 13, 17, 22, 27];
  const best: ReportPost[] = POSTS.map(([kind, caption, views, engagement, interactions], i) => ({ media_id: `d${i}`, date: at(when[i]), kind, url: null, caption, thumb: null, views, reach: Math.round(views * 0.8), engagement, interactions }));
  const all: Report = {
    month, username: "chaiandcode", name: "Chai & Code", followers: 12_480, running: false, through: at(days), sections,
    summary: [`142K views in ${start.toLocaleDateString("en-IN", { month: "long" })}, 20% more than the month before.`, "578 followers gained, 12.5K in total.", "9 posts went live. The strongest was the reel on the 4th, with 2.1K interactions.", "380 messages sent to 260 people, 64 leads collected."],
    metrics: { views: 142_000, reach: 48_200, total_interactions: 8_400, profile_views: 1_930, website_clicks: 210, followers: 12_480, followers_gained: 578, days_saved: days, days_in_month: days,
      previous: { views: 118_000, reach: 41_000, total_interactions: 7_100, profile_views: 2_140, website_clicks: 195 }, daily: wave.map((v, i) => ({ date: at(i + 1), views: Math.round(v * k), reach: Math.round(v * k * 0.34) })) },
    posts: { count: 9, stories: 14, engagement: 6.1, formats: [{ kind: "reel", posts: 5, engagement: 6.9, views: 15_700 }, { kind: "carousel", posts: 3, engagement: 5.8, views: 9_800 }, { kind: "photo", posts: 1, engagement: 5.1, views: 6_100 }],
      best, days: [...when, 7, 19, 25].map((n, i) => ({ date: at(n), kind: POSTS[i % 6][0], id: `d${i}`, url: null })) },
    plan: { planned: 10, posted: 8, missed: 2, upcoming: 0, missed_items: [{ date: at(11), format: "reel", title: "Behind the counter" }, { date: at(24), format: "carousel", title: "Gift boxes" }] },
    dms: { messages: 380, people: 260, public_replies: 142, leads: 64, link_opens: 171 },
    competitors: { ...demoVoice, from: at(1), to: at(days) },
  };
  for (const s of SECTIONS) if (!sections.includes(s)) delete all[s];
  return all;
}
const finding = (key: string, area: string, issue: string, impact: Impact, basis: string | null) => ({ key, area, issue, impact, basis });
function demoResult(at: string): AuditResult {
  return {
    username: "chaiandcode", audited_at: at, level: 1, account_type_guess: "brand", name: "Chai & Code", picture: null, overall_score: 71, section_scores: { profile: 58, content: 82, engagement: 91, growth: 64, authenticity: 100, reach: null },
    profile: { name: "Chai & Code", name_chars: 11, biography: "Small batch chai, brewed slowly", bio_chars: 31, website: null, username: "chaiandcode", keywords_from_captions: ["chai", "masala", "kulhad", "winter", "blend"], top_hashtags: ["masalachai", "winterblend", "chai"] },
    content_checks: ["active", "consistency", "hashtag_cap", "format_variety"].map((check) => ({ check, ok: true, detail: "", area: "content", weight: 1 })),
    engagement: { er_median_pct: 4.8, benchmark_er_pct: 0.48, benchmark_basis: "brand accounts" },
    findings: [
      finding("name_keyword", "profile", "Name field has no niche/search keyword", "high", "Instagram search matches username, name field, bio, captions, hashtags, locations (Sprout Social, Later)"),
      finding("website", "profile", "No link in bio", "high", "Bio 150 characters, up to 5 links, first one shown"),
      finding("bio_length", "profile", "Bio uses 31/150 chars", "medium", null),
      finding("posting_frequency", "content", "2.3 posts per week (3 to 5 works best)", "medium", "Buffer, 2M+ posts: 3 to 5 a week"),
      finding("best_format", "content", "Best format by engagement: reel. Do more of it.", "opportunity", null)],
    posts: Array.from({ length: 18 }, (_, i) => ({ id: `a${i}`, date: iso(back(4 + i * 3)), kind: ["reel", "carousel", "reel", "photo"][i % 4], url: "", thumb: null, likes: 300 + ((i * 97) % 400), comments: 12 + ((i * 7) % 30), views: i % 2 ? null : 9_000 + i * 310, er_pct: [5.4, 4.1, 7.9, 2.2, 6.1, 4.8, 3.3, 5.9, 4.4][i % 9] })),
    competitors: [{ username: "rivalchai", followers: 61_200, er_median_pct: 2.6, reel_views_median: 51_000, posts_per_week: 6 }, { username: "bluebrew.in", followers: 38_900, er_median_pct: 1.9, reel_views_median: 22_000, posts_per_week: 3.5 }],
    winning_formula: { recipe: ["time_ist: 18-21 (62% of top posts vs 20% of weakest)", "hook_question (50% of top posts vs 12% of weakest)"], avoid: ["caption: long (500+) (44% of weakest vs 10% of top)"] },
    best_times_ist: [{ weekday: "Thu", block_ist: "18-21", posts: 6, er_pct: 7.1 }, { weekday: "Sun", block_ist: "09-12", posts: 4, er_pct: 6.2 }], growth: { followers_now: 12_480, growth_30d: 0.049 },
  };
}
const demoRun = (id: number, days: number, score: number, sections: Record<string, number>, followers: number, problems: number): AuditBrief =>
  ({ id, at: back(days).toISOString(), score, sections, level: 1, followers, er_pct: 4.8, posts_per_week: 2.3, views_median: 12_500, problems });
export function demoAudit(): AuditDetail {
  const runs = [demoRun(3, 1, 71, { profile: 58, content: 82 }, 12_480, 4), demoRun(2, 32, 64, { profile: 41, content: 80 }, 11_902, 6), demoRun(1, 63, 60, { profile: 41, content: 72 }, 11_310, 7)];
  return { username: "chaiandcode", client: { competitors: ["rivalchai", "bluebrew.in"], notes: "" }, runs, result: demoResult(runs[0].at), latest_findings: [], left_today: 20, profile_changes: [{ date: iso(back(1)), field: "biography", before: "Chai", after: "Small batch chai, brewed slowly" }],
    since_last: { fixed: ["No call to action in bio", "Posts use 11 hashtags (Instagram allows 5)"], new: [] } };
}
export function demoAudits(): AuditList {
  const d = demoAudit();
  return { left_today: 20, daily_limit: 20, connected: ["chaiandcode"], accounts: [
    { username: "chaiandcode", picture: null, client: true, competitors: ["rivalchai", "bluebrew.in"], audits: 3, last: d.runs[0], previous: d.runs[1] },
    { username: "bluebrew.in", picture: null, client: false, competitors: [], audits: 1, last: { ...demoRun(4, 6, 58, {}, 38_900, 8), er_pct: 1.9 }, previous: null }] };
}
/** Three invented clients: one report sent, two to send. */
export const demoClients = (): ClientList => ({
  month: prevMonth(istDay().slice(0, 7)),
  clients: [
    { ig: "demo-1", username: "chaiandcode", name: "Chai & Code", picture: null, report: { state: "sent", id: 2, sent_at: back(3).toISOString(), opens: 4, last_open_at: back(1).toISOString(), url: "https://example.com/client-report/sample" }, waiting_posts: { count: 2, since: back(2).toISOString() }, score: { score: 71, previous: 64, at: back(1).toISOString() } },
    { ig: "demo-2", username: "mitti.demo", name: "Mitti Pottery", picture: null, report: { state: "none" }, waiting_posts: { count: 0, since: null }, score: { score: 64, previous: null, at: back(6).toISOString() } },
    { ig: "demo-3", username: "looms.demo", name: "Looms of Kutch", picture: null, report: { state: "none" }, waiting_posts: { count: 1, since: back(0).toISOString() }, score: { score: 80, previous: 78, at: back(9).toISOString() } }],
});
export const demoSaved = (): SavedReport[] => [
  { id: 2, month: prevMonth(iso(new Date()).slice(0, 7)), created_at: back(3).toISOString(), expires_at: back(-27).toISOString(), state: "live", opens: 4, last_open_at: back(1).toISOString(), url: "https://example.com/client-report/sample" },
  { id: 1, month: prevMonth(prevMonth(iso(new Date()).slice(0, 7))), created_at: back(34).toISOString(), expires_at: back(4).toISOString(), state: "expired", opens: 2, last_open_at: back(30).toISOString(), url: null }];
