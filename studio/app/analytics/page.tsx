"use client";
/* Analytics, layout A "Classic strip" (docs/dashboard-redesign.html §6).
   Question: is the account growing, and what's driving it?
   Selectable tiles drive one TimeChart; ranked lists in pairs; posts table follows the range.
   Deviations: Reach has a live daily series from Meta (and a live previous period). Views, interactions, profile visits
   and web taps are period totals at Meta, so their daily bars come from our nightly saves (gaps before saving began),
   and they have no previous-period line. Follows appear only at 100+ followers (Meta's rule). */
import { Suspense, useCallback, useState } from "react";
import { ExternalLink, ScrollText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Heatmap } from "@/components/charts/viz";
import { TimeChart, fillDays, isBars, pinsOf, type Day } from "@/components/charts/time-chart";
import { useAccount, useAudience, useDemo, useOverview, usePosts, useWeeklyBrief, type Overview, type Post, type Totals } from "@/lib/v2";
import { demoOverview, demoPosts } from "@/lib/demo";
import { compact, pct, pctChange } from "@/lib/format";
import { call, img } from "@/lib/api";
import { btn, Card } from "@/components/ui/kit";
import { Roll } from "@/components/ui/roll";
import { AnimatePresence, motion } from "motion/react";
import { PostDrawer } from "@/components/app/post-drawer";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { RankedList } from "@/components/ui/ranked-list";
import { DateRange, useRange } from "@/components/ui/date-range";
import { Popover, Tip } from "@/components/ui/tooltip";

const FORMAT: Record<string, string> = { REEL: "Reels", CAROUSEL_ALBUM: "Carousels", FEED: "Posts", STORY: "Stories", AD: "Ads" };
const AUDIENCE: Record<string, string> = { FOLLOWER: "Followers", NON_FOLLOWER: "Non-followers" };

type Key = "reach" | "views" | "total_interactions" | "profile_views" | "follows" | "website_clicks";
const TILES: { key: Key; label: string; info: string }[] = [
  { key: "reach", label: "Reach", info: "Unique accounts that saw anything you posted in this period." },
  { key: "views", label: "Views", info: "Every time your posts, Reels or Stories were shown, repeats included." },
  { key: "total_interactions", label: "Interactions", info: "Likes, comments, saves, shares and replies." },
  { key: "profile_views", label: "Profile visits", info: "Times people opened your profile." },
  { key: "follows", label: "Follows", info: "New followers. Meta reports this only for accounts with 100 or more followers." },
  { key: "website_clicks", label: "Web taps", info: "Taps on the link in your bio." },
];

const dayLabel = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Change vs the previous period, same rule as the stat cards: under 100 before, show the plain difference in grey
    ("14 fewer"), never a coloured percentage. On the cobalt hero: soft mint up / soft rose down. */
function Delta({ cur, prev, tone }: { cur?: number | null; prev?: number | null; tone?: "hero" }) {
  if (cur == null || prev == null) return null;
  const hero = tone === "hero";
  const quiet = hero ? "text-white/65" : "text-muted-foreground";
  const diff = cur - prev;
  if (diff === 0) return <span className={cn("text-caption tnum", quiet)}>No change</span>;
  if (prev < 100) return <span className={cn("text-caption tnum", quiet)}><span className={hero ? "text-white/90" : "text-ink-2"}>{diff > 0 ? `+${compact(diff)}` : `${compact(-diff)} fewer`}</span> vs prev</span>;
  const pc = pctChange(cur, prev, 1, 0) ?? 0;
  return (
    <span className="text-caption tnum">
      <span className={cn("font-medium", pc > 0 ? (hero ? "text-[#8FF5C4]" : "text-up") : hero ? "text-[#FFC2C2]" : "text-down")}>
        {pc > 0 ? "▲" : "▼"} {Math.abs(pc) > 999 ? "999+" : Math.abs(pc)}%
      </span>
      <span className={quiet}> vs prev</span>
    </span>
  );
}

function seriesFor(key: Key, o: Overview | undefined, days: number): { data: Day[]; prev?: (number | null)[]; saved: boolean } {
  if (!o) return { data: [], saved: false };
  if (key === "reach") return { data: o.insights.reach_daily, prev: (o.previous_reach_daily || []).map((d) => d.value), saved: false };
  if (key === "follows") return { data: o.insights.new_followers_daily, saved: false };
  const rows = (o.history || []).map((h) => ({ date: h.date, value: (h[key as keyof Totals] as number | null | undefined) ?? null }));
  return { data: fillDays(rows, days), saved: true };
}

