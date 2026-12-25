import { CloudOff, RotateCw } from "lucide-react";
import { plainError } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** One button family. Sizes: main action 52 px on phones and 48 on laptops, everything else 44, so a thumb always hits. Press scales to .98. */
const base = "inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-body font-medium outline-none transition-[background-color,box-shadow,transform,color,filter] duration-150 active:scale-[.98] focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4.5 [&_svg]:shrink-0";
export const btn = {
  primary: cn(base, "h-13 bg-brand bg-(image:--cobalt-btn) px-5 text-white shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_1px_2px_rgb(15_20_38/.10),0_6px_16px_-8px_rgb(27_54_209/.6)] hover:brightness-110 active:scale-[.98] md:h-12"),
  dark: cn(base, "bg-ink text-card shadow-sm hover:bg-ink/88"),
  secondary: cn(base, "border border-line-strong bg-card text-ink shadow-xs hover:bg-soft"),
  ghost: cn(base, "px-3 text-ink-2 hover:bg-soft hover:text-ink"),
  icon: "inline-grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors disabled:pointer-events-none disabled:opacity-40 hover:bg-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5",
  /** A main button that sits in a row or a card, next to other 44 px controls. */
  sm: "h-11 px-4 md:h-11",
  /** Any button beside a text box: same height as the box. */
  tall: "h-13 px-5 md:h-12",
};

/** Text boxes: 52 px on phones, 48 on laptops, 17 px text (globals.css), so iPhones never zoom in. */
export const field = "h-13 w-full rounded-lg border border-line-strong bg-card px-3.5 text-lead text-ink shadow-xs outline-none transition-[border-color,box-shadow] placeholder:text-faint focus:border-brand/60 focus:shadow-[0_0_0_3px_rgb(27_54_209/.12)] md:h-12";

export function Card({ title, aside, children, className, pad = true }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn("card-surface", pad && "p-4 md:p-5", className)}>
      {(title || aside) && (
        <div className={cn("mb-3 flex items-baseline justify-between gap-3", !pad && "px-4 pt-4 md:px-5 md:pt-5")}>
          {title && <h2 className="text-lead font-semibold tracking-[-0.012em] text-ink">{title}</h2>}
          {aside && <div className="text-ui text-muted-foreground">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Empty state: what this place is for, and the one thing to do next. `bare` drops the card (inside another card). */
export function Empty({ title, children, action, icon: Icon, bare, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; icon?: React.ElementType; bare?: boolean; className?: string }) {
  return (
    <div className={cn(!bare && "card-surface glow", "flex flex-col items-center px-5 py-10 text-center md:py-12", className)}>
      {Icon && <span className="mb-3 grid size-12 place-items-center rounded-xl bg-brand-soft text-brand"><Icon className="size-6" /></span>}
      <div className="text-title font-semibold tracking-[-0.015em] text-ink">{title}</div>
      {children && <p className="mt-1.5 max-w-[46ch] text-body text-muted-foreground">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{action}</div>}
    </div>
  );
}

/**
 * Something did not load. Says what, why in plain words, that nothing was changed, and offers Try again.
 * Use it instead of an empty screen: an empty list and a failed list are two different things.
 */
export function ErrorNote({ error, what, onRetry, retrying, bare, className }: { error: unknown; what?: string; onRetry?: () => unknown; retrying?: boolean; bare?: boolean; className?: string }) {
  return (
    <div role="alert" className={cn(bare ? "py-2" : "card-surface p-4 md:p-5", "flex items-start gap-3.5", className)}>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-warn/12 text-warn"><CloudOff className="size-5.5" /></span>
      <div className="min-w-0 flex-1">
        <div className="text-lead font-semibold tracking-[-0.012em] text-ink">We could not load {what || "this"}</div>
        <p className="mt-0.5 max-w-[60ch] text-body text-muted-foreground">{plainError(error)} Nothing has been changed.</p>
        {onRetry && <button type="button" className={cn(btn.secondary, "mt-3")} disabled={retrying} onClick={() => { onRetry(); }}><RotateCw className={cn(retrying && "animate-spin")} />{retrying ? "Trying" : "Try again"}</button>}
      </div>
    </div>
  );
}
