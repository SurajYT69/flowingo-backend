"use client";
/* What the others did last week: the post that is taking off on top, then the week in a few sentences. A tap opens the post or the account. */
import { useState } from "react";
import { CalendarDays, ChevronRight, ExternalLink } from "lucide-react";
import { IgAvatar } from "@/components/shell/account-bar";
import { btn, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Thumb } from "@/components/ui/thumb";
import { demoWeekly, useWeekly } from "@/lib/clients";
import { demoAlerts } from "@/lib/demo";
import { useAlerts, useCompetitorDetail } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useFollow } from "./follow";
import { news, range, weekLine, type News, type Row } from "./words";

/** This leaves Flowingo: said to the eye and to a screen reader. */
const Out = () => <><ExternalLink className="size-4.5 shrink-0 text-muted-foreground" aria-hidden /><span className="sr-only">, opens on Instagram</span></>;

const DAY = 864e5, FIRST = { post_spike: 0, follower_spike: 1 } as Record<string, number>;

/** One piece of news. With an address it opens the post on Instagram, otherwise the account here. */
export function NewsRow({ n, picture, onOpen, when, className }: { n: News; picture?: string | null; onOpen?: (u: string) => void; when?: boolean; className?: string }) {
  // The post's own picture, if it is among the posts we saved for this account.
  const saved = useCompetitorDetail(n.url ? n.who : null).data;
  const thumb = saved?.top_posts.find((p) => p.url === n.url)?.thumb;
  const cls = cn("flex w-full items-center gap-3 py-3 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring", className);
  const inner = (
    <>
      <span className="relative grid w-11 shrink-0 place-items-center md:w-12">
        {n.post ? <Thumb src={thumb} kind={n.post} className="w-full" /> : n.who ? <IgAvatar src={picture} name={n.who} className="size-11" /> : <span className="grid size-11 place-items-center rounded-xl bg-soft text-muted-foreground"><CalendarDays className="size-5" strokeWidth={1.75} aria-hidden /></span>}
        {when && !n.seen && <span className="absolute -right-1 -top-1 size-3 rounded-full bg-warn ring-2 ring-card"><span className="sr-only">New: </span></span>}
      </span>
      <span className="min-w-0 flex-1 break-words">
        <span className="block text-lead font-medium text-ink">{n.title}</span>
        {n.sub && <span className="block text-ui text-muted-foreground">{n.sub}</span>}
        {n.lines?.map((l) => <span key={l} className="block text-ui text-muted-foreground">{l}</span>)}
        {when && n.day && <span className="block text-ui text-muted-foreground">{n.day}</span>}
      </span>
    </>
  );
  if (n.url) return <a href={n.url} target="_blank" rel="noreferrer" className={cls}>{inner}<Out /></a>;
  if (n.who && onOpen) return <button type="button" className={cls} onClick={() => onOpen(n.who)}>{inner}<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></button>;
  return <div className={cls}>{inner}</div>;
}

export function LastWeek({ demo, rows, onOpen }: { demo: boolean; rows: Row[]; onOpen?: (u: string) => void }) {
  const al = useAlerts(), wk = useWeekly(!demo), { seen } = useFollow();
  const [now] = useState(() => Date.now()), [all, setAll] = useState(false);
  const alerts = demo ? demoAlerts : al.data?.alerts, week = demo ? demoWeekly() : wk.data;
  // Old news of an account you no longer follow stays in the database, not on the screen.
  const list = (alerts || []).filter((a) => !a.subject || rows.some((r) => r.username === a.subject)).map(news);
  const fresh = list.filter((n) => n.kind !== "weekly" && now - Date.parse(n.at) < 8 * DAY).sort((a, b) => (FIRST[a.kind] ?? 2) - (FIRST[b.kind] ?? 2)).slice(0, 3);
  const lines = (week?.lines || []).map((l) => weekLine(l, week?.competitors));
  const pic = (u: string) => rows.find((r) => r.username === u)?.picture;
  const failed = demo ? null : al.isError ? al : wk.isError ? wk : null;
  const loading = !demo && !failed && (al.isLoading || wk.isLoading);
  const unseen = !demo && list.some((n) => !n.seen);
  const mark = unseen && <button type="button" className={cn(btn.ghost, "text-brand hover:text-brand-ink")} disabled={seen.isPending} onClick={() => seen.mutate()}>Mark as seen</button>;
  return (
    <section aria-labelledby="last-week" className="md:card-surface md:rounded-2xl md:p-5">
      <h2 id="last-week" className="text-title font-semibold tracking-[-0.015em] text-ink">
        <span className="md:hidden">What they did last week</span>
        <span className="hidden md:inline">Last week{week && `, ${range(week.from, week.to)}`}</span>
      </h2>
      <div className="mt-2 max-md:card-surface max-md:rounded-2xl max-md:px-4 md:mt-3">
        {failed && <ErrorNote bare what="all of their news" error={failed.error} retrying={failed.isFetching} onRetry={() => failed.refetch()} />}
        {loading ? <div role="status" aria-label="Loading" className="space-y-3 py-4 md:py-0"><div className="h-16 rounded-lg bg-soft" /><div className="h-5 w-4/5 rounded bg-soft" /><div className="h-5 w-3/5 rounded bg-soft" /></div> : (
          <ul className="divide-y divide-line">
            {fresh.map((n, i) => <li key={n.id}><NewsRow n={n} picture={pic(n.who)} onOpen={onOpen} className={cn(!i && "md:mb-3.5 md:rounded-lg md:bg-brand-soft md:px-3")} /></li>)}
            {lines.map((l) => {
              const open = l.who && onOpen && rows.some((r) => r.username === l.who) ? () => onOpen(l.who!) : null;
              const cls = "flex min-h-12 w-full items-center gap-3 py-2.5 text-left text-body text-ink-2 outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring md:text-ui";
              const words = <span className="min-w-0 flex-1 break-words">{l.text}</span>;
              return (
                <li key={l.text}>
                  {l.url ? <a href={l.url} target="_blank" rel="noreferrer" className={cls}>{words}<Out /></a>
                    : open ? <button type="button" className={cls} onClick={open}>{words}<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></button>
                    : <p className={cls}>{words}</p>}
                </li>
              );
            })}
            {!failed && !fresh.length && !lines.length && <li className="py-4 text-body text-muted-foreground md:py-1">Nothing new. When a post takes off, someone gains many followers or a paid post appears, you see it here</li>}
          </ul>
        )}
        {(list.length > fresh.length || unseen) && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-line py-1.5 md:-mb-3 md:mt-1">
            {list.length > fresh.length ? <button type="button" className={cn(btn.ghost, "-ml-3 text-brand hover:text-brand-ink")} onClick={() => setAll(true)}>All news</button> : <span />}
            {mark && <span className="-mr-3">{mark}</span>}
          </div>
        )}
      </div>
      <Sheet open={all} onClose={() => setAll(false)} title="All news" sub="From the accounts you follow, newest first" footer={mark || undefined}>
        <ul className="-my-3 divide-y divide-line">{list.map((n) => <li key={n.id}><NewsRow n={n} when picture={pic(n.who)} onOpen={onOpen && ((u) => { setAll(false); onOpen(u); })} /></li>)}</ul>
      </Sheet>
    </section>
  );
}
