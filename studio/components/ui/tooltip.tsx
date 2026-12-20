"use client";
import { Tooltip as T } from "@base-ui/react/tooltip";
import { Popover as P } from "@base-ui/react/popover";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

const pop = "z-50 max-w-[280px] origin-(--transform-origin) rounded-lg bg-ink px-2.5 py-1.5 text-caption text-white shadow-lg transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0";

/** Hover/focus label for any element. Wrap one focusable child. */
export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactElement; side?: "top" | "bottom" | "left" | "right" }) {
  if (!content) return children;
  return (
    <T.Root>
      <T.Trigger delay={250} render={children} />
      <T.Portal>
        <T.Positioner side={side} sideOffset={6} className="z-50">
          <T.Popup className={pop}>{content}</T.Popup>
        </T.Positioner>
      </T.Portal>
    </T.Root>
  );
}

/** Small (i) next to a metric: explains it in plain words. Click works on touch screens too. */
export function InfoTip({ children, label = "What does this mean?" }: { children: React.ReactNode; label?: string }) {
  return (
    <P.Root>
      <P.Trigger openOnHover delay={200} aria-label={label}
        className="inline-grid size-4 shrink-0 place-items-center rounded-full text-faint outline-none transition-colors hover:text-ink-2 focus-visible:ring-2 focus-visible:ring-ring">
        <Info className="size-3.5" />
      </P.Trigger>
      <P.Portal>
        <P.Positioner side="top" sideOffset={6} className="z-50">
          <P.Popup className={cn(pop, "leading-relaxed")}>{children}</P.Popup>
        </P.Positioner>
      </P.Portal>
    </P.Root>
  );
}

/** A floating panel opened by a trigger (filters, quick forms). */
export function Popover({ trigger, children, align = "start", className }: { trigger: React.ReactElement; children: React.ReactNode; align?: "start" | "center" | "end"; className?: string }) {
  return (
    <P.Root>
      <P.Trigger render={trigger} />
      <P.Portal>
        <P.Positioner align={align} sideOffset={6} className="z-50">
          <P.Popup className={cn("z-50 min-w-56 origin-(--transform-origin) rounded-xl bg-white p-3 text-ui text-ink shadow-lg outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0", className)}>
            {children}
          </P.Popup>
        </P.Positioner>
      </P.Portal>
    </P.Root>
  );
}
