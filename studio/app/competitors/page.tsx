"use client";
import { useState } from "react";
import { AnimatePresence } from "motion/react";
import { confirmAsk } from "@/components/app/ask";
import { CompetitorDrawer } from "@/components/app/competitor-drawer";
import { motion } from "motion/react";
import { ArrowUpRight, AtSign, Plus, TrendingUp, X } from "lucide-react";
import { AccountBar, IgAvatar, SampleBadge } from "@/components/shell/account-bar";
import { Bars } from "@/components/charts/viz";
import { useAccount, useAlerts, useBenchmark, useCompetitorMutations, useCompetitors, useDemo } from "@/lib/v2";
import { demoAlerts, demoBenchmark, demoCompetitors } from "@/lib/demo";
import { compact } from "@/lib/format";
import { btn, Card, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export default function Competitors() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const cs = useCompetitors(), bm = useBenchmark(ig), al = useAlerts();
  const m = useCompetitorMutations();
  const [handles, setHandles] = useState("");
  const [failed, setFailed] = useState<{ username: string; error: string }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const list = demo ? demoCompetitors : cs.data?.competitors || [];
  const bench = demo ? demoBenchmark : bm.data;
  const alerts = demo ? demoAlerts : al.data?.alerts || [];
  const rows = bench?.rows || [];

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-[38px] text-ink">Competitors</h1>
          <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted-foreground">Public numbers from Instagram, refreshed every 12 hours.{demo && <SampleBadge />}</p>
        </div>
        <AccountBar />
      </header>

      <form onSubmit={(e) => { e.preventDefault(); if (handles.trim()) m.add.mutate({ handles, ig }, { onSuccess: (r) => { setFailed(r.errors); setHandles(r.errors.map((x) => x.username).join(" ")); } }); }}
        className="card-surface mb-4 flex flex-col gap-2 p-3 sm:flex-row">
        <input className={cn(field, "flex-1")} placeholder="Add handles, like rivalchai bluebrew.in" value={handles} onChange={(e) => setHandles(e.target.value)} disabled={demo} aria-label="Competitor handles" />
        <button type="submit" className={btn.primary} disabled={demo || m.add.isPending}><Plus />{m.add.isPending ? "Adding…" : "Track"}</button>
        <span className="self-center px-2 text-[12px] text-muted-foreground">{m.add.isPending ? "Reading public profiles, about 5 s each" : `${list.length} of ${cs.data?.limit ?? 10}`}</span>
      </form>
      {failed.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <b className="font-medium">Not added:</b>
          <ul className="mt-1 list-disc pl-5">{failed.map((x) => <li key={x.username}>@{x.username}: {x.error}</li>)}</ul>
          <p className="mt-1 text-[12px]">Only Business and Creator accounts can be tracked. Check the spelling, then try again.</p>
        </div>
      )}

      <div className="space-y-5">
        <Card title="You against them" aside={bench ? `Benchmark ${bench.benchmark.er_pct}% for ${bench.benchmark.er_basis}` : ""} pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13px] tnum">
              <thead><tr className="border-y border-line text-left text-[12px] text-muted-foreground">{["Account", "Followers", "7 days", "Engagement", "Reel views", "Posts a week", ""].map((h) => <th key={h} className="px-5 py-2.5 font-normal">{h}</th>)}</tr></thead>
              <tbody>
                {rows.map((r) => {
                  const c = list.find((x) => x.username === r.username);
                  return (
                    <tr key={r.username} className={cn("border-b border-line last:border-0", r.own && "bg-brand/[.04]")}>
                      <td className="px-5 py-3"><span role={r.own ? undefined : "button"} tabIndex={r.own || demo ? undefined : 0} onClick={() => !r.own && !demo && setOpen(r.username)} onKeyDown={(e) => e.key === "Enter" && !r.own && !demo && setOpen(r.username)} className={cn("flex items-center gap-2.5", !r.own && !demo && "cursor-pointer hover:text-brand-ink")}>{r.own && <span className="h-6 w-[3px] rounded-full bg-brand" />}<IgAvatar name={r.username} className="size-7" /><b className="font-medium">@{r.username}</b>{r.own && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10.5px] font-medium text-brand-ink">You</span>}</span></td>
                      <td className="px-5">{compact(r.followers)}</td>
                      <td title={c?.followers_7d == null ? "Needs a week of daily snapshots" : undefined} className={cn("px-5", (c?.followers_7d ?? 0) > 0 ? "text-emerald-700" : (c?.followers_7d ?? 0) < 0 ? "text-rose-700" : "text-muted-foreground")}>{c?.followers_7d != null ? (c.followers_7d > 0 ? "+" : "") + compact(c.followers_7d) : "–"}</td>
                      <td className="px-5 font-medium">{r.er_median_pct != null ? r.er_median_pct + "%" : "–"}{r.own && r.followers < 1000 && <span className="ml-1 text-[11px] font-normal text-muted-foreground" title="Small accounts get much higher engagement rates; compare with accounts of a similar size.">small account</span>}</td>
                      <td className="px-5">{compact(r.views_median)}</td>
                      <td className="px-5">{r.posts_per_week ?? "–"}</td>
                      <td className="px-5 text-right">{!r.own && !demo && <button type="button" className={btn.icon} aria-label={`Stop tracking ${r.username}`} onClick={async () => { if (await confirmAsk({ title: `Stop tracking @${r.username}?`, body: "They leave your comparison and alerts. History is kept, so adding them back later picks up where it left off.", confirm: "Stop tracking" })) m.remove.mutate(r.username); }}><X /></button>}</td>
                    </tr>
                  );
                })}
                {!rows.length && <tr><td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">Add a few competitors above to compare.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Engagement on followers">
            <Bars rows={rows.filter((r) => r.er_median_pct != null).sort((a, b) => (b.er_median_pct || 0) - (a.er_median_pct || 0)).map((r) => ({ label: "@" + r.username, value: r.er_median_pct || 0, hi: r.own }))} format={(v) => v + "%"} />
          </Card>
          <Card title="Posts a week" aside={bench ? `Healthy range ${bench.benchmark.posts_per_week.join(" to ")}` : ""}>
            <Bars rows={rows.filter((r) => r.posts_per_week != null).sort((a, b) => (b.posts_per_week || 0) - (a.posts_per_week || 0)).map((r) => ({ label: "@" + r.username, value: r.posts_per_week || 0, hi: r.own }))} format={(v) => String(v)} />
          </Card>
        </div>

        <Card title="Alerts" aside={!demo && alerts.some((a) => !a.seen_at) ? <button type="button" className="font-medium text-brand-ink hover:underline" onClick={() => m.seen.mutate()}>Mark all seen</button> : `${alerts.length}`}>
          <div className="max-h-[420px] overflow-y-auto">
            {alerts.length ? alerts.map((a, k) => (
              <motion.a key={a.id} href={a.data?.url || undefined} target="_blank" rel="noreferrer" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.04 }}
                className={cn("flex gap-3 py-3", k && "border-t border-line")}>
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", a.kind === "post_spike" ? "bg-brand-soft text-brand" : a.kind === "follower_spike" ? "bg-emerald-50 text-emerald-700" : "bg-surface-2 text-ink")}>
                  {a.kind === "post_spike" ? <ArrowUpRight className="size-4" /> : a.kind === "follower_spike" ? <TrendingUp className="size-4" /> : <AtSign className="size-4" />}
                </span>
                <div className="min-w-0 text-[13px]">
                  <div className="font-medium leading-snug text-ink">{a.title}{!a.seen_at && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-brand align-middle" />}</div>
                  <div className="text-[12px] text-muted-foreground">{a.body.split(" https")[0]}</div>
                </div>
              </motion.a>
            )) : <p className="py-6 text-[13px] text-muted-foreground">Spikes, follower jumps and paid partnerships show up here.</p>}
          </div>
        </Card>
      </div>
      <AnimatePresence>{open && <CompetitorDrawer u={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </div>
  );
}
