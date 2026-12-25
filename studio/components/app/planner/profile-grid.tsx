"use client";
/* How the profile will look: the planned posts on top of the ones that are live, three in a row, newest first like Instagram shows them. */
import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { IgAvatar } from "@/components/shell/account-bar";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { demoPosts } from "@/lib/demo";
import { cap, dayName, istDay } from "@/lib/format";
import { useRulePosts } from "@/lib/inbox";
import type { IgAccount, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { byTime, DOT, longDay, nameOf, standOf, whenOf } from "./words";

const ring = "outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const cell = "aspect-[3/4] w-full rounded-none ring-0"; // Instagram's own shape since 2025
/** Stories are not part of a profile, and a post whose day is over is not coming by itself. */
const willShow = (x: PlanItem) => x.format !== "story" && x.date >= istDay() && x.status !== "posted" && x.status !== "skipped";
const newest = (a: PlanItem, b: PlanItem) => b.date.localeCompare(a.date) || byTime(b, a);

/** `accounts`: all accounts show, but a profile belongs to one, so it is picked here. */
export function ProfileGrid({ items, until, account, accounts, demo, wide, onOpen, onPlan }: { items: PlanItem[]; until: string; account?: IgAccount; accounts?: IgAccount[]; demo: boolean; wide: boolean; onOpen: (x: PlanItem) => void; onPlan?: () => void }) {
  const [pick, setPick] = useState(account?.ig_user_id), who = accounts?.find((a) => a.ig_user_id === pick) || account, ig = demo ? undefined : who?.ig_user_id;
  const q = useRulePosts(ig, true, 600_000), live = demo ? demoPosts(null).posts.map((p) => ({ id: p.id, date: p.date, kind: p.kind, caption: p.caption, thumb: p.thumb })) : q.data?.pages.flatMap((p) => p.posts);
  const mine = accounts ? items.filter((x) => x.ig_user_id === ig) : items, coming = mine.filter(willShow).sort(newest);
  // Went out since Instagram was read: it stands between the two until the next reading.
  const fresh = live ? mine.filter((x) => x.status === "posted" && x.format !== "story" && x.date > (live[0]?.date ? istDay(live[0].date) : "")).sort(newest) : [];
  const bare = coming.filter((x) => !x.picture).length, name = demo ? "chaiandcode" : who?.username;

  const grid = (
    <section className="w-full min-w-0 max-w-[480px] overflow-hidden rounded-2xl bg-card shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]">
      <header className="flex items-center gap-3 p-4">
        <IgAvatar src={demo ? null : who?.picture} name={name} className="size-12" />
        <div className="min-w-0"><h2 className="truncate text-lead font-semibold tracking-[-0.012em] text-ink">{name || "Your profile"}</h2><p className="text-ui text-muted-foreground">How it looks on {longDay(until)}</p></div>
      </header>
      <ul className="grid grid-cols-3 gap-0.5 bg-card">
        {coming.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => onOpen(x)} className={cn("group relative block w-full text-left", ring)}>
              <Thumb src={x.picture} kind={x.format} className={cn(cell, "transition-[filter] group-hover:brightness-95 [&>svg]:hidden", !x.picture && "bg-brand-soft")} />
              {!x.picture && <span className="absolute inset-x-0 bottom-0 top-9 flex flex-col justify-center gap-1 p-2 text-center text-caption text-brand-ink"><span className="line-clamp-4 font-medium [overflow-wrap:anywhere]">{nameOf(x)}</span></span>}
              <span className="absolute left-1.5 top-1.5 flex h-6 max-w-[calc(100%-12px)] items-center gap-1.5 rounded-md bg-card/95 px-1.5 text-micro font-medium text-ink shadow-xs"><span className={cn("size-1.5 shrink-0 rounded-full", DOT[standOf(x).tone])} /><span className="truncate">{wide ? dayName(x.date) : dayName(x.date).split(" ").slice(1).join(" ")}</span></span>
              <span className="sr-only">{x.picture && nameOf(x)}, planned, {whenOf(x)}, {standOf(x).word}</span>
            </button>
          </li>
        ))}
        {fresh.map((x) => <li key={x.id}><button type="button" onClick={() => onOpen(x)} aria-label={`${nameOf(x)}, posted`} className={cn("block w-full", ring)}><Thumb src={x.picture} kind={x.format} className={cell} /></button></li>)}
        {live?.map((p) => <li key={p.id}><span className="sr-only">{cap(p.kind.toLowerCase())} on Instagram{p.date && ", " + dayName(istDay(p.date))}: {p.caption || "no words"}</span><Thumb src={p.thumb} kind={p.kind} className={cell} /></li>)}
        {!demo && q.isLoading && Array.from({ length: 6 }, (_, i) => <li key={i} aria-hidden className="aspect-[3/4] bg-soft" />)}
      </ul>
      {!demo && q.isError && <ErrorNote bare className="px-4 py-4" what="the posts that are live" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />}
      {q.hasNextPage && !q.isError && <div className="p-3"><button type="button" className={cn(btn.secondary, "w-full")} disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading" : "Show older posts"}</button></div>}
      {!demo && !who && <p className="px-4 py-4 text-ui text-muted-foreground">Your live posts stand below once your Instagram is connected</p>}
    </section>
  );
  const none = !coming.length && !fresh.length && live && !live.length;
  return (
    <div className="space-y-4">
      {accounts && (
        <div role="group" aria-label="Whose profile" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto p-1">
          {accounts.map((a) => <button key={a.ig_user_id} type="button" aria-pressed={a === who} onClick={() => setPick(a.ig_user_id)} className={cn("flex h-11 shrink-0 items-center gap-2 rounded-full border py-1 pl-1.5 pr-4 text-ui font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", a === who ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong bg-card text-ink-2 hover:bg-soft")}><IgAvatar src={a.picture} name={a.username} className="size-8" />{a.username}</button>)}
        </div>
      )}
      {none ? <Empty icon={ImagePlus} title="Your profile is still empty" action={onPlan && <button type="button" className={cn(btn.secondary, btn.tall)} onClick={onPlan}>Plan a post</button>}>Plan posts and add their pictures to see here how they look side by side</Empty> : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-8">
          {grid}
          <div className="min-w-0 space-y-4 max-xl:order-first">
            <p className="text-ui text-muted-foreground">{coming.length ? `Posts with a day on them are planned, the others are live. Stories are not part of a profile${bare ? `. ${bare === 1 ? "1 planned post has" : `${bare} planned posts have`} no picture yet` : ""}` : "No planned reel, carousel or photo in this time. These posts are live"}</p>
            {wide && coming.length > 0 && (
              <section>
                <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Coming up</h2>
                <ul className="mt-2 divide-y divide-line">
                  {[...coming].reverse().map((x) => (
                    <li key={x.id}>
                      <button type="button" onClick={() => onOpen(x)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3.5 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring">
                        <Thumb src={x.picture} kind={x.format} className="w-10" />
                        <span className="min-w-0 flex-1"><span className="line-clamp-2 text-body font-medium text-ink [overflow-wrap:anywhere]">{nameOf(x)}</span><span className="block text-ui text-muted-foreground">{whenOf(x)}</span></span>
                        {!x.picture && onPlan && <span className="flex shrink-0 items-center gap-1.5 text-ui font-medium text-brand"><ImagePlus aria-hidden className="size-4.5" />Add a picture</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
