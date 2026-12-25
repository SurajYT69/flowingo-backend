"use client";
/* Ideas to pick from. Nothing enters the plan until the customer has seen it and ticked it. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { plainError } from "@/lib/errors";
import { istDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { planApi, useRefreshPlan } from "./data";
import { plusDays, whenOf } from "./words";

/** `name`: whose plan they go into, said when all accounts show. */
export function IdeasSheet({ open, ig, name, onClose, onAdded }: { open: boolean; ig?: string; name?: string; onClose: () => void; onAdded: (day: string) => void }) {
  const [round, setRound] = useState(0), [on, setOn] = useState<Set<number>>(new Set()), [busy, setBusy] = useState(false);
  const refresh = useRefreshPlan();
  const q = useQuery({ queryKey: ["plan-ideas", ig, round], enabled: open, staleTime: Infinity, gcTime: 600_000, retry: false, queryFn: () => planApi.ideas({ ig, from: plusDays(istDay(), 1), to: plusDays(istDay(), 14), count: 6 }) });
  const ideas = q.data?.ideas || [], n = on.size;
  const flip = (i: number) => setOn((s) => { const c = new Set(s); if (c.has(i)) c.delete(i); else c.add(i); return c; });
  const add = async () => {
    setBusy(true);
    try {
      const picked = ideas.filter((_, i) => on.has(i));
      const { items } = await planApi.addMany(picked.map(({ date, format, title, hook = "", pillar = "", occasion = "", notes = "" }) => ({ date, format, title, hook, pillar, occasion, notes, status: "idea" as const })), ig); // a thought, not a promise: nobody says later that it "did not go out"
      refresh(); onAdded(picked[0].date);
      toast(`${items.length} ${items.length === 1 ? "idea is" : "ideas are"} in your plan now`, { undo: () => { Promise.all(items.map((x) => planApi.remove(x.id))).then(() => refresh(), (e) => { refresh(); toast(plainError(e)); }); } });
    } catch (e) { toast(plainError(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Ideas for the next 2 weeks" sub={`${name ? `For ${name}. ` : ""}Tick the ones you like. You can change them later`}
      footer={ideas.length > 0 && !q.isFetching && <button type="button" className={cn(btn.primary, "flex-1")} disabled={!n || busy} onClick={add}>{busy ? "Adding" : n ? `Add ${n} to plan` : "Add to plan"}</button>}>
      {q.isFetching ? (
        <div role="status"><p className="text-body text-muted-foreground">Looking at what works on your account. This takes about 10 seconds</p><div className="mt-4 space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-soft" />)}</div></div>
      ) : q.isError ? <ErrorNote bare what="ideas" error={q.error} onRetry={() => q.refetch()} /> : !ideas.length ? (
        <Empty bare title="No ideas this time" action={<button type="button" className={btn.secondary} onClick={() => setRound(round + 1)}><RotateCw />Ask again</button>}>The next two weeks may be full already</Empty>
      ) : (
        <>
          <ul className="space-y-3">
            {ideas.map((x, i) => (
              <li key={x.date + x.title}>
                <label className={cn("flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors", on.has(i) ? "border-brand bg-brand-soft" : "border-line-strong bg-card hover:bg-soft")}>
                  <Checkbox checked={on.has(i)} onCheckedChange={() => flip(i)} aria-label={x.title} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lead font-medium text-ink [overflow-wrap:anywhere]">{x.title}</span>
                    <span className="mt-0.5 block text-ui text-muted-foreground">{whenOf({ format: x.format, date: x.date, time_ist: null })}{x.occasion ? `, for ${x.occasion}` : ""}</span>
                    {x.hook && x.hook !== x.title && <span className="mt-2 block text-ui text-ink">“{x.hook}”</span>}
                    {x.notes && <span className="mt-1.5 block text-ui text-muted-foreground">{x.notes}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {!!q.data?.avoid_hits?.length && <p className="mt-4 text-ui text-warn">Some of these use words you avoid: {q.data.avoid_hits.join(", ")}</p>}
          {q.data?.note && <p className="mt-4 text-ui text-muted-foreground">{q.data.note}</p>}
          {!n && <button type="button" className={cn(btn.ghost, "mt-3 -ml-3")} onClick={() => setRound(round + 1)}><RotateCw />Give me other ideas</button>}
        </>
      )}
    </Sheet>
  );
}
