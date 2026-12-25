"use client";
/* How the team uses Flowingo: with or without clients, how the brand talks, and what is left this month. */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useWide } from "@/components/app/home/use-wide";
import { ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { SwitchTrack } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { useAccounts, useCanManage, useHealth, useInfluencerUsage, useMe } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { Group, line, Row, tap, Words } from "./group";

function ClientsSwitch() {
  const qc = useQueryClient(), me = useMe().data, many = (useAccounts().data?.length ?? 0) > 1;
  const save = useMutation({
    mutationFn: (persona: "agency" | "brand") => call("/api/workspace", { method: "POST", body: { persona } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }), onError: (e) => toast(plainError(e)),
  });
  const saved = ["agency", "smm"].includes(me?.workspace?.persona || ""), on = save.isPending ? save.variables === "agency" : saved;
  return (
    <button type="button" role="switch" aria-checked={on} disabled={!me || save.isPending} onClick={() => save.mutate(on ? "brand" : "agency")} className={cn(line, tap)}>
      <Words title="I manage accounts for clients" sub={!on && many ? "Clients is in your menu already, because you have more than one account" : "Shows the Clients section"} />
      <SwitchTrack on={on} />
    </button>
  );
}

const monthAfter = (m: string) => { const [y, n] = m.split("-").map(Number); return new Date(Date.UTC(y, n, 1)).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" }); };

function Limits() {
  const q = useInfluencerUsage(), u = q.data, hour = useHealth().data?.[0]?.hourly_cap ?? 500;
  return (
    <div className="divide-y divide-line text-body text-ink">
      <div className="pb-4 pt-3.5">
        {q.isError && !u ? <ErrorNote bare what="this month’s numbers" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /> : <>
          <div className="flex items-baseline justify-between gap-3"><span>New creators looked up</span>{u ? <span className="font-medium tnum">{u.used} of {u.limit}</span> : <span className="h-5 w-20 rounded-md bg-soft" />}</div>
          <div role="img" aria-label={u ? `${u.used} of ${u.limit} used` : "Loading"} className="mt-2.5 h-2 overflow-hidden rounded-full bg-soft">{u && <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (u.used / Math.max(1, u.limit)) * 100)}%` }} />}</div>
          {u && <p className="mt-2 text-ui text-muted-foreground">Starts again on {monthAfter(u.month)}. You can always open the creators you already have</p>}
        </>}
      </div>
      {[["Messages an hour, per account", `up to ${hour}`], ["AI drafts a day", "up to 60"], ["Competitors", "up to 10"]].map(([k, v]) => <div key={k} className="flex min-h-12 items-center justify-between gap-3"><span>{k}</span><span className="shrink-0 text-ui text-muted-foreground tnum">{v}</span></div>)}
    </div>
  );
}

export function Use() {
  const wide = useWide(), canManage = useCanManage(), usage = useInfluencerUsage().data, [open, setOpen] = useState(false);
  return (
    <>
      {wide && <Group title="This month"><Limits /></Group>}
      <Group title="How you use Flowingo">
        {canManage && <ClientsSwitch />}
        <Row title="How my brand talks" sub="AI drafts follow this" href="/planner/?voice=1" />
        {!wide && <Row title="Monthly limits" sub={usage ? `${usage.used} of ${usage.limit} new creators used` : "Creators, messages and AI drafts"} onClick={() => setOpen(true)} />}
      </Group>
      <Sheet open={open} onClose={() => setOpen(false)} title="Monthly limits"><Limits /></Sheet>
    </>
  );
}
