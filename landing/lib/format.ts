export type Creator = {
  handle: string;
  city: string;
  niche: string;
  followers: number;
  er: number;
  costInr: number;
  risk: "low" | "check";
  lang: string;
};

/** 48200 → "48.2K", 205000 → "205K" */
export function compact(n: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** 12500 → "₹ 12,500" with a non-breaking space so ₹ never wraps away (DESIGN.md §2) */
export function inr(n: number) {
  return `₹ ${new Intl.NumberFormat("en-IN").format(n)}`;
}
