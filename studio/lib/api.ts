// Typed client for server.py. Same origin in production; proxied to :8787 by next dev.
import type { Account, AccountPosts, Brief, CampaignInput, CampaignReport, CampaignSummary, Creator, DeliverableInput, FetchResult, Kind, Pipeline, Quote, SearchResult, ShortList, Suggestion, YouTube } from "./types";

export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg); } }

/** Stay signed in: when the hour of the Google sign-in is over, ask once for a new one and go on. All waiting calls share one request.
 *  Only a clear "no" (401) means signed out. A server that does not answer is a failed call, and nobody loses what they typed. */
let renewing: Promise<number> | null = null;
const renew = () => (renewing ??= fetch("/api/auth/refresh", { method: "POST" }).then((r) => r.status, () => 503).finally(() => { setTimeout(() => { renewing = null; }, 5000); }));
const PUBLIC = ["/login", "/review", "/client-report", "/creator-brief"];

export async function call<T>(path: string, opts: { method?: string; body?: unknown } = {}, again = false): Promise<T> {
  const res = await fetch(path, {
    method: opts.method || "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && typeof window !== "undefined" && !PUBLIC.some((p) => location.pathname.startsWith(p))) {
    const s = again ? 401 : await renew();
    if (s === 200) return call<T>(path, opts, true);
    if (s !== 401) throw new ApiError("The sign-in could not be checked.", 503);
    // Signed out, or no sign-in on this device yet. A full load, so nothing of the last person stays in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/login/";
  }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const e = data as { error?: string | { message?: string } } | null;
    const msg = typeof e?.error === "string" ? e.error : e?.error?.message || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

/** Instagram image links expire in about a day: always go through server.py's cached proxy. */
export const img = (u?: string | null) => (!u ? null : u.startsWith("/") || u.startsWith("data:") ? u : "/img?u=" + encodeURIComponent(u)); // our own copies are served as they are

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
const P = "/api/influencers"; // workspace-scoped: a workspace only sees creators it looked up itself
const post = <T,>(path: string, body: unknown = {}) => call<T>(P + path, { method: "POST", body });
const put = <T,>(path: string, body: unknown) => call<T>(P + path, { method: "PUT", body });
const del = (path: string) => call<{ ok: boolean }>(P + path, { method: "DELETE" });

export const api = {
  creators: (qy: SearchQuery = {}) => { const p = searchParams(qy); p.set("limit", "500"); return call<SearchResult>(`${P}/creators?${p}`); },
  creator: async (u: string) => {
    const c = await call<Omit<Creator, "lists"> & { lists: { id: number }[] }>(`${P}/creators/${enc(u)}`);
    return { ...c, lists: c.lists.map((l) => l.id) } as Creator;
  },
  setNiche: (u: string, niches: string[]) => put<{ niches: string[] }>(`/creators/${enc(u)}/niches`, { niches }),
  linkYouTube: (u: string, handle: string) => put<{ youtube: YouTube | null }>(`/creators/${enc(u)}/youtube`, { handle }),
  quote: (u: string, b: { fee: number; kind: Kind }) => post<Quote>(`/creators/${enc(u)}/quote`, b),
  brief: (u: string, b: { campaign_id?: number; goal: string; offer: string; language: string; sender: string }) => post<Brief>(`/creators/${enc(u)}/brief`, b),
  /** Fetch creators into this workspace. Each new one, and each refresh, uses a lookup. At most 5 at a time so progress shows. */
  lookup: async (handles: string[], refresh = false): Promise<FetchResult[]> => {
    const r = await post<{ results: { username: string; ok: boolean; error?: string; note?: string }[] }>("/lookup", { handles, refresh });
    return r.results.map((x) => ({ handle: x.username, ok: x.ok, message: x.error || (x.note ? "Already saved" : "") }));
  },
  readHandles: (b: { text?: string; sheet?: string }) => post<{ handles: string[]; found: number; already: string[]; left: number }>("/handles", b),
  suggestions: async () => (await call<{ suggestions: Suggestion[] }>(P + "/suggestions")).suggestions,
  lists: async () => (await call<{ lists: (Omit<ShortList, "count"> & { creators: number })[] }>(P + "/lists")).lists.map((l): ShortList => ({ ...l, count: l.creators })),
  createList: (name: string, client = "") => post<{ id: number }>("/lists", { name, client }),
  addToList: (id: number, usernames: string[]) => post<{ added: string[]; not_in_workspace: string[] }>(`/lists/${id}/items`, { usernames }),
  removeFromList: (id: number, u: string) => del(`/lists/${id}/items/${enc(u)}`),
  deleteList: (id: number) => del("/lists/" + id),
  pipeline: async (): Promise<Pipeline> => { const r = await call<{ stages: string[]; creators: Pipeline["items"] }>(P + "/pipeline"); return { stages: r.stages, items: r.creators }; },
  setStage: (u: string, stage?: string) => put<unknown>("/pipeline/" + enc(u), stage ? { stage } : {}),
  removeFromPipeline: (u: string) => del("/pipeline/" + enc(u)),
  campaigns: async () => (await call<{ campaigns: CampaignSummary[] }>(P + "/campaigns")).campaigns,
  campaign: (id: number) => call<CampaignReport>(`${P}/campaigns/${id}/report`),
  createCampaign: (b: CampaignInput) => post<{ id: number }>("/campaigns", b),
  editCampaign: (id: number, b: Partial<CampaignInput>) => put<{ id: number }>("/campaigns/" + id, b),
  deleteCampaign: (id: number) => del("/campaigns/" + id),
  matchCampaign: (id: number) => post<{ matched: number; refreshed: number; errors: string[] }>(`/campaigns/${id}/match`),
  addDeliverables: (id: number, items: DeliverableInput[]) => post<unknown>(`/campaigns/${id}/deliverables`, { items }),
  editDeliverable: (id: number, b: Partial<DeliverableInput>) => put<unknown>("/deliverables/" + id, b),
  deleteDeliverable: (id: number) => del("/deliverables/" + id),
  utm: (url: string, campaign: string, creator: string) => call<{ url: string }>(`${P}/utm?` + new URLSearchParams({ url, campaign, creator })),
  options: () => call<{ niches: string[] }>(P + "/options"),
  account: (days: 7 | 14 | 30) => call<Account>("/api/account?days=" + days),
  accountPosts: () => call<AccountPosts>("/api/account/posts"),
};

/** CSV of a search (same filters as on screen) or of one shortlist. */
export const csvUrl = ({ name, ...qy }: SearchQuery & { name?: string }) => {
  const p = searchParams(qy);
  p.set("name", name || "flowingo-creators");
  return `${P}/export.csv?${p}`;
};
