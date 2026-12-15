const STROKE = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/**
 * Horizontal logo, inline (paths copied from public/brand/flowingo-horizontal*.svg).
 * Moment 2 (DESIGN.md §6): the symbol's wave crossbar draws in once on load.
 * Pure CSS (.logo-wave in globals.css) so it starts at first paint: no hydration flash, no JS.
 * Pass draw={false} where the logo is off-screen on load (footer).
 */
export function LogoDraw({
  className,
  tone = "light",
  draw = true,
}: {
  className?: string;
  tone?: "light" | "dark";
  draw?: boolean;
}) {
  const ink = tone === "dark" ? "#FFFFFF" : "#14121F";
  const w = tone === "dark" ? 26 : 28;
  const word = { ...STROKE, stroke: ink, strokeWidth: w };

  return (
    <svg viewBox="0 0 835 256" className={className} role="img" aria-label="Flowingo">
      <g transform="translate(5,-8)">
        <path d="M120,214 V100 A50 50 0 0 1 170,50 H180" {...STROKE} stroke="#6B4EFF" strokeWidth={36} />
        <path
          className={draw ? "logo-wave" : undefined}
          pathLength={1}
          d="M66,130 C86,104 104,104 120,122 C136,140 154,140 174,112"
          {...STROKE}
          stroke="#6B4EFF"
          strokeWidth={36}
        />
      </g>
      <g transform="translate(222,42.64) scale(0.62)">
        <path d="M52,180 V68 A40 40 0 0 1 92,28 H100" {...word} />
        <path d="M28,106 C38,84 46,84 52,98 C58,112 70,112 84,86" {...word} />
        <path d="M144,24 V158 A22 22 0 0 0 166,180" {...word} />
        <circle cx="260" cy="130" r="50" fill="none" stroke={ink} strokeWidth={w} />
        <path d="M354,80 L382,180 L410,114 L438,180 L466,80" {...word} />
        <path d="M510,80 V180" {...word} />
        <circle cx="510" cy="38" r={tone === "dark" ? 15 : 16} fill={ink} />
        <path d="M554,80 V180 M554,126 A46 46 0 0 1 646,126 V180" {...word} />
        <circle cx="740" cy="130" r="50" fill="none" stroke={ink} strokeWidth={w} />
        <path d="M790,80 V202 A44 44 0 0 1 746,246 H718" {...word} />
        <circle cx="884" cy="130" r="50" fill="none" stroke={ink} strokeWidth={w} />
      </g>
    </svg>
  );
}
