import { cn } from "@/lib/utils";

export function Avatar({ src, name, size = 36, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  const initials = name.replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0]).join("").toUpperCase() || "?";
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 text-[11px] font-medium text-muted-foreground ring-1 ring-line", className)} style={{ width: size, height: size }}>
      {initials}
      {src && (
        <img src={src} alt="" loading={size >= 48 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
      )}
    </span>
  );
}
