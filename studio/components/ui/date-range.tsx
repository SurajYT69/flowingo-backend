"use client";
/* DateRange (dashboard-design: date range picker + comparison period).
   Deviation, on purpose: presets only (7 / 14 / 30 days), no free calendar. Meta returns account insights in
   windows of at most 30 days, so a calendar would offer ranges we can't fill honestly.
   State lives in the URL (?range=30&compare=0) so a refresh or a shared link keeps the view. Compare is on by default. */
import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { Popover } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type RangeDays = 7 | 14 | 30;
const PRESETS: RangeDays[] = [7, 14, 30];

export function useRange() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const raw = Number(sp.get("range"));
  const days: RangeDays = (PRESETS as number[]).includes(raw) ? (raw as RangeDays) : 30;
  const compare = sp.get("compare") !== "0";
  const set = useCallback((next: { days?: RangeDays; compare?: boolean }) => {
    const p = new URLSearchParams(sp.toString());
    const d = next.days ?? days;
    const c = next.compare ?? compare;
    if (d === 30) p.delete("range"); else p.set("range", String(d));
    if (c) p.delete("compare"); else p.set("compare", "0");
    const qs = p.toString();
    router.replace(path + (qs ? "?" + qs : ""), { scroll: false });
  }, [sp, router, path, days, compare]);
  return { days, compare, set };
}

const span = (days: number) => {
  const end = new Date(Date.now() - 864e5);
  const start = new Date(end.getTime() - (days - 1) * 864e5);
  const f = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return `${f(start)} – ${f(end)}`;
};

export function DateRange({ days, compare, onChange }: { days: RangeDays; compare: boolean; onChange: (n: { days?: RangeDays; compare?: boolean }) => void }) {
  return (
    <Popover
      align="end"
      className="w-64 p-1.5"
      trigger={
        <button type="button" className="inline-flex h-8 items-center gap-2 rounded-full border border-line-strong bg-card px-3 text-ui font-medium text-ink transition-colors hover:bg-soft">
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
          <span className="tnum">Last {days} days</span>
          {compare && <span className="hidden text-muted-foreground sm:inline">· vs previous</span>}
          <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
        </button>
      }
    >
      <div role="radiogroup" aria-label="Date range">
        {PRESETS.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={d === days} onClick={() => onChange({ days: d })}
            className={cn("flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-ui transition-colors hover:bg-soft", d === days && "bg-brand-soft")}>
            <span>
              <span className="block font-medium text-ink">Last {d} days</span>
              <span className="block text-caption text-muted-foreground tnum">{span(d)}</span>
            </span>
            {d === days && <Check className="size-4 text-brand" />}
          </button>
        ))}
      </div>
      <div className="my-1.5 border-t border-line" />
      <button type="button" role="switch" aria-checked={compare} onClick={() => onChange({ compare: !compare })}
        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-ui hover:bg-soft">
        <span>
          <span className="block font-medium text-ink">Compare</span>
          <span className="block text-caption text-muted-foreground tnum">Previous {days} days</span>
        </span>
        <span className={cn("relative h-5 w-9 rounded-full transition-colors", compare ? "bg-brand" : "bg-line-strong")}>
          <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]", compare ? "left-[18px]" : "left-0.5")} />
        </span>
      </button>
    </Popover>
  );
}
