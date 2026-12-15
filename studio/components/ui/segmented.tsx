"use client";
import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/utils";

/** iOS-style segmented control. The white thumb slides between options. */
export function Segmented<T extends string | number>({ value, onChange, options, label, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex h-8 items-center rounded-md bg-black/[.045] p-[3px]", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn("relative h-full rounded-[6px] px-3 text-[13px] font-medium transition-colors duration-150", on ? "text-ink" : "text-muted-foreground hover:text-ink")}>
            {on && <motion.span layoutId={id} className="absolute inset-0 rounded-[6px] bg-white shadow-[0_1px_2px_rgb(0_0_0/.08),0_0_0_.5px_rgb(0_0_0/.06)]" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
            <span className="relative tnum">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
