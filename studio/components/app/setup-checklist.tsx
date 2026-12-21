"use client";
/* SetupChecklist: the four steps a new workspace needs before Home has anything to watch.
   Replaces "Needs you" on Home until every step is done. */
import Link from "next/link";
import { Check } from "lucide-react";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export interface SetupStep { key: string; label: string; done: boolean; href: string; action: string }

export function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done)?.key;
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-brand" style={{ width: `${(done / steps.length) * 100}%` }} /></span>
        <span className="text-caption text-muted-foreground tnum">{done} of {steps.length}</span>
      </div>
      <ol className="divide-y divide-line">
        {steps.map((s, i) => (
          <li key={s.key} className="flex items-center gap-3 py-3">
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-caption font-medium tnum", s.done ? "bg-brand text-white" : s.key === next ? "border border-brand text-brand-ink" : "border border-line-strong text-muted-foreground")}>
              {s.done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn("min-w-0 flex-1 text-ui", s.done ? "text-muted-foreground line-through decoration-line-strong" : "font-medium text-ink")}>{s.label}</span>
            {!s.done && <Link href={s.href} className={cn(s.key === next ? btn.primary : btn.secondary, btn.sm, "shrink-0")}>{s.action}</Link>}
          </li>
        ))}
      </ol>
    </div>
  );
}
