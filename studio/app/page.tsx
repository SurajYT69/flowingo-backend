"use client";
/* Home, layout A "Control center" (docs/dashboard-redesign.html §6).
   Question: what needs me today, and is the account growing?
   KPI cards → left 8 cols: Needs you (+ setup steps still open), This week → right 4 cols: Messages, Competitor movers.
   Deviation: the setup steps sit under the attention rows instead of replacing them, so a broken DM never hides
   behind an unfinished checklist. The big reach chart lives on Analytics now. */
import { Suspense, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clapperboard, GalleryHorizontal, Image as ImageIcon, Plug, ScrollText } from "lucide-react";
import {
  addDays,
  dmsSent,
  isoDay,
  setDemo,
  startOfWeek,
  useAccount,
  useAttention,
  useCompetitors,
  useDemo,
  useDmLog,
  useHealth,
  useOverview,
  usePlan,
  usePosts,
  useRules,
  useRulesStatsSummary,
  useWeeklyBrief,
  type PlanItem,
  type Post,
} from "@/lib/v2";
import { demoAttention, demoCompetitors, demoHealth, demoOverview, demoPlan, demoPosts, demoRulesSummary } from "@/lib/demo";
import { compact, pct } from "@/lib/format";
import { img } from "@/lib/api";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { StatGrid } from "@/components/ui/stat";
import { Popover, Tip } from "@/components/ui/tooltip";
import { DateRange, useRange } from "@/components/ui/date-range";
import { AttentionList } from "@/components/app/attention-list";
import { SetupChecklist, type SetupStep } from "@/components/app/setup-checklist";

