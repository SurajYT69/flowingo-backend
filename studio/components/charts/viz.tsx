"use client";
import { useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const BRAND = "#1B36D1";

/** Monotone cubic path (Fritsch-Carlson): smooth, but never overshoots the data (no dips below zero).
 *  Points with a non-finite y (missing days) break the line into separate pieces. */
function smooth(all: [number, number][]) {
  const runs: [number, number][][] = [[]];
  all.forEach((p) => (Number.isFinite(p[1]) ? runs[runs.length - 1].push(p) : runs[runs.length - 1].length && runs.push([])));
  return runs.filter((r) => r.length).map(monotone).join(" ");
}
function monotone(pts: [number, number][]) {
  const n = pts.length;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  if (n === 1) return d;
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const m = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (dx[i] || 1));
  const t = pts.map((_, i) => (i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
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
  const all = [...data.map((d) => d.value), ...(compare || [])].filter((v) => Number.isFinite(v));
  const top = Math.max(1, ...all);
  const mx = top * 1.12;
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * W;
  const y = (v: number) => H - pad - (v / mx) * (H - pad * 2);
  const pts = data.map((d, i) => [x(i), d.value == null ? NaN : y(d.value)] as [number, number]);
  const line = smooth(pts);
  const prev = compare?.length ? smooth(compare.map((v, i) => [(i / Math.max(1, compare.length - 1)) * W, y(v)] as [number, number])) : "";
  if (!data.length) return <div className="grid place-items-center text-[13px] text-muted-foreground" style={{ height }}>No data for this period yet</div>;
  const h = hover;
  const hv = h == null ? null : data[h].value;
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height }}
        onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); setHover(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))))); }}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={BRAND} stopOpacity=".16" /><stop offset="1" stopColor={BRAND} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgb(15 20 38 / .06)" vectorEffect="non-scaling-stroke" />)}
        {line.split(" M").map((seg, k) => { const sg = (k ? "M" : "") + seg; const xs = [...sg.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((q) => +q[1]); return <path key={k} d={`${sg} L${Math.max(...xs)},${H} L${Math.min(...xs)},${H} Z`} fill={`url(#${id})`} />; })}
        {prev && <path d={prev} fill="none" stroke="rgb(15 20 38 / .28)" strokeWidth={1.4} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <motion.path d={line} fill="none" stroke={BRAND} strokeWidth={2.2} vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
        {h != null && <line x1={x(h)} x2={x(h)} y1="0" y2={H} stroke="rgb(15 20 38 / .18)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      <span className="pointer-events-none absolute left-0 top-0 font-mono text-[10.5px] text-faint tnum">{format(Math.round(top))}</span>
      {h != null && hv != null && <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-white" style={{ left: `${(x(h) / W) * 100}%`, top: (y(hv) / H) * height }} />}
      {h != null && (
        <div className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[11px] leading-4 text-white shadow-lg" style={{ left: `min(max(${(x(h) / W) * 100}%, 60px), calc(100% - 60px))`, top: Math.max(0, ((hv == null ? H / 2 : y(hv)) / H) * height - 52) }}>
          <div className="text-white/60">{new Date(data[h].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · {label}</div>
          <div className="font-medium tnum">{hv == null ? "No data" : format(hv)}</div>
        </div>
      )}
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
