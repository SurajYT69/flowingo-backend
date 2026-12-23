"use client";
// Client for the workspace modules (server.py blueprints): metrics, planner, competitors, automation,
// influencers, connections, team. One selected Instagram account is shared by every screen.
import { useEffect, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "./api";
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
export interface PlanItem { id: number; ig_user_id: string | null; username?: string; date: string; time_ist: string; format: string; status: PlanStatus; title: string; pillar: string; occasion: string; hook: string; caption: string; hashtags: string; cta: string; brief: string; notes: string; assignee: string; permalink: string | null; late?: boolean }
export interface PlanList { from: string; to: string; items: PlanItem[]; counts: Record<PlanStatus, number>; late: number }
export interface PlanSummary { month: string; planned: number; posted: number; missed: number; upcoming: number; adherence_pct: number | null; chart: { rows: { week: string; planned: number; posted: number; missed: number }[] }; engagement_on_reach_planned?: number | null; engagement_on_reach_unplanned?: number | null }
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
export interface HealthCheck { token_active: boolean; has_messages_scope: boolean | null; has_comments_scope: boolean | null; connected_tools_ok: boolean; routing_ok: boolean; warnings: string[] }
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
/** Private replies and DMs that went out in the last `days` days (public comment replies not counted). */
export const dmsSent = (rows: LogRow[], days = 30) => {
  const since = Date.now() - days * 864e5;
  return rows.filter((r) => r.kind !== "public_reply" && r.kind !== "manual" && r.status === "sent" && new Date(r.at).getTime() > since).length;
};
export interface Lead { id: number; username: string; email: string | null; phone: string | null; captured_at: string }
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

/** Last good answer, kept in localStorage so the shell paints at once on the next page load. */
function cached<T>(key: string, fn: () => Promise<T>) {
  return {
    queryFn: async () => { const v = await fn(); try { localStorage.setItem("fg_c_" + key, JSON.stringify(v)); } catch { /* full */ } return v; },
    placeholderData: () => { try { const v = typeof window !== "undefined" && localStorage.getItem("fg_c_" + key); return v ? (JSON.parse(v) as T) : undefined; } catch { return undefined; } },
  };
}
export const useMe = () => useQuery({ queryKey: ["me"], ...cached("me", () => call<Me>("/api/me")), staleTime: 300_000 });
export const useAccounts = () => useQuery({ queryKey: ["ig-accounts"], ...cached("accounts", () => call<IgAccount[]>("/api/metrics/accounts")), staleTime: 60_000 });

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
export const usePlanSummary = (month: string, ig?: string) =>
  useQuery({ queryKey: ["plan-summary", month, ig], queryFn: () => call<PlanSummary>("/api/planner/summary" + q({ month, ig })), staleTime: 60_000 });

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
export function usePlanMutations() {
  const qc = useQueryClient();
  const done = (msg?: string) => () => { qc.invalidateQueries({ queryKey: ["plan"] }); qc.invalidateQueries({ queryKey: ["plan-summary"] }); qc.invalidateQueries({ queryKey: ["plan-item"] }); if (msg) toast(msg); };
  const fail = (e: Error) => toast(e.message);
  return {
    create: useMutation({ mutationFn: (b: Partial<PlanItem> & { ig?: string }) => call<PlanItem>("/api/planner/items", { method: "POST", body: b }), onSuccess: done("Added to the plan"), onError: fail }),
    update: useMutation({ mutationFn: ({ id, ...b }: Partial<PlanItem> & { id: number }) => call<PlanItem>(`/api/planner/items/${id}`, { method: "PUT", body: b }), onSuccess: done("Saved"), onError: fail }),
    status: useMutation({ mutationFn: ({ id, status, note }: { id: number; status: PlanStatus; note?: string }) => call<PlanItem>(`/api/planner/items/${id}/status`, { method: "POST", body: { status, note } }), onSuccess: done(), onError: fail }),
    remove: useMutation({ mutationFn: (id: number) => call(`/api/planner/items/${id}`, { method: "DELETE" }), onSuccess: done("Deleted"), onError: fail }),
    write: useMutation({ mutationFn: (b: { item_id?: number; topic?: string; format?: string; ig?: string; language?: string; apply?: boolean }) => call<{ draft: { hooks: string[]; caption: string; hashtags: string; cta: string; brief: string; avoid_hits?: string[] } }>("/api/planner/ai/write", { method: "POST", body: b }), onSuccess: done("Draft written"), onError: fail }),
    comment: useMutation({ mutationFn: ({ id, body }: { id: number; body: string }) => call(`/api/planner/items/${id}/comments`, { method: "POST", body: { body } }), onSuccess: done(), onError: fail }),
    armDm: useMutation({ mutationFn: ({ id, rule_id }: { id: number; rule_id: number }) => call<{ rule_name: string; caption: string }>(`/api/planner/items/${id}/arm-dm`, { method: "POST", body: { rule_id } }), onSuccess: done("DM rule linked. It turns on when this post goes live."), onError: fail }),
    reviewLink: useMutation({ mutationFn: (b: { ig?: string; from?: string; to?: string; days?: number; item_ids?: number[] }) => call<{ url: string; expires_at: string }>("/api/planner/review-link", { method: "POST", body: b }), onError: fail }),
    match: useMutation({ mutationFn: (ig?: string) => call<{ matched: Record<string, unknown> }>("/api/planner/match" + q({ ig }), { method: "POST" }), onSuccess: done("Checked your live posts"), onError: fail }),
    ideas: useMutation({ mutationFn: (b: { ig?: string; from?: string; to?: string; count?: number; about?: string; save?: boolean }) => call<{ ideas: unknown[]; saved?: unknown[] }>("/api/planner/ai/ideas", { method: "POST", body: b }), onSuccess: done("Ideas added"), onError: fail }),
  };
}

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
export function useCompetitorMutations() {
  const qc = useQueryClient();
  const done = () => { qc.invalidateQueries({ queryKey: ["competitors"] }); qc.invalidateQueries({ queryKey: ["benchmark"] }); qc.invalidateQueries({ queryKey: ["alerts"] }); };
  return {
    add: useMutation({ mutationFn: (b: { handles: string; ig?: string }) => call<{ added: Competitor[]; errors: { username: string; error: string }[] }>("/api/competitors", { method: "POST", body: b }),
      onSuccess: (r) => { done(); toast(r.added.length ? `Tracking ${r.added.length} more${r.errors.length ? `, ${r.errors.length} could not be added` : ""}` : r.errors[0]?.error || "Nothing added"); }, onError: (e) => toast(e.message) }),
    remove: useMutation({ mutationFn: (u: string) => call(`/api/competitors/${encodeURIComponent(u)}`, { method: "DELETE" }), onSuccess: () => { done(); toast("Stopped tracking"); }, onError: (e) => toast(e.message) }),
    seen: useMutation({ mutationFn: () => call("/api/competitors/alerts/seen", { method: "POST", body: { all: true } }), onSuccess: done }),
  };
}

export const useRules = () => useQuery({ queryKey: ["rules"], queryFn: () => call<Rule[]>("/api/automation/rules"), staleTime: 30_000 });
export const useRulesStats = (ig?: string, days: number | "all" = 30) =>
  useQuery({ queryKey: ["rules-stats", ig, days], queryFn: () => call<RuleStats[]>("/api/automation/rules/stats" + q({ ig, days })), staleTime: 30_000, retry: false });
export const useRulesStatsSummary = (ig?: string, days: number | "all" = 30) =>
  useQuery({ queryKey: ["rules-stats-summary", ig, days], queryFn: () => call<RulesStatsSummary>("/api/automation/rules/stats/summary" + q({ ig, days })), staleTime: 30_000, retry: false });
export const useWeeklyBrief = (ig?: string) => useQuery({ queryKey: ["metrics-brief", ig], queryFn: () => call<WeeklyBrief>("/api/metrics/brief" + q({ ig })), enabled: !!ig, staleTime: 300_000, retry: false });
export const useTemplates = () => useQuery({ queryKey: ["templates"], queryFn: () => call<Template[]>("/api/automation/templates"), staleTime: Infinity });
export const useHealth = () => useQuery({ queryKey: ["auto-health"], queryFn: () => call<Health[]>("/api/automation/health"), staleTime: 30_000 });
export const useDmLog = () => useQuery({ queryKey: ["dm-log"], queryFn: () => call<LogRow[]>("/api/automation/log?limit=200"), staleTime: 30_000 });
export const useLeads = () => useQuery({ queryKey: ["leads"], queryFn: () => call<Lead[]>("/api/automation/leads"), staleTime: 60_000 });
export function useRuleMutations() {
  const qc = useQueryClient();
  const done = (m?: string) => () => { qc.invalidateQueries({ queryKey: ["rules"] }); qc.invalidateQueries({ queryKey: ["auto-health"] }); qc.invalidateQueries({ queryKey: ["rules-stats"] }); if (m) toast(m); };
  return {
    toggle: useMutation({ mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => call(`/api/automation/rules/${id}`, { method: "PUT", body: { enabled } }), onSuccess: done(), onError: (e) => toast(e.message) }),
    remove: useMutation({ mutationFn: (id: number) => call(`/api/automation/rules/${id}`, { method: "DELETE" }), onSuccess: done("Rule deleted"), onError: (e) => toast(e.message) }),
    fromTemplate: useMutation({ mutationFn: ({ key, ...b }: { key: string; ig?: string; vars: Record<string, string>; next_post?: boolean } & Partial<Rule>) => call(`/api/automation/templates/${key}`, { method: "POST", body: b }), onSuccess: done(), onError: (e) => toast(e.message) }),
    save: useMutation({ mutationFn: ({ id, ...b }: Partial<Rule> & { id: number; next_post?: boolean }) => call<Rule>(`/api/automation/rules/${id}`, { method: "PUT", body: b }),
      onSuccess: (r) => { done()(); toast(r.warnings?.length ? `Saved. ${r.warnings[0]}` : "Rule saved"); }, onError: (e) => toast(e.message) }),
    test: useMutation({ mutationFn: ({ id, text }: { id: number; text: string }) => call<RuleTest>(`/api/automation/rules/${id}/test`, { method: "POST", body: { text } }), onError: (e) => toast(e.message) }),
    rewind: useMutation({ mutationFn: ({ id, dry_run }: { id: number; dry_run: boolean }) => call<RewindPreview>(`/api/automation/rules/${id}/rewind`, { method: "POST", body: { dry_run } }), onError: (e) => toast(e.message) }),
  };
}

export const useInfluencerUsage = () => useQuery({ queryKey: ["inf-usage"], queryFn: () => call<{ used: number; limit: number; left: number; creators: number; month: string }>("/api/influencers/usage"), staleTime: 60_000, retry: false });
export const useConnections = () => useQuery({ queryKey: ["connections"], queryFn: () => call<{ accounts: (IgAccount & { account_type?: string; scopes?: string })[]; ready: boolean }>("/api/connections"), staleTime: 60_000 });
export const useMembers = () => useQuery({ queryKey: ["members"], queryFn: () => call<{ members: Member[]; invites: { email: string; role: string; created_at: string }[]; role: string; me: string }>("/api/members"), staleTime: 60_000, retry: false });
export interface McpToken { client_id: string; client_name: string | null; user_id: string; role: string; scope: string; kind: string; created_at: string; expires_at: string }
export const useMcpTokens = () => useQuery({ queryKey: ["mcp-tokens"], queryFn: () => call<McpToken[]>("/api/mcp/tokens"), staleTime: 60_000, retry: false });
export function useTeamMutations() {
  const qc = useQueryClient();
  const done = (key: string, m: string) => () => { qc.invalidateQueries({ queryKey: [key] }); toast(m); };
  const fail = (e: Error) => toast(e.message);
  return {
    role: useMutation({ mutationFn: ({ uid, role }: { uid: string; role: string }) => call(`/api/members/${uid}`, { method: "PUT", body: { role } }), onSuccess: done("members", "Role changed"), onError: fail }),
    remove: useMutation({ mutationFn: (uid: string) => call(`/api/members/${uid}`, { method: "DELETE" }), onSuccess: done("members", "Removed from the workspace"), onError: fail }),
    cancel: useMutation({ mutationFn: (email: string) => call(`/api/invites/${encodeURIComponent(email)}`, { method: "DELETE" }), onSuccess: done("members", "Invite cancelled"), onError: fail }),
    disconnect: useMutation({ mutationFn: (ig: string) => call(`/api/connections/${ig}`, { method: "DELETE" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["connections"] }); qc.invalidateQueries({ queryKey: ["ig-accounts"] }); toast("Account disconnected"); }, onError: fail }),
    revoke: useMutation({ mutationFn: (cid: string) => call(`/api/mcp/tokens/${encodeURIComponent(cid)}`, { method: "DELETE" }), onSuccess: done("mcp-tokens", "Access removed"), onError: fail }),
  };
}
export function useInvite() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: { email: string; role: string }) => call("/api/invites", { method: "POST", body: b }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["members"] }); toast("Invite saved. They can sign in with Google now."); }, onError: (e) => toast(e.message) });
}

/* ---------- date helpers (IST days) ---------- */
export const isoDay = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
export const monthKey = (d: Date) => isoDay(d).slice(0, 7);
