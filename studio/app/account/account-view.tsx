"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowDown, ArrowUp, Image as ImageIcon, Info, Layers, Play, Star } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/ui/avatar";
import { Bars, LineChart } from "@/components/charts/line-chart";
import { Card, ErrorNote } from "@/components/ui/kit";
import { api, img } from "@/lib/api";
import type { AccountPost, DailyPoint, KV } from "@/lib/types";
import { cap, compact, pct, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Days = 7 | 14 | 30;
type Chartable = "reach" | "followers";
const LABELS: Record<string, string> = { REEL: "Reels", STORY: "Stories", POST: "Posts", CAROUSEL_CONTAINER: "Carousels", AD: "Ads", FOLLOWER: "Followers", NON_FOLLOWER: "Non-followers", UNKNOWN: "Unknown", M: "Men", F: "Women", U: "Not shared" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type SortKey = "date" | "views" | "reach" | "likes" | "comments" | "shares" | "saves" | "watch_s" | "eng";
type Sort = { key: SortKey; dir: 1 | -1 };
type StatCard = { key: string; label: string; v?: number; hint: string; chart?: Chartable };

function SortH({ k, label, cls, sort, setSort }: { k: SortKey; label: string; cls?: string; sort: Sort; setSort: (s: Sort) => void }) {
  return (
    <button type="button" onClick={() => setSort({ key: k, dir: sort.key === k ? (-sort.dir as 1 | -1) : -1 })} aria-sort={sort.key === k ? (sort.dir > 0 ? "ascending" : "descending") : undefined}
      className={cn("inline-flex items-center justify-end gap-1 transition-colors hover:text-ink", sort.key === k && "text-ink", cls)}>
      {label}{sort.key === k && (sort.dir > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
    </button>
  );
}

const share = (rows: KV[], label = (k: string) => LABELS[k] || k) => {
  const total = rows.reduce((s, r) => s + (r.value || 0), 0);
  return rows.map((r) => ({ label: label(r.key), value: total ? Math.round(((r.value || 0) / total) * 100) : 0 }));
};

export function AccountView() {
  const [days, setDays] = useState<Days>(30);
  const [metric, setMetric] = useState<Chartable>("reach");
  const [sort, setSort] = useState<Sort>({ key: "date", dir: -1 });
  const a = useQuery({ queryKey: ["account", days], queryFn: () => api.account(days), staleTime: 15 * 60_000, placeholderData: (p) => p });
  const p = useQuery({ queryKey: ["account-posts"], queryFn: api.accountPosts, staleTime: 15 * 60_000 });
  const d = a.data, pr = d?.profile, ins = d?.insights, t = ins?.totals;

  const followerDays = useMemo(() => (ins?.new_followers_daily || []).filter((x) => x.value < 0.9 * (pr?.followers_count || Infinity)), [ins, pr]); // Instagram sometimes returns the total for a day
  const series: DailyPoint[] = metric === "followers" ? followerDays : ins?.reach_daily || [];
  const quiet = !!t && !t.views && !t.reach;

  const posts = useMemo(() => {
    const ps = [...(p.data?.posts || [])];
    const val = (x: AccountPost) => (sort.key === "eng" ? ((x.reach || 0) < 50 ? -1 : x.engagement_on_reach) : sort.key === "date" ? x.timestamp : x[sort.key]) ?? -1;
    return ps.sort((m, n) => { const av = val(m), bv = val(n); return (av > bv ? 1 : av < bv ? -1 : 0) * sort.dir; });
  }, [p.data, sort]);

  if (a.isError) return <><PageHeader title="My account" /><ErrorNote error={a.error} /></>;
  if (pr?.error) return <><PageHeader title="My account" /><ErrorNote error={new Error(pr.error.message)} /></>;

  const cards: StatCard[] = t ? [
    { key: "views", label: "Views", v: t.views, hint: `${compact(t.reach)} accounts reached` },
    { key: "reach", label: "Reach", v: t.reach, hint: "Daily chart", chart: "reach" },
    { key: "engaged", label: "Accounts engaged", v: t.accounts_engaged, hint: t.reach ? pct(t.accounts_engaged / t.reach) + " of reach" : "–" },
    { key: "inter", label: "Interactions", v: t.total_interactions, hint: `${compact(t.likes)} likes · ${compact(t.saves)} saves` },
    { key: "visits", label: "Profile visits", v: t.profile_views, hint: `${compact(t.website_clicks)} link taps` },
    { key: "followers", label: "New followers", v: followerDays.reduce((s, x) => s + x.value, 0), hint: "Daily chart", chart: "followers" },
  ] : [];
  const sm = p.data?.summary, bt = p.data?.best_times;
  const PG = "grid grid-cols-[44px_minmax(0,1fr)_64px_64px] md:grid-cols-[44px_minmax(0,1.6fr)_repeat(8,minmax(52px,.6fr))] items-center gap-x-3";

  return (
    <>
      <PageHeader title="My account"
        sub={pr ? <span className="inline-flex items-center gap-2"><Avatar name={pr.name || pr.username} src={img(pr.profile_picture_url)} size={20} />@{pr.username} · {compact(pr.followers_count)} followers · {compact(pr.media_count)} posts</span> : "Insights for your connected Instagram"}>
        <Segmented label="Date range" value={days} onChange={setDays} options={[{ value: 7, label: "7 days" }, { value: 14, label: "14 days" }, { value: 30, label: "30 days" }]} />
      </PageHeader>

      {quiet && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl bg-black/[.035] px-4 py-3 text-[13px] text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p><span className="font-medium text-ink">No activity in the last {days} days.</span> Instagram reports no views or reach for @{pr?.username} in this period. Numbers appear here after you post. Read-only: Flowingo never posts for you.</p>
        </div>
      )}

      <section aria-label="Totals" className={cn("card-surface grid grid-cols-2 overflow-hidden transition-opacity md:grid-cols-6", a.isFetching && a.data && "opacity-60")}>
        {(cards.length ? cards : Array.from({ length: 6 }, (_, i): StatCard => ({ key: String(i), label: "", hint: "" }))).map((c) => {
          const on = !!c.chart && metric === c.chart;
          const Tag = c.chart ? "button" : "div";
          return (
            <Tag key={c.key} {...(c.chart ? { type: "button" as const, onClick: () => setMetric(c.chart!), "aria-pressed": on } : {})}
              className={cn("relative border-b border-r border-line px-5 py-4 text-left md:border-b-0 last:border-r-0", c.chart && "transition-colors hover:bg-black/[.02]", on && "bg-white")}>
              {on && <motion.span layoutId="metric-bar" className="absolute inset-x-0 top-0 h-[2px] bg-ink" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              <div className={cn("text-[12px]", on ? "text-ink" : "text-muted-foreground")}>{c.label || <Skeleton className="h-3 w-20" />}</div>
              <div className="mt-1 text-[20px] font-semibold tracking-[-0.02em] text-ink tnum">{c.v != null ? compact(c.v) : <Skeleton className="mt-1.5 h-5 w-16" />}</div>
              <div className="mt-0.5 truncate text-[11.5px] text-muted-foreground">{c.hint}</div>
            </Tag>
          );
        })}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <section className="card-surface p-5" aria-labelledby="chart-h">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 id="chart-h" className="text-[15px] font-semibold text-ink">Daily {metric === "followers" ? "new followers" : "reach"}</h2>
            <span className="text-[12px] text-muted-foreground">Last {days} days</span>
          </div>
          {!ins ? <Skeleton className="h-[260px] w-full rounded-lg" /> : series.some((x) => x.value > 0) ? (
            <motion.div key={metric + days} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }}>
              <LineChart label={`Daily ${metric}`} height={260} format={compact} xFormat={(x) => x.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                data={series.map((x) => ({ x: new Date(x.date + "T12:00:00"), y: x.value }))} />
            </motion.div>
          ) : <p className="grid h-[260px] place-items-center rounded-lg bg-[linear-gradient(180deg,transparent,rgb(0_0_0/.025))] text-[13px] text-muted-foreground">{metric === "followers" ? "No new followers" : "No reach"} in the last {days} days</p>}
        </section>
        <Card title="Where views come from">
          {!ins ? <Skeleton className="h-40" /> : ins.views_by_format.length || ins.views_by_audience.length ? (<>
            <Bars rows={share([...ins.views_by_format].sort((x, y) => y.value - x.value))} />
            <div className="my-5 h-px bg-line" />
            <Bars rows={share(ins.views_by_audience.filter((r) => r.key !== "UNKNOWN"))} />
          </>) : <p className="text-[13px] text-muted-foreground">No views in this period.</p>}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Card title="Interactions">{t ? <Bars format={(n) => compact(n)} rows={[["Likes", t.likes], ["Saves", t.saves], ["Shares", t.shares], ["Comments", t.comments], ["Story replies", t.replies]].map(([label, value]) => ({ label: label as string, value: value as number }))} /> : <Skeleton className="h-36" />}</Card>
        {(["age", "gender", "city"] as const).map((k) => (
          <Card key={k} title={k === "city" ? "Top cities" : cap(k)} aside="Of followers">
            {!d ? <Skeleton className="h-36" /> : d.audience[k]?.length ? <Bars rows={share(d.audience[k].slice(0, k === "gender" ? 3 : 5), (x) => (k === "gender" ? LABELS[x] || x : x))} />
              : <p className="text-[13px] text-muted-foreground">Instagram shares audience data from 100 followers.</p>}
          </Card>
        ))}
      </div>

      <div className="mt-6">
        <Card title="Best time to post" aside={bt?.slots.length && !bt.enough ? `Based on ${bt.posts_analysed} posts. Post 10+ for a reliable answer` : "IST, by median interactions"}>
          {bt?.slots.length ? <Bars format={(n) => compact(n)} rows={bt.slots.map((s) => ({ label: `${DAYS[s.weekday]} ${String(s.block * 3).padStart(2, "0")}–${String(s.block * 3 + 3).padStart(2, "0")}h`, value: Math.round(s.median_engagement) }))} />
            : <p className="text-[13px] text-muted-foreground">No posts yet.</p>}
        </Card>
      </div>

      <section className="mt-8" aria-labelledby="posts-h">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="posts-h" className="text-[15px] font-semibold text-ink">Posts</h2>
          {sm && sm.posts > 0 && <span className="text-[12px] text-muted-foreground tnum">{sm.posts} posts · median {compact(sm.median_views)} views · {pct(sm.median_engagement_on_reach)} engagement on reach</span>}
        </div>
        {!p.data ? <Skeleton className="h-60 rounded-xl" /> : !posts.length ? (
          <div className="card-surface px-6 py-12 text-center text-[13px] text-muted-foreground">No posts yet.</div>
        ) : (
          <div className="card-surface overflow-hidden">
            <div className={cn(PG, "h-10 border-b border-line px-4 text-right text-[12px] text-muted-foreground")}>
              <span /><SortH sort={sort} setSort={setSort} k="date" label="Post" cls="justify-start text-left" />
              <SortH sort={sort} setSort={setSort} k="views" label="Views" /><SortH sort={sort} setSort={setSort} k="reach" label="Reach" />
              <SortH sort={sort} setSort={setSort} k="likes" label="Likes" cls="hidden md:inline-flex" /><SortH sort={sort} setSort={setSort} k="comments" label="Comments" cls="hidden md:inline-flex" /><SortH sort={sort} setSort={setSort} k="shares" label="Shares" cls="hidden md:inline-flex" />
              <SortH sort={sort} setSort={setSort} k="saves" label="Saves" cls="hidden md:inline-flex" /><SortH sort={sort} setSort={setSort} k="watch_s" label="Watch" cls="hidden md:inline-flex" /><SortH sort={sort} setSort={setSort} k="eng" label="Eng. on reach" cls="hidden md:inline-flex" />
            </div>
            <ul>
              {posts.map((x) => {
                const K = x.kind === "reel" || x.kind === "video" ? Play : x.kind === "carousel" ? Layers : ImageIcon;
                const small = (x.reach || 0) < 50;
                return (
                  <motion.li layout key={x.id} transition={{ type: "spring", stiffness: 380, damping: 34 }} className={cn(PG, "h-16 border-b border-line px-4 text-right text-[13.5px] text-ink last:border-0 hover:bg-black/[.018] tnum")}>
                    <a href={x.url} target="_blank" rel="noreferrer" className="relative grid size-11 place-items-center overflow-hidden rounded-md bg-[linear-gradient(135deg,#F4F4F5,#E9E9EC)] text-ink-2 ring-1 ring-line">
                      {x.thumb ? <img src={img(x.thumb)!} alt="" className="size-full object-cover" /> : <K className="size-4" aria-hidden />}
                      {x.id === sm?.best_post && <Star className="absolute left-1 top-1 size-3 fill-white text-white drop-shadow" aria-label="Best post" />}
                    </a>
                    <span className="min-w-0 text-left"><span className="block truncate">{x.caption || "(no caption)"}</span><span className="block text-[12px] text-muted-foreground">{cap(x.kind)} · {shortDate(x.date)}</span></span>
                    <span>{compact(x.views)}</span><span>{compact(x.reach)}</span>
                    <span className="hidden md:block">{compact(x.likes)}</span><span className="hidden md:block">{compact(x.comments)}</span><span className="hidden md:block">{compact(x.shares)}</span>
                    <span className="hidden md:block">{compact(x.saves)}</span><span className="hidden md:block">{x.watch_s != null ? x.watch_s + "s" : "–"}</span>
                    <span className={cn("hidden md:block", small && "text-faint")} title={small ? "Reach under 50 is too small for a fair rate" : undefined}>{small ? "–" : pct(x.engagement_on_reach)}</span>
                  </motion.li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </>
  );
}
