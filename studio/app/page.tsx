"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, AtSign, CalendarDays, MessageCircle, Plug, ShieldCheck, Sparkles, Trophy, TrendingUp } from "lucide-react";
import { AreaChart, Bars, Heatmap } from "@/components/charts/viz";
import {
  addDays,
  dmsSent,
  isoDay,
  startOfWeek,
  useAccount,
  useAlerts,
  useBenchmark,
  useDemo,
  useDmLog,
  useHealth,
  useInfluencerUsage,
  useLeads,
  useMe,
  useOverview,
  usePlan,
  usePosts,
  useRulesStatsSummary,
  useWeeklyBrief,
  setDemo,
  type PlanItem,
} from "@/lib/v2";
import { demoAlerts, demoBenchmark, demoHealth, demoLeads, demoOverview, demoPlan, demoPosts, demoRulesSummary, demoUsage } from "@/lib/demo";
import { FIXTURE_TOTALS } from "@/lib/fixture";
import { compact, lakh, pct, ppChange } from "@/lib/format";
import { img } from "@/lib/api";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { StatGrid } from "@/components/ui/stat";
import { Popover, Tip } from "@/components/ui/tooltip";

function Panel({ title, href, aside, className, children }: { title: string; href?: string; aside?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("card-surface flex min-w-0 flex-col p-6", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {href ? (
          <Link href={href} className="group inline-flex items-center gap-1 text-ui font-medium text-brand-ink transition-colors hover:text-brand">
            {aside || "Open"}<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : aside && <span className="text-ui text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

const STATUS: Record<string, string> = {
  idea: "bg-soft text-muted-foreground",
  draft: "bg-soft text-ink-2",
  in_review: "bg-warn/15 text-warn",
  changes: "bg-warn/15 text-warn",
  approved: "bg-good/10 text-good",
  posted: "bg-brand text-white",
  skipped: "bg-soft text-faint",
};
const LABEL: Record<string, string> = { idea: "Idea", draft: "Draft", in_review: "In review", changes: "Changes", approved: "Approved", posted: "Posted", skipped: "Skipped" };

const noSub = () => () => {};
function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return hour < 5 ? "Hello" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default function Home() {
  const demo = useDemo();
  const me = useMe();
  const { account, accounts, loading } = useAccount();
  const ig = account?.ig_user_id;
  const ov = useOverview(demo ? undefined : ig, 30);
  const ps = usePosts(demo ? undefined : ig, undefined, 30);
  const brief = useWeeklyBrief(demo ? undefined : ig);
  const w0 = startOfWeek(new Date());
  const plan = usePlan(isoDay(w0), isoDay(addDays(w0, 6)), demo ? undefined : ig);
  const alerts = useAlerts();
  const bench = useBenchmark(demo ? undefined : ig);
  const health = useHealth();
  const log = useDmLog();
  const leads = useLeads();
  const statsSummary = useRulesStatsSummary(demo ? undefined : ig, 30);
  const usage = useInfluencerUsage();
  const [chartKind, setChartKind] = useState<"reach" | "followers">("reach");

  const o = demo ? demoOverview(30) : ov.data;
  const p = demo ? demoPosts(30) : ps.data;
  const items: PlanItem[] = demo ? demoPlan() : plan.data?.items || [];
  const al = (demo ? demoAlerts : alerts.data?.alerts || []).slice(0, 4);
  const bm = demo ? demoBenchmark : bench.data;
  const hl = (demo ? demoHealth : health.data || []).find((h) => !ig || demo || h.ig_user_id === ig);
  const msgCount = demo ? demoRulesSummary.total_messages : statsSummary.data?.total_messages ?? dmsSent(log.data || []);
  const leadN = demo ? demoLeads : statsSummary.data?.total_leads ?? leads.data?.length ?? 0;
  const uData = demo ? demoUsage : usage.data;

  const t = o?.insights.totals;
  const er = p?.summary.median_engagement_on_reach ?? null;
  const reachDaily = o?.insights.reach_daily || [];
  const followerDaily = o?.insights.new_followers_daily || [];
  const top = [...(p?.posts || [])].sort((a, b) => (b.engagement_on_reach || 0) - (a.engagement_on_reach || 0)).slice(0, 3);
  const hello = useSyncExternalStore(noSub, greeting, () => "Hello"); // build-time HTML can't know the hour
  const first = me.data?.user?.name?.split(" ")[0];

  const hasBrief = !demo && !!brief.data?.summary && !/not enough/i.test(brief.data.summary);

  if (!loading && !accounts.length && !demo) {
    return (
      <div className="mx-auto max-w-xl pt-20 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-[0_16px_40px_-12px_rgb(27_54_209/.5)]"><Plug className="size-6" /></span>
        <h1 className="mt-6 text-h1 font-semibold leading-tight text-ink">Connect your Instagram account</h1>
        <p className="mt-3 text-lead text-muted-foreground">Flowingo connects through Meta Unified login and reads insights, comments, Stories, and messages. It never posts without you.</p>
        <div className="mt-7 flex justify-center gap-2">
          <Link href="/settings/" className={btn.primary}>Connect with Meta</Link>
          <button type="button" onClick={() => setDemo(true)} className={btn.secondary}>Try sample data</button>
        </div>
      </div>
    );
  }

  const healthScore = hl?.health?.score;
  const healthTone = healthScore == null ? "text-ink" : healthScore >= 80 ? "text-ink" : healthScore >= 60 ? "text-warn" : "text-bad";
  const postsUsed = p?.best_times?.posts_used ?? p?.summary?.posts ?? 0;
  const moreNeeded = Math.max(1, 8 - postsUsed);

  const kpis = [
    {
      label: "Followers",
      value: o?.profile.followers_count != null ? o.profile.followers_count.toLocaleString("en-IN") : null,
      cur: o?.profile.followers_count,
      prev: o?.profile.followers_prev,
      changeLabel: "vs prior 30d",
      note: "Right now",
      info: "People following this account today.",
      spark: followerDaily.map((d) => d.value),
    },
    {
      label: "Reach",
      value: t?.reach != null ? lakh(t.reach) : null,
      cur: t?.reach,
      prev: o?.previous?.reach,
      change: o?.change.reach,
      changeLabel: "vs prior 30d",
      note: "30 days",
      info: "Unique accounts that saw any of your posts, Stories or Reels in the last 30 days.",
      spark: reachDaily.map((d) => d.value),
    },
    {
      label: "Engagement on reach",
      value: er != null ? pct(er) : null,
      changePp: demo && er != null ? ppChange(er * 100, FIXTURE_TOTALS.erOnReachPrev * 100) : null,
      changeLabel: "vs prior 30d",
      note: "Median post",
      info: "Median post: (likes + comments + saves + shares) ÷ post reach.",
    },
    {
      label: "Profile visits",
      value: t?.profile_views != null ? compact(t.profile_views) : null,
      cur: t?.profile_views,
      prev: o?.previous?.profile_views,
      change: o?.change.profile_views,
      changeLabel: "vs prior 30d",
      note: "30 days",
      info: "Times people opened your profile in the last 30 days.",
    },
  ];

  const activeSeries = chartKind === "followers" && followerDaily.length > 0 ? followerDaily : reachDaily;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="text-h1 font-semibold leading-[40px] text-ink">{hello}{first ? `, ${first}` : ""}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </header>

      {!demo && ov.isError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-ui text-warn">
          {(ov.error as Error).message}<Link href="/settings/" className="font-medium underline underline-offset-4">Check the connection</Link>
        </div>
      )}

      <StatGrid loading={!demo && ov.isLoading} items={kpis} />

      {/* Reach / Followers chart with single selectable-tile-style summary */}
      <Panel title={chartKind === "followers" ? "New followers per day" : "Reach per day"} href="/analytics/" aside="Open analytics">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={chartKind === "reach"}
              onClick={() => setChartKind("reach")}
              className={cn(
                "rounded-xl px-3.5 py-2 text-left transition-colors",
                chartKind === "reach" ? "bg-brand/[.06] ring-1 ring-inset ring-brand/20" : "hover:bg-soft"
              )}
            >
              <div className={cn("text-caption", chartKind === "reach" ? "font-medium text-ink" : "text-muted-foreground")}>Reach</div>
              <div className="text-ui font-semibold text-ink tnum">{t?.reach != null ? lakh(t.reach) : "–"} <span className="font-normal text-muted-foreground">· 30d</span></div>
            </button>
            {followerDaily.length > 0 && (
              <button
                type="button"
                aria-pressed={chartKind === "followers"}
                onClick={() => setChartKind("followers")}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-left transition-colors",
                  chartKind === "followers" ? "bg-brand/[.06] ring-1 ring-inset ring-brand/20" : "hover:bg-soft"
                )}
              >
                <div className={cn("text-caption", chartKind === "followers" ? "font-medium text-ink" : "text-muted-foreground")}>New followers</div>
                <div className="text-ui font-semibold text-ink tnum">{compact(followerDaily.reduce((a, d) => a + d.value, 0))} <span className="font-normal text-muted-foreground">· 30d</span></div>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-6 text-ui tnum">
            <div><span className="text-caption text-muted-foreground">Views </span><b className="font-medium text-ink">{t?.views != null ? lakh(t.views) : "–"}</b></div>
            <div><span className="text-caption text-muted-foreground">Saves </span><b className="font-medium text-ink">{t?.saves != null ? compact(t.saves) : "–"}</b></div>
            <div><span className="text-caption text-muted-foreground">Shares </span><b className="font-medium text-ink">{t?.shares != null ? compact(t.shares) : "–"}</b></div>
          </div>
        </div>
        {ov.isLoading && !demo ? (
          <div className="h-[240px] animate-pulse rounded-lg bg-soft" />
        ) : (
          <AreaChart data={activeSeries} height={240} label={chartKind === "followers" ? "New followers" : "Reach"} />
        )}
        {(o?.insights.views_by_format?.length || o?.insights.views_by_audience?.length) ? (
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-line pt-5 md:grid-cols-2">
            <div>
              <div className="mb-2.5 text-caption font-medium text-muted-foreground">Views by format</div>
              <Bars rows={(o?.insights.views_by_format || []).map((x, idx) => ({ label: x.key, value: x.value, hi: idx === 0 }))} format={(v) => compact(v)} />
            </div>
            <div>
              <div className="mb-2.5 text-caption font-medium text-muted-foreground">Views by audience</div>
              <Bars rows={(o?.insights.views_by_audience || []).map((x, idx) => ({ label: x.key.replace(/_/g, " "), value: x.value, hi: idx === 0 }))} format={(v) => compact(v)} />
            </div>
          </div>
        ) : null}
      </Panel>

      {/* Row 3: Top posts | This week's plan */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Top posts, by engagement on reach" href="/analytics/" aside="All posts">
          <div className={cn("grid gap-3.5", top.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
            {top.length ? top.map((x, k) => (
              <a key={x.id} href={x.url} target="_blank" rel="noreferrer" className="group min-w-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[linear-gradient(160deg,#1B36D1,#0F1426)]" style={k === 1 ? { background: "linear-gradient(160deg,#304DE2,#162052)" } : k === 2 ? { background: "linear-gradient(160deg,#162052,#4A63EB)" } : undefined}>
                  {x.thumb && <img src={img(x.thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />}
                  <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-micro capitalize text-white">{x.kind}</span>
                </div>
                <div className="mt-2 truncate text-ui font-medium text-ink">{x.caption || "Untitled"}</div>
                <div className="text-caption text-muted-foreground tnum">{pct(x.engagement_on_reach)} eng. on reach · {compact(x.reach)} post reach</div>
              </a>
            )) : <p className="col-span-3 py-8 text-center text-ui text-muted-foreground">No posts with insights yet.</p>}
          </div>
        </Panel>

        <Panel title="This week's plan" href="/planner/" aside="Planner">
          <ul className="divide-y divide-line">
            {items.length ? items.slice(0, 6).map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5 text-ui">
                <span className="w-14 shrink-0 text-caption text-muted-foreground tnum">{new Date(x.date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })}</span>
                <span className="rounded-md bg-soft px-2 py-0.5 text-micro font-medium capitalize text-ink-2">{x.format}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{x.title || x.hook || "Untitled"}</span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-micro font-medium", x.late ? "bg-warn/15 text-warn" : STATUS[x.status])}>
                  {x.late ? "Missed" : LABEL[x.status]}
                </span>
              </li>
            )) : (
              <li className="py-10 text-center text-ui text-muted-foreground">
                <CalendarDays className="mx-auto mb-2 size-5 text-faint" />
                Nothing planned this week. <Link href="/planner/" className="font-medium text-brand-ink underline underline-offset-4">Plan a post</Link>
              </li>
            )}
          </ul>
        </Panel>
      </div>

      {/* Row 4: Messages | Competitors */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Messages" href="/automations/" aside={hl ? `${hl.rules} live on this account` : "Set up"}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Health", healthScore != null && hl?.rules ? `${healthScore}/100` : "–"],
              ["Messages sent", msgCount.toLocaleString("en-IN")],
              ["Leads", leadN.toLocaleString("en-IN")],
              ["This hour", hl ? `${hl.sent_last_hour}/${hl.hourly_cap}` : "–"],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-line bg-page p-3.5">
                <div className="text-caption text-muted-foreground">{l}</div>
                <div className={cn("mt-1 font-display text-h3 font-semibold tnum", l === "Health" ? healthTone : "text-ink")}>{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-center gap-2 text-ui text-ink-2">
            {hl?.paused_until
              ? <><MessageCircle className="size-4 text-bad" />Paused until {new Date(hl.paused_until).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}: Instagram temporarily paused messaging.</>
              : <><ShieldCheck className="size-4 text-brand" />Official API only. Up to {hl?.hourly_cap || 500}/hour.</>}
          </p>
        </Panel>

        <Panel title="Competitors & alerts" href="/competitors/" aside={bm?.own_rank?.er_median_pct && (bm.rows?.length || 0) > 1 ? `Eng. on followers rank ${bm.own_rank.er_median_pct}` : "Track rivals"}>
          {al.length ? al.map((a, k) => (
            <div key={a.id} className={cn("flex gap-3 py-2.5", k && "border-t border-line")}>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", a.kind === "post_spike" ? "bg-brand-soft text-brand" : a.kind === "follower_spike" ? "bg-up/10 text-up" : "bg-soft text-ink")}>
                {a.kind === "post_spike" ? <ArrowUpRight className="size-3.5" /> : a.kind === "follower_spike" ? <TrendingUp className="size-3.5" /> : <AtSign className="size-3.5" />}
              </span>
              <div className="min-w-0 text-ui">
                <div className="line-clamp-1 font-medium text-ink">{a.title}</div>
                <div className="truncate text-muted-foreground">{a.body}</div>
              </div>
            </div>
          )) : (
            <div className="py-8 text-center text-ui text-muted-foreground">
              <Trophy className="mx-auto mb-2 size-5 text-faint" />No alerts yet.
            </div>
          )}
        </Panel>
      </div>

      {/* Row 5: Best time to post | Creators */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Best time to post" aside="IST">
          {p?.best_times?.enough && p.best_times.slots.length ? (
            <>
              <Heatmap slots={p.best_times.slots} />
              <p className="mt-4 border-t border-line pt-3 text-ui text-ink-2">
                Strongest slot: <b className="font-medium text-ink">{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][p.best_times.slots[0].weekday]}, {p.best_times.slots[0].block * 3}:00–{p.best_times.slots[0].block * 3 + 3}:00 IST</b>
              </p>
            </>
          ) : (
            <p className="py-6 text-ui text-muted-foreground">
              Post {moreNeeded} more {moreNeeded === 1 ? "time" : "times"} to see your best times.
            </p>
          )}
        </Panel>

        <Panel title="Creators" href="/discover/" aside="Discover">
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Lookups used", uData ? `${uData.used} / ${uData.limit}` : "–"],
              ["Lookups left", uData ? String(uData.left) : "–"],
              ["Creators saved", uData ? uData.creators.toLocaleString("en-IN") : "–"],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-line bg-page p-3.5">
                <div className="text-caption text-muted-foreground">{l}</div>
                <div className={cn("mt-1 truncate font-display text-h3 font-semibold tnum", l === "Lookups used" && uData && uData.used >= 0.8 * uData.limit ? "text-warn" : "text-ink")}>{v}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
