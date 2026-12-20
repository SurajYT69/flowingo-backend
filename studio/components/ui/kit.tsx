import { cn } from "@/lib/utils";

/** One button family: primary (ink), secondary (white + hairline), ghost. Press scales to .98. */
const base = "inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3.5 text-[13px] font-medium outline-none transition-[background-color,box-shadow,transform,color] duration-150 active:scale-[.98] focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0";
export const btn = {
  primary: cn(base, "bg-brand text-white shadow-[0_1px_2px_rgb(15_20_38/.08),0_6px_16px_-8px_rgb(27_54_209/.55)] hover:bg-[#1428A3]"),
  dark: cn(base, "bg-ink text-white shadow-sm hover:bg-ink/88"),
  secondary: cn(base, "border border-line-strong bg-white text-ink shadow-xs hover:shadow-sm"),
  ghost: cn(base, "text-ink-2 hover:bg-black/[.045] hover:text-ink"),
  icon: "inline-grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-black/[.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
  sm: "h-8 px-3",
};

export const field = "h-10 w-full rounded-md border border-line-strong bg-white px-3 text-[14px] text-ink shadow-xs outline-none transition-[border-color,box-shadow] placeholder:text-faint focus:border-brand/60 focus:shadow-[0_0_0_3px_rgb(27_54_209/.12)]";

export function Card({ title, aside, children, className, pad = true }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn("card-surface", pad && "p-5", className)}>
      {(title || aside) && (
        <div className={cn("mb-3 flex items-baseline justify-between gap-3", !pad && "px-5 pt-5")}>
          {title && <h2 className="text-[12px] font-medium text-muted-foreground">{title}</h2>}
          {aside && <div className="text-[12px] text-muted-foreground">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card-surface flex flex-col items-center px-6 py-14 text-center">
      <div className="text-[15px] font-medium text-ink">{title}</div>
      {children && <p className="mt-1 max-w-[46ch] text-[13px] text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  return <Empty title="Could not load this">{error instanceof Error ? error.message : "Check your connection and try again."}</Empty>;
}
