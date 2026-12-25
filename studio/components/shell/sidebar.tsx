"use client";
/* The menu on tablets and laptops. Laptop: names beside icons, the account on top, search under it, so pages need no top bar.
   Tablet (and a folded laptop menu): a narrow rail with the name under each icon. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AccountSwitch } from "./account-switch";
import { useCounts } from "./counts";
import { MAIN, OTHER, SETTINGS, type NavItem } from "./nav";
import { setPalette } from "./palette";
import { toggleSidebar, useSidebarCollapsed } from "./shortcuts";
import { Tip } from "@/components/ui/tooltip";
import { useHasClients } from "@/lib/v2";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const folded = useSidebarCollapsed();
  const clients = useHasClients();
  const counts = useCounts();
  const path = usePathname();
  const other = OTHER.filter((i) => clients || !i.clients);
  // Without clients, the monthly report and a profile check belong to Results.
  const here = (it: NavItem) => it.match(path) || (it.key === "results" && !clients && OTHER.some((o) => o.clients && o.match(path)));

  const row = (it: NavItem) => {
    const on = here(it), n = it.count && counts[it.count];
    return (
      <li key={it.key}>
        <Link href={it.href} aria-current={on ? "page" : undefined}
          className={cn("flex h-11.5 items-center gap-3 rounded-lg px-3 text-body outline-none transition-colors active:scale-[.99] focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-2 hover:bg-soft hover:text-ink")}>
          <it.icon className={cn("size-5 shrink-0", on ? "text-brand" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 flex-1 truncate">{it.label}</span>
          {!!n && <span className="text-caption font-medium text-warn tnum"><span className="sr-only">, </span>{n}<span className="sr-only">{it.key === "home" ? " to do" : " waiting"}</span></span>}
        </Link>
      </li>
    );
  };
  const tile = (it: NavItem) => {
    const on = here(it), n = it.count && counts[it.count];
    return (
      <li key={it.key}>
        <Link href={it.href} aria-current={on ? "page" : undefined}
          className={cn("relative flex h-15 w-19 flex-col items-center justify-center gap-1 rounded-xl text-micro outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-2 hover:bg-soft hover:text-ink")}>
          <it.icon className={cn("size-6 shrink-0", on ? "text-brand" : "text-muted-foreground")} strokeWidth={1.6} aria-hidden />
          <span>{it.short || it.label}</span>
          {!!n && it.key === "messages" && <span className="absolute left-1/2 top-1 ml-1 min-w-5 rounded-full bg-bad px-1.5 text-center text-micro font-medium leading-5 text-white tnum">{n}<span className="sr-only"> waiting</span></span>}
        </Link>
      </li>
    );
  };

  return (
    <>
      <aside className={cn("sticky top-0 hidden h-dvh w-62 shrink-0 flex-col overflow-y-auto border-r border-line bg-card/55 px-3.5 pb-3.5 print:hidden", !folded && "lg:flex")}>
        <div className="flex h-16 shrink-0 items-center justify-between pl-3">
          <Link href="/" aria-label="Flowingo, home"><Logo /></Link>
          <Tip content="Fold the menu ([)" side="right">
            <button type="button" onClick={toggleSidebar} aria-label="Fold the menu" className="grid size-11 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"><PanelLeftClose className="size-4.5" /></button>
          </Tip>
        </div>
        <AccountSwitch look="card" />
        <button type="button" onClick={() => setPalette(true)} className="mb-1 flex h-11.5 shrink-0 items-center gap-3 rounded-lg px-3 text-body text-muted-foreground outline-none transition-colors hover:bg-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring">
          <Search className="size-5" strokeWidth={1.75} aria-hidden />Search<kbd aria-hidden className="ml-auto rounded-md border border-line px-1.5 py-0.5 font-sans text-micro">Ctrl K</kbd>
        </button>
        <nav aria-label="Main"><ul className="space-y-0.5">{MAIN.map(row)}</ul></nav>
        <div className="mx-3 my-3 border-t border-line" />
        <nav aria-label="More"><ul className="space-y-0.5">{other.map(row)}</ul></nav>
        <nav aria-label="Settings" className="mt-auto pt-3"><ul>{row(SETTINGS)}</ul></nav>
      </aside>

      <aside className={cn("sticky top-0 hidden h-dvh w-23 shrink-0 flex-col items-center overflow-y-auto border-r border-line bg-card/55 py-3 md:flex print:hidden", folded ? "lg:flex" : "lg:hidden")}>
        <Link href="/" aria-label="Flowingo, home" className="mb-2 grid size-11 place-items-center"><img src="/brand/flowingo-symbol-small.svg" alt="" width={28} height={28} className="size-7" /></Link>
        <AccountSwitch look="rail" />
        <nav aria-label="Main" className="mt-2"><ul className="space-y-1">{MAIN.map(tile)}</ul></nav>
        <div className="my-2 w-11 border-t border-line" />
        <nav aria-label="More"><ul className="space-y-1">{other.map(tile)}</ul></nav>
        <div className="mt-auto space-y-1 pt-2">
          <button type="button" onClick={() => setPalette(true)} className="flex h-15 w-19 flex-col items-center justify-center gap-1 rounded-xl text-micro text-ink-2 outline-none transition-colors hover:bg-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"><Search className="size-6 text-muted-foreground" strokeWidth={1.6} aria-hidden />Search</button>
          <nav aria-label="Settings"><ul>{tile(SETTINGS)}</ul></nav>
          <button type="button" onClick={toggleSidebar} aria-label="Open the menu" className="mx-auto hidden size-11 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring lg:grid"><PanelLeftOpen className="size-4.5" /></button>
        </div>
      </aside>
    </>
  );
}
