"use client";
import { useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const BRAND = "#1B36D1";

/** Smooth path through points (Catmull-Rom to Bezier). */
function smooth(pts: [number, number][]) {
  if (!pts.length) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

export function Sparkline({ values, className, color = BRAND }: { values: number[]; className?: string; color?: string }) {
  const d = useMemo(() => {
    if (values.length < 2) return "";
    const mx = Math.max(...values), mn = Math.min(...values);
    return smooth(values.map((v, i) => [(i / (values.length - 1)) * 100, 22 - ((v - mn) / (mx - mn || 1)) * 20] as [number, number]));
  }, [values]);
  return <svg viewBox="0 0 100 24" preserveAspectRatio="none" className={cn("h-7 w-full overflow-visible", className)} aria-hidden><path d={d} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" /></svg>;
}

/** The main chart: area for this period, dashed line for the previous one, crosshair tooltip. */
export function AreaChart({ data, compare, height = 220, format = (v: number) => v.toLocaleString("en-IN"), label = "Reach" }:
  { data: { date: string; value: number }[]; compare?: number[]; height?: number; format?: (v: number) => string; label?: string }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 800, H = height, pad = 6;
  const all = [...data.map((d) => d.value), ...(compare || [])];
  const mx = Math.max(1, ...all) * 1.12;
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * W;
  const y = (v: number) => H - pad - (v / mx) * (H - pad * 2);
  const pts = data.map((d, i) => [x(i), y(d.value)] as [number, number]);
  const line = smooth(pts);
  const prev = compare?.length ? smooth(compare.map((v, i) => [(i / Math.max(1, compare.length - 1)) * W, y(v)] as [number, number])) : "";
  if (!data.length) return <div className="grid place-items-center text-[13px] text-muted-foreground" style={{ height }}>No data for this period yet</div>;
  const h = hover ?? data.length - 1;
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height }}
        onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); setHover(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))))); }}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={BRAND} stopOpacity=".16" /><stop offset="1" stopColor={BRAND} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgb(15 20 38 / .06)" vectorEffect="non-scaling-stroke" />)}
        <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
        {prev && <path d={prev} fill="none" stroke="rgb(15 20 38 / .28)" strokeWidth={1.4} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <motion.path d={line} fill="none" stroke={BRAND} strokeWidth={2.2} vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
        <line x1={x(h)} x2={x(h)} y1="0" y2={H} stroke="rgb(15 20 38 / .18)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-white" style={{ left: `${(x(h) / W) * 100}%`, top: (y(data[h].value) / H) * height }} />
      <div className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[11px] leading-4 text-white shadow-lg" style={{ left: `min(max(${(x(h) / W) * 100}%, 60px), calc(100% - 60px))`, top: Math.max(0, (y(data[h].value) / H) * height - 52) }}>
        <div className="text-white/60">{new Date(data[h].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {label}</div>
        <div className="font-medium tnum">{format(data[h].value)}</div>
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10.5px] text-faint">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => { const i = Math.round(f * (data.length - 1)); return <span key={f}>{new Date(data[i].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>; })}
      </div>
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BLOCKS = ["12a", "3a", "6a", "9a", "12p", "3p", "6p", "9p"];
/** Weekday x 3-hour block (IST). Strength = rank of the slot among the best ones. */
export function Heatmap({ slots }: { slots: { weekday: number; block: number; median_engagement: number }[] }) {
  const mx = Math.max(1, ...slots.map((s) => s.median_engagement));
  const get = (d: number, b: number) => slots.find((s) => s.weekday === d && s.block === b)?.median_engagement || 0;
  return (
    <div className="grid grid-cols-[30px_repeat(8,1fr)] gap-1 text-[10px] text-faint">
      <span />{BLOCKS.map((b) => <span key={b} className="text-center font-mono">{b}</span>)}
      {DAYS.map((d, di) => (
        <div key={d} className="contents">
          <span className="self-center font-mono">{d}</span>
          {BLOCKS.map((_, bi) => { const v = get(di, bi) / mx; return <span key={bi} title={v ? `${d} ${BLOCKS[bi]} IST` : undefined} className="h-5 rounded-[5px]" style={{ background: v ? `rgb(27 54 209 / ${0.14 + v * 0.86})` : "rgb(15 20 38 / .05)" }} />; })}
        </div>
      ))}
    </div>
  );
}

export function Bars({ rows, format = (v: number) => v.toLocaleString("en-IN") }: { rows: { label: string; value: number; hi?: boolean }[]; format?: (v: number) => string }) {
  const mx = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[minmax(0,110px)_1fr_auto] items-center gap-3 text-[12.5px]">
          <span className="truncate text-ink-2">{r.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-black/[.05]"><motion.span initial={{ width: 0 }} animate={{ width: `${(r.value / mx) * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className={cn("block h-full rounded-full", r.hi ? "bg-brand" : "bg-ink/25")} /></span>
          <span className="font-mono text-[11.5px] text-muted-foreground tnum">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