function Panel({ title, href, aside, className, children }: { title: string; href?: string; aside?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("card-surface flex min-w-0 flex-col p-5 md:p-6", className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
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

const noSub = () => () => {};
/** Title = today's date in IST (unslop: name the context, no greeting). */
function todayTitle() {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date());
}
const dayShort = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const dayLabel = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Seven day cells. Chip per planned post: solid = posted, warm = missed, dashed = not done yet. */
function Week({ items, start }: { items: PlanItem[]; start: Date }) {
  const today = isoDay(new Date());
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i);
        const k = isoDay(d);
        const its = items.filter((x) => x.date === k && x.status !== "skipped");
        return (
          <Link key={k} href="/planner/" className={cn("flex min-h-[92px] min-w-0 flex-col gap-1 rounded-xl border p-1.5 transition-colors press hover:bg-soft sm:p-2", k === today ? "border-brand/40 bg-brand-soft/40" : "border-line")}>
            <span className={cn("text-micro sm:text-caption", k === today ? "font-medium text-brand-ink" : "text-muted-foreground")}>
              {d.toLocaleDateString("en-IN", { weekday: "short" })} <span className="tnum">{d.getDate()}</span>
            </span>
            {its.slice(0, 3).map((x) => (
              <span key={x.id} title={x.title || x.hook || x.format}
                className={cn("truncate rounded-md px-1 py-0.5 text-micro font-medium capitalize sm:px-1.5",
                  x.status === "posted" ? "bg-brand bg-(image:--cobalt-bar) text-white" : x.late && k < today ? "bg-warn/15 text-warn" : "border border-dashed border-line-strong text-ink-2")}>
                {x.format}
              </span>
            ))}
            {its.length > 3 && <span className="text-micro text-muted-foreground">+{its.length - 3}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** Best post of the period: the one card on Home that shows the account's own content (the post-pin world, full size). */
function BestPost({ post, days }: { post: Post; days: number }) {
  const Icon = post.kind === "reel" || post.kind === "video" ? Clapperboard : post.kind === "carousel" ? GalleryHorizontal : ImageIcon;
  const stats = [
    { l: "Reach", v: post.reach == null ? "–" : compact(post.reach) },
    { l: "Engagement", v: post.engagement_on_reach == null ? "–" : pct(post.engagement_on_reach) },
    { l: "Saves", v: post.saves == null ? "–" : compact(post.saves) },
    { l: "Shares", v: post.shares == null ? "–" : compact(post.shares) },
  ];
  return (
    <a href={post.url} target="_blank" rel="noreferrer" className="group -m-2 flex gap-4 rounded-xl p-2 outline-none transition-colors hover:bg-soft/60 focus-visible:ring-2 focus-visible:ring-ring">
      <span className="relative aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-lg bg-brand bg-(image:--cobalt-hero) shadow-[0_0_0_1px_var(--line),0_6px_16px_-8px_rgb(15_33_137/.5)]">
        {post.thumb
          ? <img src={img(post.thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
          : <span className="absolute inset-0 grid place-items-center text-white/85"><Icon className="size-6" strokeWidth={1.5} /></span>}
        <span className="absolute bottom-1.5 left-1.5 rounded bg-black/45 px-1.5 py-0.5 text-micro font-medium capitalize text-white backdrop-blur-sm">{post.kind}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 text-ui font-medium leading-snug text-ink">{post.caption || "Untitled post"}</span>
        <span className="mt-1 text-caption text-muted-foreground">{dayLabel(post.date.slice(0, 10))} · top of {days} days</span>
        <span className="mt-auto grid grid-cols-2 gap-x-4 gap-y-2 pt-3">
          {stats.map((x) => (
            <span key={x.l} className="min-w-0">
              <span className="block text-micro text-muted-foreground">{x.l}</span>
              <span className={cn("block text-body font-medium tnum", x.l === "Engagement" ? "text-brand-ink" : "text-ink")}>{x.v}</span>
            </span>
          ))}
        </span>
      </span>
    </a>
  );
}

function HomeView() {
  const demo = useDemo();
  const { account, accounts, loading } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const { days, compare, set } = useRange();
  const ov = useOverview(ig, days);
  const ps = usePosts(ig, undefined, days);
  const brief = useWeeklyBrief(ig);
  const w0 = startOfWeek(new Date());
  const week = usePlan(isoDay(w0), isoDay(addDays(w0, 6)), ig);
  const anyPlan = usePlan(isoDay(addDays(new Date(), -90)), isoDay(addDays(new Date(), 90)), ig);
  const att = useAttention(!demo);
  const comps = useCompetitors();
  const health = useHealth();
  const rules = useRules();
  const log = useDmLog();
  const stats = useRulesStatsSummary(ig, days);
  const today = useSyncExternalStore(noSub, todayTitle, () => "Today"); // build-time HTML can't know the date
  const acct = demo ? "chaiandcode" : account?.username;

  if (!loading && !accounts.length && !demo) {
    return (
      <div className="mx-auto max-w-xl pt-20 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand text-white"><Plug className="size-6" /></span>
        <h1 className="mt-6 text-h1 font-semibold leading-tight text-ink">Connect your Instagram account</h1>
        <p className="mt-3 text-lead text-muted-foreground">Flowingo reads insights, comments, Stories and messages through Meta. It never posts without you.</p>
        <div className="mt-7 flex justify-center gap-2">
          <Link href="/settings/" className={btn.primary}>Connect with Meta</Link>
          <button type="button" onClick={() => setDemo(true)} className={btn.secondary}>Try sample data</button>
        </div>
      </div>
    );
  }

  const o = demo ? demoOverview(days) : ov.data;
  const p = demo ? demoPosts(days) : ps.data;
  const t = o?.insights.totals;
  const hist = o?.history || [];
  const fHist = hist.filter((h) => h.followers != null);
  const followers = o?.profile.followers_count ?? null;
  const fStart = fHist[0];
  const er = p?.summary.median_engagement_on_reach ?? null;
  const best = [...(p?.posts || [])].filter((x) => x.engagement_on_reach != null).sort((a, b) => (b.engagement_on_reach || 0) - (a.engagement_on_reach || 0))[0];
  const hl = (demo ? demoHealth : health.data || []).find((h) => demo || !ig || h.ig_user_id === ig);
  const sum = demo ? demoRulesSummary : stats.data;
  const msgs = sum?.total_messages ?? dmsSent(log.data || [], days);
  const items = demo ? demoAttention.items : att.data?.items || [];
  const weekItems: PlanItem[] = demo ? demoPlan() : week.data?.items || [];
  const movers = [...(demo ? demoCompetitors : comps.data?.competitors || [])]
    .filter((c) => c.followers_7d != null)
    .sort((a, b) => Math.abs(b.followers_7d || 0) - Math.abs(a.followers_7d || 0))
    .slice(0, 3);

  const steps: SetupStep[] = [
    { key: "connect", label: "Connect Instagram", done: demo || accounts.length > 0, href: "/settings/", action: "Connect" },
    { key: "tools", label: "Allow Connected tools in Instagram", done: demo || !!hl?.checks?.connected_tools_ok, href: "/automations/", action: "How to" },
    { key: "rule", label: "Create your first DM rule", done: demo || (rules.data?.length ?? 0) > 0, href: "/automations/", action: "New rule" },
    { key: "plan", label: "Plan your first post", done: demo || (anyPlan.data?.items?.length ?? 0) > 0, href: "/planner/", action: "Plan a post" },
  ];
  const setupLeft = steps.some((s) => !s.done);
  const setupLoading = !demo && (rules.isLoading || anyPlan.isLoading || health.isLoading);
  const hasBrief = !demo && !!brief.data?.summary && !/not enough/i.test(brief.data.summary);

  const kpis = [
    {
      label: "Followers",
      value: followers != null ? followers.toLocaleString("en-IN") : null,
      cur: compare && fStart ? followers : undefined,
      prev: compare && fStart ? fStart.followers : undefined,
      changeLabel: fStart ? `since ${dayLabel(fStart.date)}` : undefined,
      note: "Right now",
      info: "People following this account today, compared with the first day saved in this range.",
      hero: true,
      href: "/analytics/",
    },
    {
      label: "Reach",
      value: t?.reach != null ? (t.reach >= 1e4 ? compact(t.reach) : t.reach.toLocaleString("en-IN")) : null,
      cur: compare ? t?.reach : undefined,
      prev: compare ? o?.previous?.reach : undefined,
      changeLabel: `vs previous ${days}d`,
      note: `${days} days`,
      info: "Unique accounts that saw anything you posted in this range.",
      href: "/analytics/",
    },
    {
      label: "Engagement on reach",
      value: er != null ? pct(er) : null,
      note: p?.summary.posts ? `Median of ${p.summary.posts} ${p.summary.posts === 1 ? "post" : "posts"}` : `No posts in ${days}d`,
      info: "Median post: (likes + comments + saves + shares) ÷ post reach.",
      href: "/analytics/",
    },
    {
      label: "Messages",
      value: msgs.toLocaleString("en-IN"),
      note: `${days} days · ${sum?.total_public_replies ?? 0} public replies`,
      info: "DMs and private replies sent by your rules, deleted rules included. Public comment replies are counted separately.",
      href: "/automations/",
    },
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="text-h1 font-medium tracking-[-0.02em] text-ink">{today}</h1>
          <Tip content="Live from Meta, cached 15 minutes. Daily numbers save after 02:00 IST.">
            <div tabIndex={0} className="mt-1 inline-flex items-center gap-2 text-ui text-muted-foreground outline-none">
              {acct ? `@${acct}` : "Your account"}
              <span aria-hidden className={cn("size-1.5 rounded-full transition-colors", ov.isFetching && !demo ? "bg-warn" : "bg-live")} />
              {ov.isFetching && !demo ? "Updating" : "Up to date"}
            </div>
          </Tip>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasBrief && (
            <Popover align="end" className="w-[340px] max-w-[calc(100vw-24px)] p-4"
              trigger={<button type="button" className={btn.ghost}><ScrollText className="size-4" />Weekly brief</button>}>
              <div className="text-ui font-medium text-ink">Last 7 days</div>
              {brief.data?.bullets?.length
                ? <ul className="mt-2 space-y-1.5 text-ui text-ink-2">{brief.data.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
                : <p className="mt-2 text-ui text-ink-2">{brief.data?.summary}</p>}
            </Popover>
          )}
          <DateRange days={days} compare={compare} onChange={set} />
        </div>
      </header>

      {!demo && ov.isError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-ui text-warn">
          {(ov.error as Error).message}<Link href="/settings/" className="font-medium underline underline-offset-4">Check the connection</Link>
        </div>
      )}

      <StatGrid loading={!demo && ov.isLoading} items={kpis} className={cn("transition-opacity", ov.isPlaceholderData && "opacity-60")} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {!items.length && !setupLeft && !(!demo && att.isLoading) ? (
            // Nothing to do: one quiet line, not an empty card.
            <div className="card-surface flex items-center gap-2.5 px-5 py-4 text-ui">
              <CheckCircle2 className="size-4 shrink-0 text-good" />
              <span className="font-medium text-ink">Nothing needs you</span>
              <span className="text-muted-foreground">· rules, posts and competitors look fine</span>
            </div>
          ) : (
          <Panel title={items.length || !setupLeft ? "Needs you" : "Finish setup"} aside={items.length ? <span className="tnum">{items.reduce((a, i) => a + i.count, 0)}</span> : undefined}>
            {(items.length > 0 || !setupLeft || (!demo && att.isLoading)) && <AttentionList items={items} loading={!demo && att.isLoading} />}
            {setupLeft && !setupLoading && (
              <div className={cn(items.length > 0 && "mt-4 border-t border-line pt-4")}>
                <SetupChecklist steps={steps} />
              </div>
            )}
          </Panel>
          )}

          <Panel title="This week" href="/planner/" aside="Planner">
            {!demo && week.isLoading ? <div className="h-[92px] rounded-xl bg-soft" />
              : weekItems.length ? (
                <>
                  <Week items={weekItems} start={w0} />
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
                    {weekItems.some((x) => x.status === "posted") && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand" />Posted</span>}
                    {weekItems.some((x) => x.status !== "posted" && x.status !== "skipped") && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-dashed border-line-strong" />Planned</span>}
                    {weekItems.some((x) => x.late) && <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-warn/30" />Missed</span>}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-4 rounded-xl border border-dashed border-line-strong px-4 py-4">
                  <span className="flex shrink-0 gap-1" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="h-5 w-4 rounded-[3px] border border-dashed border-line-strong" />)}</span>
                  <span className="min-w-0 flex-1 text-ui text-muted-foreground">Nothing planned for {dayShort(w0)} – {dayShort(addDays(w0, 6))}</span>
                  {!steps.find((x) => x.key === "plan" && !x.done) && <Link href="/planner/" className={cn(btn.secondary, btn.sm)}>Plan a post</Link>}
                </div>
              )}
          </Panel>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Panel title="DM rules" href="/automations/" aside={hl ? `${hl.rules} live` : "Set up"}>
            {/* Sent count lives in the KPI above (say it once); this panel is what the rules turned into and how much room is left. */}
            <dl className="space-y-4 text-ui">
              <div>
                <div className="flex items-baseline justify-between">
                  <dt className="text-ink-2">Leads</dt>
                  <dd className="tnum"><span className="font-medium text-ink">{compact(sum?.total_leads ?? 0)}</span>
                    {msgs > 0 && <span className="ml-1.5 text-caption text-muted-foreground">of {compact(msgs)} messages</span>}</dd>
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <dt className="text-ink-2">Sent this hour</dt>
                  <dd className={cn("tnum", hl?.paused_until ? "font-medium text-bad" : "text-ink")}>
                    {hl?.paused_until ? "Paused" : hl ? <><span className="font-medium">{hl.sent_last_hour}</span><span className="text-muted-foreground"> / {hl.hourly_cap}</span></> : "–"}
                  </dd>
                </div>
                {hl && !hl.paused_until && (
                  <span aria-hidden className="mt-2 block h-[3px] overflow-hidden rounded-full bg-soft">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (hl.sent_last_hour / Math.max(1, hl.hourly_cap)) * 100)}%` }} />
                  </span>
                )}
              </div>
            </dl>
          </Panel>

          <Panel title="Best post" href="/analytics/" aside="All posts">
            {best ? <BestPost post={best} days={days} />
              : !demo && ps.isLoading ? <div className="h-[120px] rounded-xl bg-soft" />
              : <div className="flex items-center gap-3">
                  <span className="aspect-[4/5] w-10 shrink-0 rounded-md border border-dashed border-line-strong" aria-hidden />
                  <span className="text-ui text-muted-foreground">No posts in the last {days} days</span>
                </div>}
          </Panel>

          <Panel title="Competitor movers" href={movers.length ? "/competitors/" : undefined} aside={movers.length ? "All" : undefined}>
            {movers.length ? (
              <ul className="divide-y divide-line text-ui">
                {movers.map((c) => (
                  <li key={c.username} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate font-medium text-ink">@{c.username}</span>
                    <span className="shrink-0 tnum">
                      <span className={cn("font-medium", (c.followers_7d || 0) > 0 ? "text-ink" : "text-muted-foreground")}>
                        {(c.followers_7d || 0) > 0 ? "+" : ""}{compact(c.followers_7d)}
                      </span>
                      <span className="ml-1 text-caption text-muted-foreground">7d</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="text-ui text-muted-foreground">Nobody tracked yet</span>
                <Link href="/competitors/" className={cn(btn.secondary, btn.sm)}>Add one</Link>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return <Suspense fallback={null}><HomeView /></Suspense>;
}
