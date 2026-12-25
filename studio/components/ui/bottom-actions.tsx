"use client";
/* The main action on a phone sits at the bottom, near the thumb. Both parts exist on phones only; on wider screens the same action stands in the page header. */
import Link from "next/link";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

/** One floating main button above the bottom bar, for list screens ("New post"). */
export function Fab({ icon: Icon, children, onClick, href }: { icon?: React.ElementType; children: React.ReactNode; onClick?: () => void; href?: string }) {
  const cls = cn(btn.primary, "fixed bottom-[calc(92px+env(safe-area-inset-bottom))] right-4 z-30 h-14 rounded-2xl px-5 text-lead shadow-[0_8px_24px_rgb(15_33_137/.32)] md:hidden print:hidden");
  const inner = <>{Icon && <Icon />}{children}</>;
  return href ? <Link href={href} data-fab className={cls}>{inner}</Link> : <button type="button" data-fab className={cls} onClick={onClick}>{inner}</button>;
}

/** A bar with one or two buttons that replaces the bottom bar on screens for one thing (a creator, a report). Put the main button last with `flex-1`. */
export function BottomActions({ children }: { children: React.ReactNode }) {
  return (
    <div data-bottom-actions className="fixed inset-x-0 bottom-0 z-40 flex gap-2.5 border-t border-line bg-card px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 md:hidden print:hidden">{children}</div>
  );
}
