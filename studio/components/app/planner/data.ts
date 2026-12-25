"use client";
// Everything the planner asks the server, and the words that wait in this browser until they are saved.
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "@/lib/api";
import { istDay } from "@/lib/format";
import { dmCodes, stripDm, type PlanComment, type PlanItem, type PlanList, type PlanStatus, type Posts } from "@/lib/v2";
import { confirmAsk } from "@/components/app/ask";
import { keep, kept } from "./unsaved";
import { plusDays } from "./words";

/* ---------- server ---------- */
const P = "/api/planner";
export interface Idea { date: string; format: string; title: string; hook?: string; pillar?: string; occasion?: string; notes?: string }
export interface Draft { hooks: string[]; caption: string; hashtags: string; cta: string; brief: string; avoid_hits?: string[] }
export interface ApprovalLink { url: string; expires_at: string }
type Body = Partial<Record<keyof PlanItem, unknown>> & { ig?: string };

export const planApi = {
  create: (b: Body) => call<PlanItem>(P + "/items", { method: "POST", body: b }),
  addMany: (items: Body[], ig?: string) => call<{ items: PlanItem[] }>(P + "/items", { method: "POST", body: { items, ig } }),
  update: (id: number, b: Body) => call<PlanItem>(`${P}/items/${id}`, { method: "PUT", body: b }),
  status: (id: number, status: PlanStatus, note?: string) => call<PlanItem>(`${P}/items/${id}/status`, { method: "POST", body: { status, note } }),
  remove: (id: number) => call(`${P}/items/${id}`, { method: "DELETE" }),
  comment: (id: number, body: string) => call(`${P}/items/${id}/comments`, { method: "POST", body: { body } }),
  setPicture: (id: number, image: string) => call<{ picture: string }>(`${P}/items/${id}/picture`, { method: "PUT", body: { image } }),
  dropPicture: (id: number) => call(`${P}/items/${id}/picture`, { method: "DELETE" }),
  /** Without `send` nothing changes: the link is only made. With it the posts wait for an OK from now on. */
  link: (b: { item_ids: number[]; days: number; ig?: string; send?: boolean }) => call<ApprovalLink>(P + "/review-link", { method: "POST", body: b }),
  ideas: (b: { ig?: string; from: string; to: string; count: number }) => call<{ ideas: Idea[]; avoid_hits?: string[]; note?: string | null }>(P + "/ai/ideas", { method: "POST", body: b }),
  write: (b: { item_id?: number; topic: string; format: string; ig?: string; language?: string }) => call<{ draft: Draft }>(P + "/ai/write", { method: "POST", body: b }),
  match: (ig?: string) => call<{ matched: number | Record<string, number> }>(P + "/match" + (ig ? "?ig=" + encodeURIComponent(ig) : ""), { method: "POST" }),
};

/** Not approved yet, so somebody still has to do something. */
export const OPEN: PlanStatus[] = ["idea", "draft", "changes", "in_review"];
/** Posts that still need somebody, from last month to three months ahead, whatever week is on screen. */
export const useOpenPosts = (ig: string | undefined, on = true) =>
  useQuery({
    queryKey: ["plan", "open", ig || ""], enabled: on, staleTime: 30_000,
    queryFn: () => call<PlanList>(P + "/items?" + new URLSearchParams({ from: plusDays(istDay(), -30), to: plusDays(istDay(), 90), status: OPEN.join(","), ...(ig ? { ig } : {}) })),
    select: (d) => d.items.filter((x) => OPEN.includes(x.status)),
  });

/** When this account's posts do best. Reading them costs Instagram calls, so one answer lasts the whole day. The key is the one Results uses: what it has read is not read again. */
export const useBestTimes = (ig?: string) =>
  useQuery({ queryKey: ["posts", ig, undefined, "all"], enabled: !!ig, staleTime: 864e5, gcTime: 864e5, retry: false, select: (d) => d.best_times, queryFn: () => call<Posts>("/api/metrics/posts?" + new URLSearchParams({ ig: ig! })) });

