"use client";
/* Everything that is not needed every week: shares, what is usual, and how each account posts. */
import { useState } from "react";
import { VoiceBar } from "@/components/app/share-of-voice";
import { IgAvatar } from "@/components/shell/account-bar";
import { btn, Card, ErrorNote } from "@/components/ui/kit";
import { Segment } from "@/components/ui/tabs";
import { demoVoice, hours, KINDS, useVoice, type VoiceKey } from "@/lib/clients";
import { shortDate } from "@/lib/format";
import { useCompetitorDetail, type Benchmark, type CompetitorDetail } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { list, type Row } from "./words";

export function MoreNumbers({ id, ig, demo, rows, bench }: { id: string; ig?: string; demo: boolean; rows: Row[]; bench?: Benchmark["benchmark"] }) {
  const own = rows.find((r) => r.own), others = rows.filter((r) => !r.own);
  return (
    <section id={id} aria-label="More numbers" className="mt-4 grid scroll-mt-20 grid-cols-1 gap-4 md:mt-5 md:scroll-mt-6 md:gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start">
      <Share ig={ig} demo={demo} />
      {bench && own && <Usual b={bench} own={own} />}
      {!demo && others.length > 0 && <HowTheyPost rows={others} />}
      <p className="text-ui text-muted-foreground xl:col-span-2">All of this comes from what anyone can see on Instagram. It is read again every 12 hours</p>
    </section>
  );
}

const TITLE: Record<VoiceKey, string> = { interactions: "Share of likes and comments", posts: "Share of posts", views: "Share of reel views" };
function Share({ ig, demo }: { ig?: string; demo: boolean }) {
  const [days, setDays] = useState<"7" | "28" | "90">("28"), [by, setBy] = useState<VoiceKey>("interactions");
  const q = useVoice(ig, Number(days), !demo), d = demo ? demoVoice : q.data;
  return (
    <Card title={TITLE[by]} className="rounded-2xl">
      <div className="mb-3 flex max-w-full flex-wrap gap-2">
        <Segment value={by} onChange={setBy} items={[{ value: "interactions", label: "Likes, comments" }, { value: "posts", label: "Posts" }, { value: "views", label: "Views" }]} />
        {!demo && <Segment value={days} onChange={setDays} items={[{ value: "7", label: "7 days" }, { value: "28", label: "28 days" }, { value: "90", label: "90 days" }]} />}
      </div>
      {!demo && q.isError && <ErrorNote bare what="the shares" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />}
      {d ? (
        <>
          <p className="mb-4 text-ui text-muted-foreground">{shortDate(d.from)} to {shortDate(d.to)}. This is a share among {d.accounts.some((a) => a.own) ? "you and the accounts you follow" : "the accounts you follow"}, not the whole market{d.compared && ". Points show the change from the same number of days before"}</p>
          <VoiceBar data={d} by={by} />
        </>
      ) : !q.isError && <div role="status" aria-label="Loading" className="space-y-3"><div className="h-3 rounded-full bg-soft" /><div className="h-11 rounded-lg bg-soft" /><div className="h-11 rounded-lg bg-soft" /></div>}
    </Card>
  );
}

function Usual({ b, own }: { b: Benchmark["benchmark"]; own: Row }) {
  const lines: [string, string, string][] = [["Engagement on followers", own.er_median_pct != null ? `${own.er_median_pct}%` : "–", `${b.er_pct}%`]];
  if (b.posts_per_week?.length === 2) lines.push(["Posts a week", own.posts_per_week != null ? String(own.posts_per_week) : "–", `${b.posts_per_week[0]} to ${b.posts_per_week[1]}`]);
  return (
    <Card title={/brand/i.test(b.er_basis) ? "Usual for brand accounts" : "Usual for your size"} className="rounded-2xl">
      <table className="w-full text-body">
        <thead><tr className="text-left text-ui text-muted-foreground"><th className="pb-2 font-normal"><span className="sr-only">Number</span></th><th className="pb-2 pl-3 text-right font-normal">You</th><th className="pb-2 pl-3 text-right font-normal">Usual</th></tr></thead>
        <tbody>{lines.map(([k, you, all]) => <tr key={k} className="border-t border-line"><th className="py-3 text-left font-normal text-ink">{k}</th><td className="py-3 pl-3 text-right font-semibold text-ink tnum">{you}</td><td className="whitespace-nowrap py-3 pl-3 text-right text-ink-2 tnum">{all}</td></tr>)}</tbody>
      </table>
      <p className="mt-2 text-ui text-muted-foreground">Small accounts often get more engagement than big ones</p>
    </Card>
  );
}

/** The two busiest times: "Fri and Mon, 6 to 9 pm". One post at a time says nothing yet. */
function when(t: CompetitorDetail["posting_times_ist"]) {
  const top = t.filter((x) => x.posts > 1).slice(0, 2);
  if (!top.length) return "No fixed time";
  return top.length > 1 && top[0].block_ist === top[1].block_ist ? `${top[0].day} and ${top[1].day}, ${hours(top[0].block_ist)}` : top.map((x) => `${x.day}, ${hours(x.block_ist)}`).join(" and ");
}
/** "65% reels, 35% carousels". */
const what = (mix: CompetitorDetail["format_mix"]) => [...mix].sort((a, b) => b.posts - a.posts).map((f) => `${Math.round(f.share * 100)}% ${(KINDS[f.format] || "other").toLowerCase()}`).join(", ");

function HowTheyPost({ rows }: { rows: Row[] }) {
  const cols = "md:grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)] xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)]";
  return (
    <Card title="How they post" aside="Last 90 days" className="rounded-2xl xl:col-span-2">
      <div aria-hidden className={cn("hidden gap-x-5 pb-2 text-ui text-muted-foreground md:grid", cols)}><span>Account</span><span>Mostly at</span><span>What they post</span><span>Whom they tag</span></div>
      <ul className="divide-y divide-line md:border-t md:border-line">{rows.map((r) => <Habits key={r.username} r={r} cols={cols} />)}</ul>
    </Card>
  );
}

function Habits({ r, cols }: { r: Row; cols: string }) {
  const q = useCompetitorDetail(r.username), d = q.data;
  const cell = (label: string, text?: string) => (
    <span className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 md:block"><span className="text-ui text-muted-foreground md:sr-only">{label}</span>
      {d ? <span className="break-words text-ui text-ink md:text-body">{text}</span> : q.isLoading ? <span className="h-5 w-3/4 rounded bg-soft" /> : <span className="text-ui text-muted-foreground">Not loaded</span>}</span>
  );
  return (
    <li className={cn("grid gap-x-5 gap-y-1.5 py-3.5 md:items-center", cols)}>
      <span className="flex min-w-0 items-center gap-3"><IgAvatar src={r.picture} name={r.username} className="size-9 shrink-0" /><span className="truncate text-lead font-medium text-ink">{r.username}</span></span>
      {cell("When", d && when(d.posting_times_ist))}
      {cell("What", d && (d.format_mix.length ? what(d.format_mix) : "Nothing in 90 days"))}
      {cell("With", d && (d.collabs.length ? list(d.collabs.slice(0, 3).map((c) => c.handle + (c.sponsored ? " (paid)" : ""))) : "Nobody"))}
      {q.isError && <button type="button" className={cn(btn.secondary, "mt-1 w-fit md:col-span-full")} disabled={q.isFetching} onClick={() => q.refetch()}>{q.isFetching ? "Trying" : "Try again"}</button>}
    </li>
  );
}
