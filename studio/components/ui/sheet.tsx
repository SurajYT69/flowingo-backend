"use client";
/* Sheet: one panel for anything that opens over a page (a post, a competitor, a filter).
   Phones: full height, the footer with the main button always in reach. From md up: a panel on the right.
   Escape, a tap outside and focus are handled by Base UI. `onClose` may refuse by not changing `open`. */
import { Dialog as D } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export function Sheet({ open, onClose, title, sub, aside, children, footer, wide, className }: {
  open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; className?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <D.Portal>
        <D.Backdrop className="fixed inset-0 z-50 bg-ink/30 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <D.Popup className={cn("fixed inset-0 z-50 flex flex-col bg-card outline-none transition-transform duration-300 ease-(--ease-out) data-[ending-style]:translate-y-8 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-8 data-[starting-style]:opacity-0",
          "md:left-auto md:w-full md:border-l md:border-line md:shadow-lg md:data-[ending-style]:translate-x-8 md:data-[ending-style]:translate-y-0 md:data-[starting-style]:translate-x-8 md:data-[starting-style]:translate-y-0", wide ? "md:max-w-[720px]" : "md:max-w-[540px]", className)}>
          <header className="flex shrink-0 items-start gap-3 border-b border-line py-3 pl-4 pr-2 md:pl-6 md:pr-3">
            <div className="min-w-0 flex-1 py-2">
              <D.Title className="text-title font-semibold tracking-[-0.015em] text-ink">{title}</D.Title>
              {sub && <D.Description className="mt-0.5 text-ui text-muted-foreground">{sub}</D.Description>}
            </div>
            {aside}
            <D.Close className={btn.icon} aria-label="Close"><X /></D.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 md:px-6">{children}</div>
          {footer && <footer className="flex shrink-0 flex-wrap items-center gap-2.5 border-t border-line bg-card px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 md:px-6 md:pb-4">{footer}</footer>}
        </D.Popup>
      </D.Portal>
    </D.Root>
  );
}
