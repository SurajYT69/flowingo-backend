// Number formatting in Indian units (K, L, Cr) with tabular-friendly output.
export const compact = (n: number | null | undefined) =>
  n == null ? "–" : n < 10_000 ? Math.round(n).toLocaleString("en-IN")
  : Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1, roundingMode: "trunc" }).format(n);

export const lakh = (n: number) =>
  n >= 1e7 ? +(n / 1e7).toFixed(1) + "Cr" : n >= 1e5 ? +(n / 1e5).toFixed(1) + "L" : n >= 1e3 ? +(n / 1e3).toFixed(1) + "K" : String(Math.round(n));

export const inr = (n: number | null | undefined) => (n == null ? "–" : "₹" + lakh(n));

/** A price per something: paise matter when it is small, not when it is large. */
export const rate = (n: number) => (n >= 100 ? "₹" + Math.round(n).toLocaleString("en-IN") : "₹" + n);

export const pct = (x: number | null | undefined, digits?: number) =>
  x == null ? "–" : (x * 100).toFixed(digits ?? (Math.abs(x) >= 0.1 ? 1 : 2)) + "%";

/** Percent change from prev to cur; returns null when prev is missing or < minBase so UI shows "was N". */
export function pctChange(cur: number | null | undefined, prev: number | null | undefined, minBase = 5, decimals = 1): number | null {
  if (cur == null || prev == null || prev < minBase) return null;
  const factor = 10 ** decimals;
  return Math.round(((cur - prev) / prev) * 100 * factor) / factor;
}

export const costRange = (c: { low: number; high: number; small: boolean } | null | undefined) =>
  !c ? "–" : c.small ? "Under ₹1K" : `${inr(c.low)} to ${lakh(c.high)}`;

export const median = (xs: (number | null | undefined)[]) => {
  const a = xs.filter((x): x is number => x != null).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export const daysAgo = (n: number) => (n <= 0 ? "today" : n === 1 ? "yesterday" : n < 30 ? `${n} days ago` : n < 45 ? "1 month ago" : `${Math.round(n / 30)} months ago`);
/** "today", "yesterday", "3 days ago": Indian calendar days, whatever the hour. Takes a day or a moment. */
export const ago = (d: string | null | undefined) => (d && !isNaN(Date.parse(d)) ? daysAgo((Date.parse(istDay()) - Date.parse(istDay(d))) / 864e5) : "–");

export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export const shortDate = (d: string) =>
  new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Under 1k followers a few likes swing engagement wildly: shown muted, left out of comparisons. */
export const MIN_RELIABLE = 1000;

/* ---------- dates and times, always Indian time: that is the clock the planner and Instagram's day use ---------- */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
/** The Indian calendar day of a moment, YYYY-MM-DD. Without an argument: today. */
export const istDay = (at: string | number | Date = Date.now()) => ymd.format(new Date(at));
/** "Thu 24 Dec". With `near` it says Yesterday, Today or Tomorrow where that fits. Takes YYYY-MM-DD. */
export const dayName = (d: string, near = false) => {
  const x = new Date(d.slice(0, 10) + "T00:00:00Z"), off = Math.round((+x - +new Date(istDay() + "T00:00:00Z")) / 864e5);
  if (near && Math.abs(off) <= 1) return ["Yesterday", "Today", "Tomorrow"][off + 1];
  return `${DAYS[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
};
/** "19:00" is "7 pm", "18:30" is "6:30 pm", "12:00" is "12 noon". */
export const clock = (t: string | null | undefined) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (h === 12 && !m) return "12 noon";
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`;
};
/** A moment in a list: "9:54 pm" today, "Wed 9:54 pm" in the last week, "12 Dec" before that. */
export const moment = (at: string) => {
  const t = new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }), day = istDay(at);
  if (day === istDay()) return t;
  const [wd, ...rest] = dayName(day).split(" ");
  return Date.now() - +new Date(at) < 6 * 864e5 ? `${wd} ${t}` : rest.join(" ");
};
/** "2 h 23 min left", "19 h left", "12 min left". Null once the time is over. Minutes only matter in the last hours. */
export const timeLeft = (until: string | null | undefined) => {
  const min = until ? Math.floor((+new Date(until) - Date.now()) / 6e4) : -1;
  if (min < 0) return null;
  const h = Math.floor(min / 60);
  return h >= 3 ? `${h} h left` : h ? `${h} h ${min % 60} min left` : `${Math.max(1, min)} min left`;
};
