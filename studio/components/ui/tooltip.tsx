"use client";
import { Tooltip as T } from "@base-ui/react/tooltip";
import { Popover as P } from "@base-ui/react/popover";
import { cn } from "@/lib/utils";

const pop = "z-50 max-w-[300px] origin-(--transform-origin) rounded-xl bg-ink px-3 py-2 text-caption text-white shadow-lg transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0";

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

/** A word with an explanation behind it: hover with a mouse, tap on a phone. */
export function Explain({ content, children, className }: { content: React.ReactNode; children: React.ReactNode; className?: string }) {
  if (!content) return <span className={className}>{children}</span>;
  return (
    <P.Root>
      <P.Trigger openOnHover delay={200} className={cn("hit cursor-help text-left underline decoration-dotted decoration-1 underline-offset-4 outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring", className)}>{children}</P.Trigger>
      <P.Portal>
        <P.Positioner side="top" sideOffset={6} className="z-50">
          <P.Popup className={cn(pop, "leading-relaxed")}>{content}</P.Popup>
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
          <P.Popup className={cn("z-50 max-h-(--available-height) min-w-60 max-w-[calc(100vw-24px)] origin-(--transform-origin) overflow-y-auto rounded-2xl bg-white p-3 text-body text-ink shadow-lg outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0", className)}>
            {children}
          </P.Popup>
        </P.Positioner>
      </P.Portal>
    </P.Root>
  );
}