function AnalyticsView() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const { days, compare, set } = useRange();
  const [showAllPosts, setShowAllPosts] = useState(false);
  const [sel, setSel] = useState<Key>("reach");
  const [scrub, setScrub] = useState<number | null>(null);
  const [open, setOpen] = useState<Post | null>(null);
  const closePost = useCallback(() => setOpen(null), []);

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
  const followers = o?.profile.followers_count ?? null;
  const tiles = TILES.filter((x) => x.key !== "follows" || (followers ?? 0) >= 100);
  const key: Key = tiles.some((x) => x.key === sel) ? sel : "reach";
  const s = seriesFor(key, o, days);
  const firstSaved = s.saved ? s.data.find((d) => d.value != null)?.date : undefined;

  const valueOf = (k: Key): number | null | undefined =>
    k === "follows" ? (o?.insights.new_followers_daily || []).reduce((a, d) => a + d.value, 0) : t?.[k as keyof Totals];
  const prevOf = (k: Key): number | null | undefined => (k === "follows" ? null : o?.previous?.[k as keyof Totals]);

  const views = o?.insights.views_by_audience || [];
  const hasBrief = !demo && !!brief.data?.summary && !/not enough/i.test(brief.data.summary);
  const postsUsed = p?.best_times?.posts_used ?? p?.summary?.posts ?? 0;
  const moreNeeded = Math.max(1, 8 - postsUsed);
  const aud = demo ? null : au.data;
  const top = [...(p?.posts || [])].filter((x) => x.engagement_on_reach != null).sort((a, b) => (b.engagement_on_reach || 0) - (a.engagement_on_reach || 0)).slice(0, 5);
  const loading = !demo && ov.isLoading;

  return (
    <div>
      <PageHeader title="Analytics">
        {hasBrief && (
          <Popover align="end" className="w-[340px] max-w-[calc(100vw-24px)] p-4"
            trigger={<button type="button" className={btn.secondary}><ScrollText className="size-4 text-muted-foreground" />Weekly brief</button>}>
            <div className="text-ui font-medium text-ink">Last 7 days</div>
            {brief.data?.bullets?.length
              ? <ul className="mt-2 space-y-1.5 text-ui text-ink-2">{brief.data.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
              : <p className="mt-2 text-ui text-ink-2">{brief.data?.summary}</p>}
          </Popover>
        )}
        <Tip content="Live from Meta, cached 15 minutes. Daily numbers save after 02:00 IST.">
          <span tabIndex={0} className="inline-flex h-8 items-center gap-1.5 px-1 text-caption text-muted-foreground outline-none">
            <span className={cn("size-1.5 rounded-full", ov.isFetching && !demo ? "bg-warn" : "bg-live")} aria-hidden />
            {ov.isFetching && !demo ? "Updating" : "Up to date"}
          </span>
        </Tip>
        <DateRange days={days} compare={compare} onChange={(n) => { set(n); setShowAllPosts(false); setScrub(null); }} />
      </PageHeader>

      {!demo && ov.isError && <div className="mb-5 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-ui text-warn">{(ov.error as Error).message}</div>}

      {/* Selectable strip + main chart, one card */}
      <section className={cn("cobalt-hero overflow-hidden rounded-2xl transition-opacity", ov.isPlaceholderData && "opacity-70")}>
        <div role="tablist" aria-label="Metric" className={cn("grid grid-cols-2 gap-px border-b border-white/12 bg-white/12 md:grid-cols-3", tiles.length === 6 ? "xl:grid-cols-6" : "xl:grid-cols-5")}>
          {tiles.map((x) => {
            const on = x.key === key;
            const v = valueOf(x.key);
            const hv = on && scrub != null ? s.data[scrub] : null;
            return (
              <button key={x.key} type="button" role="tab" aria-selected={on} onClick={() => { setSel(x.key); setScrub(null); }} title={x.info}
                className={cn("relative px-4 py-4 text-left outline-none transition-colors focus-visible:bg-white/12 md:px-5", on ? "" : "hover:bg-white/[.06]")}>
                {on && <motion.span layoutId="metric-sel" aria-hidden className="absolute inset-0 bg-white/[.13]" transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-white" />
                </motion.span>}
                <div className={cn("relative text-ui transition-colors", on ? "font-medium text-white" : "text-white/65")}>{x.label}</div>
                {loading && v == null
                  ? <div className="relative mt-2 h-7 w-16 rounded-md bg-white/12" />
                  : <div className="relative mt-1 font-display text-kpi font-medium tracking-[-0.02em] text-white tnum">
                      {hv ? (hv.value == null ? "–" : compact(hv.value)) : <Roll>{v == null ? "–" : v >= 1e4 ? compact(v) : v.toLocaleString("en-IN")}</Roll>}
                    </div>}
                <div className="relative mt-0.5 h-4 truncate">
                  {hv ? <span className="text-caption text-white/65">{dayLabel(hv.date)}</span>
                    : compare ? <Delta cur={v} prev={prevOf(x.key)} tone="hero" /> : <span className="text-caption text-white/65">{days} days</span>}
                </div>
              </button>
            );
          })}
        </div>
        <div className="p-4 md:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-caption text-white/65">
            <span className="font-medium text-white">{tiles.find((x) => x.key === key)?.label} per day</span>
            <span className="flex items-center gap-4">
              {firstSaved && <span>Saved daily from {dayLabel(firstSaved)}</span>}
              {compare && s.prev?.length ? (
                <span className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5"><span className={isBars(s.data) ? "h-2.5 w-2 rounded-[2px] bg-white" : "h-0.5 w-3.5 rounded bg-white"} />This period</span>
                  <span className="flex items-center gap-1.5"><span className={isBars(s.data) ? "h-2.5 w-2 rounded-[2px] border border-dashed border-white/60" : "w-3.5 border-t-[1.5px] border-dashed border-white/50"} />Previous</span>
                </span>
              ) : null}
            </span>
          </div>
          {loading ? <div className="h-[240px] rounded-lg bg-white/8" />
            : <TimeChart tone="hero" data={s.data} previous={compare ? s.prev : undefined} label={tiles.find((x) => x.key === key)?.label || ""} onScrub={setScrub} pins={pinsOf(p?.posts)} />}
        </div>
      </section>

      {/* Ranked lists in pairs */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Views by format" aside={`${days} days`}>
          <RankedList rows={(o?.insights.views_by_format || []).map((v) => ({ key: v.key, label: FORMAT[v.key] || v.key, value: v.value }))} empty="No views in this period" />
        </Card>
        <Card title="Who saw it" aside="Views">
          <RankedList rows={views.map((v) => ({ key: v.key, label: AUDIENCE[v.key] || v.key, value: v.value }))} empty="No views in this period" />
        </Card>
        <Card title="Best time to post" aside="IST">
          {p?.best_times?.enough && p.best_times.slots.length
            ? <Heatmap slots={p.best_times.slots} />
            : <div className="py-8 text-center text-ui text-muted-foreground">Post {moreNeeded} more {moreNeeded === 1 ? "time" : "times"} to see your best times</div>}
        </Card>
        <Card title="Top posts" aside="Engagement on reach">
          <RankedList share={false} format={(v) => pct(v)} empty={`No posts in the last ${days} days`}
            rows={top.map((x) => ({ key: x.id, href: x.url, value: x.engagement_on_reach || 0, aside: <span className="capitalize">{x.kind}</span>, label: x.caption || "Untitled" }))} />
        </Card>
      </div>

      <DataTable
        className="mt-5"
        title={showAllPosts ? "All posts" : `Posts (${days}d)`}
        rows={p?.posts || []}
        rowKey={(x) => x.id}
        loading={!demo && ps.isLoading}
        onRowClick={setOpen}
        defaultSort={{ key: "date", dir: "desc" }}
        pageSize={20}
        search={(x) => `${x.caption || ""} ${x.kind}`}
        searchPlaceholder="Search captions"
        empty={showAllPosts ? "No posts yet." : (
          <span>No posts in the last {days} days.{" "}
            <button type="button" onClick={() => setShowAllPosts(true)} className="font-medium text-brand-ink hover:underline">Show all posts</button>
          </span>
        )}
        toolbar={
          <button type="button" onClick={() => setShowAllPosts((v) => !v)} className="text-ui font-medium text-brand-ink hover:underline">
            {showAllPosts ? `Last ${days} days only` : `Show all posts${p?.total_posts_all_time != null ? ` (${p.total_posts_all_time})` : ""}`}
          </button>
        }
        columns={[
          { key: "post", header: "Post", cell: (x) => (
            // The row click opens the post; this button makes the same thing reachable by keyboard.
            <button type="button" className="flex items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-soft">{x.thumb && <img src={img(x.thumb) || undefined} alt="" className="size-full object-cover" />}</span>
              <span className="min-w-0 max-w-[260px]"><span className="block truncate font-medium text-ink">{x.caption || "Untitled"}</span><span className="text-caption capitalize text-muted-foreground">{x.kind}</span></span>
            </button>) },
          { key: "date", header: "Date", sort: (x) => x.date, cell: (x) => <span className="whitespace-nowrap text-muted-foreground">{new Date(x.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>, hide: "sm" },
          { key: "reach", header: "Post reach", align: "right", sort: (x) => x.reach, cell: (x) => compact(x.reach) },
          { key: "views", header: "Views", align: "right", sort: (x) => x.views, cell: (x) => compact(x.views), hide: "md" },
          { key: "likes", header: "Likes", align: "right", sort: (x) => x.likes, cell: (x) => compact(x.likes), hide: "lg" },
          { key: "comments", header: "Comments", align: "right", sort: (x) => x.comments, cell: (x) => compact(x.comments), hide: "lg" },
          { key: "saves", header: "Saves", align: "right", sort: (x) => x.saves, cell: (x) => compact(x.saves), hide: "md" },
          { key: "shares", header: "Shares", align: "right", sort: (x) => x.shares, cell: (x) => compact(x.shares), hide: "md" },
          { key: "er", header: "Engagement on reach", align: "right", sort: (x) => x.engagement_on_reach, info: "Likes, comments, saves and shares divided by post reach", cell: (x) => <span className="font-medium">{pct(x.engagement_on_reach)}</span> },
          { key: "open", header: <span className="sr-only">Instagram</span>, align: "right", hide: "sm", cell: (x) => (
            <a href={x.url} target="_blank" rel="noreferrer" aria-label="Open on Instagram" onClick={(e) => e.stopPropagation()} className={btn.icon}><ExternalLink /></a>) },
        ]}
      />

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Audience" aside={aud?.note ? "100+ followers" : demo ? "Sample data" : ""}>
          {aud && (aud.audience.age.length || aud.audience.city.length) ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <RankedList rows={aud.audience.age.slice(0, 5).map((r) => ({ key: r.key, label: r.key, value: r.value }))} />
              <RankedList rows={aud.audience.city.slice(0, 5).map((r) => ({ key: r.key, label: r.key.split(",")[0], value: r.value }))} />
            </div>
          ) : (
            <div>
              <div className="flex justify-between text-caption"><span className="text-ink-2">Followers</span><span className="tnum">{followers ?? "–"} of 100</span></div>
              <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, followers ?? 0)}%` }} /></div>
              <p className="mt-3 text-caption text-muted-foreground">Age, gender and city unlock at 100 followers.</p>
            </div>
          )}
        </Card>
        {!demo && (
          <Card title="Stories and tags" aside="30 days">
            <div className="space-y-4">
              <RankedList share={false} empty="No archived Stories yet"
                rows={(stories.data?.stories || []).slice(0, 4).map((x) => ({ key: x.media_id, href: x.permalink, value: x.reach || 0, aside: "reach", label: new Date(x.posted_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) }))} />
              <RankedList share={false} format={(v) => `${compact(v)} likes`} empty="No one has tagged you yet"
                rows={(tags.data?.tagged_media || []).filter((m, i, a) => a.findIndex((y) => y.id === m.id || (y.permalink && y.permalink === m.permalink)) === i).slice(0, 4)
                  .map((m) => ({ key: m.id, href: m.permalink, value: m.like_count ?? 0, label: `@${m.username || "creator"}: ${m.caption || "Tagged post"}` }))} />
            </div>
          </Card>
        )}
      </div>
      <AnimatePresence>{open && <PostDrawer key={open.id} post={open} ig={ig} demo={demo} onClose={closePost} />}</AnimatePresence>
    </div>
  );
}

export default function Analytics() {
  return <Suspense fallback={null}><AnalyticsView /></Suspense>;
}
