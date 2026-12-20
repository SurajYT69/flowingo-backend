"use client";
import { motion } from "motion/react";
import { ExternalLink, X } from "lucide-react";
import { AreaChart, Bars } from "@/components/charts/viz";
import { useCompetitorDetail } from "@/lib/v2";
import { compact } from "@/lib/format";
import { img } from "@/lib/api";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

/** Side panel with one competitor's public history: followers over time, what they post, when, and with whom. */
export function CompetitorDrawer({ u, onClose }: { u: string; onClose: () => void }) {
  const q = useCompetitorDetail(u);
  const d = q.data;
  const series = (d?.series || []).filter((s) => s.followers != null).map((s) => ({ date: s.date, value: s.followers as number }));
  const p = d?.profile;
  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px]" onClick={onClose} />
      <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        role="dialog" aria-label={`@${u}`} className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-line bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h2 className="font-display text-[20px] font-semibold">@{u}</h2>
            <p className="text-[12.5px] text-muted-foreground">{d ? `${d.posts_90d} posts in the last 90 days` : "Loading…"}</p>
          </div>
          <div className="flex items-center gap-1">
            <a href={`https://www.instagram.com/${u}/`} target="_blank" rel="noreferrer" className={btn.ghost}>Instagram<ExternalLink className="size-3.5" /></a>
            <button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button>
          </div>
        </div>
        <div className="flex-1 space-y-7 overflow-y-auto px-6 py-5">
          {q.isError && <p className="text-[13px] text-rose-700">{(q.error as Error).message}</p>}
          {q.isLoading && <div className="h-64 animate-pulse rounded-xl bg-surface-2" />}
          {d && (
            <>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line sm:grid-cols-4">
                {[["Followers", compact(p?.followers)], ["30 days", p?.followers_30d != null ? (p.followers_30d > 0 ? "+" : "") + compact(p.followers_30d) : "–"], ["Engagement", p?.er_median_pct != null ? p.er_median_pct + "%" : "–"], ["Posts a week", p?.posts_per_week != null ? String(p.posts_per_week) : "–"]].map(([l, v]) => (
                  <div key={l} className="bg-white p-3.5"><div className="text-[11.5px] text-muted-foreground">{l}</div><div className="mt-0.5 font-display text-[20px] font-semibold tnum">{v}</div></div>
                ))}
              </div>

              <section>
                <h3 className="mb-2 text-[13px] font-semibold">Followers over time</h3>
                {series.length > 1 ? <AreaChart data={series} height={180} label="Followers" format={(v) => compact(v)} />
                  : <p className="rounded-lg bg-surface-2 px-4 py-6 text-center text-[13px] text-muted-foreground">One snapshot so far. The trend line starts after the next daily refresh.</p>}
              </section>

              <div className="grid gap-6 sm:grid-cols-2">
                <section>
                  <h3 className="mb-3 text-[13px] font-semibold">What they post</h3>
                  <Bars rows={d.format_mix.sort((a, b) => b.posts - a.posts).map((f, i) => ({ label: `${f.format} · ${f.er_median_pct ?? "–"}%`, value: f.posts, hi: i === 0 }))} format={(v) => `${v} posts`} />
                </section>
                <section>
                  <h3 className="mb-3 text-[13px] font-semibold">When they post (IST)</h3>
                  {d.posting_times_ist.length ? (
                    <ul className="space-y-1.5 text-[12.5px]">
                      {d.posting_times_ist.slice(0, 5).map((t) => <li key={t.day + t.block_ist} className="flex justify-between"><span>{t.day}, {t.block_ist.replace("-", ":00 to ")}:00</span><span className="text-muted-foreground tnum">{t.posts} posts</span></li>)}
                    </ul>
                  ) : <p className="text-[13px] text-muted-foreground">No posts yet.</p>}
                </section>
              </div>

              <section>
                <h3 className="mb-3 text-[13px] font-semibold">Best posts, by engagement</h3>
                {d.top_posts.length ? (
                  <div className="grid grid-cols-3 gap-3">
                    {d.top_posts.map((x) => (
                      <a key={x.media_id} href={x.url} target="_blank" rel="noreferrer" className="group min-w-0">
                        <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-surface-2">
                          {x.thumb && <img src={img(x.thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover transition-transform group-hover:scale-[1.03]" />}
                          {x.sponsored && <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] text-white">Paid</span>}
                        </div>
                        <div className="mt-1 text-[11.5px] text-muted-foreground tnum">{x.er_pct}% · {x.views != null ? compact(x.views) + " views" : compact(x.likes) + " likes"}</div>
                      </a>
                    ))}
                  </div>
                ) : <p className="text-[13px] text-muted-foreground">Posts count here once they are 2 days old.</p>}
              </section>

              <section>
                <h3 className="mb-2 text-[13px] font-semibold">Brands and creators they tag</h3>
                {d.collabs.length ? (
                  <ul className="divide-y divide-line text-[12.5px]">
                    {d.collabs.map((c) => <li key={c.handle} className="flex items-center justify-between py-2"><span>@{c.handle}{c.sponsored > 0 && <span className="ml-2 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10.5px] text-amber-800">paid</span>}</span><span className="text-muted-foreground tnum">{c.posts} post{c.posts > 1 ? "s" : ""} · last {new Date(c.last + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></li>)}
                  </ul>
                ) : <p className="text-[13px] text-muted-foreground">No tags in recent posts.</p>}
              </section>

              <p className={cn("text-[11.5px] text-muted-foreground")}>{d.note}</p>
            </>
          )}
        </div>
      </motion.aside>
    </>
  );
}
