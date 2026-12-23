"use client";
/* How far people get in one rule, drawn under its DM thread. Sits on the cobalt surface. Steps come from the server,
   only the ones this rule has, counted in people since tracking began. */
import { useRuleFunnel, type RuleFunnel } from "@/lib/v2";
import { demoFunnel } from "@/lib/demo";
import { compact } from "@/lib/format";
import { cn } from "@/lib/utils";

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function RuleFunnelStrip({ id, demo }: { id: number; demo: boolean }) {
  const q = useRuleFunnel(demo ? undefined : id);
  const f: RuleFunnel | undefined = demo ? demoFunnel(id) : q.data;
  if (!demo && q.isError) return <p className="border-t border-white/15 px-5 py-4 text-caption text-white/65">Could not load how far people got. Reload to try again</p>;
  const first = f?.steps[0]?.count || 0;
  return (
    <div className="border-t border-white/15 px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-ui font-medium text-white">How far people get</h3>
        <span className="text-caption text-white/65">{f?.since ? `People since ${day(f.since)}` : ""}</span>
      </div>
      {!f ? <div className="mt-3 h-12 rounded-lg bg-white/8" />
        : !f.since || !first ? <p className="mt-1 text-caption text-white/65">Counting starts with the next message this rule sends</p>
        : (
          <ol className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
            {f.steps.map((s, i) => {
              const share = Math.min(100, (s.count / first) * 100);
              return (
                <li key={s.key} className="min-w-0">
                  <div className="truncate text-caption text-white/65">{s.label}</div>
                  <div className="mt-0.5 text-lead font-medium text-white tnum">{compact(s.count)}{i > 0 && s.count <= first && <span className="ml-1.5 text-caption font-normal text-white/65">{s.pct_of_first}%</span>}</div>
                  <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-white/15"><span className={cn("block h-full rounded-full", i === 0 ? "bg-white" : "bg-white/75")} style={{ width: `${share}%` }} /></div>
                </li>
              );
            })}
          </ol>
        )}
    </div>
  );
}
