import { cn } from "@/lib/utils";

/** One button family: primary (ink), secondary (white + hairline), ghost. Press scales to .98. */
const base = "inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3.5 text-ui font-medium outline-none transition-[background-color,box-shadow,transform,color,filter] duration-150 active:scale-[.98] focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0";
export const btn = {
  primary: cn(base, "bg-brand bg-(image:--cobalt-btn) text-white shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_1px_2px_rgb(15_20_38/.10),0_6px_16px_-8px_rgb(27_54_209/.6)] hover:brightness-110 active:scale-[.98]"),
  dark: cn(base, "bg-ink text-card shadow-sm hover:bg-ink/88"),
  secondary: cn(base, "border border-line-strong bg-card text-ink shadow-xs hover:bg-soft"),
  ghost: cn(base, "text-ink-2 hover:bg-soft hover:text-ink"),
  icon: "inline-grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors disabled:pointer-events-none disabled:opacity-40 hover:bg-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
  sm: "h-8 px-3",
};

export const field = "h-10 w-full rounded-md border border-line-strong bg-card px-3 text-body text-ink shadow-xs outline-none transition-[border-color,box-shadow] placeholder:text-faint focus:border-brand/60 focus:shadow-[0_0_0_3px_rgb(27_54_209/.12)]";

export function Card({ title, aside, children, className, pad = true }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn("card-surface", pad && "p-5", className)}>
      {(title || aside) && (
        <div className={cn("mb-3 flex items-baseline justify-between gap-3", !pad && "px-5 pt-5")}>
          {title && <h2 className="text-caption font-medium text-muted-foreground">{title}</h2>}
          {aside && <div className="text-caption text-muted-foreground">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Empty state: what this place is for, and the one thing to do next. `bare` drops the card (inside another card). */
export function Empty({ title, children, action, icon: Icon, bare, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; icon?: React.ElementType; bare?: boolean; className?: string }) {
  return (
    <div className={cn(!bare && "card-surface glow", "flex flex-col items-center px-6 py-12 text-center", className)}>
      {Icon && <span className="mb-3 grid size-11 place-items-center rounded-xl bg-brand-soft text-brand"><Icon className="size-5" /></span>}
      <div className="text-lead font-medium text-ink">{title}</div>
      {children && <p className="mt-1 max-w-[46ch] text-ui text-muted-foreground">{children}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  return <Empty title="Could not load this">{error instanceof Error ? error.message : "Check your connection and try again."}</Empty>;
}
