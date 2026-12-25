"use client";
// Everybody the team saved, once. Lists and stages are two tables; for the customer a person is one person, with a label.
import { useMemo } from "react";
import { useMutation, useQueries, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { api, call, img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cap, dayName } from "@/lib/format";
import { qk, useAllCreators, useLists, usePipeline } from "@/lib/queries";
import type { CreatorRow, PipelineItem, SearchResult } from "@/lib/types";
import { exact } from "./campaign-words";

export interface SavedPerson {
  username: string; name: string; picture: string | null;
  about: string;                 // "Food, Kochi"
  stage?: string | null;         // null: only in a list, nobody set a stage. undefined: the stages have not loaded, so we do not know
  entry: PipelineItem | null;    // contact details, price and notes
  row: CreatorRow | null;        // their numbers, when we have them
  lists: number[];
}

export const aboutOf = (r: Pick<CreatorRow, "niches" | "city" | "cities"> | null | undefined) => (r ? [r.niches?.[0], r.city?.tier1?.[0] || r.city?.tier2?.[0] || r.cities?.[0]].filter(Boolean).map((x) => cap(x!)).join(", ") : "");
const PRICED = ["confirmed", "posted", "paid"]; // from here on the price is agreed. How much was paid nobody wrote down

/** The one line under a name: the money first, then the first line of the notes, then how far things are. Empty while we do not know. */
export function personLine(p: SavedPerson): string {
  if (p.stage === undefined) return "";
  const e = p.entry, stage = p.stage || "shortlisted", note = (e?.notes || "").split("\n")[0].trim();
  const money = e?.rate ? (PRICED.includes(stage) ? `${exact(e.rate)} agreed` : `Price ${exact(e.rate)}`) : "";
  if (PRICED.includes(stage) && money) return note ? `${money}, ${note}` : money;
  if (note || money) return note || money;
  if (stage === "shortlisted") return "Not messaged yet";
  const day = dayName(e!.updated_at, true);
  return `Changed ${/^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : day.split(" ").slice(1).join(" ")}`; // the date of any change, so we do not call it the day of the message
}

/** Who needs something from you stands on top: a live post to pay, a deal, a talk. Finished people come last. */
const ORDER = ["posted", "confirmed", "negotiating", "replied", "contacted", "shortlisted", "paid", "declined"];
const rank = (s?: string | null) => { const i = ORDER.indexOf(s || "shortlisted"); return i < 0 ? 2 : i; };

const joined = (rs: UseQueryResult<SearchResult>[]) => ({
  rows: rs.map((r) => r.data?.results), pending: rs.some((r) => r.isLoading), fetching: rs.some((r) => r.isFetching),
  error: rs.find((r) => r.isError && !r.data)?.error || null, retry: () => rs.filter((r) => r.isError).forEach((r) => r.refetch()),
});

export function useSaved(on = true) {
  const lists = useLists(on), pipe = usePipeline(), all = useAllCreators(on);
  const inLists = useQueries({ queries: (lists.data || []).map((l) => ({ queryKey: qk.creators({ list: l.id }), queryFn: () => api.creators({ list: l.id }), staleTime: 60_000, enabled: on && l.count > 0 })), combine: joined });
  const people = useMemo(() => {
    const by = new Map<string, SavedPerson>(), rows = new Map((all.data?.results || []).map((r) => [r.username, r]));
    const at = (u: string, r?: CreatorRow | null) => {
      const row = r || rows.get(u) || null;
      return by.get(u) || by.set(u, { username: u, name: row?.name || "@" + u, picture: img(row?.picture), about: aboutOf(row), stage: pipe.data ? null : undefined, entry: null, row, lists: [] }).get(u)!;
    };
    (lists.data || []).forEach((l, i) => inLists.rows[i]?.forEach((r) => at(r.username, r).lists.push(l.id)));
    for (const e of pipe.data?.items || []) {
      const p = at(e.username);
      Object.assign(p, { stage: e.stage, entry: e, name: p.row?.name || e.name || p.name, picture: p.picture || img(e.picture) });
    }
    return [...by.values()].sort((a, b) => rank(a.stage) - rank(b.stage) || (b.entry?.updated_at || "").localeCompare(a.entry?.updated_at || "") || a.name.localeCompare(b.name));
  }, [lists.data, pipe.data, all.data, inLists.rows]);
  const failed = (q: { isError: boolean; data: unknown; error: Error | null }) => (q.isError && !q.data ? q.error : null);
  const missing = ([[failed(pipe), "where things stand, prices and notes"], [failed(lists), "your lists"], [inLists.error, "everybody in your lists"], [failed(all), "their numbers"]] as const).filter(([e]) => e);
  const error = missing[0]?.[0] || null;
  return {
    people, lists: lists.data || [],
    /** The stages are here. Without them nobody may see or change a label: "Saved" would be a guess, and a new label would wipe out the real one. */
    ready: !!pipe.data, waiting: pipe.isLoading,
    /** Everybody is here, so they can be counted. */
    whole: !!pipe.data && !!lists.data && !inLists.pending && !inLists.error,
    loading: lists.isLoading || pipe.isLoading || inLists.pending,
    /** Something is missing on screen. `some`: the rest is there. `missing` says what, in words. */
    error, missing: missing.map(([, what]) => what).join(", and "), some: !!error && people.length > 0, fetching: lists.isFetching || pipe.isFetching || all.isFetching || inLists.fetching,
    retry: () => { for (const q of [lists, pipe, all]) if (q.isError) q.refetch(); inLists.retry(); },
  };
}

export function useSavedMutations() {
  const qc = useQueryClient();
  const fresh = () => Promise.all([qk.lists, qk.pipeline, ["creators"], ["creator"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const onError = (e: unknown) => toast(plainError(e));
  return {
    details: useMutation({ mutationFn: ({ username, ...body }: { username: string; email: string; phone: string; rate: number; notes: string }) => call(`/api/influencers/pipeline/${encodeURIComponent(username)}`, { method: "PUT", body }), onSuccess: fresh, onError }),
    inList: useMutation({ mutationFn: ({ list, username, on }: { list: number; username: string; on: boolean }) => (on ? api.addToList(list, [username]) as Promise<unknown> : api.removeFromList(list, username)), onSuccess: fresh, onError }),
    /** Out of every list and without a stage: contact details and notes go too. */
    forget: useMutation({ mutationFn: async (p: SavedPerson) => { for (const l of p.lists) await api.removeFromList(l, p.username); if (p.entry) await api.removeFromPipeline(p.username); }, onSuccess: (_r, p) => toast(`${p.name} is no longer in Saved`), onSettled: fresh, onError }),
    newList: useMutation({ mutationFn: (b: { name: string; client: string }) => api.createList(b.name, b.client), onSuccess: fresh, onError }),
    dropList: useMutation({ mutationFn: (id: number) => api.deleteList(id), onSuccess: () => { toast("List deleted"); return fresh(); }, onError }),
  };
}
