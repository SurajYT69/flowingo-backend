"use client";
/* Results, Overview. The page answers in this order: did it go better, what helped, what to do next, your posts, more numbers.
   The totals and the posts load on their own. When the totals fail, everything that does not need them stays under the note. */
import { useCallback, useState } from "react";
import Link from "next/link";
import { CalendarPlus, ChevronRight, RotateCw, Share } from "lucide-react";
import { ConnectButton, NotConnected } from "@/components/app/connect";
import { PostDrawer } from "@/components/app/post-drawer";
import { Answer } from "@/components/app/results/answer";
import { inIndia, listOf, useResults } from "@/components/app/results/data";
import { Helped, Next } from "@/components/app/results/helped";
import { facts, tip } from "@/components/app/results/insight";
import { MoreNumbers } from "@/components/app/results/more-numbers";
import { monthWord, PeriodMenu, usePeriod, type Period } from "@/components/app/results/period";
import { useListView, YourPosts } from "@/components/app/results/posts";
import { ResultsTabs } from "@/components/shell/section-tabs";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { ApiError } from "@/lib/api";
import { demoPosts } from "@/lib/demo";
import { istDay, moment } from "@/lib/format";
import { useAccount, useCanEdit, useDemo, useHasClients, usePosts, type Post } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** "at 6:52 pm" today, "on Wed 6:52 pm" or "on 12 Dec" for older numbers. */
const when = (at: number) => { const t = moment(new Date(at).toISOString()); return (/^\d+:/.test(t) ? "at " : "on ") + t; };
const inTime = (p: Period) => (p.month ? `in ${monthWord(p.month)}` : `in the last ${p.days} days`);
const pair = "grid gap-3 md:gap-4 xl:grid-cols-[1.7fr_1fr] xl:gap-5", side = "grid gap-3 empty:hidden md:grid-cols-2 md:gap-4 [&>:only-child]:col-span-full", beside = "xl:auto-rows-[1fr] xl:grid-cols-1";

const Loading = () => (
  <div role="status" aria-label="Loading your results" className={pair}>
    <div className="h-[278px] rounded-2xl bg-soft md:h-[416px]" />
    <div className={cn(side, beside)}><div className="h-[184px] rounded-2xl bg-soft md:h-[205px]" /><div className="h-24 rounded-2xl bg-soft md:h-auto" /></div>
  </div>
);

function Loaded({ at, busy, reload, className }: { at: number; busy: boolean; reload: () => unknown; className?: string }) {
  return (
    <p className={cn("flex items-center text-ui text-muted-foreground", className)}>
      {busy ? "Loading" : `Loaded ${when(at)}`}
      <button type="button" onClick={reload} disabled={busy} aria-label="Load again" className={btn.icon}><RotateCw className={cn(busy && "animate-spin")} /></button>
    </p>
  );
}

/** In place of the answer when there is no number for it. */
function NoAnswer({ period, busy, retry, recent }: { period: Period; busy: boolean; retry: () => unknown; recent: () => void }) {
  if (period.days && period.days <= 30) { // these come live from Instagram, so asking again can help
    return <Empty className="rounded-2xl" title="Instagram has not sent these numbers yet" action={<button type="button" className={btn.secondary} disabled={busy} onClick={retry}><RotateCw className={cn(busy && "animate-spin")} aria-hidden />{busy ? "Trying" : "Try again"}</button>} />;
  }
  return <Empty className="rounded-2xl" title={`No numbers ${inTime(period)}`} action={<button type="button" className={btn.secondary} onClick={recent}>See the last 30 days</button>}>Flowingo saves your numbers every night, and nothing is saved for this time</Empty>;
}

/** To the monthly report. With several accounts it lives under Clients instead. People who may only look can read it and save the PDF. */
function ShareRow({ month, canEdit }: { month?: string; canEdit: boolean }) {
  const current = istDay().slice(0, 7), of = month || current;
  return (
    <Link href={`/reports/?month=${of}`} className="card-surface flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 outline-none transition-colors hover:bg-soft/60 focus-visible:ring-2 focus-visible:ring-ring md:px-5">
      <Share className="size-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">Share {of === current ? "this month" : monthWord(of)}</span><span className="block text-ui text-muted-foreground">{canEdit ? "A short report as a link or a PDF" : "A short report as a PDF"}</span></span>
      <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden />
    </Link>
  );
}

