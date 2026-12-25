"use client";
import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/utils";

export interface TabItem<K extends string> { value: K; label: React.ReactNode; count?: number; icon?: React.ElementType }

/** Underline tabs for sections inside a page or drawer. Arrow keys move between tabs. */
export function Tabs<K extends string>({ items, value, onChange, className }: { items: TabItem<K>[]; value: K; onChange: (v: K) => void; className?: string }) {
  const id = useId();
  const key = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = items[(i + d + items.length) % items.length];
    onChange(n.value);
    (e.currentTarget.parentElement?.children[(i + d + items.length) % items.length] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="tablist" className={cn("no-scrollbar flex gap-5 overflow-x-auto shadow-[inset_0_-1px_0_var(--line)] md:gap-6", className)}>
      {items.map((t, i) => {
        const on = t.value === value;
        return (
          <button key={t.value} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(t.value)} onKeyDown={(e) => key(e, i)}
            className={cn("relative flex h-12 shrink-0 items-center gap-1.5 whitespace-nowrap text-body outline-none transition-colors focus-visible:text-ink", on ? "font-medium text-ink" : "text-muted-foreground hover:text-ink")}>
            {t.icon && <t.icon className="size-4.5" />}{t.label}
            {t.count != null && <span className={cn("min-w-6 rounded-full px-1.5 py-0.5 text-center text-micro tnum", on ? "bg-ink text-white" : "bg-surface-2 text-muted-foreground")}>{t.count}</span>}
            {on && <motion.span layoutId={id} className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-ink" />}
          </button>
        );
      })}
    </div>
  );
}

/** Pill switch for 2-4 views or ranges (7/14/30 days, Board/Calendar). */
export function Segment<K extends string>({ items, value, onChange, label, className }: { items: TabItem<K>[]; value: K; onChange: (v: K) => void; label?: string; className?: string }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full border border-line-strong bg-white p-0.5 text-ui shadow-xs", className)}>
      {items.map((t) => {
        const on = t.value === value;
        return (
          <button key={t.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(t.value)}
            className={cn("relative flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", on ? "text-white" : "text-muted-foreground hover:text-ink")}>
            {on && <motion.span layoutId={id} className="absolute inset-0 rounded-full bg-ink" />}
            {t.icon && <t.icon className="relative size-4" />}<span className="relative">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
