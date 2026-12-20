"use client";
import { useState } from "react";
import { ExternalLink, Sparkles } from "lucide-react";
import { AreaChart, Bars, Heatmap } from "@/components/charts/viz";
import { useAccount, useAudience, useDemo, useOverview, usePosts, useWeeklyBrief, type Totals } from "@/lib/v2";
import { demoOverview, demoPosts } from "@/lib/demo";
import { compact, lakh, pct } from "@/lib/format";
import { call, img } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { btn, Card } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Segment } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/data-table";
import { StatGrid } from "@/components/ui/stat";
import { Popover, Tip } from "@/components/ui/tooltip";

const FORMAT: Record<string, string> = { REEL: "Reels", CAROUSEL_ALBUM: "Carousels", FEED: "Posts", STORY: "Stories", AD: "Ads" };

export default function Analytics() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const [showAllPosts, setShowAllPosts] = useState(false);

  const ov = useOverview(ig, days);
  const ps = usePosts(ig, undefined, showAllPosts ? null : days);
  const au = useAudience(ig);
  const brief = useWeeklyBrief(ig);
  const stories = useQuery({
    queryKey: ["stories", ig],
    queryFn: () => call<{ stories: { media_id: string; posted_at: string; reach: number | null; views: number | null; comments: number | null; shares: number | null; permalink?: string }[] }>(`/api/metrics/stories?ig=${encodeURIComponent(ig || "")}&days=30`),
    enabled: !!ig,
    retry: false,
  });
  const tags = useQuery({
    queryKey: ["tags", ig],
    queryFn: () => call<{ tagged_media: { id: string; username?: string; caption?: string; permalink?: string; like_count?: number; comments_count?: number; timestamp?: string }[] }>(`/api/metrics/tags?ig=${encodeURIComponent(ig || "")}&limit=12`),
    enabled: !!ig,
    retry: false,
  });

  const o = demo ? demoOverview(days) : ov.data;
  const p = demo ? demoPosts(showAllPosts ? null : days) : ps.data;
  const t = o?.insights.totals;
  const prevTotals = o?.previous;

  const kpis: { key: keyof Totals; label: string; info: string }[] = [
    { key: "reach", label: "Reach", info: "Unique accounts that saw any of your posts, Stories or Reels in this period." },
    { key: "views", label: "Views", info: "Every time your posts, Reels or Stories were shown, repeats included." },
    { key: "total_interactions", label: "Interactions", info: "Likes, comments, saves, shares and replies added up." },
    { key: "profile_views", label: "Profile visits", info: "Times people opened your profile." },
    { key: "website_clicks", label: "Website taps", info: "Taps on the link in your bio." },
  ];

  const aud = demo ? null : au.data;
  const views = o?.insights.views_by_audience || [];
  const nonF = views.find((v) => v.key.includes("NON"))?.value || 0;
  const allV = views.reduce((a, v) => a + v.value, 0);
  const hasBrief = !demo && !!brief.data?.summary && !/not enough/i.test(brief.data.summary);
  const postsUsed = p?.best_times?.posts_used ?? p?.summary?.posts ?? 0;
  const moreNeeded = Math.max(1, 8 - postsUsed);

  return (
    <div>
      <PageHeader title="Analytics">
        {hasBrief && (
          <Popover
            align="end"
            className="w-[340px] max-w-[calc(100vw-24px)] p-4"
            trigger={
              <button type="button" className={btn.secondary}>
                <Sparkles className="size-4 text-brand" />
                Summarize my week
              </button>
            }
          >
            <div className="text-ui font-medium text-ink">Last 7 days</div>
            {brief.data?.bullets?.length ? (
              <ul className="mt-2 space-y-1.5 text-ui text-ink-2">
                {brief.data.bullets.map((b) => <li key={b}>{b}</li>)}
              </ul>
            ) : (
              <p className="mt-2 text-ui text-ink-2">{brief.data?.summary}</p>
            )}
          </Popover>
        )}
        <Tip content="Daily metrics save after 02:00 IST. Posts update every 6 hours.">
          <span tabIndex={0} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-caption text-muted-foreground">
            <span className="size-1.5 rounded-full bg-live" aria-hidden />
            Updated
          </span>
        </Tip>
        <Segment
          value={String(days) as "7" | "14" | "30"}
          onChange={(v) => { setDays(Number(v) as 7 | 14 | 30); setShowAllPosts(false); }}
          items={[{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }]}
        />
      </PageHeader>

      {!demo && ov.isError && <div className="mb-5 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-ui text-warn">{(ov.error as Error).message}</div>}

      <StatGrid
        cols={5}
        loading={!demo && ov.isLoading}
        className={cn("transition-opacity", ov.isPlaceholderData && "opacity-60")}
        items={kpis.map(({ key, label, info }) => {
          const v = t?.[key];
          return {
            label,
            value: v != null ? (v >= 1e5 ? lakh(v) : v.toLocaleString("en-IN")) : null,
            cur: v,
            prev: prevTotals?.[key],
            change: o?.change[key],
            changeLabel: `vs prior ${days}d`,
            info,
          };
        })}
      />

      <div className="mt-5 space-y-5">
        <Card title="Reach per day" aside={ov.isPlaceholderData ? `Loading ${days} days…` : `Last ${days} days`}>
          <AreaChart data={o?.insights.reach_daily || []} height={250} />
        </Card>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Who saw your content">
            <div className="flex items-end gap-2">
              <span className="font-display text-h1 font-semibold tracking-[-0.03em] tnum">{allV ? pct(nonF / allV, nonF / allV > 0.99 && nonF < allV ? 1 : 0) : "–"}</span>
              <span className="pb-1.5 text-ui text-muted-foreground">of views from non-followers</span>
            </div>
            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-ink/8"><span className="bg-brand" style={{ width: allV ? `${(nonF / allV) * 100}%` : 0 }} /></div>
            <div className="mt-6 text-caption font-medium text-ink-2">Views by format</div>
            <div className="mt-3"><Bars rows={(o?.insights.views_by_format || []).sort((a, b) => b.value - a.value).map((v, i) => ({ label: FORMAT[v.key] || v.key, value: v.value, hi: i === 0 }))} format={lakh} /></div>
          </Card>

          <Card title="New followers per day">
            {(o?.insights.new_followers_daily || []).length ? <AreaChart data={o!.insights.new_followers_daily} height={190} label="New followers" />
              : <p className="py-10 text-center text-ui text-muted-foreground">Meta reports daily new followers only for accounts with 100 or more followers.{o?.profile.followers_count != null && o.profile.followers_count < 100 ? ` This account has ${o.profile.followers_count}.` : ""}</p>}
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Best time to post" aside="IST">
            {p?.best_times?.enough && p.best_times.slots.length ? (
              <Heatmap slots={p.best_times.slots} />
            ) : (
              <div className="py-8 text-center text-ui text-muted-foreground">
                Post {moreNeeded} more {moreNeeded === 1 ? "time" : "times"} to see your best times.
              </div>
            )}
          </Card>

          <Card title="Audience" aside={aud?.note || (demo ? "Sample data" : "")}>
            {aud && (aud.audience.age.length || aud.audience.city.length) ? (
              <div className="space-y-5">
                <Bars rows={aud.audience.age.slice(0, 5).map((r, i) => ({ label: r.key, value: r.value, hi: i === 0 }))} />
                <Bars rows={aud.audience.city.slice(0, 4).map((r, i) => ({ label: r.key.split(",")[0], value: r.value, hi: i === 0 }))} />
              </div>
            ) : (() => { const fc = o?.profile.followers_count ?? 0; return (
              <div>
                {!aud?.note && <p className="text-ui text-muted-foreground">Meta shows age, gender and city once an account has 100 or more followers.</p>}
                {!demo && fc < 100 && <><div className="mt-4 flex justify-between text-caption"><span className="text-ink-2">Followers</span><span className="tnum">{fc} of 100</span></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink/8"><span className="block h-full rounded-full bg-brand" style={{ width: `${fc}%` }} /></div></>}
              </div>); })()}
          </Card>
        </div>

        {!demo && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title="Archived Stories (30d)" aside="Saved every 3 h">
              {(stories.data?.stories || []).length ? (
                <ul className="divide-y divide-line text-ui tnum">
                  {stories.data!.stories.slice(0, 8).map((s) => (
                    <li key={s.media_id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-muted-foreground">{new Date(s.posted_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                      <span className="font-medium text-ink">{compact(s.reach)} reach · {compact(s.views)} views · {compact(s.shares)} shares</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-ui text-muted-foreground">No archived Stories yet. Live Stories are captured every 3 hours.</p>}
            </Card>

            <Card title="Tagged media (UGC)" aside={`${tags.data?.tagged_media?.length || 0} recent`}>
              {(tags.data?.tagged_media || []).length ? (
                <ul className="divide-y divide-line text-ui">
                  {tags.data!.tagged_media.filter((m, i, a) => a.findIndex((x) => x.id === m.id || (x.permalink && x.permalink === m.permalink)) === i).slice(0, 6).map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                      <a href={m.permalink} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium text-brand-ink hover:underline">@{m.username || "creator"}: {m.caption || "Tagged post"}</a>
                      <span className="shrink-0 text-caption text-muted-foreground tnum">{m.like_count ?? 0} likes</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-ui text-muted-foreground">Posts where other accounts tag you appear here.</p>}
            </Card>
          </div>
        )}
      </div>

      <DataTable
        className="mt-5"
        title={showAllPosts ? "All posts" : `Posts (${days}d)`}
        rows={p?.posts || []}
        rowKey={(x) => x.id}
        loading={!demo && ps.isLoading}
        defaultSort={{ key: "date", dir: "desc" }}
        pageSize={20}
        search={(x) => `${x.caption || ""} ${x.kind}`}
        searchPlaceholder="Search captions"
        empty={
          showAllPosts
            ? "No posts yet."
            : (
              <span>
                No posts in the last {days} days.{" "}
                <button type="button" onClick={() => setShowAllPosts(true)} className="font-medium text-brand-ink hover:underline">
                  Show all posts
                </button>
              </span>
            )
        }
        toolbar={
          <button
            type="button"
            onClick={() => setShowAllPosts((v) => !v)}
            className="text-ui font-medium text-brand-ink hover:underline"
          >
            {showAllPosts ? `Filter to ${days} days` : `Show all posts${p?.total_posts_all_time != null ? ` (${p.total_posts_all_time})` : ""}`}
          </button>
        }
        columns={[
          { key: "post", header: "Post", cell: (x) => (
            <a href={x.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3">
              <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-soft">{x.thumb && <img src={img(x.thumb) || undefined} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />}</span>
              <span className="min-w-0 max-w-[260px]"><span className="block truncate font-medium text-ink">{x.caption || "Untitled"}</span><span className="text-caption capitalize text-muted-foreground">{x.kind}</span></span>
              <ExternalLink className="size-3.5 shrink-0 text-faint opacity-0 group-hover:opacity-100" />
            </a>) },
          { key: "date", header: "Date", sort: (x) => x.date, cell: (x) => <span className="whitespace-nowrap text-muted-foreground">{new Date(x.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>, hide: "sm" },
          { key: "reach", header: "Post reach", align: "right", sort: (x) => x.reach, cell: (x) => compact(x.reach) },
          { key: "views", header: "Views", align: "right", sort: (x) => x.views, cell: (x) => compact(x.views), hide: "md" },
          { key: "likes", header: "Likes", align: "right", sort: (x) => x.likes, cell: (x) => compact(x.likes), hide: "lg" },
          { key: "comments", header: "Comments", align: "right", sort: (x) => x.comments, cell: (x) => compact(x.comments), hide: "lg" },
          { key: "saves", header: "Saves", align: "right", sort: (x) => x.saves, cell: (x) => compact(x.saves), hide: "md" },
          { key: "shares", header: "Shares", align: "right", sort: (x) => x.shares, cell: (x) => compact(x.shares), hide: "md" },
          { key: "er", header: "Engagement on reach", align: "right", sort: (x) => x.engagement_on_reach, info: "Likes, comments, saves and shares divided by post reach", cell: (x) => <span className="font-medium">{pct(x.engagement_on_reach)}</span> },
        ]}
      />
    </div>
  );
}
