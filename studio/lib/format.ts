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

/** Percentage-point difference for rates (e.g. engagement on reach: 6.1% vs 5.4% -> +0.7). */
export function ppChange(cur: number | null | undefined, prev: number | null | undefined, decimals = 1): number | null {
  if (cur == null || prev == null) return null;
  const factor = 10 ** decimals;
  return Math.round((cur - prev) * factor) / factor;
}

export const costRange = (c: { low: number; high: number; small: boolean } | null | undefined) =>
  !c ? "–" : c.small ? "Under ₹1K" : `${inr(c.low)}–${lakh(c.high)}`;

export const median = (xs: (number | null | undefined)[]) => {
  const a = xs.filter((x): x is number => x != null).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export const ago = (d: string | null | undefined) => {
  if (!d) return "–";
  const days = Math.round((Date.now() - new Date(d).getTime()) / 864e5);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 30 ? `${days} days ago` : `${Math.round(days / 30)} mo ago`;
};

export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export const shortDate = (d: string) =>
  new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Under 1k followers a few likes swing engagement wildly: shown muted, left out of comparisons. */
export const MIN_RELIABLE = 1000;
