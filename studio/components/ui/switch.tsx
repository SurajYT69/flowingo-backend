import { cn } from "@/lib/utils";

/** The look of a switch, 32 px high. Put it inside a button that has role="switch" (a whole row can be the button). */
export function SwitchTrack({ on, tone = "brand", className }: { on: boolean; tone?: "brand" | "onCobalt"; className?: string }) {
  return (
    <span aria-hidden className={cn("relative inline-block h-8 w-13 shrink-0 rounded-full transition-colors", on ? (tone === "onCobalt" ? "bg-white" : "bg-brand") : tone === "onCobalt" ? "bg-white/30" : "bg-ink/20", className)}>
      <span className={cn("absolute left-[3px] top-[3px] size-6.5 rounded-full shadow-[0_1px_3px_rgb(15_20_38/.25)] transition-transform", on ? cn("translate-x-5", tone === "onCobalt" ? "bg-brand" : "bg-white") : "bg-white")} />
    </span>
  );
}

/** A switch on its own. 44 px to hit, 32 px to see. */
export function Switch({ on, onChange, label, disabled, tone, className }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; tone?: "brand" | "onCobalt"; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn("inline-grid h-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", className)}>
      <SwitchTrack on={on} tone={tone} />
    </button>
  );
}
