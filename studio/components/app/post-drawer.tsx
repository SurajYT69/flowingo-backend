"use client";
/* One post. Question: is it doing better than my usual post, and where did its views come from?
   Moment = the growth curve on cobalt: this post vs the median post of the same format on the same day of its life. */
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ExternalLink, X } from "lucide-react";
import { PostPin, TimeChart } from "@/components/charts/time-chart";
import { usePostCurve, type CurveMetric, type Post, type PostCurve } from "@/lib/v2";
import { demoCurve } from "@/lib/demo";
import { compact, pct } from "@/lib/format";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const METRICS: { key: CurveMetric; label: string }[] = [{ key: "views", label: "Views" }, { key: "reach", label: "Reach" }, { key: "interactions", label: "Interactions" }];
const NOUN: Record<string, string> = { reel: "reel", carousel: "carousel", photo: "photo" };

function headline(c: PostCurve, noun: string): string {
  const l = c.latest;
  if (!l) return "";
  if (l.times == null || l.times === 1) return `Level with your usual ${noun} on day ${l.day}`;
  return `${l.times}× your usual ${noun} on day ${l.day}`;
}

/** Why the comparison is missing, in words. Never a line drawn from too few posts. */
function reason(c: PostCurve, noun: string, ageDays: number): string {
  const has = c.days.some((d) => d.value != null);
  if (!has) return ageDays > 30 ? "Daily readings cover a post's first 30 days. This one is older" : "The first daily reading arrives within 6 hours";
  const more = c.needs - c.compared_posts;
  return more > 0 ? `${more} more ${noun}${more === 1 ? "" : "s"} with daily readings and you can compare` : `Not enough ${noun}s have a reading for the same day yet`;
}

export function PostDrawer({ post, ig, demo, onClose }: { post: Post; ig?: string; demo: boolean; onClose: () => void }) {
  const [metric, setMetric] = useState<CurveMetric>("views");
  const [now] = useState(() => Date.now());
  const close = useRef<HTMLButtonElement>(null);
  const q = usePostCurve(demo ? undefined : ig, post.id, metric);
  const c = demo ? demoCurve(post, metric) : q.data;
  const noun = NOUN[post.kind] || "post";
  const start = new Date(post.date.slice(0, 10) + "T00:00:00");
  const ageDays = Math.floor((now - start.getTime()) / 864e5);
  const readings = c?.days.filter((d) => d.value != null).length ?? 0;
  const dateOf = (n: number) => { const d = new Date(start); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const fb = post.facebook_views, igv = post.instagram_views;
  const total = fb != null && igv != null ? fb + igv : 0;

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); back?.focus?.(); };
  }, [onClose]);

  const stats: [string, string][] = [
    ["Views", compact(post.views)], ["Reach", compact(post.reach)], ["Engagement on reach", pct(post.engagement_on_reach)],
    post.kind === "reel" && post.watch_s != null ? ["Average watch", `${post.watch_s} s`] : ["Saves", compact(post.saves)],
  ];

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-ink/20" onClick={onClose} />
      <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        role="dialog" aria-modal="true" aria-label={post.caption || "Post"} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-line bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <PostPin thumb={post.thumb} kind={post.kind} className="w-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lead font-medium text-ink">{post.caption || "Untitled"}</h2>
            <p className="text-caption text-muted-foreground"><span className="capitalize">{post.kind}</span>, {start.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
          {!demo && <a href={post.url} target="_blank" rel="noreferrer" aria-label="Open on Instagram" className={btn.icon}><ExternalLink /></a>}
          <button ref={close} type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
            {stats.map(([l, v]) => (
              <div key={l} className="flex flex-col justify-between gap-1 bg-card p-3"><dt className="text-caption text-muted-foreground">{l}</dt><dd className="text-h3 font-medium text-ink tnum">{v}</dd></div>
            ))}
          </dl>

          <section className="cobalt-hero overflow-hidden rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-ui text-white/65">Growth since posting</h3>
                <p className="mt-0.5 min-h-6 text-lead font-medium text-white">{c ? (c.enough ? headline(c, noun) : readings > 1 ? "Building your usual" : "Not enough readings yet") : ""}</p>
              </div>
              <div role="radiogroup" aria-label="Metric" className="flex rounded-lg bg-white/10 p-0.5">
                {METRICS.map((m) => (
                  <button key={m.key} type="button" role="radio" aria-checked={metric === m.key} onClick={() => setMetric(m.key)}
                    className={cn("h-7 rounded-md px-2.5 text-caption font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white", metric === m.key ? "bg-white text-brand-ink" : "text-white/75 hover:text-white")}>{m.label}</button>
                ))}
              </div>
            </div>
            <div className="mt-4">
              {!demo && q.isError ? <p className="grid h-[180px] place-items-center text-center text-ui text-white/75">{(q.error as Error).message}</p>
                : !c ? <div className="h-[180px] rounded-lg bg-white/8" />
                : readings > 1 ? (
                  <TimeChart key={metric} tone="hero" height={180} label={METRICS.find((m) => m.key === metric)!.label}
                    data={c.days.map((d) => ({ date: dateOf(d.day), value: d.value }))} previous={c.enough ? c.days.map((d) => d.usual) : undefined}
                    previousLabel="Usual" tick={(i) => (i === 0 ? "Posted" : `Day ${i}`)} />
                ) : <p className="grid h-[120px] place-items-center px-6 text-center text-ui text-white/75">{reason(c, noun, ageDays)}</p>}
            </div>
            {c && readings > 1 && (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-white/65">
                {c.enough ? <>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-3.5 rounded bg-white" />This {noun}</span>
                  <span className="flex items-center gap-1.5"><span className="w-3.5 border-t-[1.5px] border-dashed border-white/50" />Median of {c.compared_posts} other {noun}s</span>
                </> : <span>{reason(c, noun, ageDays)}</span>}
              </div>
            )}
          </section>

          {post.kind === "reel" && (
            <section>
              <h3 className="text-body font-medium text-ink">Where it was watched</h3>
              {fb != null && igv != null && total > 0 ? (
                <>
                  <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                    <span className="bg-brand" style={{ width: `${(igv / total) * 100}%` }} /><span className="flex-1 bg-line-strong" />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-4">
                    {([["Instagram", igv, "bg-brand"], ["Facebook", fb, "bg-line-strong"]] as const).map(([l, v, dot]) => (
                      <div key={l}><dt className="flex items-center gap-1.5 text-caption text-muted-foreground"><span className={cn("size-2 rounded-full", dot)} />{l}</dt>
                        <dd className="mt-0.5 text-lead font-medium text-ink tnum">{compact(v)} <span className="text-caption font-normal text-muted-foreground">{Math.round((v / total) * 100)}% of views</span></dd></div>
                    ))}
                  </dl>
                </>
              ) : <p className="mt-1 text-ui text-muted-foreground">Meta sent no Facebook views for this reel, so there is no split to show</p>}
            </section>
          )}
        </div>
      </motion.aside>
    </>
  );
}
