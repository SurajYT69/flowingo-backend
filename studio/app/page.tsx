"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, AtSign, CalendarDays, MessageCircle, Plug, Sparkles, Trophy, TrendingUp } from "lucide-react";
import { AccountBar, SampleBadge } from "@/components/shell/account-bar";
import { AreaChart, Heatmap, Sparkline } from "@/components/charts/viz";
import { addDays, isoDay, startOfWeek, useAccount, useAlerts, useBenchmark, useDemo, useDmLog, useHealth, useLeads, useMe, useOverview, usePlan, usePosts, type PlanItem } from "@/lib/v2";
import { demoAlerts, demoBenchmark, demoHealth, demoLeads, demoLog, demoOverview, demoPlan, demoPosts } from "@/lib/demo";
import { useCampaigns } from "@/lib/queries";
import { compact, lakh, pct } from "@/lib/format";
import { img } from "@/lib/api";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

function Tile({ title, href, aside, className, children, i = 0 }: { title: string; href?: string; aside?: React.ReactNode; className?: string; children: React.ReactNode; i?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.04 * i, ease }}
      className={cn("card-surface flex min-w-0 flex-col p-5", className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-medium text-ink-2">{title}</h2>
        {href ? <Link href={href} className="group inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-ink">{aside || "Open"}<ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" /></Link> : aside && <span className="text-[12px] text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </motion.section>
  );
}

function Kpi({ label, value, change, spark, i }: { label: string; value: string; change?: number | null; spark?: number[]; i: number }) {
  const up = (change ?? 0) >= 0;
  return (
    <Tile title={label} i={i} className="col-span-12 sm:col-span-6 xl:col-span-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{value}</span>
        {change != null && <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium tnum", up ? "bg-emerald-50 text-emerald-700" : "bg-red-soft text-red-ink")}>{up ? "+" : ""}{(change * 100).toFixed(Math.abs(change) < 0.1 ? 1 : 0)}%</span>}
      </div>
      <div className="mt-1 text-[12px] text-muted-foreground">vs the 30 days before</div>
      {spark && spark.length > 1 && <Sparkline values={spark} className="mt-3" />}
    </Tile>
  );
}

const STATUS: Record<string, string> = { idea: "bg-surface-2 text-muted-foreground", draft: "bg-surface-2 text-ink-2", in_review: "bg-amber-50 text-amber-800", changes: "bg-amber-50 text-amber-800", approved: "bg-emerald-50 text-emerald-700", posted: "bg-ink text-white", skipped: "bg-surface-2 text-faint" };
const LABEL: Record<string, string> = { idea: "Idea", draft: "Draft", in_review: "In review", changes: "Changes", approved: "Approved", posted: "Posted", skipped: "Skipped" };

export default function Home() {
  const demo = useDemo();
  const me = useMe();
  const { account, accounts, loading } = useAccount();
  const ig = account?.ig_user_id;
  const ov = useOverview(demo ? undefined : ig, 30);
  const ps = usePosts(demo ? undefined : ig);
  const w0 = startOfWeek(new Date());
  const plan = usePlan(isoDay(w0), isoDay(addDays(w0, 6)), demo ? undefined : ig);
  const alerts = useAlerts(), bench = useBenchmark(demo ? undefined : ig), health = useHealth(), log = useDmLog(), leads = useLeads(), camps = useCampaigns();

  const o = demo ? demoOverview(30) : ov.data;
  const p = demo ? demoPosts() : ps.data;
  const items: PlanItem[] = demo ? demoPlan() : plan.data?.items || [];
  const al = (demo ? demoAlerts : alerts.data?.alerts || []).slice(0, 3);
  const bm = demo ? demoBenchmark : bench.data;
  const hl = (demo ? demoHealth : health.data || []).find((h) => !ig || demo || h.ig_user_id === ig);
  const month = Date.now() - 30 * 864e5;
  const dms = demo ? demoLog().length : (log.data || []).filter((r) => r.kind === "dm" && r.status === "sent" && new Date(r.created_at).getTime() > month).length;
  const leadN = demo ? demoLeads : leads.data?.length ?? 0;

  const t = o?.insights.totals;
  const er = t?.total_interactions && t?.reach ? t.total_interactions / t.reach : null;
  const reachDaily = o?.insights.reach_daily || [];
  const top = [...(p?.posts || [])].sort((a, b) => (b.engagement_on_reach || 0) - (a.engagement_on_reach || 0)).slice(0, 3);
  const camp = camps.data?.[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = me.data?.user?.name?.split(" ")[0];

  if (!loading && !accounts.length && !demo) {
    return (
      <div className="mx-auto max-w-xl pt-16 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red text-white shadow-[0_16px_40px_-12px_rgb(219_26_43/.6)]"><Plug className="size-6" /></span>
        <h1 className="mt-6 text-[34px] font-semibold leading-tight">Connect your Instagram account</h1>
        <p className="mt-3 text-[15px] text-muted-foreground">Flowingo signs in through Meta and reads insights, comments and messages. It never posts for you.</p>
        <div className="mt-7 flex justify-center gap-2"><Link href="/settings/" className={btn.primary}>Connect with Meta</Link><AccountBar /></div>
      </div>
    );
  }

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}{demo && <SampleBadge />}</div>
          <h1 className="mt-1 text-[34px] font-semibold leading-[40px] text-ink">{hello}{first ? `, ${first}` : ""}</h1>
        </div>
        <AccountBar />
      </header>

      {!demo && ov.isError && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          {(ov.error as Error).message}<Link href="/settings/" className="font-medium underline underline-offset-4">Check the connection</Link>
        </div>
      )}

      <div className="grid grid-cols-12 gap-4">
        <Kpi i={0} label="Followers" value={o?.profile.followers_count != null ? o.profile.followers_count.toLocaleString("en-IN") : "–"} spark={o?.insights.new_followers_daily.map((d) => d.value)} />
        <Kpi i={1} label="Reach, 30 days" value={t?.reach != null ? lakh(t.reach) : "–"} change={o?.change.reach} spark={reachDaily.map((d) => d.value)} />
        <Kpi i={2} label="Engagement on reach" value={er != null ? pct(er) : "–"} change={o?.change.total_interactions} />
        <Kpi i={3} label="Profile visits" value={t?.profile_views != null ? compact(t.profile_views) : "–"} change={o?.change.profile_views} />

        <Tile i={4} title="Reach per day" href="/analytics/" aside="Analytics" className="col-span-12 xl:col-span-8">
          <div className="mb-3 flex flex-wrap gap-x-8 gap-y-2">
            <div><div className="font-display text-[22px] font-semibold tnum">{t?.reach != null ? t.reach.toLocaleString("en-IN") : "–"}</div><div className="text-[12px] text-muted-foreground">Accounts reached</div></div>
            <div><div className="font-display text-[22px] font-semibold tnum">{t?.views != null ? lakh(t.views) : "–"}</div><div className="text-[12px] text-muted-foreground">Views</div></div>
            <div><div className="font-display text-[22px] font-semibold tnum">{t?.saves != null ? compact(t.saves) : "–"}</div><div className="text-[12px] text-muted-foreground">Saves</div></div>
            <div><div className="font-display text-[22px] font-semibold tnum">{t?.shares != null ? compact(t.shares) : "–"}</div><div className="text-[12px] text-muted-foreground">Shares</div></div>
          </div>
          {ov.isLoading && !demo ? <div className="h-[220px] animate-pulse rounded-lg bg-surface-2" /> : <AreaChart data={reachDaily} />}
        </Tile>

        <Tile i={5} title="Best time to post" aside="IST" className="col-span-12 md:col-span-6 xl:col-span-4">
          {p?.best_times.slots.length ? <>
            <Heatmap slots={p.best_times.slots} />
            <p className="mt-4 border-t border-line pt-3 text-[12.5px] text-ink-2">Your strongest slot: <b className="font-medium text-ink">{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][p.best_times.slots[0].weekday]}, {p.best_times.slots[0].block * 3}:00 to {p.best_times.slots[0].block * 3 + 3}:00</b>{!p.best_times.enough && " (few posts so far)"}</p>
          </> : <p className="text-[13px] text-muted-foreground">Post a few times and the best slots show up here.</p>}
        </Tile>

        <Tile i={6} title="Top posts, by engagement" href="/analytics/" aside="All posts" className="col-span-12 md:col-span-6 xl:col-span-5">
          <div className="grid grid-cols-3 gap-3">
            {top.length ? top.map((x, k) => (
              <a key={x.id} href={x.url} target="_blank" rel="noreferrer" className="group min-w-0">
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[linear-gradient(160deg,#2B2440,#DB6F4B)]" style={k === 1 ? { background: "linear-gradient(160deg,#F2D7C9,#B85C38)" } : k === 2 ? { background: "linear-gradient(160deg,#1F3B3A,#8FB9A8)" } : undefined}>
                  {x.thumb && <img src={img(x.thumb) || undefined} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />}
                  <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] capitalize text-white">{x.kind}</span>
                </div>
                <div className="mt-2 truncate text-[12.5px] font-medium text-ink">{x.caption || "Untitled"}</div>
                <div className="text-[11.5px] text-muted-foreground tnum">{pct(x.engagement_on_reach)} · {compact(x.reach)} reach</div>
              </a>
            )) : <p className="col-span-3 text-[13px] text-muted-foreground">No posts with insights yet.</p>}
          </div>
        </Tile>

        <Tile i={7} title="This week's plan" href="/planner/" aside="Planner" className="col-span-12 md:col-span-6 xl:col-span-4">
          <ul className="divide-y divide-line">
            {items.length ? items.slice(0, 5).map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                <span className="w-12 shrink-0 text-[12px] text-muted-foreground">{new Date(x.date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })}</span>
                <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium capitalize text-ink-2">{x.format}</span>
                <span className="min-w-0 flex-1 truncate">{x.title || x.hook || "Untitled"}</span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS[x.status])}>{LABEL[x.status]}</span>
              </li>
            )) : <li className="py-6 text-center text-[13px] text-muted-foreground"><CalendarDays className="mx-auto mb-2 size-5 text-faint" />Nothing planned this week. <Link href="/planner/" className="text-red-ink underline underline-offset-4">Plan a post</Link></li>}
          </ul>
        </Tile>

        <Tile i={8} title="Competitors" href="/competitors/" aside={bm?.own_rank?.er_median_pct ? `Engagement rank ${bm.own_rank.er_median_pct}` : "Track rivals"} className="col-span-12 md:col-span-6 xl:col-span-3">
          {al.length ? al.map((a, k) => (
            <div key={a.id} className={cn("flex gap-3 py-2.5", k && "border-t border-line")}>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", a.kind === "post_spike" ? "bg-red-soft text-red" : a.kind === "follower_spike" ? "bg-emerald-50 text-emerald-700" : "bg-surface-2 text-ink")}>
                {a.kind === "post_spike" ? <ArrowUpRight className="size-3.5" /> : a.kind === "follower_spike" ? <TrendingUp className="size-3.5" /> : <AtSign className="size-3.5" />}
              </span>
              <div className="min-w-0 text-[12.5px]"><div className="line-clamp-2 font-medium leading-snug text-ink">{a.title}</div><div className="truncate text-muted-foreground">{a.body}</div></div>
            </div>
          )) : <div className="py-4 text-[13px] text-muted-foreground"><Trophy className="mb-2 size-5 text-faint" />No alerts yet. Add competitors to see their spikes and collabs.</div>}
        </Tile>

        <Tile i={9} title="Automations, last 30 days" href="/automations/" aside={hl ? `${hl.rules} rules live` : "Set up"} className="col-span-12 lg:col-span-6 bg-[radial-gradient(90%_120%_at_100%_0%,rgb(219_26_43/.07),transparent_60%),var(--grad-card)]">
          <div className="grid grid-cols-3 gap-3">
            {[["DMs sent", dms.toLocaleString("en-IN")], ["Leads", leadN.toLocaleString("en-IN")], ["This hour", hl ? `${hl.sent_last_hour} / ${hl.hourly_cap}` : "–"]].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-line bg-white/70 p-3"><div className="text-[12px] text-muted-foreground">{l}</div><div className="font-display text-[22px] font-semibold tnum">{v}</div></div>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-2 text-[12.5px] text-ink-2"><MessageCircle className="size-3.5 text-red" />{hl?.paused_until ? `Paused until ${new Date(hl.paused_until).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}: Instagram refused some messages` : "Comment-to-DM replies only to people who wrote first, 90 an hour at most."}</p>
        </Tile>

        <Tile i={10} title={camp ? `Campaign · ${camp.name}` : "Campaigns"} href="/campaigns/" aside="Campaigns" className="col-span-12 lg:col-span-6">
          {camp ? (
            <div className="grid grid-cols-3 gap-3">
              {[["Posts tracked", String((camp as { posts?: number }).posts ?? "–")], ["Budget", (camp as { budget?: number | null }).budget ? "₹" + lakh((camp as { budget: number }).budget) : "–"], ["Client", (camp as { client?: string }).client || "–"]].map(([l, v]) => (
                <div key={l} className="rounded-xl border border-line p-3"><div className="text-[12px] text-muted-foreground">{l}</div><div className="truncate font-display text-[20px] font-semibold tnum">{v}</div></div>
              ))}
            </div>
          ) : <p className="text-[13px] text-muted-foreground"><Sparkles className="mb-2 size-5 text-faint" />Track creator posts, cost per view and media value in one place.</p>}
        </Tile>
      </div>
    </div>
  );
}
