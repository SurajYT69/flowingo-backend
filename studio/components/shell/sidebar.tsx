"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NAV, type NavKey } from "./nav";
import { setPalette } from "./palette";
import { useAllCreators, useCampaigns, useLists, usePipeline, useSuggestions } from "@/lib/queries";
import { ago } from "@/lib/format";
import { cn } from "@/lib/utils";

export function useCounts(): Partial<Record<NavKey, number>> {
  const c = useAllCreators(), s = useSuggestions(), l = useLists(), p = usePipeline(), k = useCampaigns();
  return { creators: c.data?.results.length, suggestions: s.data?.length, lists: l.data?.length, pipeline: p.data?.items.length, campaigns: k.data?.length };
}

export function Sidebar() {
  const path = usePathname();
  const counts = useCounts();
  const all = useAllCreators();
  const latest = all.data?.results.map((r) => r.fetched_at).sort().at(-1);
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-7 border-r border-line bg-[linear-gradient(180deg,#F7F7F8_0%,#FAFAFA_100%)] px-3 py-5 md:flex print:hidden">
      <Link href="/" className="flex h-8 items-center px-2.5" aria-label="Flowingo home"><Logo /></Link>

      <button type="button" onClick={() => setPalette(true)} className="group flex h-9 items-center gap-2 rounded-md border border-line bg-white px-2.5 text-[13px] text-muted-foreground shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-sm">
        <Search className="size-3.5" aria-hidden /> Jump to…
        <kbd className="ml-auto rounded-[5px] border border-line bg-surface-2 px-1.5 font-mono text-[11px] leading-[18px] text-muted-foreground">Ctrl K</kbd>
      </button>

      {NAV.map((g) => (
        <nav key={g.label} aria-label={g.label}>
          <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{g.label}</div>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const on = it.match(path);
              const n = it.count ? counts[it.count] : undefined;
              return (
                <li key={it.href}>
                  <Link href={it.href} aria-current={on ? "page" : undefined}
                    className={cn("relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors duration-150", on ? "text-ink" : "text-ink-2 hover:bg-black/[.035] hover:text-ink")}>
                    {on && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgb(0_0_0/.05),0_0_0_1px_var(--line)]" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
                    <it.icon className="relative size-4 shrink-0" strokeWidth={1.6} aria-hidden />
                    <span className="relative">{it.label}</span>
                    {!!n && <span className="relative ml-auto font-mono text-[11px] text-muted-foreground tnum">{n}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ))}

      <div className="mt-auto border-t border-line px-2.5 pt-3 text-[12px] leading-[18px] text-muted-foreground">
        Instagram Business Discovery
        <div className="flex items-center gap-1.5 text-ink-2">
          <span className={cn("size-1.5 rounded-full", all.isError ? "bg-bad" : "bg-good")} aria-hidden />
          {all.isError ? "server.py not reachable" : latest ? "Synced " + ago(latest) : "Loading…"}
        </div>
      </div>
    </aside>
  );
}
