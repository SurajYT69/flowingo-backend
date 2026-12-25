import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-soft text-ink-2",
  muted: "bg-soft text-muted-foreground",
  brand: "bg-brand-soft text-brand-ink",
  good: "bg-up/10 text-up",
  warn: "bg-warn/15 text-warn",
  bad: "bg-down/10 text-down",
  dark: "bg-ink text-card",
  outline: "border border-line-strong bg-card text-ink-2",
} as const;
export type Tone = keyof typeof TONES;

/** One pill for every status, count and label. A dot makes state readable without colour alone. */
export function Badge({ tone = "neutral", dot, children, className }: { tone?: Tone; dot?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-caption font-medium", TONES[tone], className)}>
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
