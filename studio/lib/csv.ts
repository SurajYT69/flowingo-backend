import type { CreatorRow } from "./types";

export function toCsv(rows: CreatorRow[]) {
  const cols = ["username", "name", "followers", "er_median", "views_median", "risk", "cost_low", "cost_high", "niches", "languages", "contact_email"];
  const val = (r: CreatorRow) => [r.username, r.name, r.followers, r.er_median, r.views_median, r.risk?.band, r.cost?.low, r.cost?.high, (r.niches || []).join(" "), (r.languages || []).join(" "), r.contact_email];
  // Names come from Instagram: a text cell starting with = + - @ would run as a formula in Excel or Sheets.
  const safe = (v: unknown) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v ?? ""));
  return [cols, ...rows.map(val)].map((a) => a.map((v) => `"${safe(v).replace(/"/g, '""')}"`).join(",")).join("\n");
}

export function download(name: string, text: string) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
