"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, CalendarDays, ClipboardCheck, Columns3, Compass, FileText, Flag, Globe, Grid2X2, House, ListChecks, MessageCircle, Settings, Swords, X } from "lucide-react";
import { useCounts } from "./sidebar";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
  { href: "/analytics/", label: "Analytics", icon: BarChart3, match: (p: string) => p.startsWith("/analytics") || p.startsWith("/account") },
  { href: "/planner/", label: "Planner", icon: CalendarDays, match: (p: string) => p.startsWith("/planner") },
  { href: "/automations/", label: "Messages", icon: MessageCircle, match: (p: string) => p.startsWith("/automations") },
];

const MORE_ITEMS = [
  { href: "/competitors/", label: "Competitors", icon: Swords, match: (p: string) => p.startsWith("/competitors") },
  { href: "/bio/", label: "Link in bio", icon: Globe, match: (p: string) => p.startsWith("/bio") },
  { href: "/audits/", label: "Audits", icon: ClipboardCheck, match: (p: string) => p.startsWith("/audits") },
  { href: "/reports/", label: "Reports", icon: FileText, match: (p: string) => p.startsWith("/reports") },
  { href: "/discover/", label: "Discover", icon: Compass, match: (p: string) => p.startsWith("/discover") || p.startsWith("/creator") || p.startsWith("/suggestions") || p.startsWith("/add") },
  { href: "/lists/", label: "Shortlists", icon: ListChecks, match: (p: string) => p.startsWith("/lists") },
  { href: "/pipeline/", label: "Pipeline", icon: Columns3, match: (p: string) => p.startsWith("/pipeline") },
  { href: "/campaigns/", label: "Campaigns", icon: Flag, match: (p: string) => p.startsWith("/campaigns") },
  { href: "/settings/", label: "Settings", icon: Settings, match: (p: string) => p.startsWith("/settings") },
];

export function MobileBar() {
  const path = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === path;
  const counts = useCounts();
  const moreActive = MORE_ITEMS.some((it) => it.match(path));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenPath(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:hidden print:hidden">
      {open && (
        <>
          <div
            aria-hidden
            onClick={() => setOpenPath(null)}
            className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[1px]"
          />
          <div
            role="dialog"
            aria-label="More pages"
            className="fixed inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom))] z-50 rounded-2xl border border-line bg-card p-3 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-caption font-medium text-muted-foreground">More</span>
              <button
                type="button"
                onClick={() => setOpenPath(null)}
                aria-label="Close menu"
                className="grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-soft hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {MORE_ITEMS.map((it) => {
                const on = it.match(path);
                const alertCount = it.href === "/competitors/" ? counts.alerts : undefined;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={() => setOpenPath(null)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-center text-caption transition-colors",
                      on ? "bg-brand-soft font-medium text-brand-ink" : "bg-soft/70 text-ink-2 hover:bg-soft hover:text-ink"
                    )}
                  >
                    <it.icon className={cn("size-5", on && "text-brand")} strokeWidth={1.5} aria-hidden />
                    <span className="truncate">{it.label}</span>
                    {!!alertCount && (
                      <span className="absolute right-2 top-2 min-w-4 rounded-full bg-warn px-1 text-center text-micro font-medium leading-4 text-white tnum">
                        {alertCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </>
      )}

      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <div className="grid h-14 grid-cols-5">
          {PRIMARY.map((it) => {
            const on = it.match(path);
            const reviewCount = it.href === "/planner/" ? counts.review : it.href === "/automations/" ? counts.messages : undefined;
            const urgent = it.href === "/automations/";
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-micro transition-colors",
                  on ? "font-medium text-brand-ink" : "text-muted-foreground hover:text-ink"
                )}
              >
                {on && <motion.span layoutId="tab-active" aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand" transition={{ type: "spring", stiffness: 520, damping: 42 }} />}
                <it.icon className={cn("size-5", on && "text-brand")} strokeWidth={1.75} aria-hidden />
                <span>{it.label}</span>
                {!!reviewCount && (
                  <span className={cn("absolute left-1/2 top-1 ml-1.5 min-w-4 rounded-full px-1 text-center text-micro font-medium leading-4 text-white tnum", urgent ? "bg-bad" : "bg-warn")}>
                    {reviewCount}
                  </span>
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpenPath((v) => (v === path ? null : path))}
            aria-expanded={open}
            aria-label="More pages"
            className={cn(
              "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-micro transition-colors",
              open || moreActive ? "font-medium text-brand-ink" : "text-muted-foreground hover:text-ink"
            )}
          >
            <Grid2X2 className={cn("size-5", (open || moreActive) && "text-brand")} strokeWidth={1.5} aria-hidden />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
