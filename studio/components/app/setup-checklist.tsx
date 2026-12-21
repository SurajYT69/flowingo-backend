"use client";
/* SetupChecklist: the steps a new workspace needs before Home has anything to watch.
   Done steps fold into one quiet line; only what is left gets a row, and only the next step gets the primary button. */
import Link from "next/link";
import { Check } from "lucide-react";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export interface SetupStep { key: string; label: string; done: boolean; href: string; action: string }

export function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done);
  const left = steps.filter((s) => !s.done);
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="flex h-[3px] flex-1 gap-1">
          {steps.map((s) => <span key={s.key} className={cn("h-full flex-1 rounded-full transition-colors", s.done ? "bg-brand" : "bg-soft")} />)}
        </span>
        <span className="text-caption text-muted-foreground tnum">{done.length} of {steps.length}</span>
      </div>
      {done.length > 0 && (
        <div className="mt-3 flex items-start gap-2 text-caption text-muted-foreground">
          <Check className="mt-px size-3.5 shrink-0 text-brand" />
          <span>{done.map((s) => s.label).join(" · ")}</span>
        </div>
      )}
      <ol className="mt-2 divide-y divide-line">
        {left.map((s, i) => (
          <li key={s.key} className="flex items-center gap-3 py-3">
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-caption font-medium tnum", i === 0 ? "border border-brand text-brand-ink" : "border border-line-strong text-muted-foreground")}>
              {steps.indexOf(s) + 1}
            </span>
            <span className="min-w-0 flex-1 text-ui font-medium text-ink">{s.label}</span>
            <Link href={s.href} className={cn(i === 0 ? btn.primary : btn.secondary, btn.sm, "shrink-0")}>{s.action}</Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
