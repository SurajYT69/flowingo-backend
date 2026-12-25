"use client";
// Follow an account, stop following it, and mark the news as seen. The screens say in their own words what happened; a failure is said here.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import type { Alert } from "@/lib/v2";

export function useFollow(ig?: string) {
  const qc = useQueryClient();
  // Home counts the news too.
  const onSuccess = () => { for (const k of ["competitors", "benchmark", "alerts", "attention"]) qc.invalidateQueries({ queryKey: [k] }); };
  const onError = (e: Error) => toast(plainError(e));
  return {
    add: useMutation({ mutationFn: (handles: string) => call<{ errors: { username: string; error: string }[] }>("/api/competitors", { method: "POST", body: { handles, ig } }), onSuccess, onError }),
    stop: useMutation({
      mutationFn: async (u: string) => {
        await call(`/api/competitors/${encodeURIComponent(u)}`, { method: "DELETE" });
        // Its news leaves too, or Home would keep calling for an account that is gone.
        const ids = (qc.getQueryData<{ alerts: Alert[] }>(["alerts"])?.alerts || []).filter((a) => a.subject === u && !a.seen_at).map((a) => a.id);
        if (ids.length) await call("/api/competitors/alerts/seen", { method: "POST", body: { ids } }).catch(() => null);
      },
      onSuccess, onError,
    }),
    seen: useMutation({ mutationFn: () => call("/api/competitors/alerts/seen", { method: "POST", body: { all: true } }), onSuccess, onError }),
  };
}
