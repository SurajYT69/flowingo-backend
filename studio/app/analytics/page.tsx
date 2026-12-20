"use client";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { AccountBar, SampleBadge } from "@/components/shell/account-bar";
import { AreaChart, Bars, Heatmap } from "@/components/charts/viz";
import { useAccount, useAudience, useDemo, useOverview, usePosts, useWeeklyBrief } from "@/lib/v2";
import { demoOverview, demoPosts } from "@/lib/demo";
import { compact, lakh, pct } from "@/lib/format";
import { call, img } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Segment } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { StatGrid } from "@/components/ui/stat";

const FORMAT: Record<string, string> = { REEL: "Reels", CAROUSEL_ALBUM: "Carousels", FEED: "Posts", STORY: "Stories", AD: "Ads" };

export default function Analytics() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const ov = useOverview(ig, days), ps = usePosts(ig), au = useAudience(ig), brief = useWeeklyBrief(ig);
  const stories = useQuery({ queryKey: ["stories", ig], queryFn: () => call<{ stories: { media_id: string; posted_at: string; reach: number | null; views: number | null; comments: number | null; shares: number | null; permalink?: string }[] }>(`/api/metrics/stories?ig=${encodeURIComponent(ig || "")}&days=30`), enabled: !!ig, retry: false });
  const tags = useQuery({ queryKey: ["tags", ig], queryFn: () => call<{ tagged_media: { id: string; username?: string; caption?: string; permalink?: string; like_count?: number; comments_count?: number; timestamp?: string }[] }>(`/api/metrics/tags?ig=${encodeURIComponent(ig || "")}&limit=12`), enabled: !!ig, retry: false });
  const o = demo ? demoOverview(days) : ov.data;
  const p = demo ? demoPosts() : ps.data;
  const t = o?.insights.totals;
  const kpis: [string, number | null | undefined, number | null | undefined, string][] = [
    ["Accounts reached", t?.reach, o?.change.reach, "Different accounts that saw your content in this period, each counted once."], ["Views", t?.views, o?.change.views, "Every time your posts, Reels or Stories were shown, repeats included."], ["Interactions", t?.total_interactions, o?.change.total_interactions, "Likes, comments, saves, shares and replies added up."],
    ["Profile visits", t?.profile_views, o?.change.profile_views, "Times people opened your profile."], ["Website taps", t?.website_clicks, o?.change.website_clicks, "Taps on the link in your bio."],
  ];
  const aud = demo ? null : au.data;
  const views = (o?.insights.views_by_audience || []);
  const nonF = views.find((v) => v.key.includes("NON"))?.value || 0, allV = views.reduce((a, v) => a + v.value, 0);

  return (
    <div>
      <PageHeader title="Analytics" badge={demo && <SampleBadge />} sub="Reach, views and engagement from Meta, saved every night.">
        <Segment value={String(days) as "7" | "14" | "30"} onChange={(v) => setDays(Number(v) as 7 | 14 | 30)} items={[{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }]} />
        <AccountBar />
      </PageHeader>

      {!demo && ov.isError && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-ui text-amber-900">{(ov.error as Error).message}</div>}

      <StatGrid cols={5} loading={!demo && ov.isLoading} className={cn("transition-opacity", ov.isPlaceholderData && "opacity-60")}
        items={kpis.map(([l, v, c, info]) => ({ label: l, value: v != null ? (v >= 1e5 ? lakh(v) : v.toLocaleString("en-IN")) : null, change: c, changeLabel: `vs previous ${days} days`, info }))} />

      {!demo && brief.data?.summary && (
        <div className="mt-4 rounded-xl border border-brand/15 bg-brand-soft/60 px-5 py-3 text-ui text-ink">
          <b className="font-medium text-brand-ink">Weekly brief (7d):</b> {brief.data.summary}
        </div>
      )}

      <div className="mt-5 space-y-5">
        <p className="-mt-2 text-caption text-muted-foreground">{ov.isPlaceholderData ? `Loading the last ${days} days…` : `Accounts reached counts each account once for the whole ${days} days, so one post can show more reach than this total.`}</p>
        <Card title="Reach per day"><AreaChart data={o?.insights.reach_daily || []} height={250} /></Card>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Who saw your content">
            <div className="flex items-end gap-2"><span className="font-display text-h1 font-semibold tracking-[-0.03em] tnum">{allV ? pct(nonF / allV, nonF / allV > 0.99 && nonF < allV ? 1 : 0) : "–"}</span><span className="pb-1.5 text-ui text-muted-foreground">of views from non-followers</span></div>
            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-black/[.06]"><span className="bg-brand" style={{ width: allV ? `${(nonF / allV) * 100}%` : 0 }} /></div>
            <div className="mt-6 text-caption font-medium text-ink-2">Views by format</div>
            <div className="mt-3"><Bars rows={(o?.insights.views_by_format || []).sort((a, b) => b.value - a.value).map((v, i) => ({ label: FORMAT[v.key] || v.key, value: v.value, hi: i === 0 }))} format={lakh} /></div>
          </Card>

          <Card title="New followers per day">
            {(o?.insights.new_followers_daily || []).length ? <AreaChart data={o!.insights.new_followers_daily} height={190} label="New followers" />
              : <p className="py-10 text-center text-ui text-muted-foreground">Meta reports daily new followers only for accounts with 100 or more followers.{o?.profile.followers_count != null && o.profile.followers_count < 100 ? ` This account has ${o.profile.followers_count}.` : ""}</p>}
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Best time to post (IST)" aside={p?.best_times.slots.length && !p.best_times.enough ? `Based on ${p.summary.posts} posts, a rough guide` : undefined}>{p?.best_times.slots.length ? <Heatmap slots={p.best_times.slots} /> : <p className="text-ui text-muted-foreground">Needs about 10 posts.</p>}</Card>
          <Card title="Audience" aside={aud?.note || (demo ? "Hidden in sample mode" : "")}>
            {aud && (aud.audience.age.length || aud.audience.city.length) ? (
              <div className="space-y-5">
                <Bars rows={aud.audience.age.slice(0, 5).map((r, i) => ({ label: r.key, value: r.value, hi: i === 0 }))} />
                <Bars rows={aud.audience.city.slice(0, 4).map((r, i) => ({ label: r.key.split(",")[0], value: r.value, hi: i === 0 }))} />
              </div>
            ) : (() => { const fc = o?.profile.followers_count ?? 0; return (
              <div>
                {!aud?.note && <p className="text-ui text-muted-foreground">Meta shows age, gender and city once an account has 100 or more followers.</p>}
                {!demo && fc < 100 && <><div className="mt-4 flex justify-between text-caption"><span className="text-ink-2">Followers</span><span className="tnum">{fc} of 100</span></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/[.06]"><span className="block h-full rounded-full bg-brand" style={{ width: `${fc}%` }} /></div></>}
              </div>); })()}
          </Card>
        </div>

        {!demo && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title="Archived Stories (30d)" aside="Saved every 3 h before expiry">
              {(stories.data?.stories || []).length ? (
                <ul className="divide-y divide-line text-ui tnum">
                  {stories.data!.stories.slice(0, 8).map((s) => (
                    <li key={s.media_id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-muted-foreground">{new Date(s.posted_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                      <span className="font-medium text-ink">{compact(s.reach)} reach · {compact(s.views)} views · {compact(s.shares)} shares</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-ui text-muted-foreground">No archived Stories yet. Live Stories are captured automatically every 3 hours.</p>}
            </Card>

            <Card title="Tagged media (UGC)" aside={`${tags.data?.tagged_media?.length || 0} recent`}>
              {(tags.data?.tagged_media || []).length ? (
                <ul className="divide-y divide-line text-ui">
                  {tags.data!.tagged_media.filter((m, i, a) => a.findIndex((x) => x.id === m.id || (x.permalink && x.permalink === m.permalink)) === i).slice(0, 6).map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                      <a href={m.permalink} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium text-brand-ink hover:underline">@{m.username || "creator"}: {m.caption || "Tagged post"}</a>
                      <span className="shrink-0 font-mono text-micro text-muted-foreground tnum">{m.like_count ?? 0} likes</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-ui text-muted-foreground">Posts where other accounts tag you appear here automatically.</p>}
            </Card>
          </div>
        )}
      </div>

      <DataTable className="mt-5" title="Posts" rows={p?.posts || []} rowKey={(x) => x.id} loading={!demo && ps.isLoading} defaultSort={{ key: "date", dir: "desc" }} pageSize={20}
        search={(x) => `${x.caption || ""} ${x.kind}`} searchPlaceholder="Search captions" empty="No posts yet."
        columns={[
          { key: "post", header: "Post", cell: (x) => (
            <a href={x.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3">
              <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-surface-2">{x.thumb && <img src={img(x.thumb) || undefined} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />}</span>
              <span className="min-w-0 max-w-[260px]"><span className="block truncate font-medium text-ink">{x.caption || "Untitled"}</span><span className="text-caption capitalize text-muted-foreground">{x.kind}</span></span>
              <ExternalLink className="size-3.5 shrink-0 text-faint opacity-0 group-hover:opacity-100" />
            </a>) },
          { key: "date", header: "Date", sort: (x) => x.date, cell: (x) => <span className="whitespace-nowrap text-muted-foreground">{new Date(x.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>, hide: "sm" },
          { key: "reach", header: "Reach", align: "right", sort: (x) => x.reach, cell: (x) => compact(x.reach) },
          { key: "views", header: "Views", align: "right", sort: (x) => x.views, cell: (x) => compact(x.views), hide: "md" },
          { key: "likes", header: "Likes", align: "right", sort: (x) => x.likes, cell: (x) => compact(x.likes), hide: "lg" },
          { key: "comments", header: "Comments", align: "right", sort: (x) => x.comments, cell: (x) => compact(x.comments), hide: "lg" },
          { key: "saves", header: "Saves", align: "right", sort: (x) => x.saves, cell: (x) => compact(x.saves), hide: "md" },
          { key: "shares", header: "Shares", align: "right", sort: (x) => x.shares, cell: (x) => compact(x.shares), hide: "md" },
          { key: "er", header: "Engagement", align: "right", sort: (x) => x.engagement_on_reach, info: "Likes, comments, saves and shares divided by reach", cell: (x) => <span className="font-medium">{pct(x.engagement_on_reach)}</span> },
        ]} />
    </div>
  );
}
