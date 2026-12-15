"use client";
import { scaleLinear, scaleTime } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface Pt { x: Date; y: number | null; id?: string }

/** Single-colour line with hairline axes, a soft gradient wash, a crosshair and keyboard support (arrows). */
export function LineChart({ data, height = 240, format, xFormat, tip, label }: {
  data: Pt[]; height?: number; format: (n: number) => string; xFormat: (d: Date) => string;
  tip?: (p: Pt, i: number) => React.ReactNode; label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [hi, setHi] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const m = { t: 12, r: 12, b: 26, l: 48 };
  const pts = data.filter((d) => d.y != null) as (Pt & { y: number })[];
  const { x, y, path, fill, ticks, xticks } = useMemo(() => {
    const xs = pts.map((p) => p.x.getTime());
    const x = scaleTime().domain([Math.min(...xs), Math.max(...xs)]).range([m.l, w - m.r]);
    const max = Math.max(0, ...pts.map((p) => p.y));
    const y = scaleLinear().domain([0, max > 0 ? max : 1]).nice(4).range([height - m.b, m.t]);
    const path = line<Pt & { y: number }>().x((p) => x(p.x)).y((p) => y(p.y)).curve(curveMonotoneX)(pts) || "";
    const fill = area<Pt & { y: number }>().x((p) => x(p.x)).y0(height - m.b).y1((p) => y(p.y)).curve(curveMonotoneX)(pts) || "";
    const xticks = x.ticks(w < 520 ? 3 : 5).map((d) => ({ x: d }));
    const allInt = pts.every((p) => Number.isInteger(p.y));
    return { x, y, path, fill, ticks: y.ticks(4).filter((t) => !allInt || Number.isInteger(t)), xticks };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, w, height]);

  const nearest = (px: number) => {
    let best = 0, d = Infinity;
    pts.forEach((p, i) => { const dd = Math.abs(x(p.x) - px); if (dd < d) { d = dd; best = i; } });
    return best;
  };
  const cur = hi != null ? pts[hi] : null;

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg width={w} height={height} role="img" aria-label={label} tabIndex={0} className="block overflow-visible rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onPointerMove={(e) => setHi(nearest(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={() => setHi(null)} onBlur={() => setHi(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); setHi((h) => Math.min(pts.length - 1, (h ?? -1) + 1)); }
          if (e.key === "ArrowLeft") { e.preventDefault(); setHi((h) => Math.max(0, (h ?? pts.length) - 1)); }
        }}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.10} />
            <stop offset="100%" stopColor="var(--ink)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={m.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tnum">{format(t)}</text>
          </g>
        ))}
        {xticks.map((p, i) => (
          <text key={i} x={x(p.x)} y={height - 6} textAnchor="middle" className="fill-muted-foreground text-[11px] tnum">{xFormat(p.x)}</text>
        ))}
        <motion.path key={"a" + path.length + w} d={fill} fill={`url(#${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.2 }} />
        <motion.path key={"l" + path.length + w} d={path} fill="none" stroke="var(--ink)" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: [0.65, 0, 0.35, 1] }} />
        {cur && (
          <g>
            <line x1={x(cur.x)} x2={x(cur.x)} y1={m.t} y2={height - m.b} stroke="var(--line-strong)" />
            <circle cx={x(cur.x)} cy={y(cur.y)} r={4.5} fill="white" stroke="var(--ink)" strokeWidth={1.75} />
          </g>
        )}
      </svg>
      <AnimatePresence>
        {cur && hi != null && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
            className="pointer-events-none absolute top-0 z-10 rounded-lg bg-white px-3 py-2 text-[12px] shadow-lg"
            style={{ left: Math.min(Math.max(0, x(cur.x) + 12), w - 200) }}>
            {tip ? tip(cur, hi) : (<><div className="font-semibold text-ink tnum">{format(cur.y)}</div><div className="text-muted-foreground">{xFormat(cur.x)}</div></>)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Thin horizontal share bars. */
export function Bars({ rows, format = (n: number) => n + "%" }: { rows: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.label}>
          <div className="mb-1.5 flex items-baseline justify-between text-[13px]"><span className="text-ink-2">{r.label}</span><span className="font-medium text-ink tnum">{format(r.value)}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/[.05]">
            <motion.div className="h-full rounded-full bg-ink" initial={{ width: 0 }} animate={{ width: (r.value / max) * 100 + "%" }} transition={{ duration: 0.7, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
