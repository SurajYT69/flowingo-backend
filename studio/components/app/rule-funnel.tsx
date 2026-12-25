"use client";
/* How far people get in one auto-reply. The server sends only the steps this one has, counted in people since counting began. */
import { useRuleFunnel, type RuleFunnel } from "@/lib/v2";
import { demoFunnel } from "@/lib/demo";
import { compact, shortDate } from "@/lib/format";
import { ErrorNote } from "@/components/ui/kit";

const STEP: Record<string, string> = { sent: "Got the first message", tapped: "Tapped the button", following: "Follow you", lead: "Left a phone or email", clicked: "Opened the link" };

export function HowFar({ id, demo }: { id: number; demo: boolean }) {
  const q = useRuleFunnel(demo ? undefined : id);
  const f: RuleFunnel | undefined = demo ? demoFunnel(id) : q.data;
  const first = f?.steps[0]?.count || 0;
  return (
    <section aria-label="How far people get">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">How far people get</h2>
        {!!f?.since && first > 0 && <span className="text-caption text-muted-foreground">People since {shortDate(f.since)}</span>}
      </div>
      {!demo && q.isError && !f ? <ErrorNote bare what="how far people get" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />
        : !f ? <div role="status" aria-label="Loading" className="mt-2 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-5.5 rounded bg-soft" />)}</div>
        : !f.since || !first ? <p className="mt-1 text-ui text-muted-foreground">Counting starts with the next message this auto-reply sends</p>
        : (
          <ol className="mt-1.5">
            {f.steps.map((s) => (
              <li key={s.key} className="flex h-8.5 items-center gap-3 md:h-8">
                <span className="w-[150px] shrink-0 text-ui text-ink md:w-[170px]">{s.key === "sent" && f.steps[1]?.key !== "tapped" ? "Got the message" : STEP[s.key] || s.label}</span>
                <span aria-hidden className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (s.count / first) * 100)}%` }} /></span>
                <span className="w-10 shrink-0 text-right text-body font-medium text-ink tnum">{compact(s.count)}</span>
                <span className="w-9 shrink-0 text-right text-caption text-muted-foreground tnum">{s.key === f.steps[0].key ? "" : `${Math.round((s.count / first) * 100)}%`}</span>
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}
