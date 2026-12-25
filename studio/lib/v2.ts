"use client";
// Client for the workspace modules (server.py blueprints): metrics, planner, competitors, automation,
// influencers, connections, team. One selected Instagram account is shared by every screen.
import { useEffect, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, call } from "./api";
import { plainError } from "./errors";
import type { AttentionResponse } from "./types";
import { toast } from "@/components/ui/toast";

/* ---------- types (only what the screens read) ---------- */
export interface Me { user: { email: string; name: string; avatar: string } | null; workspace?: { workspace_id: number; role: string; name: string; persona: string }; role?: string }
export interface IgAccount { ig_user_id: string; username: string; name?: string; picture?: string; status: string; connected_at?: string; latest?: { date: string; followers: number | null; reach: number | null } | null }
export interface Totals { views?: number | null; reach?: number | null; accounts_engaged?: number | null; total_interactions?: number | null; likes?: number | null; comments?: number | null; shares?: number | null; saves?: number | null; profile_views?: number | null; website_clicks?: number | null }
export interface Overview {
  account: IgAccount; days: number;
  profile: { followers_count?: number; followers_prev?: number | null; follows_count?: number; media_count?: number; username?: string; name?: string; profile_picture_url?: string; biography?: string };
  insights: { totals: Totals; reach_daily: { date: string; value: number }[]; new_followers_daily: { date: string; value: number }[]; views_by_format: { key: string; value: number }[]; views_by_audience: { key: string; value: number }[] };
  previous?: Totals | null;
  change: Partial<Record<keyof Totals, number | null>>;
  previous_reach_daily?: { date: string; value: number }[];
  history?: ({ date: string; followers: number | null; follower_change: number | null } & Totals)[];
}
export interface Post { id: string; url: string; thumb: string | null; kind: string; date: string; caption: string; views: number | null; reach: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null; interactions: number | null; engagement_on_reach: number | null; watch_s?: number | null; facebook_views?: number | null; instagram_views?: number | null }
export type CurveMetric = "views" | "reach" | "interactions";
/** One post day by day (day 0 = posted) next to the median post of the same format on that day. */
export interface PostCurve { days: { day: number; value: number | null; usual: number | null }[]; compared_posts: number; needs: number; enough: boolean; latest: { day: number; value: number; usual: number; times: number | null } | null }
export interface RuleFunnel { rule_id: number; since: string | null; steps: { key: string; label: string; count: number; pct_of_first: number; drop_pct: number | null }[] }
export interface Slot { weekday: number; block: number; posts: number; median_engagement: number }
export interface Posts { posts: Post[]; range_days?: number | null; total_posts_all_time?: number; summary: { posts: number; median_views: number | null; median_reach: number | null; median_engagement_on_reach: number | null }; best_times: { posts_analysed?: number; posts_used?: number; enough: boolean; slots: Slot[] } }
export interface Audience { audience: Record<"age" | "gender" | "city" | "country", { key: string; value: number }[]>; note: string | null }
export type PlanStatus = "idea" | "draft" | "in_review" | "changes" | "approved" | "posted" | "skipped";
export interface PlanItem { id: number; ig_user_id: string | null; username?: string; date: string; time_ist: string; format: string; status: PlanStatus; title: string; pillar: string; occasion: string; hook: string; caption: string; hashtags: string; cta: string; brief: string; notes: string; assignee: string; permalink: string | null; late?: boolean; picture?: string | null }
export interface PlanList { from: string; to: string; items: PlanItem[]; counts: Record<PlanStatus, number>; late: number }
export interface Competitor { username: string; name?: string; picture?: string; followers?: number | null; followers_7d?: number | null; followers_30d?: number | null; er_median_pct?: number | null; views_median?: number | null; posts_per_week?: number | null; last_post_days_ago?: number | null; unseen_alerts: number; date?: string }
export interface Alert { id: number; kind: string; subject: string; title: string; body: string; created_at: string; seen_at: string | null; data?: { url?: string } }
export interface Benchmark { rows: { username: string; own: boolean; picture?: string | null; followers: number; er_median_pct: number | null; views_median: number | null; posts_per_week: number | null; last_post_days_ago?: number | null }[]; benchmark: { er_pct: number; er_basis: string; posts_per_week: number[] }; own_rank: Record<string, string> }
export interface Rule {
  id: number; ig_user_id: string; name: string; trigger: string; keywords: string[]; match?: "word" | "partial"; enabled: boolean; dm_text: string;
  follow_gate: boolean; follow_gate_text?: string | null; ask_contact: boolean; ask_text?: string | null; opener?: boolean; opener_text?: string | null;
  public_replies?: string[] | null; buttons: { title: string; url: string }[] | string; created_at: string; warnings?: string[]; media_ids?: string[] | null; next_post_since?: string | null;
}
export interface RuleTest { matches: boolean; note?: string; would_send?: string; follow_gate?: boolean; public_reply_options?: string[] | null; sends_left_this_hour?: number }
export interface Template { key: string; title: string; about: string; needs: string[]; rule?: Pick<Rule, "trigger"> & Partial<Rule> }
export interface HealthError { code: number; subcode: number | null; count: number; last_at: string; category: string; reason: string; fix: string; resolved?: boolean }
export interface HealthCheck { token_active: boolean; has_messages_scope: boolean | null; has_comments_scope: boolean | null; connected_tools_ok: boolean; routing_ok: boolean; warnings: string[];
  /** ok = a real message arrived or one of ours went out, blocked = Instagram refused since, unknown = nobody has checked yet. */
  message_access?: "ok" | "blocked" | "unknown" }
