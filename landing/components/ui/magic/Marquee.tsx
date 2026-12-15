import type { CSSProperties, ReactNode } from "react";

/**
 * Magic UI-style marquee, restyled (DESIGN.md §6: the one allowed loop).
 * Two copies slide left by their own width, so the loop is seamless. The copy is aria-hidden.
 * Pauses on hover (fine pointers) and on focus-within. Reduced motion: one static wrapped row.
 */
export function Marquee({
  children,
  duration = 40,
  pauseOnHover = true,
  className = "",
}: {
  children: ReactNode;
  duration?: number;
  pauseOnHover?: boolean;
  className?: string;
}) {
  const track =
    "flex shrink-0 items-center gap-3 pr-3 [animation:fl-marquee_var(--duration)_linear_infinite] group-focus-within/marquee:[animation-play-state:paused] motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:[animation:none]";
  const hover = pauseOnHover
    ? " [@media(hover:hover)_and_(pointer:fine)]:group-hover/marquee:[animation-play-state:paused]"
    : "";

  return (
    <div
      className={`group/marquee flex overflow-hidden motion-reduce:overflow-visible ${className}`}
      style={{ "--duration": `${duration}s` } as CSSProperties}
    >
      <style href="fl-marquee" precedence="default">
        {"@keyframes fl-marquee{to{transform:translateX(-100%)}}"}
      </style>
      <div className={track + hover}>{children}</div>
      <div aria-hidden className={track + hover + " motion-reduce:hidden"}>
        {children}
      </div>
    </div>
  );
}
