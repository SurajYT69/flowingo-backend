import type { RiskBand } from "@/lib/types";
import { cn } from "@/lib/utils";

const label: Record<RiskBand, string> = { low: "Low", medium: "Medium", high: "High", unknown: "Unknown" };

export function RiskDot({ band = "unknown", withLabel = true, className }: { band?: RiskBand; withLabel?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-ui text-ink-2", className)}>
      {band === "medium" ? (
        <svg viewBox="0 0 10 10" className="size-2.5 shrink-0 text-warn" aria-hidden>
          <path d="M5 1L9.5 9H0.5Z" fill="currentColor" />
        </svg>
      ) : band === "high" ? (
        <span className="size-2 shrink-0 rounded-[2px] bg-bad" aria-hidden />
      ) : (
        <span className={cn("size-2 shrink-0 rounded-full", band === "low" ? "bg-good" : "bg-faint")} aria-hidden />
      )}
      {withLabel ? label[band] : <span className="sr-only">{label[band]} risk</span>}
    </span>
  );
}