export interface Health {
  ig_user_id: string; username: string; status: string;
  sent_last_hour: number; hourly_cap: number; paused_until: string | null; pause_reason?: string | null;
  queued: number; sent_24h?: number; failed_24h?: number; next_slot_in_seconds?: number; rules: number;
  health?: { score: number; band: "healthy" | "watch" | "at_risk"; breakdown: Record<string, number> };
  errors?: HealthError[]; checks?: HealthCheck;
}
export interface RuleStats { rule_id: number; sent: number; queued: number; failed: number; private_replies: number; dms: number; public_replies: number; messages: number; leads: number }
export interface RulesStatsSummary {
  days: number | null;
  messages: number;
  public_replies: number;
  leads: number;
  removed_rules: { messages: number; public_replies: number; leads: number };
  total_messages: number;
  total_public_replies: number;
  total_leads: number;
}
export interface RewindPreview { rule_id: number; dry_run: boolean; posts_scanned: number; total_comments_7d: number; matched: number; already_sent: number; runnable: number; queued_now: number; sends_left_this_hour: number; sample: { id: string; username?: string; text: string }[] }
export interface WeeklyBrief { summary: string; bullets: string[]; stories_7d: number; period_days: number }
export interface ModerationResult { flag: boolean; categories: string[]; action: "hide" | "keep"; strictness: string; reason: string }
export interface CollabTriageResult { bucket: "most_relevant" | "less_relevant" | "waiting"; is_collab: boolean; mentions_budget: boolean; budget_text: string | null; is_barter: boolean; has_deliverable: boolean; has_timeline: boolean; follow_up_questions: string[] }
/** One row of dm_log (server column names). `body` is the JSON payload sent to Meta, not display text. */
export interface LogRow { id: number; kind: string; target: string; recipient_username?: string | null; status: string; text?: string | null; reason?: string | null; error_code?: number | null; at: string; automation_id?: number }
export interface Member { user_id: string; email: string; role: string; name: string; avatar: string; joined_at: string }

/* ---------- the selected account (shared, kept in localStorage) ---------- */
const KEY = "fg_ig";
const subs = new Set<() => void>();
const read = () => (typeof window === "undefined" ? "" : localStorage.getItem(KEY) || "");
export function setAccount(ig: string) { localStorage.setItem(KEY, ig); subs.forEach((f) => f()); }
export function useSelectedIg() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => "");
}

