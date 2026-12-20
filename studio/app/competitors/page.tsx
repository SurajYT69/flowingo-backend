"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { AlertTriangle, ArrowUpRight, AtSign, Plus, TrendingUp, X } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { CompetitorDrawer } from "@/components/app/competitor-drawer";
import { IgAvatar } from "@/components/shell/account-bar";
import { Bars } from "@/components/charts/viz";
import { useAccount, useAlerts, useBenchmark, useCompetitorMutations, useCompetitors, useDemo } from "@/lib/v2";
import { demoAlerts, demoBenchmark, demoCompetitors } from "@/lib/demo";
import { compact } from "@/lib/format";
import { btn, Card, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Tip } from "@/components/ui/tooltip";

function formatLastPost(daysAgo: number | null | undefined) {
  if (daysAgo == null) return null;
  if (daysAgo === 0) return "last post today";
  if (daysAgo === 1) return "last post 1 day ago";
  return `last post ${daysAgo} days ago`;
}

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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onNew = () => inputRef.current?.focus();
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, []);

  const list = demo ? demoCompetitors : cs.data?.competitors || [];
  const bench = demo ? demoBenchmark : bm.data;
  const alerts = demo ? demoAlerts : al.data?.alerts || [];
  const rows = bench?.rows || [];
  const [bandLow, bandHigh] = bench?.benchmark?.posts_per_week?.length === 2 ? bench.benchmark.posts_per_week : [3, 5];
  const bandTarget = (bandLow + bandHigh) / 2;
  const ppwRows = rows.filter((r) => r.posts_per_week != null).sort((a, b) => (b.posts_per_week || 0) - (a.posts_per_week || 0));
  const maxPpw = Math.max(bandHigh + 1, ...ppwRows.map((r) => r.posts_per_week || 0), 6);

  return (
    <div>
      <PageHeader title="Competitors">
        <Tip content="Public profiles refresh every 12 hours.">
          <span tabIndex={0} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-caption text-muted-foreground">
            <span className="size-1.5 rounded-full bg-live" aria-hidden />
            Updated
          </span>
        </Tip>
      </PageHeader>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (handles.trim()) {
            m.add.mutate({ handles, ig }, { onSuccess: (r) => { setFailed(r.errors); setHandles(r.errors.map((x) => x.username).join(" ")); } });
          }
        }}
        className="card-surface mb-4 flex flex-col gap-2 p-3 sm:flex-row"
      >
        <input
          ref={inputRef}
          className={cn(field, "flex-1")}
          placeholder="Add handles, like rivalchai bluebrew.in"
          value={handles}
          onChange={(e) => setHandles(e.target.value)}
          disabled={demo}
          aria-label="Competitor handles"
        />
        <button type="submit" className={btn.primary} disabled={demo || m.add.isPending}><Plus />{m.add.isPending ? "Adding…" : "Track"}</button>
        <span className="self-center px-2 text-caption text-muted-foreground tnum">
          {m.add.isPending ? "Reading public profiles, about 5 s each" : `${list.length} of ${cs.data?.limit ?? 10}`}
        </span>
      </form>

      {failed.length > 0 && (
        <div className="mb-4 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-ui text-warn">
          <b className="font-medium">Not added:</b>
          <ul className="mt-1 list-disc pl-5">{failed.map((x) => <li key={x.username}>@{x.username}: {x.error}</li>)}</ul>
          <p className="mt-1 text-caption">Only Business and Creator accounts can be tracked. Check the spelling, then try again.</p>
        </div>
      )}

      <div className="space-y-5">
        <Card title="You against them" aside={bench ? `Benchmark ${bench.benchmark.er_pct}% for ${bench.benchmark.er_basis}` : ""} pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-ui tnum">
              <thead>
                <tr className="border-y border-line text-left text-caption text-muted-foreground">
                  {["Account", "Followers", "7 days", "Engagement on followers", "Reel views", "Posts a week", ""].map((h) => (
                    <th key={h} className="px-5 py-2.5 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const c = list.find((x) => x.username === r.username);
                  const ppw = r.posts_per_week;
                  const lastDays = r.last_post_days_ago ?? c?.last_post_days_ago;
                  const lastText = formatLastPost(lastDays);
                  return (
                    <tr key={r.username} className={cn("border-b border-line last:border-0", r.own && "bg-brand/[.04]")}>
                      <td className="px-5 py-3">
                        <span
                          role={r.own ? undefined : "button"}
                          tabIndex={r.own || demo ? undefined : 0}
                          onClick={() => !r.own && !demo && setOpen(r.username)}
                          onKeyDown={(e) => e.key === "Enter" && !r.own && !demo && setOpen(r.username)}
                          className={cn("flex items-center gap-2.5", !r.own && !demo && "cursor-pointer hover:text-brand-ink")}
                        >
                          {r.own && <span className="h-6 w-[3px] rounded-full bg-brand" />}
                          <IgAvatar name={r.username} className="size-7" />
                          <b className="font-medium">@{r.username}</b>
                          {r.own && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-micro font-medium text-brand-ink">You</span>}
                        </span>
                      </td>
                      <td className="px-5">{compact(r.followers)}</td>
                      <td
                        title={c?.followers_7d == null ? "Needs a week of daily snapshots" : undefined}
                        className={cn("px-5", (c?.followers_7d ?? 0) > 0 ? "text-up" : (c?.followers_7d ?? 0) < 0 ? "text-down" : "text-muted-foreground")}
                      >
                        {c?.followers_7d != null ? (c.followers_7d > 0 ? "+" : "") + compact(c.followers_7d) : "–"}
                      </td>
                      <td className="px-5 font-medium">
                        {r.er_median_pct != null ? `${r.er_median_pct}%` : "–"}
                        {r.own && r.followers < 1000 && (
                          <span className="ml-1 text-micro font-normal text-muted-foreground" title="Small accounts get higher engagement on followers; compare with accounts of a similar size.">
                            small account
                          </span>
                        )}
                      </td>
                      <td className="px-5">{compact(r.views_median)}</td>
                      <td className="px-5">
                        {ppw == null ? "–" : ppw === 0 ? (
                          <span className="inline-flex flex-wrap items-baseline gap-1.5">
                            <span className="text-muted-foreground">0</span>
                            {lastText && <span className="text-caption text-muted-foreground">{lastText}</span>}
                          </span>
                        ) : String(ppw)}
                      </td>
                      <td className="px-5 text-right">
                        {!r.own && !demo && (
                          <button
                            type="button"
                            className={btn.icon}
                            aria-label={`Stop tracking ${r.username}`}
                            onClick={async () => {
                              if (await confirmAsk({ title: `Stop tracking @${r.username}?`, body: "They leave your comparison and alerts. History is kept, so adding them back later picks up where it left off.", confirm: "Stop tracking" })) m.remove.mutate(r.username);
                            }}
                          >
                            <X />
                          </button>
                        )}
                      </td>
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

          <Card title="Posts a week" aside={`Healthy range ${bandLow} to ${bandHigh}`}>
            <div className="space-y-3">
              {ppwRows.map((r) => {
                const v = r.posts_per_week ?? 0;
                const outLow = v < bandLow;
                const outHigh = v > bandHigh;
                const outOfRange = outLow || outHigh;
                const c = list.find((x) => x.username === r.username);
                const lastText = v === 0 ? formatLastPost(r.last_post_days_ago ?? c?.last_post_days_ago) : null;
                return (
                  <div key={r.username} className="grid grid-cols-[minmax(0,110px)_1fr_auto] items-center gap-3 text-ui">
                    <span className={cn("truncate", r.own ? "font-medium text-ink" : "text-ink-2")}>@{r.username}</span>
                    <div
                      className="relative h-5 overflow-hidden rounded-md bg-soft"
                      role="img"
                      aria-label={`@${r.username}: ${v} posts a week (healthy ${bandLow} to ${bandHigh})`}
                    >
                      {/* Grey healthy range band */}
                      <span
                        aria-hidden
                        className="absolute inset-y-0 bg-ink/10"
                        style={{
                          left: `${(bandLow / maxPpw) * 100}%`,
                          width: `${((bandHigh - bandLow) / maxPpw) * 100}%`,
                        }}
                      />
                      {/* Featured value bar */}
                      {v > 0 && (
                        <span
                          aria-hidden
                          className={cn(
                            "absolute left-0 top-1.5 h-2 rounded-full",
                            outOfRange ? "bg-warn" : r.own ? "bg-brand" : "bg-ink/45"
                          )}
                          style={{ width: `${Math.min(100, (v / maxPpw) * 100)}%` }}
                        />
                      )}
                      {/* Target perpendicular tick */}
                      <span
                        aria-hidden
                        className="absolute inset-y-0.5 w-[2px] bg-ink/45"
                        style={{ left: `${(bandTarget / maxPpw) * 100}%` }}
                      />
                    </div>
                    <span className="flex items-center gap-1.5 text-caption tnum">
                      {v === 0 ? (
                        <span className="text-muted-foreground">0{lastText ? ` · ${lastText}` : ""}</span>
                      ) : (
                        <span className={cn("font-medium", outOfRange ? "text-warn" : "text-ink")}>{v}</span>
                      )}
                      {outOfRange && (
                        <span className="inline-flex items-center gap-0.5 font-medium text-warn">
                          <AlertTriangle className="size-3" aria-hidden />
                          {outLow ? "Low" : "High"}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
              {!ppwRows.length && <p className="py-4 text-ui text-muted-foreground">No posting data yet.</p>}
            </div>
          </Card>
        </div>

        <Card title="Alerts" aside={!demo && alerts.some((a) => !a.seen_at) ? <button type="button" className="font-medium text-brand-ink hover:underline" onClick={() => m.seen.mutate()}>Mark all seen</button> : `${alerts.length}`}>
          <div className="max-h-[420px] overflow-y-auto">
            {alerts.length ? alerts.map((a, k) => (
              <a
                key={a.id}
                href={a.data?.url || undefined}
                target="_blank"
                rel="noreferrer"
                className={cn("flex gap-3 py-3", k && "border-t border-line")}
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", a.kind === "post_spike" ? "bg-brand-soft text-brand" : a.kind === "follower_spike" ? "bg-up/10 text-up" : "bg-soft text-ink")}>
                  {a.kind === "post_spike" ? <ArrowUpRight className="size-4" /> : a.kind === "follower_spike" ? <TrendingUp className="size-4" /> : <AtSign className="size-4" />}
                </span>
                <div className="min-w-0 text-ui">
                  <div className="font-medium leading-snug text-ink">{a.title}{!a.seen_at && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-warn align-middle" />}</div>
                  <div className="text-caption text-muted-foreground">{a.body.split(" https")[0]}</div>
                </div>
              </a>
            )) : <p className="py-6 text-ui text-muted-foreground">Spikes, follower jumps and paid partnerships show up here.</p>}
          </div>
        </Card>
      </div>
      <AnimatePresence>{open && <CompetitorDrawer u={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </div>
  );
}
