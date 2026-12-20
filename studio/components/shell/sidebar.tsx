"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NAV, type NavKey } from "./nav";
import { toggleSidebar, useSidebarCollapsed } from "./shortcuts";
import { useAttention, useDemo, useMe } from "@/lib/v2";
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
  };
}

export function Sidebar() {
  const path = usePathname();
  const collapsed = useSidebarCollapsed();
  const counts = useCounts();
  const me = useMe();
  const userName = me.data?.user?.name || "Owner";
  const userRole = me.data?.workspace?.role || me.data?.role || "owner";

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto border-r border-line bg-page py-4 md:flex print:hidden",
        collapsed ? "w-16 items-center px-2" : "w-[232px] px-3"
      )}
    >
      <div className={cn("flex h-9 items-center", collapsed ? "justify-center" : "justify-between px-2")}>
        <Link href="/" className="flex items-center" aria-label="Flowingo home">
          {collapsed ? (
            <img src="/brand/flowingo-symbol-small.svg" alt="Flowingo" className="size-6" width={24} height={24} />
          ) : (
            <Logo />
          )}
        </Link>
        {!collapsed && (
          <Tip content="Collapse sidebar ([)" side="right">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-soft hover:text-ink"
            >
              <PanelLeftClose className="size-4" />
            </button>
          </Tip>
        )}
      </div>

      {collapsed && (
        <Tip content="Expand sidebar ([)" side="right">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            className="grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-soft hover:text-ink"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        </Tip>
      )}

      {NAV.map((g, gi) => (
        <nav key={g.label || gi} aria-label={g.label || "Primary"} className={cn("w-full", gi > 0 && !g.label && "border-t border-line pt-3")}>
          {g.label && !collapsed && <div className="px-2.5 pb-1.5 text-caption font-medium text-muted-foreground">{g.label}</div>}
          {g.label && collapsed && <div className="mx-2 mb-2 border-t border-line" />}
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const on = it.match(path);
              const n = it.count ? counts[it.count] : undefined;
              const linkEl = (
                <Link
                  href={it.href}
                  aria-current={on ? "page" : undefined}
                  aria-label={collapsed ? it.label : undefined}
                  className={cn(
                    "relative flex h-9 items-center rounded-md text-body transition-colors duration-150",
                    collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
                    on ? "bg-card font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/.04),0_0_0_1px_var(--line)]" : "text-ink-2 hover:bg-soft hover:text-ink"
                  )}
                >
                  <it.icon className={cn("size-4 shrink-0", on && "text-brand")} strokeWidth={1.5} aria-hidden />
                  {!collapsed && <span className="truncate">{it.label}</span>}
                  {!collapsed && !!n && (
                    <span className="ml-auto rounded-full bg-warn/15 px-1.5 py-0.5 font-mono text-micro font-medium text-warn tnum">
                      {n}
                    </span>
                  )}
                  {collapsed && !!n && (
                    <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-warn" aria-label={`${n} waiting`} />
                  )}
                </Link>
              );

              return (
                <li key={it.href}>
                  {collapsed ? (
                    <Tip content={n ? `${it.label} (${n})` : it.label} side="right">
                      {linkEl}
                    </Tip>
                  ) : (
                    linkEl
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      ))}

      <div className={cn("mt-auto flex w-full items-center border-t border-line pt-3", collapsed ? "justify-center px-0" : "gap-2.5 px-2")}>
        {me.data?.user?.avatar ? (
          <img src={me.data.user.avatar} alt="" className="size-7 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-soft text-caption font-medium text-ink">
            {userName.slice(0, 1).toUpperCase()}
          </span>
        )}
        {!collapsed && (
          <div className="min-w-0 text-caption leading-4">
            <div className="truncate font-medium text-ink">{userName}</div>
            <div className="truncate capitalize text-muted-foreground">{userRole}</div>
          </div>
        )}
      </div>
    </aside>
  );
}