/* ---------- demo mode: the owner's accounts are tiny, so screens can show labelled sample data ---------- */
const DKEY = "fg_demo";
const dsubs = new Set<() => void>();
export function setDemo(on: boolean) { localStorage.setItem(DKEY, on ? "1" : ""); dsubs.forEach((f) => f()); }
export function useDemo() {
  return useSyncExternalStore((f) => { dsubs.add(f); return () => dsubs.delete(f); }, () => (typeof window === "undefined" ? false : localStorage.getItem(DKEY) === "1"), () => false);
}

/* ---------- hooks ---------- */
const q = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && p.set(k, String(v)));
  const s = p.toString();
  return s ? "?" + s : "";
};

function kept<T>(key: string): T | undefined {
  try { const v = typeof window !== "undefined" && localStorage.getItem("fg_c_" + key); return v ? (JSON.parse(v) as T) : undefined; } catch { return undefined; }
}
/** Last good answer, kept in localStorage so the shell paints at once on the next page load. */
function cached<T>(key: string, fn: () => Promise<T>) {
  return {
    queryFn: async () => {
      try { const v = await fn(); try { localStorage.setItem("fg_c_" + key, JSON.stringify(v)); } catch { /* full */ } return v; }
      catch (e) {
        // The server or the connection failed: the last answer is still true enough to keep the menu and the account. "Not allowed" is never papered over.
        const last = !(e instanceof ApiError && e.status < 500) && kept<T>(key);
        if (last) return last;
        throw e;
      }
    },
    placeholderData: () => kept<T>(key),
  };
}
export const useMe = () => useQuery({ queryKey: ["me"], ...cached("me", () => call<Me>("/api/me")), staleTime: 300_000 });
export const useAccounts = () => useQuery({ queryKey: ["ig-accounts"], ...cached("accounts", () => call<IgAccount[]>("/api/metrics/accounts")), staleTime: 60_000 });

/** People who may only look see no buttons they cannot use. */
export function useCanEdit() { const me = useMe().data; return (me?.workspace?.role || me?.role) !== "viewer"; }
/** Owner and admin: approve posts, team, accounts. */
export function useCanManage() { const me = useMe().data; const r = me?.workspace?.role || me?.role; return r === "owner" || r === "admin"; }
/** "Clients" shows for people who manage accounts for others: they said so in Settings, or they connected a second account. */
export function useHasClients() {
  const me = useMe().data, list = useAccounts().data || [], demo = useDemo();
  return demo || list.length > 1 || ["agency", "smm"].includes(me?.workspace?.persona || "");
}

/** The account every screen reads: the stored choice if it is still connected, else the first active one. */
export function useAccount() {
  const accts = useAccounts();
  const want = useSelectedIg();
  const list = accts.data || [];
  // No saved choice yet: start on the active account with the most followers (an empty account shows only zeros).
  const best = [...list].sort((x, y) => Number(y.status === "active") - Number(x.status === "active") || (y.latest?.followers ?? -1) - (x.latest?.followers ?? -1))[0];
  const a = list.find((x) => x.ig_user_id === want) || best;
  // Save the pick only once the real list has loaded, so a cached or partial list can't overwrite the user's choice.
  useEffect(() => { if (a && !want && accts.isFetchedAfterMount) setAccount(a.ig_user_id); }, [a, want, accts.isFetchedAfterMount]);
  return { account: a, accounts: list, loading: accts.isLoading, error: accts.error };
}

export const useOverview = (ig?: string, days = 30) =>
  useQuery({ queryKey: ["overview", ig, days], queryFn: () => call<Overview>("/api/metrics/overview" + q({ ig, days })), enabled: !!ig, staleTime: 300_000, retry: false,
    // Keep showing the last range while a new one loads, so switching 30 -> 7 days doesn't flash "no data".
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === ig ? prev : undefined) });
export const usePosts = (ig?: string, sort?: string, days?: number | null) =>
  useQuery({
    queryKey: ["posts", ig, sort, days ?? "all"],
    queryFn: () => call<Posts>("/api/metrics/posts" + q({ ig, sort, days: days ?? undefined })),
    enabled: !!ig,
    staleTime: 300_000,
    retry: false,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === ig ? prev : undefined),
  });
