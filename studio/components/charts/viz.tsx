"use client";
import { useId } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { useScrub } from "./use-scrub";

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

/** The main chart: area for this period, dashed line for the previous one, crosshair tooltip. */
export function AreaChart({ data, compare, height = 220, format = (v: number) => v.toLocaleString("en-IN"), label = "Reach" }:
  { data: { date: string; value: number }[]; compare?: number[]; height?: number; format?: (v: number) => string; label?: string }) {
  const id = useId();
  const { i: h, pointer, keys } = useScrub(data.length, (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))));
  });
  const W = 800, H = height, pad = 6;
  const all = [...data.map((d) => d.value), ...(compare || [])].filter((v) => Number.isFinite(v));
  const top = Math.max(1, ...all);
  const mx = top * 1.12;
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * W;
  const y = (v: number) => H - pad - (v / mx) * (H - pad * 2);
  const pts = data.map((d, i) => [x(i), d.value == null ? NaN : y(d.value)] as [number, number]);
  const line = smooth(pts);
  const prev = compare?.length ? smooth(compare.map((v, i) => [(i / Math.max(1, compare.length - 1)) * W, y(v)] as [number, number])) : "";
  if (!data.length) return <div className="grid place-items-center text-ui text-muted-foreground" style={{ height }}>No data for this period yet</div>;
  const hv = h == null ? null : data[h].value;
  const name = (i: number) => new Date(data[i].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const known = data.filter((d) => d.value != null), last = known[known.length - 1];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full touch-pan-y rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring" style={{ height }}
        role="img" aria-label={`${label}, ${name(0)} to ${name(data.length - 1)}${known.length ? `: from ${format(known[0].value)} to ${format(last.value)}` : ""}. Arrow keys read one day at a time`} {...pointer} {...keys}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={BRAND} stopOpacity=".16" /><stop offset="1" stopColor={BRAND} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgb(15 20 38 / .06)" vectorEffect="non-scaling-stroke" />)}
        {line.split(" M").map((seg, k) => { const sg = (k ? "M" : "") + seg; const xs = [...sg.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((q) => +q[1]); return <path key={k} d={`${sg} L${Math.max(...xs)},${H} L${Math.min(...xs)},${H} Z`} fill={`url(#${id})`} />; })}
        {prev && <path d={prev} fill="none" stroke="rgb(15 20 38 / .28)" strokeWidth={1.4} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        <motion.path d={line} fill="none" stroke={BRAND} strokeWidth={2.2} vectorEffect="non-scaling-stroke" initial={false} animate={{ d: line }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} />
        {h != null && <line x1={x(h)} x2={x(h)} y1="0" y2={H} stroke="rgb(15 20 38 / .18)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      <span className="pointer-events-none absolute left-0 top-0 font-mono text-micro text-faint tnum">{format(Math.round(top))}</span>
      {h != null && hv != null && <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-white" style={{ left: `${(x(h) / W) * 100}%`, top: (y(hv) / H) * height }} />}
      {h != null && (
        <div className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-micro leading-4 text-white shadow-lg" style={{ left: `min(max(${(x(h) / W) * 100}%, 60px), calc(100% - 60px))`, top: Math.max(0, ((hv == null ? H / 2 : y(hv)) / H) * height - 52) }}>
          <div className="text-white/70">{name(h)} · {label}</div>
          <div className="font-medium tnum">{hv == null ? "No data" : format(hv)}</div>
        </div>
      )}
      <span className="sr-only" aria-live="polite">{h != null && `${name(h)}: ${hv == null ? "no number" : format(hv)}`}</span>
      <div className="mt-2 flex justify-between font-mono text-micro text-faint">
        {[0, 0.5, 1].map((f) => <span key={f}>{name(Math.round(f * (data.length - 1)))}</span>)}
      </div>
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BLOCKS = [12, 3, 6, 9, 12, 3, 6, 9]; // the hour each block starts, four before noon and four after
/** Weekday x 3-hour block (IST). Strength = rank of the slot among the best ones. `label` says the same in words. */
export function Heatmap({ slots, label = "Best times to post, as a grid of days and hours" }: { slots: { weekday: number; block: number; median_engagement: number }[]; label?: string }) {
  const mx = Math.max(1, ...slots.map((s) => s.median_engagement));
  const get = (d: number, b: number) => slots.find((s) => s.weekday === d && s.block === b)?.median_engagement || 0;
  return (
    <div role="img" aria-label={label} className="grid grid-cols-[36px_repeat(8,1fr)] gap-1 text-micro text-muted-foreground">
      <span /><span className="col-span-4">am</span><span className="col-span-4">pm</span>
      <span />{BLOCKS.map((b, i) => <span key={i} className="tnum">{b}</span>)}
      {DAYS.map((d, di) => (
        <div key={d} className="contents">
          <span className="self-center">{d}</span>
          {BLOCKS.map((_, bi) => { const v = get(di, bi) / mx; return <span key={bi} className="h-7 rounded-md" style={{ background: v ? `rgb(27 54 209 / ${0.14 + v * 0.86})` : "rgb(15 20 38 / .05)" }} />; })}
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
        <div key={r.label} className="grid grid-cols-[minmax(0,110px)_1fr_auto] items-center gap-3 text-ui">
          <span className="truncate text-ink-2">{r.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-black/[.05]"><motion.span initial={false} animate={{ width: `${(r.value / mx) * 100}%` }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} className={cn("block h-full rounded-full", r.hi ? "bg-brand" : "bg-ink/25")} /></span>
          <span className="font-mono text-caption text-muted-foreground tnum">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
