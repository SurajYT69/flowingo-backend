"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, AtSign, CalendarDays, Plus, TrendingUp, X } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { CompetitorDrawer } from "@/components/app/competitor-drawer";
import { IgAvatar } from "@/components/shell/account-bar";
import { useAccount, useAlerts, useBenchmark, useCompetitorMutations, useCompetitors, useDemo } from "@/lib/v2";
import { demoAlerts, demoBenchmark, demoCompetitors } from "@/lib/demo";
import { compact, shortDate } from "@/lib/format";
import { demoVoice, demoWeekly, useVoice, useWeekly, type VoiceKey } from "@/lib/clients";
import { VoiceBar } from "@/components/app/share-of-voice";
import { Card, btn, field } from "@/components/ui/kit";
import { Roll } from "@/components/ui/roll";
import { Segment } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";

type MetricKey = "er_median_pct" | "followers" | "followers_7d" | "posts_per_week" | "views_median";
const METRICS: { value: MetricKey; label: string; long: string }[] = [
  { value: "er_median_pct", label: "Engagement", long: "engagement on followers" },
  { value: "followers", label: "Followers", long: "followers" },
  { value: "followers_7d", label: "7-day gain", long: "followers gained in 7 days" },
  { value: "posts_per_week", label: "Posts a week", long: "posts a week" },
  { value: "views_median", label: "Reel views", long: "median reel views" },
];
const ALERT_WORD: Record<string, string> = { post_spike: "Post spike", follower_spike: "Follower jump", collab: "Paid collab" };