function Overview({ ig, demo, username }: { ig?: string; demo: boolean; username: string }) {
  const time = usePeriod(), { period, compare } = time, view = useListView();
  const canEdit = useCanEdit(), clients = useHasClients();
  const [older, setOlder] = useState(false), [open, setOpen] = useState<Post | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const { results: r, posts, rawPosts, main, list, retry, reload: loadAgain } = useResults(ig, period, demo), waiting = !rawPosts && !list.error;

  // All posts: for the best time when this period has too few of them, and for "Show older posts too".
  const enough = !!rawPosts?.best_times.enough;
  const all = usePosts(!demo && rawPosts && (older || !enough) ? ig : undefined, undefined, null), allPosts = demo ? demoPosts(null) : all.data && inIndia(all.data);
  const next = tip(rawPosts, enough ? undefined : allPosts), times = (enough ? rawPosts : allPosts)?.best_times ?? (waiting || all.isFetching ? "loading" : undefined);
  const more = older && allPosts ? listOf(allPosts) : undefined, helped = facts(r, posts);
  const showOlder = () => { setOlder(!more); view.set({ all: true }); if (!more && all.isError) all.refetch(); };

  const nothing = !!r && rawPosts?.total_posts_all_time === 0 && !r.metrics.some((m) => m.value && m.key !== "followers");
  const failed = !!main.error && !demo, silent = !r && !rawPosts && !!list.error; // silent: nothing answers, so one note says it once
  const expired = main.error instanceof ApiError && main.error.status === 409; // Instagram wants a new login, trying again cannot help
  const reload = () => { loadAgain(); if (older) all.refetch(); };
  const cards = (
    <>
      {(r || helped.length > 0) && <Helped facts={helped} waiting={waiting} onOpen={setOpen} />}
      {next ? <Next tip={next} canEdit={canEdit} /> : (waiting || all.isFetching) && <div className="h-25 rounded-2xl bg-soft md:h-auto" />}
    </>
  );
  return (
    <div>
      <PageHeader title="Results" className="max-md:items-center md:min-h-11">
        {r && !demo && <Loaded at={main.at} busy={main.fetching} reload={reload} className="hidden md:flex" />}
        {/* No taller than the title, so the tabs below stay in place from page to page. */}
        <div className="max-md:-my-1.25"><PeriodMenu {...time} set={(n) => { time.set(n); if (n.range) setOlder(false); }} /></div>
      </PageHeader>
      <ResultsTabs />
      {failed && (
        <div className="mb-3 md:mb-4 xl:mb-5">
          <ErrorNote bare={!!r} className="rounded-2xl" what="your numbers" error={main.error} onRetry={expired ? undefined : retry} retrying={main.fetching} />
          {expired && (canEdit ? <ConnectButton from="settings" className="mt-3">Connect again</ConnectButton> : <p className="mt-2 text-ui text-muted-foreground">Ask the owner of your team to connect it again</p>)}
          {r && <p className="mt-1 text-ui text-muted-foreground">Last loaded {when(main.at)}</p>}
        </div>
      )}
      {!r && !main.error && <Loading />}
      {nothing && <Empty className="rounded-2xl" title="Your results start with your first post" action={canEdit && <Link href="/planner/?new=1" className={btn.primary}><CalendarPlus />Plan a post</Link>}>This page then says how many people saw you, what helped and what to do next</Empty>}
      {(r ? !nothing : failed && !silent) && (
        <div className="space-y-3 md:space-y-4 xl:space-y-5">
          {r ? (
            <div className={pair}>
              {r.value == null ? <NoAnswer period={period} busy={main.fetching} retry={() => main.refetch()} recent={() => time.set({ range: "30" })} /> : <Answer key={period.key} r={r} posts={posts} waiting={waiting} compare={compare} onOpen={setOpen} />}
              <div className={cn(side, beside)}>{cards}</div>
            </div>
          ) : <div className={side}>{cards}</div>}
          {!!list.error && !!posts && !more && !failed && ( // these posts are from an earlier visit
            <div>
              <ErrorNote bare what="your posts" error={list.error} onRetry={list.refetch} retrying={list.fetching} />
              <p className="text-ui text-muted-foreground">Last loaded {when(list.at)}</p>
            </div>
          )}
          <YourPosts data={more || posts} error={list.error} retry={list.refetch} retrying={list.fetching} view={view}
            when={inTime(period)} fileName={`${username}-posts-${more ? "all" : period.month || `last-${period.days}-days`}.csv`} onOpen={setOpen}
            older={{ on: !!more, any: (rawPosts?.total_posts_all_time ?? 0) > (posts?.posts.length ?? 0), name: period.key === "last-month" ? "other months" : "older posts", busy: older && !more && all.isFetching, error: older && !more ? all.error : null, toggle: showOlder }} />
          <MoreNumbers r={r} compare={compare} times={times} ig={ig} />
          {!clients && <ShareRow month={period.month} canEdit={canEdit} />}
          {r && !demo && <Loaded at={main.at} busy={main.fetching} reload={reload} className="justify-center md:hidden" />}
        </div>
      )}
      <PostDrawer post={open} ig={ig} demo={demo} onClose={close} />
    </div>
  );
}

export function ResultsView() {
  const demo = useDemo(), { account } = useAccount();
  if (!demo && !account) {
    return <div><PageHeader title="Results" /><ResultsTabs /><NotConnected title="Connect Instagram to see your results">How many people saw you, what helped, and what to do next</NotConnected></div>;
  }
  return <Overview key={demo ? "sample" : account?.ig_user_id} ig={demo ? undefined : account?.ig_user_id} demo={demo} username={demo ? "sample" : account?.username || "flowingo"} />;
}
