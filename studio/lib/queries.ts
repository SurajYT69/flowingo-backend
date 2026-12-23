"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type SearchQuery } from "./api";
import { toast } from "@/components/ui/toast";

export const qk = {
  creators: (q: SearchQuery) => ["creators", q] as const,
  all: ["creators", {}] as const,
  creator: (u: string) => ["creator", u] as const,
  lists: ["lists"] as const,
  pipeline: ["pipeline"] as const,
  campaigns: ["campaigns"] as const,
  campaign: (id: number) => ["campaign", id] as const,
  suggestions: ["suggestions"] as const,
  config: ["inf-options"] as const,
};

export const useAllCreators = () => useQuery({ queryKey: qk.all, queryFn: () => api.creators({}), staleTime: 60_000 });
export const useLists = () => useQuery({ queryKey: qk.lists, queryFn: api.lists, staleTime: 30_000 });
export const usePipeline = () => useQuery({ queryKey: qk.pipeline, queryFn: api.pipeline, staleTime: 30_000 });
export const useCampaigns = () => useQuery({ queryKey: qk.campaigns, queryFn: api.campaigns, staleTime: 30_000 });
export const useSuggestions = () => useQuery({ queryKey: qk.suggestions, queryFn: api.suggestions, staleTime: 60_000 });
export const useNiches = () => useQuery({ queryKey: qk.config, queryFn: api.options, staleTime: Infinity, select: (c) => c.niches || [] });

/** Add creators to a shortlist, creating it first when listId is "new". */
export function useAddToList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ listId, users, newName }: { listId: number | "new"; users: string[]; newName?: string }) => {
      const id = listId === "new" ? (await api.createList(newName || "New shortlist")).id : listId;
      return api.addToList(id, users);
    },
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: qk.lists });
      qc.invalidateQueries({ queryKey: ["creator"] });
      qc.invalidateQueries({ queryKey: ["creators"] });
      toast(`${r.added.length} added to ${v.listId === "new" ? v.newName : "the shortlist"}`);
    },
    onError: (e) => toast(e.message),
  });
}

export function useAddToPipeline() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ users, stage }: { users: string[]; stage?: string }) => { for (const u of users) await api.setStage(u, stage); },
    onSuccess: (_r, v) => { qc.invalidateQueries({ queryKey: qk.pipeline }); qc.invalidateQueries({ queryKey: ["creator"] }); toast(v.stage ? "Pipeline updated" : `${v.users.length} added to the pipeline`); },
    onError: (e) => toast(e.message),
  });
}

/** Look creators up on Instagram (each new one or refresh uses a lookup), then refresh everything that lists creators. */
export function useLookup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ handles, refresh }: { handles: string[]; refresh?: boolean }) => {
      const out = [];
      for (let i = 0; i < handles.length; i += 5) out.push(...await api.lookup(handles.slice(i, i + 5), refresh)); // short requests, whatever the batch
      return out;
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["inf-usage"] }); qc.invalidateQueries({ queryKey: ["creators"] }); qc.invalidateQueries({ queryKey: ["creator"] }); qc.invalidateQueries({ queryKey: qk.suggestions }); },
    onError: (e) => toast(e.message),
  });
}