export const usePostCurve = (ig: string | undefined, id: string, metric: CurveMetric) =>
  useQuery({ queryKey: ["post-curve", ig, id, metric], queryFn: () => call<PostCurve>(`/api/metrics/posts/${encodeURIComponent(id)}/curve` + q({ ig, metric })), enabled: !!ig, staleTime: 300_000, retry: false });
export const useRuleFunnel = (id?: number, days = 30) =>
  useQuery({ queryKey: ["rule-funnel", id, days], queryFn: () => call<RuleFunnel>(`/api/automation/rules/${id}/funnel` + q({ days })), enabled: !!id, staleTime: 30_000, retry: false });
export const useAttention = (enabled = true) =>
  useQuery({
    queryKey: ["attention"],
    queryFn: () => call<AttentionResponse>("/api/attention"),
    enabled,
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: false,
  });
export const useAudience = (ig?: string) =>
  useQuery({ queryKey: ["audience", ig], queryFn: () => call<Audience>("/api/metrics/audience" + q({ ig })), enabled: !!ig, staleTime: 600_000, retry: false });

export const usePlan = (from: string, to: string, ig?: string) =>
  useQuery({ queryKey: ["plan", from, to, ig], queryFn: () => call<PlanList>("/api/planner/items" + q({ from, to, ig })), staleTime: 30_000 });

export interface PlanComment { id: number; author: string; author_name: string; kind: "comment" | "status"; body: string; created_at: string }
export interface Festival { date: string; name: string; kind: string; angle: string }
export const usePlanItem = (id?: number) =>
  useQuery({ queryKey: ["plan-item", id], queryFn: () => call<PlanItem & { comments: PlanComment[] }>(`/api/planner/items/${id}`), enabled: !!id, staleTime: 15_000 });
export const useFestivals = () =>
  useQuery({ queryKey: ["festivals"], queryFn: () => call<{ festivals: Festival[] }>("/api/planner/festivals"), staleTime: 86_400_000, select: (d) => d.festivals });
/** [DM:<rule id>] markers in a caption arm that DM rule when the post goes live. Hidden in the editor, kept on save. */
export const DM_MARK = /\s*\[DM:(\d+)\]/g;
export const dmCodes = (cap: string) => [...(cap || "").matchAll(DM_MARK)].map((x) => Number(x[1]));
export const stripDm = (cap: string) => (cap || "").replace(DM_MARK, "").trimEnd();
export interface CompetitorDetail {
  profile: Competitor & { views_median?: number | null };
  series: { date: string; followers: number | null; er_median: number | null; views_median: number | null; posts_per_week: number | null }[];
  posts_90d: number;
  format_mix: { format: string; posts: number; share: number; er_median_pct: number | null; views_median: number | null }[];
  posting_times_ist: { day: string; block_ist: string; posts: number }[];
  top_posts: { media_id: string; posted_at: string; kind: string; likes: number | null; comments: number | null; views: number | null; er_pct: number; caption: string; url: string; thumb: string | null; sponsored: boolean }[];
  collabs: { handle: string; posts: number; sponsored: number; last: string }[];
  alerts: Alert[]; note: string;
}
export const useCompetitorDetail = (u?: string | null) =>
  useQuery({ queryKey: ["competitor", u], queryFn: () => call<CompetitorDetail>(`/api/competitors/${encodeURIComponent(u || "")}`), enabled: !!u, staleTime: 300_000, retry: false });
export const useCompetitors = () => useQuery({ queryKey: ["competitors"], queryFn: () => call<{ competitors: Competitor[]; limit: number }>("/api/competitors"), staleTime: 60_000 });
export const useBenchmark = (ig?: string) => useQuery({ queryKey: ["benchmark", ig], queryFn: () => call<Benchmark>("/api/competitors/benchmark" + q({ ig })), staleTime: 300_000, retry: false });
export const useAlerts = () => useQuery({ queryKey: ["alerts"], queryFn: () => call<{ alerts: Alert[] }>("/api/competitors/alerts"), staleTime: 60_000 });
export const useRules = () => useQuery({ queryKey: ["rules"], queryFn: () => call<Rule[]>("/api/automation/rules"), staleTime: 30_000 });
export const useRulesStats = (ig?: string, days: number | "all" = 30) =>
  useQuery({ queryKey: ["rules-stats", ig, days], queryFn: () => call<RuleStats[]>("/api/automation/rules/stats" + q({ ig, days })), staleTime: 30_000, retry: false });
