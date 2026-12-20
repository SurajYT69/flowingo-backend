// Typed client for server.py. Same origin in production; proxied to :8787 by next dev.
import type { Account, AccountPosts, Campaign, CampaignSummary, Creator, FetchResult, Pipeline, SearchResult, ShortList, Suggestion } from "./types";

export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg); } }

export async function call<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method || "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let data: unknown = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login") && !location.pathname.startsWith("/review")) {
    location.href = "/login/"; // hosted dashboard: no key cookie on this device yet
  }
  if (!res.ok) {
    const e = data as { error?: string | { message?: string } } | null;
    const msg = typeof e?.error === "string" ? e.error : e?.error?.message || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

/** Instagram image links expire in about a day: always go through server.py's cached proxy. */
export const img = (u?: string | null) => (u ? "/img?u=" + encodeURIComponent(u) : null);

export interface SearchQuery { q?: string; sort?: string; size?: string; minEr?: string; risk?: string; lang?: string; tier?: string; niches?: string[]; list?: number }
export function searchParams(qy: SearchQuery) {
  const p = new URLSearchParams();
  if (qy.q) p.set("q", qy.q);
  if (qy.sort) p.set("sort", qy.sort);
  const [minF, maxF] = (qy.size || "").split("-");
  if (minF) p.set("min_f", minF);
  if (maxF) p.set("max_f", maxF);
  if (qy.minEr) p.set("min_er", qy.minEr);
  if (qy.risk) p.set("risk", qy.risk);
  if (qy.lang) p.set("lang", qy.lang);
  if (qy.tier) p.set("tier", qy.tier);
  if (qy.niches?.length) p.set("niche", qy.niches.join(","));
  if (qy.list != null) p.set("list", String(qy.list));
  return p;
}

const enc = encodeURIComponent;
export const api = {
  creators: (qy: SearchQuery = {}) => call<SearchResult>("/api/creators?" + searchParams(qy)),
  creator: (u: string) => call<Creator>("/api/creators/" + enc(u)),
  setNiche: (u: string, niches: string[]) => call<{ niches: string[] }>("/api/niche/" + enc(u), { method: "POST", body: { niches } }),
  linkYouTube: (u: string, handle: string) => call<{ error?: { message: string } }>("/api/youtube/" + enc(u), { method: "POST", body: { handle } }),
  fetchHandles: (handles: string, sheet?: string) => call<FetchResult[]>("/api/fetch", { method: "POST", body: { handles, sheet } }),
  suggestions: () => call<Suggestion[]>("/api/suggestions"),
  lists: () => call<ShortList[]>("/api/lists"),
  createList: (name: string, client = "") => call<{ id: number }>("/api/lists", { method: "POST", body: { name, client } }),
  setListItem: (id: number, username: string, on = true) => call<{ ok: boolean }>(`/api/lists/${id}/items`, { method: "POST", body: { username, on } }),
  deleteList: (id: number) => call<{ ok: boolean }>("/api/lists/" + id, { method: "DELETE" }),
  pipeline: () => call<Pipeline>("/api/pipeline"),
  setStage: (u: string, stage?: string) => call<unknown>("/api/pipeline/" + enc(u), { method: "POST", body: stage ? { stage } : {} }),
  removeFromPipeline: (u: string) => call<{ ok: boolean }>("/api/pipeline/" + enc(u), { method: "DELETE" }),
  campaigns: () => call<CampaignSummary[]>("/api/campaigns"),
  campaign: (id: number) => call<Campaign>("/api/campaigns/" + id),
  createCampaign: (b: { name: string; client?: string; brand?: string; budget?: number | null }) => call<{ id: number }>("/api/campaigns", { method: "POST", body: b }),
  addCampaignPost: (id: number, url: string, username: string, cost: number | null) => call<{ ok: boolean; message: string }>(`/api/campaigns/${id}/posts`, { method: "POST", body: { url, username, cost } }),
  refreshCampaign: (id: number) => call<Campaign>(`/api/campaigns/${id}/refresh`, { method: "POST" }),
  utm: (url: string, campaign: string, creator: string) => call<{ url: string }>("/api/utm?" + new URLSearchParams({ url, campaign, creator })),
  account: (days: 7 | 14 | 30) => call<Account>("/api/account?days=" + days),
  accountPosts: () => call<AccountPosts>("/api/account/posts"),
  config: () => call<{ niches: string[] }>("/api/config"),
};

export const csvUrl = (qy: { q?: string; list?: number; name?: string }) => {
  const p = new URLSearchParams();
  if (qy.q) p.set("q", qy.q);
  if (qy.list != null) p.set("list", String(qy.list));
  p.set("name", qy.name || "flowingo-creators");
  return "/api/export.csv?" + p;
};
