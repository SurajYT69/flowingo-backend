"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, AtSign, CalendarDays, MessageCircle, Plug, ShieldCheck, Sparkles, Trophy, TrendingUp } from "lucide-react";
import { AccountBar, SampleBadge } from "@/components/shell/account-bar";
import { AreaChart, Bars, Heatmap, Sparkline } from "@/components/charts/viz";
import { addDays, isoDay, startOfWeek, useAccount, useAlerts, useBenchmark, useDemo, useDmLog, useHealth, useInfluencerUsage, useLeads, dmsSent, useMe, useOverview, usePlan, usePosts, useWeeklyBrief, type PlanItem } from "@/lib/v2";
import { demoAlerts, demoBenchmark, demoHealth, demoLeads, demoLog, demoOverview, demoPlan, demoPosts } from "@/lib/demo";
import { compact, lakh, pct } from "@/lib/format";
import { img } from "@/lib/api";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

function Panel({ title, href, aside, className, children, i = 0 }: { title: string; href?: string; aside?: React.ReactNode; className?: string; children: React.ReactNode; i?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.04 * i, ease }}
      className={cn("card-surface flex min-w-0 flex-col p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-[1px] hover:shadow-md", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {href ? (
          <Link href={href} className="group inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-ink transition-colors hover:text-brand">
            {aside || "Open"}<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : aside && <span className="text-[12.5px] text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </motion.section>
  );
}

const STATUS: Record<string, string> = { idea: "bg-surface-2 text-muted-foreground", draft: "bg-surface-2 text-ink-2", in_review: "bg-amber-50 text-amber-800", changes: "bg-amber-50 text-amber-800", approved: "bg-emerald-50 text-emerald-700", posted: "bg-brand text-white", skipped: "bg-surface-2 text-faint" };
const LABEL: Record<string, string> = { idea: "Idea", draft: "Draft", in_review: "In review", changes: "Changes", approved: "Approved", posted: "Posted", skipped: "Skipped" };

export default function Home() {
  const demo = useDemo();
  const me = useMe();
  const { account, accounts, loading } = useAccount();
  const ig = account?.ig_user_id;
  const ov = useOverview(demo ? undefined : ig, 30);
  const ps = usePosts(demo ? undefined : ig);
  const brief = useWeeklyBrief(demo ? undefined : ig);
  const w0 = startOfWeek(new Date());
  const plan = usePlan(isoDay(w0), isoDay(addDays(w0, 6)), demo ? undefined : ig);
  const alerts = useAlerts(), bench = useBenchmark(demo ? undefined : ig), health = useHealth(), log = useDmLog(), leads = useLeads(), usage = useInfluencerUsage();

  const o = demo ? demoOverview(30) : ov.data;
  const p = demo ? demoPosts() : ps.data;
  const items: PlanItem[] = demo ? demoPlan() : plan.data?.items || [];
  const al = (demo ? demoAlerts : alerts.data?.alerts || []).slice(0, 4);
  const bm = demo ? demoBenchmark : bench.data;
  const hl = (demo ? demoHealth : health.data || []).find((h) => !ig || demo || h.ig_user_id === ig);
  const dms = demo ? demoLog().length : dmsSent(log.data || []);
  const leadN = demo ? demoLeads : leads.data?.length ?? 0;

  const t = o?.insights.totals;
  // Median post engagement on its own reach: the account total divides by de-duplicated reach and
  // gives nonsense (290%+) on small accounts.
  const er = p?.summary.median_engagement_on_reach ?? null;
  const reachDaily = o?.insights.reach_daily || [];
  const top = [...(p?.posts || [])].sort((a, b) => (b.engagement_on_reach || 0) - (a.engagement_on_reach || 0)).slice(0, 3);
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  const hello = hour < 5 ? "Hello" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = me.data?.user?.name?.split(" ")[0];

  if (!loading && !accounts.length && !demo) {
    return (
      <div className="mx-auto max-w-xl pt-20 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-[0_16px_40px_-12px_rgb(27_54_209/.5)]"><Plug className="size-6" /></span>
        <h1 className="mt-6 text-[34px] font-semibold leading-tight text-ink">Connect your Instagram account</h1>
        <p className="mt-3 text-[15px] text-muted-foreground">Flowingo connects through Meta Unified login and reads insights, comments, Stories, and messages. It never posts without you.</p>
        <div className="mt-7 flex justify-center gap-2"><Link href="/settings/" className={btn.primary}>Connect with Meta</Link><AccountBar /></div>
      </div>
    );
  }

  const kpis: { label: string; value: string; note: string; change?: number | null; spark?: number[] }[] = [
    { label: "Followers", value: o?.profile.followers_count != null ? o.profile.followers_count.toLocaleString("en-IN") : "–", note: "Right now", spark: o?.insights.new_followers_daily.map((d) => d.value) },
    { label: "Accounts reached, 30 days", value: t?.reach != null ? lakh(t.reach) : "–", note: "Unique accounts, counted once", change: o?.change.reach, spark: reachDaily.map((d) => d.value) },
    { label: "Engagement, median post", value: er != null ? pct(er) : "–", note: "Likes, comments, saves, shares ÷ post reach" },
    { label: "Profile visits, 30 days", value: t?.profile_views != null ? compact(t.profile_views) : "–", note: "Taps on your profile", change: o?.change.profile_views },
  ];

  const healthScore = hl?.health?.score;
  const healthBand = hl?.health?.band || "healthy";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
            {demo && <SampleBadge />}
          </div>
          <h1 className="mt-1 text-[34px] font-semibold leading-[40px] text-ink">{hello}{first ? `, ${first}` : ""}</h1>
        </div>
        <AccountBar />
      </header>

      {!demo && ov.isError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          {(ov.error as Error).message}<Link href="/settings/" className="font-medium underline underline-offset-4">Check the connection</Link>
        </div>
      )}

      {/* Row 1: Unified 4-column KPI strip (no jagged bento cards) */}
      <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }}
        className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--line),var(--shadow-xs)] sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const up = (k.change ?? 0) >= 0;
          return (
            <div key={k.label} className="flex flex-col justify-between bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-muted-foreground">{k.label}</span>
                {k.change != null && (
                  <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-medium tnum", up ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
                    {up ? "+" : ""}{(k.change * 100).toFixed(Math.abs(k.change) < 0.1 ? 1 : 0)}%
                  </span>
                )}
              </div>
              <div className="mt-2 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{k.value}</div>
              <div className="mt-2 flex items-end justify-between gap-3">
                <span className="text-[11.5px] text-muted-foreground">{k.change != null ? "vs prior 30 days" : k.note}</span>
                {k.spark && k.spark.length > 1 && <div className="w-24"><Sparkline values={k.spark} className="h-6" /></div>}
              </div>
            </div>
          );
        })}
      </motion.section>

      {/* Weekly Brief bar (compact, real summary when available) */}
      {!demo && brief.data?.summary && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/15 bg-brand-soft/60 px-5 py-3 text-[13px] text-ink">
          <div className="flex items-center gap-2.5">
            <Sparkles className="size-4 shrink-0 text-brand" />
            <span><b className="font-medium text-brand-ink">Weekly brief:</b> {brief.data.summary}</span>
          </div>
          <Link href="/analytics/" className="shrink-0 text-[12.5px] font-medium text-brand-ink hover:underline">View analytics</Link>
        </div>
      )}

      {/* Row 2: Full-width Reach chart (equal left/right edges) */}
      <Panel i={1} title="Reach per day" href="/analytics/" aside="Open analytics">
        <div className="mb-5 flex flex-wrap gap-x-10 gap-y-2 border-b border-line pb-4">
          <div><div className="font-display text-[22px] font-semibold text-ink tnum">{t?.reach != null ? t.reach.toLocaleString("en-IN") : "–"}</div><div className="text-[12px] text-muted-foreground" title="Meta counts each account once for the whole period, so a single post can show more reach than this total.">Accounts reached (unique)</div></div>
          <div><div className="font-display text-[22px] font-semibold text-ink tnum">{t?.views != null ? lakh(t.views) : "–"}</div><div className="text-[12px] text-muted-foreground">Views</div></div>
          <div><div className="font-display text-[22px] font-semibold text-ink tnum">{t?.saves != null ? compact(t.saves) : "–"}</div><div className="text-[12px] text-muted-foreground">Saves</div></div>
          <div><div className="font-display text-[22px] font-semibold text-ink tnum">{t?.shares != null ? compact(t.shares) : "–"}</div><div className="text-[12px] text-muted-foreground">Shares</div></div>
        </div>
        {ov.isLoading && !demo ? <div className="h-[240px] animate-pulse rounded-lg bg-surface-2" /> : <AreaChart data={reachDaily} height={240} />}
        {(o?.insights.views_by_format?.length || o?.insights.views_by_audience?.length) ? (
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-line pt-5 md:grid-cols-2">
            <div>
              <div className="mb-2.5 text-[12px] font-medium text-muted-foreground">Views by format</div>
              <Bars rows={(o?.insights.views_by_format || []).map((x, idx) => ({ label: x.key, value: x.value, hi: idx === 0 }))} format={(v) => compact(v)} />
            </div>
            <div>
              <div className="mb-2.5 text-[12px] font-medium text-muted-foreground">Views by audience</div>
              <Bars rows={(o?.insights.views_by_audience || []).map((x, idx) => ({ label: x.key.replace(/_/g, " "), value: x.value, hi: idx === 0 }))} format={(v) => compact(v)} />
            </div>
          </div>
        ) : null}
      </Panel>

      {/* Row 3: Balanced 2-column row — Top posts | This week's plan */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel i={2} title="Top posts, by engagement" href="/analytics/" aside="All posts">
          <div className={cn("grid gap-3.5", top.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
            {top.length ? top.map((x, k) => (
              <a key={x.id} href={x.url} target="_blank" rel="noreferrer" className="group min-w-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[linear-gradient(160deg,#1B36D1,#0F1426)]" style={k === 1 ? { background: "linear-gradient(160deg,#304DE2,#162052)" } : k === 2 ? { background: "linear-gradient(160deg,#162052,#4A63EB)" } : undefined}>
                  {x.thumb && <img src={img(x.thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />}
                  <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] capitalize text-white">{x.kind}</span>
                </div>
                <div className="mt-2 truncate text-[12.5px] font-medium text-ink">{x.caption || "Untitled"}</div>
                <div className="text-[11.5px] text-muted-foreground tnum">{pct(x.engagement_on_reach)} engagement · {compact(x.reach)} reach</div>
              </a>
            )) : <p className="col-span-3 py-8 text-center text-[13px] text-muted-foreground">No posts with insights yet.</p>}
          </div>
        </Panel>

        <Panel i={3} title="This week's plan" href="/planner/" aside="Planner">
          <ul className="divide-y divide-line">
            {items.length ? items.slice(0, 6).map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                <span className="w-14 shrink-0 text-[12px] text-muted-foreground tnum">{new Date(x.date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })}</span>
                <span className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-medium capitalize text-ink-2">{x.format}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{x.title || x.hook || "Untitled"}</span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS[x.status])}>{LABEL[x.status]}</span>
              </li>
            )) : (
              <li className="py-10 text-center text-[13px] text-muted-foreground">
                <CalendarDays className="mx-auto mb-2 size-5 text-faint" />
                Nothing planned this week. <Link href="/planner/" className="font-medium text-brand-ink underline underline-offset-4">Plan a post</Link>
              </li>
            )}
          </ul>
        </Panel>
      </div>

      {/* Row 4: Balanced 2-column row — Automations | Competitors */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel i={4} title="DM automation" href="/automations/" aside={hl ? `${hl.rules} live on this account` : "Set up"}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Health", healthScore != null && hl?.rules ? `${healthScore}/100` : "–"],
              ["DMs, 30d", dms.toLocaleString("en-IN")],
              ["Leads", leadN.toLocaleString("en-IN")],
              ["This hour", hl ? `${hl.sent_last_hour}/${hl.hourly_cap}` : "–"],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-line bg-background p-3.5">
                <div className="text-[11.5px] text-muted-foreground">{l}</div>
                <div className={cn("mt-1 font-display text-[20px] font-semibold tnum", l === "Health" && (healthBand === "healthy" ? "text-emerald-700" : healthBand === "watch" ? "text-amber-700" : "text-rose-700"))}>{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-center gap-2 text-[12.5px] text-ink-2">
            {hl?.paused_until
              ? <><MessageCircle className="size-4 text-rose-600" />Paused until {new Date(hl.paused_until).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}: Instagram temporarily paused messaging.</>
              : <><ShieldCheck className="size-4 text-brand" />Official API only. Up to {hl?.hourly_cap || 500} DMs/hour, automatic pause on code 368.</>}
          </p>
        </Panel>

        <Panel i={5} title="Competitors & alerts" href="/competitors/" aside={bm?.own_rank?.er_median_pct && (bm.rows?.length || 0) > 1 ? `Engagement rank ${bm.own_rank.er_median_pct}` : "Track rivals"}>
          {al.length ? al.map((a, k) => (
            <div key={a.id} className={cn("flex gap-3 py-2.5", k && "border-t border-line")}>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", a.kind === "post_spike" ? "bg-brand-soft text-brand" : a.kind === "follower_spike" ? "bg-emerald-50 text-emerald-700" : "bg-surface-2 text-ink")}>
                {a.kind === "post_spike" ? <ArrowUpRight className="size-3.5" /> : a.kind === "follower_spike" ? <TrendingUp className="size-3.5" /> : <AtSign className="size-3.5" />}
              </span>
              <div className="min-w-0 text-[12.5px]">
                <div className="line-clamp-1 font-medium text-ink">{a.title}</div>
                <div className="truncate text-muted-foreground">{a.body}</div>
              </div>
            </div>
          )) : (
            <div className="py-8 text-center text-[13px] text-muted-foreground">
              <Trophy className="mx-auto mb-2 size-5 text-faint" />No alerts yet. Add competitors to track spikes and collabs.
            </div>
          )}
        </Panel>
      </div>

      {/* Row 5: Balanced 2-column row — Best time to post | Active campaign */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel i={6} title="Best time to post" aside="IST">
          {p?.best_times.slots.length ? (
            <>
              <Heatmap slots={p.best_times.slots} />
              <p className="mt-4 border-t border-line pt-3 text-[12.5px] text-ink-2">
                Strongest slot: <b className="font-medium text-ink">{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][p.best_times.slots[0].weekday]}, {p.best_times.slots[0].block * 3}:00–{p.best_times.slots[0].block * 3 + 3}:00 IST</b>
                {!p.best_times.enough && " (few posts so far)"}
              </p>
            </>
          ) : <p className="py-6 text-[13px] text-muted-foreground">Post a few times and your best IST slots appear here.</p>}
        </Panel>

        <Panel i={7} title="Creators" href="/discover/" aside="Discover">
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Lookups used", usage.data ? `${usage.data.used} / ${usage.data.limit}` : "–"],
              ["Lookups left", usage.data ? String(usage.data.left) : "–"],
              ["Creators saved", usage.data ? usage.data.creators.toLocaleString("en-IN") : "–"],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-line bg-background p-3.5">
                <div className="text-[11.5px] text-muted-foreground">{l}</div>
                <div className="mt-1 truncate font-display text-[20px] font-semibold text-ink tnum">{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[12.5px] text-muted-foreground">Lookups reset on the 1st (IST). Opening a creator you already looked up is free.</p>
        </Panel>
      </div>
    </div>
  );
}
