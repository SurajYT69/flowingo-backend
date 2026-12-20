import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-surface-2 text-ink-2",
  muted: "bg-surface-2 text-muted-foreground",
  brand: "bg-brand-soft text-brand-ink",
  good: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-50 text-amber-800",
  bad: "bg-rose-50 text-rose-700",
  dark: "bg-ink text-white",
  outline: "border border-line-strong bg-white text-ink-2",
} as const;
export type Tone = keyof typeof TONES;

/** One pill for every status, count and label. A dot makes state readable without colour alone. */
export function Badge({ tone = "neutral", dot, children, className }: { tone?: Tone; dot?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-caption font-medium", TONES[tone], className)}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
