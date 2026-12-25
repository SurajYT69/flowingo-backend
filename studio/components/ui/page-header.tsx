"use client";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { btn } from "@/components/ui/kit";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface MoreAction { label: string; icon?: React.ElementType; onClick?: () => void; href?: string; download?: boolean; disabled?: boolean }

/**
 * Page title row. `children` = the main actions (always visible). `more` = secondary actions:
 * inline ghost buttons where there is room (xl up), one "⋯" menu below that, so the header never piles up or runs off a tablet.
 */
export function PageHeader({ title, sub, badge, children, more, className }: { title: React.ReactNode; sub?: React.ReactNode; badge?: React.ReactNode; children?: React.ReactNode; more?: MoreAction[]; className?: string }) {
  const extra = (more || []).filter(Boolean);
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3 [:not(.space-y-5,.space-y-6)>&]:mb-6 md:[:not(.space-y-5,.space-y-6)>&]:mb-7", className)}>
      <div className="min-w-0">
        <h1 className="flex items-center gap-2.5 text-head font-semibold tracking-[-0.03em] text-ink md:text-h1">{title}{badge}</h1>
        {sub && <p className="mt-1.5 max-w-[62ch] text-body text-muted-foreground">{sub}</p>}
      </div>
      {(children || extra.length > 0) && (
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {extra.length > 0 && (
            <>
              <div className="hidden items-center gap-1 xl:flex">
                {extra.map((a) => a.href
                  ? <Link key={a.label} href={a.href} prefetch={a.href.startsWith("/api/") ? false : undefined} download={a.download} className={btn.ghost}>{a.icon && <a.icon />}{a.label}</Link>
                  : <button key={a.label} type="button" className={btn.ghost} onClick={a.onClick} disabled={a.disabled}>{a.icon && <a.icon />}{a.label}</button>)}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger className={cn(btn.secondary, "h-13 w-13 px-0 md:h-12 md:w-12 xl:hidden")} aria-label="More actions"><MoreHorizontal /></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  {extra.map((a) => (
                    <DropdownMenuItem key={a.label} disabled={a.disabled} onClick={() => { if (a.href) location.href = a.href; else a.onClick?.(); }}>
                      {a.icon && <a.icon />}{a.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
          {children}
        </div>
      )}
    </header>
  );
}

