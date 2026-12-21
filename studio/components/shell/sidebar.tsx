"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Roll } from "@/components/ui/roll";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NAV, type NavKey } from "./nav";
import { toggleSidebar, useSidebarCollapsed } from "./shortcuts";
import { useAttention, useDemo } from "@/lib/v2";
import { demoAttention } from "@/lib/demo";
import { Tip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function useCounts(): Partial<Record<NavKey, number>> {
  const demo = useDemo();
  const att = useAttention(!demo);
  const items = demo ? demoAttention.items : att.data?.items || [];
  return {
    review: items.find((i) => i.kind === "plan_stuck")?.count,
    alerts: items.find((i) => i.kind === "alerts_unseen")?.count,
    // Failed DMs and a paused or broken account are the most urgent things in the app: they show on Messages.
    messages: items.filter((i) => i.kind === "dm_failed" || i.kind === "account_paused" || i.kind === "account_problem").reduce((a, i) => a + (i.count || 1), 0) || undefined,
  };
}

const EASE = [0.22, 1, 0.36, 1] as const;
const SPRING = { type: "spring", stiffness: 520, damping: 42 } as const;

export function Sidebar() {
  const path = usePathname();
  const collapsed = useSidebarCollapsed();
  const counts = useCounts();
  const last = NAV.length - 1;
  // Items rise in once when the app loads; route changes never replay it (the sidebar stays mounted across pages).
  let idx = 0;

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 64 : 232 }}
      transition={{ duration: 0.28, ease: EASE }}
      className="sticky top-0 hidden h-dvh flex-col overflow-y-auto overflow-x-hidden border-r border-line bg-page md:flex print:hidden"
    >
      {/* Same 56px as the top bar, with its hairline, so the two read as one line. */}
      <div className={cn("flex h-14 w-full shrink-0 items-center border-b border-line", collapsed ? "justify-center" : "justify-between pl-5 pr-3")}>
        <AnimatePresence mode="popLayout" initial={false}>
          {collapsed ? (
            <motion.div key="c" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.2, ease: EASE }}>
              <Tip content="Expand sidebar ([)" side="right">
                <button type="button" onClick={toggleSidebar} aria-label="Expand sidebar"
                  className="group grid size-9 place-items-center rounded-md transition-colors hover:bg-soft">
                  <img src="/brand/flowingo-symbol-small.svg" alt="" className="size-6 transition-[opacity,transform] duration-200 group-hover:scale-75 group-hover:opacity-0" width={24} height={24} />
                  <PanelLeftOpen className="absolute size-4 text-muted-foreground opacity-0 transition-[opacity,transform] duration-200 group-hover:opacity-100" />
                </button>
              </Tip>
            </motion.div>
          ) : (
            <motion.div key="o" className="flex w-full items-center justify-between" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.22, ease: EASE }}>
              <Link href="/" className="flex items-center" aria-label="Flowingo home"><Logo /></Link>
              <Tip content="Collapse sidebar ([)" side="right">
                <button type="button" onClick={toggleSidebar} aria-label="Collapse sidebar"
                  className="group grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-soft hover:text-ink">
                  <PanelLeftClose className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
                </button>
              </Tip>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={cn("flex w-full flex-1 flex-col py-3 transition-[padding] duration-300", collapsed ? "px-2" : "px-3")}>
        {NAV.map((g, gi) => (
          <nav key={g.label || gi} aria-label={g.label || (gi === last ? "Settings" : "Primary")}
            className={cn("w-full", gi === last ? "mt-auto border-t border-line pt-3" : gi > 0 && "mt-6")}>
            {g.label && (
              <div className="relative h-7">
                <motion.div aria-hidden={collapsed} initial={false} animate={{ opacity: collapsed ? 0 : 1, x: collapsed ? -6 : 0 }} transition={{ duration: 0.2, ease: EASE }}
                  className="absolute inset-x-0 top-0 truncate px-2.5 text-caption font-medium text-muted-foreground">{g.label}</motion.div>
                <motion.div aria-hidden initial={false} animate={{ opacity: collapsed ? 1 : 0, scaleX: collapsed ? 1 : 0.3 }} transition={{ duration: 0.2, ease: EASE }}
                  className="absolute inset-x-2 top-2.5 border-t border-line" />
              </div>
            )}
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const on = it.match(path);
                const n = it.count ? counts[it.count] : undefined;
                const urgent = it.count === "messages";
                const i = idx++;
                const linkEl = (
                  <Link
                    href={it.href}
                    aria-current={on ? "page" : undefined}
                    aria-label={collapsed ? it.label : undefined}
                    className={cn(
                      "group relative flex h-9 items-center rounded-lg text-body outline-none transition-[color,background-color,transform] duration-150 active:scale-[.97] focus-visible:ring-2 focus-visible:ring-ring/50",
                      collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
                      on ? "font-medium text-brand-ink" : "text-ink-2 hover:bg-soft hover:text-ink"
                    )}
                  >
                    {/* One selection that slides between items: soft cobalt, with a cobalt edge that grows in. */}
                    {on && (
                      <motion.span layoutId="nav-active" aria-hidden transition={SPRING} className="absolute inset-0 z-0 rounded-lg bg-brand-soft">
                        {!collapsed && (
                          <motion.span key={it.href} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.08, duration: 0.3, ease: EASE }}
                            className="absolute inset-y-2 left-0 w-[3px] origin-center rounded-r-full bg-brand" />
                        )}
                      </motion.span>
                    )}
                    <it.icon
                      className={cn("relative z-[1] size-4 shrink-0 transition-[color,transform] duration-200 ease-out group-hover:-translate-y-px group-hover:scale-110",
                        on ? "text-brand" : "text-muted-foreground group-hover:text-ink")}
                      strokeWidth={1.75} aria-hidden />
                    <AnimatePresence initial={false}>
                      {!collapsed && (
                        <motion.span key="l" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }}
                          transition={{ duration: 0.2, delay: 0.06, ease: EASE }} className="relative z-[1] truncate">{it.label}</motion.span>
                      )}
                    </AnimatePresence>
                    <AnimatePresence initial={false}>
                      {!collapsed && !!n && (
                        <motion.span key="n" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={SPRING}
                          className={cn("relative z-[1] ml-auto flex items-center gap-1.5 text-caption font-medium tnum", urgent ? "text-bad" : "text-warn")}>
                          <span aria-hidden className="relative grid size-1.5 place-items-center">
                            {urgent && <motion.span key={n} className="absolute size-1.5 rounded-full bg-bad" initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 3.2, opacity: 0 }} transition={{ duration: 1.1, repeat: 1, ease: "easeOut" }} />}
                            <span className={cn("size-1.5 rounded-full", urgent ? "bg-bad" : "bg-warn")} />
                          </span>
                          <Roll>{n}</Roll>
                        </motion.span>
                      )}
                      {collapsed && !!n && (
                        <motion.span key="d" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={SPRING}
                          className={cn("absolute right-1.5 top-1.5 size-1.5 rounded-full", urgent ? "bg-bad" : "bg-warn")} aria-label={`${n} waiting`} />
                      )}
                    </AnimatePresence>
                  </Link>
                );
                return (
                  <motion.li key={it.href}
                    initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.04 + i * 0.035, duration: 0.32, ease: EASE }}>
                    {collapsed ? <Tip content={n ? `${it.label} (${n})` : it.label} side="right">{linkEl}</Tip> : linkEl}
                  </motion.li>
                );
              })}
            </ul>
          </nav>
        ))}
      </div>
    </motion.aside>
  );
}