export const useRulesStatsSummary = (ig?: string, days: number | "all" = 30) =>
  useQuery({ queryKey: ["rules-stats-summary", ig, days], queryFn: () => call<RulesStatsSummary>("/api/automation/rules/stats/summary" + q({ ig, days })), staleTime: 30_000, retry: false });
export const useWeeklyBrief = (ig?: string) => useQuery({ queryKey: ["metrics-brief", ig], queryFn: () => call<WeeklyBrief>("/api/metrics/brief" + q({ ig })), enabled: !!ig, staleTime: 300_000, retry: false });
export const useTemplates = () => useQuery({ queryKey: ["templates"], queryFn: () => call<Template[]>("/api/automation/templates"), staleTime: Infinity });
export const useHealth = () => useQuery({ queryKey: ["auto-health"], queryFn: () => call<Health[]>("/api/automation/health"), staleTime: 30_000 });
export const useDmLog = () => useQuery({ queryKey: ["dm-log"], queryFn: () => call<LogRow[]>("/api/automation/log?limit=200"), staleTime: 30_000 });
export const useInfluencerUsage = () => useQuery({ queryKey: ["inf-usage"], queryFn: () => call<{ used: number; limit: number; left: number; creators: number; month: string }>("/api/influencers/usage"), staleTime: 60_000, retry: false });
export const useConnections = () => useQuery({ queryKey: ["connections"], queryFn: () => call<{ accounts: (IgAccount & { account_type?: string; scopes?: string })[]; ready: boolean }>("/api/connections"), staleTime: 60_000 });
export const useMembers = () => useQuery({ queryKey: ["members"], queryFn: () => call<{ members: Member[]; invites: { email: string; role: string; created_at: string }[]; role: string; me: string }>("/api/members"), staleTime: 60_000, retry: false });
export interface McpToken { client_id: string; client_name: string | null; user_id: string; role: string; scope: string; kind: string; created_at: string; expires_at: string }
export const useMcpTokens = () => useQuery({ queryKey: ["mcp-tokens"], queryFn: () => call<McpToken[]>("/api/mcp/tokens"), staleTime: 60_000, retry: false });
export function useTeamMutations() {
  const qc = useQueryClient();
  const done = (key: string, m: string) => () => { qc.invalidateQueries({ queryKey: [key] }); toast(m); };
  const fail = (e: Error) => toast(plainError(e));
  return {
    role: useMutation({ mutationFn: ({ uid, role }: { uid: string; role: string }) => call(`/api/members/${uid}`, { method: "PUT", body: { role } }), onSuccess: done("members", "Saved"), onError: fail }),
    remove: useMutation({ mutationFn: (uid: string) => call(`/api/members/${uid}`, { method: "DELETE" }), onSuccess: done("members", "Removed from the team"), onError: fail }),
    cancel: useMutation({ mutationFn: (email: string) => call(`/api/invites/${encodeURIComponent(email)}`, { method: "DELETE" }), onSuccess: done("members", "Invite cancelled"), onError: fail }),
    disconnect: useMutation({ mutationFn: (ig: string) => call(`/api/connections/${ig}`, { method: "DELETE" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["connections"] }); qc.invalidateQueries({ queryKey: ["ig-accounts"] }); toast("Account disconnected"); }, onError: fail }),
    revoke: useMutation({ mutationFn: (cid: string) => call(`/api/mcp/tokens/${encodeURIComponent(cid)}`, { method: "DELETE" }), onSuccess: done("mcp-tokens", "Access removed"), onError: fail }),
  };
}
export function useInvite() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: { email: string; role: string }) => call("/api/invites", { method: "POST", body: b }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["members"] }); }, onError: (e) => toast(plainError(e)) });
}
