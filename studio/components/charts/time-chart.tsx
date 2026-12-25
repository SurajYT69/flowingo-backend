"use client";
/* TimeChart (dashboard-design: components.md → time series), Flowingo's hero chart.
   - Bars when the busiest day is under 20 (small counts read as discrete days), else a line with a cobalt fill.
   - Previous period: dashed line, aligned day by day from the start of the window.
   - Missing days (null) are gaps, never zeros.
   - Post pins (the Flowingo signature): each post sits under the day it went live as a tiny 4:5 thumbnail,
     so a spike points at the post that caused it. Days close together stand in two or three rows, posts of one day in a small stack.
   - Reading a day: mouse, finger or arrow keys (use-scrub.ts). It reports the day to the parent (onScrub) so a headline can show it.
   - In words: the picture has a spoken summary, and each day is read out when you move with the arrow keys.
   - tone="hero": white ink for use on the cobalt hero surface. bare: only the shape, for a card that says the number itself.
   - Motion (unslop pass 9): on mount the line draws left to right (700 ms), the fill fades up, bars grow from the
     baseline 18 ms apart and the pins settle in last. Later changes (range, metric) morph in 400 ms, no redraw.
     Reduced motion is handled by MotionConfig. */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { compact } from "@/lib/format";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useScrub } from "./use-scrub";

export interface Day { date: string; value: number | null }
export interface Pin { id: string; date: string; thumb?: string | null; url?: string; label?: string; kind?: string }

const W = 800;
const ease = [0.22, 1, 0.36, 1] as const;

/** A round axis top at or above v (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10^n): the data fills most of the height. */
function niceMax(v: number) {
  if (v <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v) || 10) * p;
}

/** For `tight`: a round number below, one above, and the middle between them is round too. */
function around(low: number, high: number): [number, number] {
  if (low === high) return [Math.max(0, low - 1), high + 1]; // nothing moved: a line in the middle, not one that lies on the floor
  for (let step = niceMax((high - low) / 2); ; step = niceMax(step * 1.01)) {
    const from = Math.floor(low / step) * step;
    if (from + 2 * step >= high) return [from, from + 2 * step];
  }
}

const day = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Every day with a post keeps its place. Pictures that would touch stand in a second or third row, and only then get smaller. `xs` = middles in px, left to right. */
function arrange(xs: number[], want: number) {
  for (const rows of [1, 2, 3]) {
    for (let w = want; w >= 12; w -= 2) {
      const last = Array<number>(rows).fill(-Infinity);
      const row = xs.map((x) => { const r = last.findIndex((l) => x - l >= w + 3); if (r >= 0) last[r] = x; return r; });
      if (!row.includes(-1)) return { w, rows, row };
    }
  }
  return { w: 12, rows: 3, row: xs.map((_, i) => i % 3) };
}

