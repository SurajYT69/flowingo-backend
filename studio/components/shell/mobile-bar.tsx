"use client";
/* Phones: the account on top, five places at the bottom. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import { useSyncExternalStore } from "react";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { AccountSwitch } from "./account-switch";
import { useCounts } from "./counts";
import { MAIN, OTHER, SETTINGS } from "./nav";
import { useHasClients } from "@/lib/v2";
import { cn } from "@/lib/utils";

export function MobileTop() {
  return (
    <header className="sticky top-0 z-30 flex min-h-15 items-center justify-between gap-2 bg-page/92 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden print:hidden">
      <div id="fg-mobile-top" className="peer flex min-w-0 flex-1 items-center justify-between gap-2 empty:hidden" />
      <div className="min-w-0 peer-[:not(:empty)]:hidden"><AccountSwitch look="line" /></div>
      <div id="fg-mobile-tool" className="flex shrink-0 items-center gap-1 peer-[:not(:empty)]:hidden" />
    </header>
  );
}

const noop = () => () => {};
/** On a page for one thing (a creator, a report), the phone's top row shows the way back instead of the account. */
export function MobileBack({ href, label, onClick, children }: { href: string; label: string; onClick?: (e: React.MouseEvent) => void; children?: React.ReactNode }) {
  const el = useSyncExternalStore(noop, () => document.getElementById("fg-mobile-top"), () => null);
  if (!el) return null;
  return createPortal(<>
    <Link href={href} onClick={onClick} className="-ml-2 flex h-11 min-w-0 items-center gap-2 rounded-lg px-2 text-body text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft className="size-5.5 shrink-0 text-ink" aria-hidden /><span className="truncate">{label}</span></Link>
    {children && <span className="flex shrink-0 items-center gap-1">{children}</span>}
  </>, el);
}

/** One tool of the page (search, filter, calendar) at the top right on phones, beside the account. */
export function MobileTool({ children }: { children: React.ReactNode }) {
  const el = useSyncExternalStore(noop, () => document.getElementById("fg-mobile-tool"), () => null);
  return el ? createPortal(children, el) : null;
}

export function MobileBar() {
  const path = usePathname();
  const counts = useCounts();
  const clients = useHasClients();
  const inClients = OTHER.some((o) => o.clients && o.match(path)); // without clients, the monthly report and a profile check belong to Results
  const inMore = path.startsWith("/more") || [...OTHER, SETTINGS].some((i) => i.match(path) && (clients || !i.clients));
  const cell = "relative flex h-full flex-col items-center justify-center gap-1 text-micro outline-none transition-colors focus-visible:bg-soft";
  return (
    <nav aria-label="Main" data-mobile-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      <div className="grid h-18 grid-cols-5">
        {MAIN.map((it) => {
          const on = it.match(path) || (it.key === "results" && !clients && inClients), n = it.key === "messages" ? counts.messages : undefined;
          return (
            <Link key={it.key} href={it.href} aria-current={on ? "page" : undefined} className={cn(cell, on ? "font-medium text-brand" : "text-muted-foreground")}>
              <it.icon className="size-6" strokeWidth={1.75} aria-hidden />
              <span>{it.label}</span>
              {!!n && <span className="absolute left-1/2 top-1.5 ml-1.5 min-w-5 rounded-full bg-bad px-1.5 text-center text-micro font-medium leading-5 text-white tnum">{n > 99 ? "99+" : n}<span className="sr-only"> waiting</span></span>}
            </Link>
          );
        })}
        <Link href="/more/" aria-current={path.startsWith("/more") ? "page" : undefined} className={cn(cell, inMore ? "font-medium text-brand" : "text-muted-foreground")}><LayoutGrid className="size-6" strokeWidth={1.75} aria-hidden /><span>More</span></Link>
      </div>
    </nav>
  );
}
