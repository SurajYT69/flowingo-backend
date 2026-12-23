"use client";
/* TimeChart (dashboard-design: components.md → time series), Flowingo's hero chart.
   - Bars when the busiest day is under 20 (small counts read as discrete days), else a line with a cobalt fill.
   - Previous period: dashed line, aligned day by day from the start of the window.
   - Missing days (null) are gaps, never zeros.
   - Post pins (the Flowingo signature): each post sits under the day it went live as a tiny 4:5 thumbnail,
     so a spike points at the post that caused it. Hover a pin for the post.
   - Hover scrubs: reports the day to the parent (onScrub) so the selected tile's headline shows that day.
   - tone="hero": white ink for use on the cobalt hero surface.
   - Motion (unslop pass 9): on mount the line draws left to right (700 ms), the fill fades up, bars grow from the
     baseline 18 ms apart and the pins settle in last. Later changes (range, metric) morph in 400 ms, no redraw.
     Reduced motion is handled by MotionConfig. */
import { useEffect, useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { compact } from "@/lib/format";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface Day { date: string; value: number | null }
export interface Pin { id: string; date: string; thumb?: string | null; url?: string; label?: string; kind?: string }

const W = 800;
const ease = [0.22, 1, 0.36, 1] as const;
const AXIS = 36; // px reserved for y labels

/** A round axis top at or above v (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10^n): the data fills most of the height. */
function niceMax(v: number) {
  if (v <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v) || 10) * p;
}

