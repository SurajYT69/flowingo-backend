"use client";
/* Which time the page is about. It lives in the address (?range=7, ?range=last-month, ?compare=0), so a refresh or a shared link keeps it. */
import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { prevMonth } from "@/lib/clients";
import { istDay, shortDate } from "@/lib/format";

/** `month` (YYYY-MM) for months, else the last `days` days. */
export interface Period { key: string; label: string; span: string; days: number; month?: string }

export const monthWord = (m: string) => new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long" });
/** The Indian day `n` days before `day`. */
export const daysBefore = (day: string, n: number) => new Date(+new Date(day + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);

function periods(today = istDay()): Period[] {
  const month = today.slice(0, 7), last = prevMonth(month);
  return [
    ...[7, 14, 30, 90].map((days) => ({ key: String(days), label: `Last ${days} days`, span: `${shortDate(daysBefore(today, days - 1))} to ${shortDate(today)}`, days })),
    { key: "this-month", label: "This month", span: `${monthWord(month)} until now`, days: 0, month },
    { key: "last-month", label: "Last month", span: monthWord(last), days: 0, month: last },
  ];
}

export function usePeriod() {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const all = periods();
  const period = all.find((p) => p.key === sp.get("range")) || all[2];
  const compare = sp.get("compare") !== "0";
  const set = useCallback((next: { range?: string; compare?: boolean }) => {
    const p = new URLSearchParams(sp.toString());
    if (next.range) { if (next.range === "30") p.delete("range"); else p.set("range", next.range); }
    if (next.compare != null) { if (next.compare) p.delete("compare"); else p.set("compare", "0"); }
    router.replace(path + (p.size ? "?" + p : ""), { scroll: false });
  }, [sp, router, path]);
  return { period, all, compare, set };
}

export function PeriodMenu({ period, all, compare, set }: ReturnType<typeof usePeriod>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Time: ${period.label}`} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-card pl-4 pr-3.5 text-body text-ink-2 outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring">
        {period.label}<ChevronDown className="size-4.5 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuRadioGroup value={period.key} onValueChange={(range) => set({ range })}>
          {all.map((p) => (
            <DropdownMenuRadioItem key={p.key} value={p.key} closeOnClick className="min-h-13">
              <span><span className="block text-body text-ink">{p.label}</span><span className="block text-caption text-muted-foreground tnum">{p.span}</span></span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={compare} onCheckedChange={(v) => set({ compare: v })} className="min-h-13 text-body">Compare with the time before</DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