export default function Competitors() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const cs = useCompetitors();
  const bm = useBenchmark(ig);
  const al = useAlerts();
  const m = useCompetitorMutations();
  const [handles, setHandles] = useState("");
  const [failed, setFailed] = useState<{ username: string; error: string }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [metric, setMetric] = useState<MetricKey>("er_median_pct");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onNew = () => inputRef.current?.focus();
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, []);

  const list = demo ? demoCompetitors : cs.data?.competitors || [];
  const bench = demo ? demoBenchmark : bm.data;
  const alerts = demo ? demoAlerts : al.data?.alerts || [];
  const rows = (bench?.rows || []).map((r) => { const c = list.find((x) => x.username === r.username); return { ...r, picture: r.picture || c?.picture || null, followers_7d: c?.followers_7d ?? null }; });
  const [bandLow, bandHigh] = bench?.benchmark?.posts_per_week?.length === 2 ? bench.benchmark.posts_per_week : [3, 5];
  const ranked = rows.filter((r) => r[metric] != null).sort((x, y) => (y[metric] as number) - (x[metric] as number));
  const missing = rows.filter((r) => r[metric] == null);
  const top = Math.max(1, ...ranked.map((r) => Math.abs(r[metric] as number)));
  const fmt = (v: number | null | undefined) => v == null ? "–" : metric === "er_median_pct" ? `${v}%` : metric === "followers_7d" ? `${v > 0 ? "+" : ""}${compact(v)}` : metric === "posts_per_week" ? String(v) : compact(v);
  const own = ranked.findIndex((r) => r.own);
  const M = METRICS.find((x) => x.value === metric)!;
  const unseen = (u: string) => alerts.filter((a) => a.subject === u && !a.seen_at);
  const maxPpw = Math.max(bandHigh + 1, ...rows.map((r) => r.posts_per_week || 0), 6);

  return (
    <div className="space-y-5">
      <PageHeader title="Competitors">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (handles.trim()) m.add.mutate({ handles, ig }, { onSuccess: (r) => { setFailed(r.errors); setHandles(r.errors.map((x) => x.username).join(" ")); } });
          }}
          className="flex w-full items-center gap-2 sm:w-auto"
        >
          <input ref={inputRef} className={cn(field, "h-9 flex-1 sm:w-64")} placeholder="Add handles, like rivalchai" value={handles}
            onChange={(e) => setHandles(e.target.value)} disabled={demo} aria-label="Competitor handles" />
          <button type="submit" className={btn.primary} disabled={demo || m.add.isPending || !handles.trim()}><Plus />{m.add.isPending ? "Adding…" : "Track"}</button>
        </form>
      </PageHeader>
      <p className="-mt-3 text-ui text-muted-foreground tnum">
        {m.add.isPending ? "Reading public profiles, about 5 seconds each" : `${list.length} of ${cs.data?.limit ?? 10} tracked · public profiles refresh every 12 hours`}
      </p>

      {failed.length > 0 && (
        <div className="rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-ui text-warn">
          <span className="font-medium">Not added</span>
          <ul className="mt-1 list-disc pl-5">{failed.map((x) => <li key={x.username}>@{x.username}: {x.error}</li>)}</ul>
          <p className="mt-1 text-caption">Only Business and Creator accounts can be tracked. Check the spelling, then try again</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Leaderboard */}
        <div className="min-w-0 space-y-5 lg:col-span-8">
        <section className="card-surface min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
            <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Leaderboard</h2>
            <Segment value={metric} onChange={setMetric} className="max-w-full overflow-x-auto [scrollbar-width:none]" items={METRICS.map(({ value, label }) => ({ value, label }))} />
          </div>
          {rows.length ? (
            <ol className="px-2 pb-2">
              {[...ranked, ...missing].map((r, i) => {
                const v = r[metric] as number | null;
                const has = v != null;
                const al = unseen(r.username);
                return (
                  <motion.li key={r.username} layout transition={{ type: "spring", stiffness: 420, damping: 38 }}
                    className={cn("relative rounded-xl", r.own && "bg-brand-soft/60 shadow-[inset_0_0_0_1px_rgb(27_54_209/.14)]")}>
                    <div role={r.own || demo ? undefined : "button"} tabIndex={r.own || demo ? undefined : 0}
                      onClick={() => !r.own && !demo && setOpen(r.username)} onKeyDown={(e) => e.key === "Enter" && !r.own && !demo && setOpen(r.username)}
                      className={cn("grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 outline-none sm:grid-cols-[24px_minmax(0,200px)_1fr_auto]",
                        !r.own && !demo && "cursor-pointer rounded-xl transition-colors hover:bg-soft/70 focus-visible:ring-2 focus-visible:ring-ring")}>
                      <span className={cn("text-ui tnum", r.own ? "font-medium text-brand-ink" : "text-muted-foreground")}>{has ? i + 1 : ""}</span>
                      <span className="flex min-w-0 items-center gap-2.5">
                        <IgAvatar src={r.picture} name={r.username} className="size-7 shrink-0" />
                        <span className="min-w-0">
                          <span className="block truncate text-ui font-medium text-ink">@{r.username}{r.own && <span className="ml-1.5 font-normal text-brand-ink">you</span>}</span>
                          {al.length > 0 && (
                            <span className="mt-0.5 flex flex-wrap gap-1">
                              {[...new Set(al.map((a) => a.kind))].map((k) => (
                                <span key={k} className="inline-flex items-center gap-1 text-micro font-medium text-warn"><span className="size-1.5 rounded-full bg-warn" />{ALERT_WORD[k] || k}</span>
                              ))}
                            </span>
                          )}
                        </span>
                      </span>
                      <span aria-hidden className="relative hidden h-2 overflow-hidden rounded-full bg-soft sm:block">
                        {has && <motion.span key={metric} className={cn("absolute inset-y-0 left-0 rounded-full", r.own ? "bg-brand bg-(image:--cobalt-bar)" : (v as number) < 0 ? "bg-down/50" : "bg-ink/25")}
                          initial={{ width: 0 }} animate={{ width: `${Math.max(2, (Math.abs(v as number) / top) * 100)}%` }} transition={{ duration: 0.45, delay: i * 0.03, ease: [0.22, 1, 0.36, 1] }} />}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className={cn("w-16 text-right text-ui tnum", has ? "font-medium text-ink" : "text-muted-foreground", metric === "followers_7d" && has && (v as number) > 0 && "text-up", metric === "followers_7d" && has && (v as number) < 0 && "text-down")}>
                          {has ? fmt(v) : metric === "followers_7d" ? "Needs a week" : "–"}
                        </span>
                        {!r.own && !demo ? (
                          <button type="button" className={cn(btn.icon, "size-7")} aria-label={`Stop tracking ${r.username}`}
                            onClick={async (e) => { e.stopPropagation(); if (await confirmAsk({ title: `Stop tracking @${r.username}?`, body: "They leave your comparison and alerts. History is kept, so adding them back later picks up where it left off.", confirm: "Stop tracking" })) m.remove.mutate(r.username); }}>
                            <X />
                          </button>
                        ) : <span className="size-7" />}
                      </span>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          ) : (
            <p className="px-5 pb-8 pt-2 text-ui text-muted-foreground">Add two or three accounts in your niche to see where you rank</p>
          )}
          {metric === "er_median_pct" && rows.some((r) => r.own && r.followers < 1000) && (
            <p className="border-t border-line px-5 py-3 text-caption text-muted-foreground">Small accounts get higher engagement on followers. Compare with accounts of a similar size</p>
          )}
        </section>
        {list.length > 0 && <VoiceCard ig={ig} demo={demo} />}
        {list.length > 0 && <WeekCard demo={demo} />}
        </div>

        <div className="space-y-5 lg:col-span-4">
          {/* The one cobalt surface: where you stand on the chosen metric */}
          <section className="cobalt-hero rounded-2xl p-5">
            <p className="text-ui text-white/75">Your rank on {M.long}</p>
            {own >= 0 ? (
              <>
                <p className="mt-2 font-display text-h1 font-medium tracking-[-0.02em] text-white tnum"><Roll>{String(own + 1)}</Roll><span className="text-title text-white/60"> of {ranked.length}</span></p>
                <p className="mt-1 text-caption text-white/70 tnum">
                  {own === 0 ? (ranked[1] ? `Ahead of @${ranked[1].username} (${fmt(ranked[1][metric] as number)})` : "Only account with data")
                    : `@${ranked[own - 1].username} is next up at ${fmt(ranked[own - 1][metric] as number)}`}
                </p>
              </>
            ) : <p className="mt-2 text-body text-white/75">{account || demo ? "Not enough data for your account yet" : "Connect your account to rank"}</p>}
            {metric === "er_median_pct" && bench && (
              <p className="mt-4 border-t border-white/15 pt-3 text-caption text-white/70">Benchmark {bench.benchmark.er_pct}% for {bench.benchmark.er_basis}</p>
            )}
          </section>

          <section className="card-surface p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Posts a week</h2>
              <span className="text-caption text-muted-foreground">Healthy {bandLow} to {bandHigh}</span>
            </div>
            <div className="space-y-2.5">
              {rows.filter((r) => r.posts_per_week != null).sort((a, b) => (b.posts_per_week || 0) - (a.posts_per_week || 0)).map((r) => {
                const v = r.posts_per_week ?? 0;
                const out = v < bandLow || v > bandHigh;
                return (
                  <div key={r.username} className="grid grid-cols-[minmax(0,96px)_1fr_28px] items-center gap-3 text-caption">
                    <span className={cn("truncate", r.own ? "font-medium text-ink" : "text-ink-2")}>@{r.username}</span>
                    <span className="relative h-3 rounded-full bg-soft" role="img" aria-label={`${v} posts a week, healthy ${bandLow} to ${bandHigh}`}>
                      <span aria-hidden className="absolute inset-y-0 rounded-full bg-ink/[.08]" style={{ left: `${(bandLow / maxPpw) * 100}%`, width: `${((bandHigh - bandLow) / maxPpw) * 100}%` }} />
                      {v > 0 && <span aria-hidden className={cn("absolute left-0 top-1 h-1 rounded-full", out ? "bg-warn" : r.own ? "bg-brand" : "bg-ink/45")} style={{ width: `${Math.min(100, (v / maxPpw) * 100)}%` }} />}
                    </span>
                    <span className={cn("text-right tnum", out ? "font-medium text-warn" : "text-ink")}>{v}</span>
                  </div>
                );
              })}
              {!rows.some((r) => r.posts_per_week != null) && <p className="text-ui text-muted-foreground">No posting data yet</p>}
            </div>
          </section>

          <section className="card-surface p-5">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Alerts</h2>
              {!demo && alerts.some((a) => !a.seen_at)
                ? <button type="button" className="text-ui font-medium text-brand-ink hover:underline" onClick={() => m.seen.mutate()}>Mark all seen</button>
                : <span className="text-caption text-muted-foreground tnum">{alerts.length || ""}</span>}
            </div>
            <div className="max-h-[360px] overflow-y-auto">
              {alerts.length ? alerts.map((a, k) => {
                const Icon = a.kind === "post_spike" ? ArrowUpRight : a.kind === "follower_spike" ? TrendingUp : a.kind === "weekly" ? CalendarDays : AtSign;
                return (
                  <a key={a.id} href={a.data?.url || undefined} target="_blank" rel="noreferrer" className={cn("flex gap-2.5 py-3 outline-none hover:text-brand-ink", k && "border-t border-line")}>
                    <Icon className={cn("mt-0.5 size-4 shrink-0", a.seen_at ? "text-muted-foreground" : "text-warn")} strokeWidth={1.75} />
                    <span className="min-w-0 text-ui">
                      <span className="block font-medium leading-snug text-ink">{a.title}</span>
                      <span className="block text-caption text-muted-foreground">{a.body.split(" https")[0]}</span>
                    </span>
                  </a>
                );
              }) : <p className="py-3 text-ui text-muted-foreground">Post spikes, follower jumps and paid partnerships show up here</p>}
            </div>
          </section>
        </div>
      </div>
      <AnimatePresence>{open && <CompetitorDrawer u={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </div>
  );
}

function VoiceCard({ ig, demo }: { ig?: string; demo: boolean }) {
  const [days, setDays] = useState<"7" | "28" | "90">("28");
  const [by, setBy] = useState<VoiceKey>("interactions");
  const q = useVoice(ig, Number(days), !demo);
  const d = demo ? demoVoice : q.data;
  return (
    <section className="card-surface p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Share of voice</h2>
        <div className="flex max-w-full flex-wrap gap-2">
          <Segment value={by} onChange={setBy} items={[{ value: "interactions", label: "Likes, comments" }, { value: "posts", label: "Posts" }, { value: "views", label: "Reel views" }]} />
          {!demo && <Segment value={days} onChange={setDays} items={[{ value: "7", label: "7d" }, { value: "28", label: "28d" }, { value: "90", label: "90d" }]} />}
        </div>
      </div>
      <p className="mb-4 text-caption text-muted-foreground">{d ? `${shortDate(d.from)} to ${shortDate(d.to)}, ${d.accounts.some((a) => a.own) ? "you and the accounts you track" : "the accounts you track"}, not the whole market${d.compared ? ". Points show the change from the period before" : ""}` : " "}</p>
      {d ? <VoiceBar data={d} by={by} /> : <p className="py-6 text-ui text-muted-foreground">{q.error ? "Could not load this. Try again in a minute" : "Loading"}</p>}
    </section>
  );
}

function WeekCard({ demo }: { demo: boolean }) {
  const q = useWeekly(!demo);
  const d = demo ? demoWeekly() : q.data;
  if (!d?.lines.length) return null;
  return <Card title="Last week" aside={`${shortDate(d.from)} to ${shortDate(d.to)}`}><ul className="space-y-1.5 text-body text-ink-2">{d.lines.map((l) => <li key={l}>{l}</li>)}</ul></Card>;
}