/** The signature: a tiny 4:5 post tile. Used on charts, week cells and alerts wherever a post meets a date. */
export function PostPin({ thumb, kind, className, active }: { thumb?: string | null; kind?: string; className?: string; active?: boolean }) {
  return (
    <span className={cn("relative block aspect-[4/5] overflow-hidden rounded-[3px] bg-brand bg-(image:--cobalt-bar) shadow-[0_0_0_1.5px_var(--card),0_1px_3px_rgb(15_20_38/.25)] transition-transform duration-150",
      active && "-translate-y-0.5 shadow-[0_0_0_1.5px_var(--card),0_0_0_3px_var(--brand)]", className)}>
      {thumb && <img src={img(thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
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
  bare,
  pinWidth = 16,
  onPin,
  tight,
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
  /** Only the shape: no scale, no dates, no bubble. The parent shows the day that onScrub reports. */
  bare?: boolean;
  /** How wide the post pictures are where there is room for it, in px. */
  pinWidth?: number;
  /** Open a post here when its picture is tapped (default: the picture links to Instagram). */
  onPin?: (id: string) => void;
  /** For a total that moves little, like followers: the scale starts near the lowest number. A line without a fill, because a filled shape promises a zero at its foot. */
  tight?: boolean;
}) {
  const name = (i: number) => (tick ? tick(i) : day(data[i].date));
  const gid = useId().replace(/:/g, "");
  const [pinHover, setPinHover] = useState<string | null>(null);
  // After the first draw, later changes morph with no delays.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDrawn(true), 900); return () => clearTimeout(t); }, []);
  const [px, setPx] = useState(600);
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setPx(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const strip = useRef<HTMLDivElement>(null);
  const hero = tone === "hero";
  const H = height;
  const n = data.length;
  const vals = data.map((d) => d.value).filter((v): v is number => v != null);
  const prevVals = (previous || []).filter((v): v is number => v != null);
  const most = Math.max(0, ...vals, ...prevVals);
  const [foot, top] = tight && vals.length ? around(Math.min(...vals), most) : [0, bare ? Math.max(1, most * 1.04) : niceMax(most)]; // without a scale the shape may fill the height
  const bars = !tight && isBars(data);
  const y = (v: number) => H - ((v - foot) / (top - foot)) * (H - 8);
  const slot = W / Math.max(1, n);
  const cx = (i: number) => (bars ? slot * i + slot / 2 : n > 1 ? (i / (n - 1)) * W : W / 2);
  const idx = useMemo(() => new Map(data.map((d, i) => [d.date.slice(0, 10), i])), [data]);

  const placed = (pins || []).map((p) => ({ ...p, i: idx.get(p.date.slice(0, 10)) })).filter((p): p is Pin & { i: number } => p.i != null).sort((a, b) => a.i - b.i);
  const days = [...new Set(placed.map((p) => p.i))], mid = days.map((i) => Math.min(Math.max((cx(i) / W) * px, pinWidth / 2), px - pinWidth / 2));
  const { w: pw, rows, row } = arrange(mid, pinWidth);
  const ph = pw * 1.25, step = ph + 4;

  /** The post picture under a pointer or finger: the nearest one, so small pictures are still easy to hit. */
  const pinAt = (e: { clientX: number; clientY: number }) => {
    const r = strip.current?.getBoundingClientRect();
    if (!r || e.clientY < r.top - 6) return undefined;
    let best: number | undefined, d = 26;
    days.forEach((i, k) => { const dd = Math.hypot(mid[k] - (e.clientX - r.left), rows > 1 ? row[k] * step + ph / 2 - (e.clientY - r.top) : 0); if (dd < d) { d = dd; best = i; } });
    return placed.find((p) => p.i === best);
  };
  const { i: h, pointer, keys } = useScrub(n, (e) => {
    const p = onPin && pinAt(e);
    if (p) return p.i;
    const r = e.currentTarget.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
    return Math.max(0, Math.min(n - 1, bars ? Math.floor(f * n) : Math.round(f * (n - 1))));
  }, onScrub);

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
    return <div className={cn("grid place-items-center rounded-lg text-ui", hero ? "bg-white/8 text-white/80" : "bg-soft/60 text-muted-foreground")} style={{ height }}>No data for these days yet</div>;
  }

  const hv = h == null ? null : data[h].value;
  const pv = h == null ? null : previous?.[h] ?? null;
  const half = (foot + top) / 2, ticks = bare ? [] : Number.isInteger(half) ? [foot, half, top] : [foot, top];
  const axis = bare ? 0 : Math.max(...ticks.map((t) => format(t).length)) * 8 + 8; // room for the y labels, 13 px mono
  const ink = hero ? "#fff" : "var(--brand)";
  const left = (i: number) => `${(cx(i) / W) * 100}%`;
  const known = data.map((d, i) => ({ i, v: d.value })).filter((d): d is { i: number; v: number } => d.v != null);
  const hi = known.reduce((a, b) => (b.v > a.v ? b : a)), lo = known.reduce((a, b) => (b.v < a.v ? b : a));

  return (
    <div className="relative select-none">
      <div ref={measure} tabIndex={onPin && -1} className="relative touch-pan-y outline-none" style={{ marginLeft: axis }} {...pointer} onClick={onPin && ((e) => { const p = pinAt(e); if (p) onPin(p.id); })}>
        {ticks.map((t) => (
          <span key={t} className={cn("pointer-events-none absolute -translate-y-1/2 font-mono text-micro tnum", hero ? "text-white/70" : "text-faint")} style={{ top: y(t), left: -axis }}>
            {format(t)}
          </span>
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn("block w-full rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-offset-4", hero ? "focus-visible:ring-white focus-visible:ring-offset-brand" : "focus-visible:ring-ring")} style={{ height: H }}
          role="img" aria-label={`${label} per day, ${name(0)} to ${name(n - 1)}. Highest ${format(hi.v)} (${name(hi.i)}), lowest ${format(lo.v)} (${name(lo.i)}). Arrow keys read one day at a time`}
          {...keys}>
          <defs>
            <linearGradient id={`a${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={hero ? "#fff" : "#1B36D1"} stopOpacity={bare ? 0.18 : hero ? 0.28 : 0.2} />
              <stop offset="1" stopColor={hero ? "#fff" : "#1B36D1"} stopOpacity={bare ? 0.12 : 0} />
            </linearGradient>
            <linearGradient id={`b${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={hero ? "#fff" : "#3C58F0"} />
              <stop offset="1" stopColor={hero ? "#fff" : "#1B36D1"} stopOpacity={hero ? 0.7 : 1} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke={hero ? "rgb(255 255 255 / .14)" : "var(--line)"} vectorEffect="non-scaling-stroke" />
          ))}
          {!bare && placed.map((p) => (
            <line key={"t" + p.id} x1={cx(p.i)} x2={cx(p.i)} y1={8} y2={H} stroke={hero ? "rgb(255 255 255 / .22)" : "rgb(27 54 209 / .18)"} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          ))}
          {bars
            ? data.map((p, i) => {
                const v = p.value;
                const bh = v == null ? 0 : Math.max(v > 0 ? 2 : 0, H - y(v));
                const bw = Math.min(26, Math.max(2, slot * 0.62)); // few days: thin bars, not slabs
                const bx = slot * i + (slot - bw) / 2; // only in animate: motion moves by transform, an x attribute on top of it would count twice
                return (
                  <motion.rect key={i} width={bw} rx={Math.min(3, bw / 3)}
                    initial={{ x: bx, y: H, height: 0 }} animate={{ x: bx, y: H - bh, height: bh, width: bw }}
                    transition={{ duration: 0.5, ease, delay: drawn ? 0 : 0.1 + i * 0.018 }}
                    fill={`url(#b${gid})`} opacity={h == null || h === i ? 1 : 0.45} />
                );
              })
            : (
              <>
                {!tight && <motion.path initial={{ d: area || "M0,0", opacity: 0 }} animate={{ d: area || "M0,0", opacity: 1 }} transition={{ d: { duration: 0.4, ease }, opacity: { duration: 0.6, delay: drawn ? 0 : 0.35 } }} fill={`url(#a${gid})`} />}
                <motion.path initial={{ d: linePath, pathLength: 0 }} animate={{ d: linePath, pathLength: 1 }} transition={{ d: { duration: 0.4, ease }, pathLength: { duration: 0.7, ease } }} fill="none" stroke={ink} strokeWidth={bare ? 2.5 : 2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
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
        <span className="sr-only" aria-live="polite">{h != null && `${name(h)}: ${hv == null ? "no number" : format(hv)}`}</span>
        {h != null && hv != null && !bars && (
          <span className={cn("pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2", hero ? "border-white bg-brand" : "border-brand bg-card")} style={{ left: left(h), top: y(hv) }} />
        )}
        {h != null && !bare && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.14 }} className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-micro leading-4 text-white shadow-lg"
            style={{ left: `clamp(${80 - axis}px, ${left(h)}, calc(100% - 60px))`, top: -8 }}>
            <div className="text-white/70">{name(h)}</div>
            <div className="text-ui font-medium tnum">{hv == null ? "No data" : format(hv)}</div>
            {previous?.length ? <div className="text-white/70 tnum">{previousLabel} {pv == null ? "–" : format(pv)}</div> : null}
          </motion.div>
        )}

        {placed.length > 0 && (
          <div ref={strip} aria-hidden={onPin ? true : undefined} className={cn("relative mt-2", onPin && "cursor-pointer")} style={{ height: rows * step }}>
            {placed.map((p, n) => {
              const k = days.indexOf(p.i), nth = n - placed.findIndex((x) => x.i === p.i); // nth post of its day: the first lies in front, the others look out behind it
              const on = pinHover === p.id || (!!onPin && p.i === h);
              const at = { left: mid[k] + Math.min(nth, 2) * 4, top: row[k] * step, width: pw, zIndex: pinHover === p.id ? 5 : 3 - Math.min(nth, 2) };
              const settle = { initial: { opacity: 0, y: 6, scale: 0.85 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.32, ease, delay: drawn ? 0 : 0.55 + Math.min(k, 12) * 0.035 } };
              const look = <PostPin thumb={p.thumb} kind={bare ? undefined : p.kind} active={on} className={cn(pw > 18 && "rounded-[5px]", bare && (on ? "shadow-[0_0_0_2px_#fff]" : "shadow-none"), bare && !p.thumb && "bg-white/30 bg-none")} />;
              if (onPin) return <motion.span key={p.id} {...settle} className="pointer-events-none absolute -translate-x-1/2" style={at}>{look}</motion.span>;
              // Links: the area to hit grows into the free space around the picture, never over its neighbour.
              const free = Math.min(44, ...mid.filter((_, j) => j !== k && row[j] === row[k]).map((x) => Math.abs(x - mid[k])));
              const box = { ...settle, "aria-label": `Post on ${day(p.date)}: ${p.label || p.kind || "post"}`, onMouseEnter: () => setPinHover(p.id), onMouseLeave: () => setPinHover(null),
                className: "absolute -translate-x-1/2 rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring", style: at };
              const inner = <>
                <span aria-hidden className="absolute" style={{ inset: `${rows > 1 ? -2 : (ph - 44) / 2}px ${Math.min(0, (pw - free) / 2)}px` }} />
                {look}
                {on && (
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-micro leading-4 text-white shadow-lg">
                    <span className="block text-white/70">{day(p.date)} · <span className="capitalize">{p.kind || "post"}</span></span>
                    <span className="block truncate text-ui font-medium">{p.label || "Untitled"}</span>
                  </span>
                )}
              </>;
              return p.url
                ? <motion.a key={p.id} {...box} href={p.url} target="_blank" rel="noreferrer" onFocus={() => setPinHover(p.id)} onBlur={() => setPinHover(null)}>{inner}</motion.a>
                : <motion.span key={p.id} {...box} role="img">{inner}</motion.span>;
            })}
          </div>
        )}
      </div>

      {!bare && (
        <div className={cn("mt-2 flex justify-between font-mono text-micro", hero ? "text-white/70" : "text-faint")} style={{ paddingLeft: axis }}>
          {[0, 0.5, 1].map((f) => <span key={f}>{name(Math.round(f * (n - 1)))}</span>)}
        </div>
      )}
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
