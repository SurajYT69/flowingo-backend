"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { ExternalLink } from "lucide-react";
import { AccountBar, SampleBadge } from "@/components/shell/account-bar";
import { AreaChart, Bars, Heatmap } from "@/components/charts/viz";
import { useAccount, useAudience, useDemo, useOverview, usePosts, useWeeklyBrief, type Post } from "@/lib/v2";
import { demoOverview, demoPosts } from "@/lib/demo";
import { compact, lakh, pct } from "@/lib/format";
import { call, img } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const FORMAT: Record<string, string> = { REEL: "Reels", CAROUSEL_ALBUM: "Carousels", FEED: "Posts", STORY: "Stories", AD: "Ads" };
const SORTS: [keyof Post, string][] = [["date", "Newest"], ["reach", "Reach"], ["views", "Views"], ["engagement_on_reach", "Engagement"], ["saves", "Saves"], ["shares", "Shares"]];

export default function Analytics() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const [sort, setSort] = useState<keyof Post>("date");
  const ov = useOverview(ig, days), ps = usePosts(ig), au = useAudience(ig), brief = useWeeklyBrief(ig);
  const stories = useQuery({ queryKey: ["stories", ig], queryFn: () => call<{ stories: { media_id: string; posted_at: string; reach: number | null; views: number | null; comments: number | null; shares: number | null; permalink?: string }[] }>(`/api/metrics/stories?ig=${encodeURIComponent(ig || "")}&days=30`), enabled: !!ig, retry: false });
  const tags = useQuery({ queryKey: ["tags", ig], queryFn: () => call<{ tagged_media: { id: string; username?: string; caption?: string; permalink?: string; like_count?: number; comments_count?: number; timestamp?: string }[] }>(`/api/metrics/tags?ig=${encodeURIComponent(ig || "")}&limit=12`), enabled: !!ig, retry: false });
  const o = demo ? demoOverview(days) : ov.data;
  const p = demo ? demoPosts() : ps.data;
  const t = o?.insights.totals;
  const posts = [...(p?.posts || [])].sort((a, b) => sort === "date" ? b.date.localeCompare(a.date) : ((b[sort] as number) || 0) - ((a[sort] as number) || 0));
  const kpis: [string, number | null | undefined, number | null | undefined][] = [
    ["Accounts reached", t?.reach, o?.change.reach], ["Views", t?.views, o?.change.views], ["Interactions", t?.total_interactions, o?.change.total_interactions],
    ["Profile visits", t?.profile_views, o?.change.profile_views], ["Website taps", t?.website_clicks, o?.change.website_clicks],
  ];
  const aud = demo ? null : au.data;
  const views = (o?.insights.views_by_audience || []);
  const nonF = views.find((v) => v.key.includes("NON"))?.value || 0, allV = views.reduce((a, v) => a + v.value, 0);

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-[38px] text-ink">Analytics</h1>
          <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted-foreground">Reach, views and engagement from Meta, saved every night.{demo && <SampleBadge />}</p>
        </div>
        <AccountBar>
          <div className="flex rounded-full border border-line-strong bg-white p-0.5 text-[12.5px] shadow-xs">
            {([7, 14, 30] as const).map((d) => (
              <button key={d} type="button" onClick={() => setDays(d)} className={cn("relative rounded-full px-3 py-1.5 font-medium", days === d ? "text-white" : "text-muted-foreground hover:text-ink")}>
                {days === d && <motion.span layoutId="range" className="absolute inset-0 rounded-full bg-ink" />}<span className="relative">{d} days</span>
              </button>
            ))}
          </div>
        </AccountBar>
      </header>

      {!demo && ov.isError && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">{(ov.error as Error).message}</div>}

      <div className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--line)] transition-opacity md:grid-cols-5", ov.isPlaceholderData && "opacity-60")} aria-busy={ov.isFetching}>
        {kpis.map(([l, v, c]) => (
          <div key={l} className="bg-white p-5">
            <div className="text-[12px] text-muted-foreground">{l}</div>
            <div className="mt-1 font-display text-[26px] font-semibold tracking-[-0.03em] tnum">{v != null ? (v >= 1e5 ? lakh(v) : v.toLocaleString("en-IN")) : "–"}</div>
            {c != null && <div className={cn("text-[12px] font-medium tnum", c >= 0 ? "text-emerald-700" : "text-rose-700")}>{c >= 0 ? "+" : ""}{(c * 100).toFixed(0)}% vs before</div>}
          </div>
        ))}
      </div>

      {!demo && brief.data?.summary && (
        <div className="mt-4 rounded-xl border border-brand/15 bg-brand-soft/60 px-5 py-3 text-[13px] text-ink">
          <b className="font-medium text-brand-ink">Weekly brief (7d):</b> {brief.data.summary}
        </div>
      )}

      <div className="mt-5 space-y-5">
        <p className="-mt-2 text-[12px] text-muted-foreground">{ov.isPlaceholderData ? `Loading the last ${days} days…` : `Accounts reached counts each account once for the whole ${days} days, so one post can show more reach than this total.`}</p>
        <Card title="Reach per day"><AreaChart data={o?.insights.reach_daily || []} height={250} /></Card>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Who saw your content">
            <div className="flex items-end gap-2"><span className="font-display text-[34px] font-semibold tracking-[-0.03em] tnum">{allV ? pct(nonF / allV, nonF / allV > 0.99 && nonF < allV ? 1 : 0) : "–"}</span><span className="pb-1.5 text-[13px] text-muted-foreground">of views from non-followers</span></div>
            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-black/[.06]"><span className="bg-brand" style={{ width: allV ? `${(nonF / allV) * 100}%` : 0 }} /></div>
            <div className="mt-6 text-[12px] font-medium text-ink-2">Views by format</div>
            <div className="mt-3"><Bars rows={(o?.insights.views_by_format || []).sort((a, b) => b.value - a.value).map((v, i) => ({ label: FORMAT[v.key] || v.key, value: v.value, hi: i === 0 }))} format={lakh} /></div>
          </Card>

          <Card title="New followers per day">
            {(o?.insights.new_followers_daily || []).length ? <AreaChart data={o!.insights.new_followers_daily} height={190} label="New followers" />
              : <p className="py-10 text-center text-[13px] text-muted-foreground">Meta reports daily new followers only for accounts with 100 or more followers.{o?.profile.followers_count != null && o.profile.followers_count < 100 ? ` This account has ${o.profile.followers_count}.` : ""}</p>}
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Best time to post (IST)" aside={p?.best_times.slots.length && !p.best_times.enough ? `Based on ${p.summary.posts} posts, a rough guide` : undefined}>{p?.best_times.slots.length ? <Heatmap slots={p.best_times.slots} /> : <p className="text-[13px] text-muted-foreground">Needs about 10 posts.</p>}</Card>
          <Card title="Audience" aside={aud?.note || (demo ? "Hidden in sample mode" : "")}>
            {aud && (aud.audience.age.length || aud.audience.city.length) ? (
              <div className="space-y-5">
                <Bars rows={aud.audience.age.slice(0, 5).map((r, i) => ({ label: r.key, value: r.value, hi: i === 0 }))} />
                <Bars rows={aud.audience.city.slice(0, 4).map((r, i) => ({ label: r.key.split(",")[0], value: r.value, hi: i === 0 }))} />
              </div>
            ) : (() => { const fc = o?.profile.followers_count ?? 0; return (
              <div>
                {!aud?.note && <p className="text-[13px] text-muted-foreground">Meta shows age, gender and city once an account has 100 or more followers.</p>}
                {!demo && fc < 100 && <><div className="mt-4 flex justify-between text-[12px]"><span className="text-ink-2">Followers</span><span className="tnum">{fc} of 100</span></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/[.06]"><span className="block h-full rounded-full bg-brand" style={{ width: `${fc}%` }} /></div></>}
              </div>); })()}
          </Card>
        </div>

        {!demo && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title="Archived Stories (30d)" aside="Saved every 3 h before expiry">
              {(stories.data?.stories || []).length ? (
                <ul className="divide-y divide-line text-[12.5px] tnum">
                  {stories.data!.stories.slice(0, 8).map((s) => (
                    <li key={s.media_id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-muted-foreground">{new Date(s.posted_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                      <span className="font-medium text-ink">{compact(s.reach)} reach · {compact(s.views)} views · {compact(s.shares)} shares</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted-foreground">No archived Stories yet. Live Stories are captured automatically every 3 hours.</p>}
            </Card>

            <Card title="Tagged media (UGC)" aside={`${tags.data?.tagged_media?.length || 0} recent`}>
              {(tags.data?.tagged_media || []).length ? (
                <ul className="divide-y divide-line text-[12.5px]">
                  {tags.data!.tagged_media.filter((m, i, a) => a.findIndex((x) => x.id === m.id || (x.permalink && x.permalink === m.permalink)) === i).slice(0, 6).map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                      <a href={m.permalink} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium text-brand-ink hover:underline">@{m.username || "creator"}: {m.caption || "Tagged post"}</a>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tnum">{m.like_count ?? 0} likes</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted-foreground">Posts where other accounts tag you appear here automatically.</p>}
            </Card>
          </div>
        )}
      </div>

      <section className="card-surface mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <h2 className="text-[13px] font-medium text-ink-2">Posts <span className="text-muted-foreground">· {posts.length}</span></h2>
          <div className="flex flex-wrap gap-1">
            {SORTS.map(([k, l]) => <button key={k} type="button" onClick={() => setSort(k)} className={cn("rounded-full px-2.5 py-1 text-[12px] font-medium", sort === k ? "bg-ink text-white" : "text-muted-foreground hover:bg-surface-2 hover:text-ink")}>{l}</button>)}
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px] tnum">
            <thead><tr className="border-y border-line text-left text-[12px] text-muted-foreground">{["Post", "Date", "Reach", "Views", "Likes", "Comments", "Saves", "Shares", "Engagement"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 font-normal first:px-5">{h}</th>)}</tr></thead>
            <tbody>
              {posts.map((x) => (
                <tr key={x.id} className="border-b border-line transition-colors last:border-0 hover:bg-surface-2/60">
                  <td className="px-5 py-2.5"><a href={x.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3">
                    <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-[linear-gradient(160deg,#2B2440,#DB6F4B)]">{x.thumb && <img src={img(x.thumb) || undefined} alt="" className="size-full object-cover" />}</span>
                    <span className="min-w-0 max-w-[260px]"><span className="block truncate font-medium text-ink">{x.caption || "Untitled"}</span><span className="text-[11.5px] capitalize text-muted-foreground">{x.kind}</span></span>
                    <ExternalLink className="size-3.5 shrink-0 text-faint opacity-0 group-hover:opacity-100" /></a></td>
                  <td className="whitespace-nowrap px-4 text-muted-foreground">{new Date(x.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                  <td className="px-5">{compact(x.reach)}</td><td className="px-5">{compact(x.views)}</td><td className="px-5">{compact(x.likes)}</td><td className="px-5">{compact(x.comments)}</td><td className="px-5">{compact(x.saves)}</td><td className="px-5">{compact(x.shares)}</td>
                  <td className="px-5 font-medium">{pct(x.engagement_on_reach)}</td>
                </tr>
              ))}
              {!posts.length && <tr><td colSpan={9} className="px-5 py-10 text-center text-muted-foreground">{ps.isLoading ? "Loading posts…" : "No posts yet."}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
