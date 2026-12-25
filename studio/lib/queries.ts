"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type SearchQuery } from "./api";
import { toast } from "@/components/ui/toast";
import { plainError } from "./errors";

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

export const useAllCreators = (on = true) => useQuery({ queryKey: qk.all, queryFn: () => api.creators({}), staleTime: 60_000, enabled: on });
export const useLists = (on = true) => useQuery({ queryKey: qk.lists, queryFn: api.lists, staleTime: 30_000, enabled: on });
export const usePipeline = () => useQuery({ queryKey: qk.pipeline, queryFn: api.pipeline, staleTime: 30_000 });
export const useCampaigns = (on = true) => useQuery({ queryKey: qk.campaigns, queryFn: api.campaigns, staleTime: 30_000, enabled: on });
export const useSuggestions = () => useQuery({ queryKey: qk.suggestions, queryFn: api.suggestions, staleTime: 60_000 });
export const useNiches = () => useQuery({ queryKey: qk.config, queryFn: api.options, staleTime: Infinity, select: (c) => c.niches || [] });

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
    onError: (e) => toast(plainError(e)),
  });
}
