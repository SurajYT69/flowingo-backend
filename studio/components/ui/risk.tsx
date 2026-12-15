import type { RiskBand } from "@/lib/types";
import { cn } from "@/lib/utils";

const tone: Record<RiskBand, string> = { low: "bg-good", medium: "bg-warn", high: "bg-bad", unknown: "bg-faint" };
const label: Record<RiskBand, string> = { low: "Low", medium: "Medium", high: "High", unknown: "Unknown" };

export function RiskDot({ band = "unknown", withLabel = true, className }: { band?: RiskBand; withLabel?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-ink-2", className)}>
      <span className={cn("size-1.5 rounded-full", tone[band])} aria-hidden />
      {withLabel ? label[band] : <span className="sr-only">{label[band]} risk</span>}
    </span>
  );
}
