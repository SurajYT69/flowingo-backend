"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { ChevronsUpDown, Search } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NAV, type NavKey } from "./nav";
import { setPalette } from "./palette";
import { useAllCreators, useCampaigns, useLists, usePipeline, useSuggestions } from "@/lib/queries";
import { useAlerts, useMe, usePlan, useRules, isoDay, addDays } from "@/lib/v2";
import { cn } from "@/lib/utils";

export function useCounts(): Partial<Record<NavKey, number>> {
  const c = useAllCreators(), s = useSuggestions(), l = useLists(), p = usePipeline(), k = useCampaigns();
  const today = new Date();
  const plan = usePlan(isoDay(addDays(today, -7)), isoDay(addDays(today, 60)));
  const alerts = useAlerts(), rules = useRules();
  return {
    creators: c.data?.results.length, suggestions: s.data?.length, lists: l.data?.length, pipeline: p.data?.items.length, campaigns: k.data?.length,
    review: plan.data?.counts.in_review, alerts: alerts.data?.alerts.filter((a) => !a.seen_at).length, rules: rules.data?.filter((r) => r.enabled).length,
  };
}

export function Sidebar() {
  const path = usePathname();
  const counts = useCounts();
  const me = useMe();
  const ws = me.data?.workspace;
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto border-r border-line bg-[linear-gradient(180deg,#F4F6FB_0%,#F7F8FC_100%)] px-3 py-5 md:flex print:hidden">
      <Link href="/" className="flex h-8 items-center px-2.5" aria-label="Flowingo home"><Logo /></Link>

      <Link href="/settings/" className="group flex items-center gap-2.5 rounded-xl border border-line bg-white p-2 shadow-xs transition-shadow hover:shadow-sm">
        <span className="grid size-8 place-items-center rounded-lg bg-[linear-gradient(135deg,#1B36D1,#0F2088)] font-display text-[13px] font-semibold text-white">{(ws?.name || "F").slice(0, 1)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{ws?.name || "Workspace"}</span>
          <span className="block truncate text-[11.5px] capitalize text-muted-foreground">{ws ? `${ws.persona || "team"} · ${ws.role}` : "Loading…"}</span>
        </span>
        <ChevronsUpDown className="size-3.5 text-faint" />
      </Link>

      <button type="button" onClick={() => setPalette(true)} className="group flex h-9 items-center gap-2 rounded-md border border-line bg-white px-2.5 text-[13px] text-muted-foreground shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-sm">
        <Search className="size-3.5" aria-hidden /> Jump to…
        <kbd className="ml-auto rounded-[5px] border border-line bg-surface-2 px-1.5 font-mono text-[11px] leading-[18px] text-muted-foreground">Ctrl K</kbd>
      </button>

      {NAV.map((g, gi) => (
        <nav key={g.label || gi} aria-label={g.label || "Home"}>
          {g.label && <div className="px-2.5 pb-1.5 text-[11.5px] font-medium text-faint">{g.label}</div>}
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const on = it.match(path);
              const n = it.count ? counts[it.count] : undefined;
              const dot = it.dot ? counts[it.dot] : 0;
              return (
                <li key={it.href}>
                  <Link href={it.href} aria-current={on ? "page" : undefined}
                    className={cn("relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors duration-150", on ? "text-ink" : "text-ink-2 hover:bg-black/[.035] hover:text-ink")}>
                    {on && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgb(0_0_0/.05),0_0_0_1px_var(--line)]" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
                    {on && <motion.span layoutId="nav-bar" className="absolute inset-y-1.5 -left-3 w-[3px] rounded-r-full bg-brand" />}
                    <it.icon className={cn("relative size-4 shrink-0", on && "text-brand")} strokeWidth={1.6} aria-hidden />
                    <span className="relative">{it.label}</span>
                    {!!dot && <span className="relative ml-auto size-1.5 rounded-full bg-brand" aria-label={`${dot} new`} />}
                    {!dot && !!n && <span className="relative ml-auto font-mono text-[11px] text-muted-foreground tnum">{n}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ))}

      <div className="mt-auto flex items-center gap-2.5 border-t border-line px-1.5 pt-3">
        {me.data?.user?.avatar ? <img src={me.data.user.avatar} alt="" className="size-7 rounded-full" /> : <span className="grid size-7 place-items-center rounded-full bg-surface-2 text-[12px] font-medium">{(me.data?.user?.name || "O").slice(0, 1)}</span>}
        <div className="min-w-0 text-[12px] leading-4">
          <div className="truncate font-medium text-ink">{me.data?.user?.name || "Owner"}</div>
          <div className="truncate text-muted-foreground">{me.data?.user?.email || "Signed in with the dashboard key"}</div>
        </div>
      </div>
    </aside>
  );
}
