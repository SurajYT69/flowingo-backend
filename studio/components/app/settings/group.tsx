import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** A part of Settings: its name above a white list. */
export function Group({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3"><h2 className="text-title font-semibold tracking-[-0.015em] text-ink">{title}</h2>{aside && <span className="min-w-0 truncate text-ui text-muted-foreground">{aside}</span>}</div>
      <div className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">{children}</div>
    </section>
  );
}

export const line = "flex min-h-17 w-full items-center gap-3.5 py-3 text-left";
/** A line you can tap. The highlight is drawn behind it, so the hairlines between the lines stay straight. */
export const tap = "relative isolate outline-none before:absolute before:-inset-x-2 before:inset-y-0 before:-z-10 before:rounded-xl before:transition-colors hover:before:bg-soft/70 focus-visible:before:ring-2 focus-visible:before:ring-ring";

/** What a line says: its name, and under it how things are. */
export const Words = ({ title, sub, tone }: { title: React.ReactNode; sub?: React.ReactNode; tone?: string }) => (
  <span className="min-w-0 flex-1"><span className="line-clamp-2 text-lead font-medium text-ink [overflow-wrap:anywhere]">{title}</span>{sub && <span className={cn("block text-ui text-muted-foreground [overflow-wrap:anywhere]", tone)}>{sub}</span>}</span>
);

/** A line that opens something. */
export function Row({ title, sub, onClick, href, className }: { title: string; sub?: React.ReactNode; onClick?: () => void; href?: string; className?: string }) {
  const inner = <><Words title={title} sub={sub} /><ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></>, cls = cn(line, tap, className);
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

/** The last line of a list: add one more. */
export function AddRow({ icon: Icon, children, onClick, disabled }: { icon: React.ElementType; children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} className={cn(line, tap, "min-h-15 font-medium text-brand disabled:opacity-50")}><Icon className="size-5.5 shrink-0" strokeWidth={1.75} aria-hidden />{children}</button>;
}