/** The server's own rule. It says so in the lists, but not in its answer to a change. */
const isLate = (x: PlanItem) => x.date < istDay() && !["posted", "skipped", "idea"].includes(x.status);
/** Puts a post on the screen the way it is now, or takes it off, before anything is read again. */
export function usePlacePost() {
  const qc = useQueryClient();
  return useCallback((x: PlanItem, gone = false) => {
    const now = { ...x, late: isLate(x) };
    if (!gone) qc.setQueryData<PlanItem & { comments: PlanComment[] }>(["plan-item", x.id], (d) => ({ comments: [], ...d, ...now }));
    for (const [key, d] of qc.getQueriesData<PlanList>({ queryKey: ["plan"] })) {
      if (!d) continue;
      const old = d.items.find((i) => i.id === x.id), ig = key.at(-1); // a list without an account holds every post
      const here = !gone && x.date >= d.from && x.date <= d.to && (old || !ig || ig === x.ig_user_id);
      if (old || here) qc.setQueryData<PlanList>(key, { ...d, items: [...d.items.filter((i) => i !== old), ...(here ? [{ ...old, ...now }] : [])].sort((a, b) => (a.date + (a.time_ist || "")).localeCompare(b.date + (b.time_ist || ""))) });
    }
  }, [qc]);
}
/** After any change. `x` is what the server has just answered. Then the plan, the open post and the places that count posts (Home, Clients) are read again. */
export function useRefreshPlan() {
  const qc = useQueryClient(), place = usePlacePost();
  return useCallback((x?: PlanItem, gone = false) => {
    if (x) place(x, gone);
    for (const k of ["plan", "plan-summary", "attention", "clients"]) qc.invalidateQueries({ queryKey: [k] });
    qc.invalidateQueries({ queryKey: ["plan-item"], refetchType: gone ? "none" : "active" }); // a deleted post is still on screen while its window slides away: asking for it again would only fail
  }, [qc, place]);
}

/** An auto-reply starts when Flowingo finds the post on Instagram. A post marked by hand is not looked for any more, so say that first. */
export const mayMarkPosted = async (x: PlanItem) => x.format === "story" || !dmCodes(x.caption || "").length
  || confirmAsk({ title: "Mark it as posted now?", body: "Its auto-reply starts when Flowingo finds the post on Instagram by itself, within about 6 hours. If you mark it now, add this post to the auto-reply in Messages yourself.", confirm: "Mark as posted", danger: false });

/* ---------- the words of one post ---------- */
export interface Words { title: string; date: string; time_ist: string; format: string; caption: string; hook: string; hashtags: string; cta: string; brief: string; notes: string; assignee: string; pillar: string; occasion: string; rules: number[] }
/** The server's limits. The caption also carries the marks of its auto-replies ("[DM:12]"), so those count too. */
export const MAX = { title: 200, hook: 300, caption: 2200, hashtags: 400, cta: 300, brief: 3000, notes: 3000, pillar: 80, occasion: 120 };
const marks = (rules: number[]) => rules.map((r) => `[DM:${r}]`).join("\n");
export const captionMax = (rules: number[]) => MAX.caption - (rules.length ? marks(rules).length + 1 : 0);

export const wordsOf = (x: PlanItem): Words => ({
  title: x.title || "", date: x.date, time_ist: (x.time_ist || "").slice(0, 5), format: x.format, caption: stripDm(x.caption || ""), hook: x.hook || "", hashtags: x.hashtags || "", cta: x.cta || "",
  brief: x.brief || "", notes: x.notes || "", assignee: x.assignee || "", pillar: x.pillar || "", occasion: x.occasion || "", rules: dmCodes(x.caption || ""),
});
export const changedKeys = (a: Words, b: Words) => (Object.keys(b) as (keyof Words)[]).filter((k) => String(a[k]) !== String(b[k]));
const pick = (w: Words, keys: (keyof Words)[]) => Object.fromEntries(keys.map((k) => [k, w[k]])) as Partial<Words>;
/** What goes to the server: only the fields that changed, so a colleague's edit elsewhere in the post survives. */
export function bodyOf(w: Words, keys: (keyof Words)[]): Body {
  const { rules, caption, ...rest } = pick(w, keys);
  return { ...rest, ...(rules || caption != null ? { caption: [w.caption.trimEnd(), marks(w.rules)].filter(Boolean).join("\n") } : {}) };
}
/** Nobody has to fill in the first box: the first line or the caption can name the post. Empty when there is nothing to go by. */
export const titleOf = (w: Words) => w.title.trim() || (w.hook.trim() || w.caption.trim().split("\n")[0]).slice(0, 80);

/** Only the boxes that were changed, so a colleague's edit elsewhere in the post still arrives. */
export const keptWords = (slot: string) => kept<{ words: Partial<Words> }>(slot);
export const keepWords = (slot: string, w: Words, keys: (keyof Words)[]) => keep(slot, keys.length ? { words: pick(w, keys) } : null);
/** Pictures chosen for posts that do not exist on the server yet. Too big for the browser's storage, so they live as long as the page does. */
export const waitingPictures = new Map<string, string>();