const day = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** The signature: a tiny 4:5 post tile. Used on charts, week cells and alerts wherever a post meets a date. */
export function PostPin({ thumb, kind, className, active }: { thumb?: string | null; kind?: string; className?: string; active?: boolean }) {
  return (
    <span className={cn("relative block aspect-[4/5] overflow-hidden rounded-[3px] bg-brand bg-(image:--cobalt-bar) shadow-[0_0_0_1.5px_var(--card),0_1px_3px_rgb(15_20_38/.25)] transition-transform duration-150",
      active && "-translate-y-0.5 shadow-[0_0_0_1.5px_var(--card),0_0_0_3px_var(--brand)]", className)}>
      {thumb && <img src={img(thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />}
      {kind === "reel" && <span aria-hidden className="absolute right-[2px] top-[2px] size-[3px] rounded-full bg-white/90" />}
    </span>
  );
}

export function TimeChart({
  data,
  previous,
  label,
  height = 240,
  format = compact,
  onScrub,
  pins,
  tone = "default",
  previousLabel = "Previous",
  tick,
}: {
  data: Day[];
  previous?: (number | null)[];
  label: string;
  height?: number;
  format?: (v: number) => string;
  onScrub?: (i: number | null) => void;
  pins?: Pin[];
  tone?: "default" | "hero";
  previousLabel?: string;
  /** Axis and hover label for day i (default: its date). */
  tick?: (i: number) => string;
}) {
  const name = (i: number) => (tick ? tick(i) : day(data[i].date));
  const gid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const [pinHover, setPinHover] = useState<string | null>(null);
  // After the first draw, later changes morph with no delays.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDrawn(true), 900); return () => clearTimeout(t); }, []);
  const hero = tone === "hero";
  const H = height;
  const n = data.length;
  const vals = data.map((d) => d.value).filter((v): v is number => v != null);
  const prevVals = (previous || []).filter((v): v is number => v != null);
  const top = niceMax(Math.max(0, ...vals, ...prevVals));
  const bars = isBars(data);
  const y = (v: number) => H - (v / top) * (H - 8);
  const slot = W / Math.max(1, n);
  const cx = (i: number) => (bars ? slot * i + slot / 2 : n > 1 ? (i / (n - 1)) * W : W / 2);
  const idx = useMemo(() => new Map(data.map((d, i) => [d.date.slice(0, 10), i])), [data]);

  const path = (vs: (number | null)[]) => {
    let d = "", open = false;
    vs.slice(0, n).forEach((v, i) => {
      if (v == null) { open = false; return; }
      d += `${open ? "L" : "M"}${cx(i).toFixed(1)},${y(v).toFixed(1)} `;
      open = true;
    });
    return d.trim();
  };
  const linePath = path(data.map((d) => d.value));
  const prevPath = previous?.length ? path(previous) : "";
  // Area under the line, one closed shape per unbroken run.
  const area = linePath.split(/ (?=M)/).filter(Boolean).map((seg) => {
    const xs = [...seg.matchAll(/[ML](-?[\d.]+),/g)].map((m) => +m[1]);
    return `${seg} L${Math.max(...xs)},${H} L${Math.min(...xs)},${H} Z`;
  }).join(" ");

  if (!n || !vals.length) {
    return <div className={cn("grid place-items-center rounded-lg text-ui", hero ? "bg-white/8 text-white/70" : "bg-soft/60 text-muted-foreground")} style={{ height }}>No data for these days yet</div>;
  }

  const scrub = (i: number | null) => { setHover(i); onScrub?.(i); };
  const h = hover;
  const hv = h == null ? null : data[h].value;
  const pv = h == null ? null : previous?.[h] ?? null;
  const ticks = Number.isInteger(top / 2) ? [0, top / 2, top] : [0, top];
  const placed = (pins || []).map((p) => ({ ...p, i: idx.get(p.date.slice(0, 10)) })).filter((p): p is Pin & { i: number } => p.i != null);
  const stack = new Map<number, number>();
  const ink = hero ? "#fff" : "var(--brand)";
  const left = (i: number) => `calc(${AXIS}px + (100% - ${AXIS}px) * ${cx(i) / W})`;

  return (
    <div className="relative select-none" onMouseLeave={() => scrub(null)}>
      <div className="relative" style={{ paddingLeft: AXIS }}>
        {ticks.map((t) => (
          <span key={t} className={cn("pointer-events-none absolute left-0 -translate-y-1/2 font-mono text-micro tnum", hero ? "text-white/55" : "text-faint")} style={{ top: y(t) }}>
            {format(t)}
          </span>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full touch-none" style={{ height: H }}
          role="img" aria-label={`${label} per day, ${day(data[0].date)} to ${day(data[n - 1].date)}`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const f = (e.clientX - r.left) / r.width;
            scrub(Math.max(0, Math.min(n - 1, bars ? Math.floor(f * n) : Math.round(f * (n - 1)))));
          }}
          onPointerLeave={() => scrub(null)}>
          <defs>
            <linearGradient id={`a${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={hero ? "#fff" : "#1B36D1"} stopOpacity={hero ? 0.28 : 0.2} />
              <stop offset="1" stopColor={hero ? "#fff" : "#1B36D1"} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`b${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={hero ? "#fff" : "#3C58F0"} />
              <stop offset="1" stopColor={hero ? "#fff" : "#1B36D1"} stopOpacity={hero ? 0.7 : 1} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke={hero ? "rgb(255 255 255 / .14)" : "var(--line)"} vectorEffect="non-scaling-stroke" />
          ))}
          {placed.map((p) => (
            <line key={"t" + p.id} x1={cx(p.i)} x2={cx(p.i)} y1={8} y2={H} stroke={hero ? "rgb(255 255 255 / .22)" : "rgb(27 54 209 / .18)"} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          ))}
          {bars
            ? data.map((p, i) => {
                const v = p.value;
                const bh = v == null ? 0 : Math.max(v > 0 ? 2 : 0, H - y(v));
                const bw = Math.min(26, Math.max(2, slot * 0.62)); // few days: thin bars, not slabs
                return (
                  <motion.rect key={i} x={slot * i + (slot - bw) / 2} width={bw} rx={Math.min(3, bw / 3)}
                    initial={{ y: H, height: 0 }} animate={{ y: H - bh, height: bh, x: slot * i + (slot - bw) / 2, width: bw }}
                    transition={{ duration: 0.5, ease, delay: drawn ? 0 : 0.1 + i * 0.018 }}
                    fill={`url(#b${gid})`} opacity={h == null || h === i ? 1 : 0.45} />
                );
              })
            : (
              <>
                <motion.path initial={{ d: area || "M0,0", opacity: 0 }} animate={{ d: area || "M0,0", opacity: 1 }} transition={{ d: { duration: 0.4, ease }, opacity: { duration: 0.6, delay: drawn ? 0 : 0.35 } }} fill={`url(#a${gid})`} />
                <motion.path initial={{ d: linePath, pathLength: 0 }} animate={{ d: linePath, pathLength: 1 }} transition={{ d: { duration: 0.4, ease }, pathLength: { duration: 0.7, ease } }} fill="none" stroke={ink} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
          {/* Bars: the previous period is a ghost bar behind each day (a dashed zigzag over 0-3 counts drowns the data). */}
          {bars && previous?.length ? previous.slice(0, n).map((v, i) => {
            if (v == null || v <= 0) return null;
            const bw = Math.min(26, Math.max(2, slot * 0.62));
            return <rect key={"p" + i} x={slot * i + (slot - bw) / 2} width={bw} y={y(v)} height={H - y(v)} rx={Math.min(3, bw / 3)}
              fill="none" stroke={hero ? "rgb(255 255 255 / .45)" : "var(--faint)"} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />;
          }) : null}
          {prevPath && !bars && (
            <path d={prevPath} fill="none" stroke={hero ? "rgb(255 255 255 / .5)" : "var(--faint)"} strokeWidth={1.5} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          )}
          {h != null && !bars && <line x1={cx(h)} x2={cx(h)} y1="0" y2={H} stroke={hero ? "rgb(255 255 255 / .35)" : "var(--line-strong)"} vectorEffect="non-scaling-stroke" />}
        </svg>
        {h != null && hv != null && !bars && (
          <span className={cn("pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2", hero ? "border-white bg-brand" : "border-brand bg-card")} style={{ left: left(h), top: y(hv) }} />
        )}
        {h != null && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.14 }} className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-micro leading-4 text-white shadow-lg"
            style={{ left: `clamp(80px, ${left(h)}, calc(100% - 60px))`, top: -8 }}>
            <div className="text-white/60">{name(h)}</div>
            <div className="text-ui font-medium tnum">{hv == null ? "No data" : format(hv)}</div>
            {previous?.length ? <div className="text-white/60 tnum">{previousLabel} {pv == null ? "–" : format(pv)}</div> : null}
          </motion.div>
        )}
      </div>

      {placed.length > 0 && (
        <div className="relative mt-1.5 h-6" style={{ marginLeft: AXIS }}>
          {placed.map((p) => {
            const k = stack.get(p.i) || 0;
            stack.set(p.i, k + 1);
            const on = pinHover === p.id;
            return (
              <motion.a key={p.id} href={p.url}
                initial={{ opacity: 0, y: 6, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.32, ease, delay: drawn ? 0 : 0.55 + Math.min(placed.indexOf(p), 12) * 0.035 }} target="_blank" rel="noreferrer" aria-label={`Post on ${day(p.date)}: ${p.label || p.kind || "post"}`}
                onMouseEnter={() => setPinHover(p.id)} onMouseLeave={() => setPinHover(null)} onFocus={() => setPinHover(p.id)} onBlur={() => setPinHover(null)}
                className="absolute top-0 w-4 -translate-x-1/2 rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{ left: `calc(${(cx(p.i) / W) * 100}% + ${k * 6}px)`, zIndex: on ? 5 : 1 }}>
                <PostPin thumb={p.thumb} kind={p.kind} active={on} />
                {on && (
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-micro leading-4 text-white shadow-lg">
                    <span className="block text-white/60">{day(p.date)} · <span className="capitalize">{p.kind || "post"}</span></span>
                    <span className="block truncate text-ui font-medium">{p.label || "Untitled"}</span>
                  </span>
                )}
              </motion.a>
            );
          })}
        </div>
      )}

      <div className={cn("mt-2 flex justify-between font-mono text-micro", hero ? "text-white/55" : "text-faint")} style={{ paddingLeft: AXIS }}>
        {[0, 0.5, 1].map((f) => <span key={f}>{name(Math.round(f * (n - 1)))}</span>)}
      </div>
    </div>
  );
}

/** Line up a sparse daily list onto every day of the window (missing days -> null). */
export function fillDays(rows: { date: string; value: number | null }[], days: number, end = new Date()): Day[] {
  const by = new Map(rows.map((r) => [r.date.slice(0, 10), r.value]));
  const out: Day[] = [];
  const last = new Date(end);
  last.setHours(0, 0, 0, 0);
  for (let i = days; i >= 1; i--) {
    const d = new Date(last.getTime() - i * 864e5);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push({ date: k, value: by.has(k) ? by.get(k) ?? null : null });
  }
  return out;
}

/** Posts → pins (only posts inside the chart's days show up). */
export const pinsOf = (posts: { id: string; date: string; thumb?: string | null; url?: string; caption?: string; kind?: string }[] | undefined): Pin[] =>
  (posts || []).map((p) => ({ id: p.id, date: p.date.slice(0, 10), thumb: p.thumb, url: p.url, label: p.caption, kind: p.kind }));

/** Same switch the chart uses: bars when the busiest day is under 20 (legends follow it). */
export const isBars = (data: Day[]) => Math.max(0, ...data.map((d) => d.value ?? 0)) < 20;
