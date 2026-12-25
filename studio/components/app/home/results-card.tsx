"use client";
/* How the last 30 days went, in one sentence. Results uses the same sentence, so the two screens never tell different stories. */
import Link from "next/link";
import { area, curveMonotoneX, line } from "d3-shape";
import { Unplug } from "lucide-react";
import { ConnectButton } from "@/components/app/connect";
import { btn, ErrorNote } from "@/components/ui/kit";
import { Explain } from "@/components/ui/tooltip";
import { demoOverview, demoPosts } from "@/lib/demo";
import { plainError } from "@/lib/errors";
import { compact, istDay, moment, pct, shortDate } from "@/lib/format";
import { story } from "@/lib/story";
import { useCanEdit, useOverview, usePosts, type Overview } from "@/lib/v2";
import { cn } from "@/lib/utils";

const card = "card-surface rounded-2xl", h2 = "text-title font-semibold tracking-[-0.015em] text-ink";
type Day = { date: string; value: number };
const W = 400, H = 96;

/** People reached per day. The numbers stand around it, so it needs no axes. A handful of people a day reads as bars, not as a wave. */
function Shape({ days }: { days: Day[] }) {
  const v = days.map((d) => d.value), top = Math.max(1, ...v), slot = W / days.length;
  const x = (_: Day, i: number) => (i / (days.length - 1)) * W, y = (d: Day) => H - (d.value / top) * (H - 3);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`People reached per day, between ${compact(Math.min(...v))} and ${compact(top)}`} className="my-4 block h-24 w-full overflow-visible">
      {top < 20 ? days.map((d, i) => <rect key={d.date} x={slot * (i + 0.15)} width={slot * 0.7} y={y(d)} height={H - y(d)} className="fill-brand" />) : <>
        <path d={area<Day>().x(x).y0(H).y1(y).curve(curveMonotoneX)(days) || ""} className="fill-brand/12" />
        <path d={line<Day>().x(x).y(y).curve(curveMonotoneX)(days) || ""} fill="none" className="stroke-brand" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </>}
    </svg>
  );
}

/** Title, number and the comparison in words. Nobody reached and no answer from Instagram are two different things. */
function tell(o: Overview) {
  const now = o.insights.totals.reach, before = o.previous?.reach;
  if (now == null) return { title: "People who saw you", big: null, line: "Instagram has not sent this number yet" };
  if (!now) return { title: "Nobody saw a post in 30 days", big: null, line: before ? `${compact(before)} people in the 30 days before` : "Your numbers show up here after you post" };
  const s = story({ value: now, previous: before, unit: "people", than: "than the 30 days before" })!;
  return { title: s.title, big: s.big, line: <>{s.change && <span className={cn("font-medium", s.dir === "up" ? "text-good" : "text-bad")}>{s.change} </span>}{s.rest}</>, open: !s.dir };
}

/** The follower total and what it did. Saved numbers can start later than the 30 days on top of the card: then it says since when. */
function followers(o: Overview) {
  const n = o.profile.followers_count, from = o.history?.find((d) => d.followers != null && d.date.slice(0, 10) < istDay());
  if (n == null) return null;
  const diff = from?.followers != null ? n - from.followers : null;
  return {
    total: n.toLocaleString("en-IN"), word: n === 1 ? "follower" : "followers",
    change: diff == null ? "" : diff ? `${Math.abs(diff).toLocaleString("en-IN")} ${diff > 0 ? "more" : "fewer"}` : "no change",
    since: from && from.date.slice(0, 10) > istDay(Date.now() - 28 * 864e5) ? `since ${shortDate(from.date)}` : "",
  };
}

/** Instagram does not let us in. Trying once more helps nobody then, connecting again does. */
function Locked({ bare, retry, busy }: { bare: boolean; retry?: () => unknown; busy: boolean }) {
  const canEdit = useCanEdit();
  return (
    <div role="alert" className={cn(bare ? "py-2" : cn(card, "p-4 md:p-5"), "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-3")}>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-warn/12 text-warn"><Unplug className="size-5.5" aria-hidden /></span>
      <div>
        <h2 className="text-lead font-semibold tracking-[-0.012em] text-ink">We could not load your results</h2>
        <p className="mt-0.5 text-body text-muted-foreground">Instagram does not let us in any more{!canEdit && ". Ask the owner of your team to connect this account again"}</p>
      </div>
      {(canEdit || retry) && (
        <div className="col-span-2 flex flex-wrap gap-2 md:col-span-1 md:col-start-2">
          {canEdit && <ConnectButton from="settings" kind="secondary">Connect again</ConnectButton>}
          {retry && <button type="button" className={btn[canEdit ? "ghost" : "secondary"]} disabled={busy} onClick={() => { retry(); }}>{busy ? "Trying" : "Try again"}</button>}
        </div>
      )}
    </div>
  );
}

/** `signedOut` = the account itself is marked as not connected any more. */
export function ResultsCard({ ig, demo, signedOut }: { ig?: string; demo: boolean; signedOut?: boolean }) {
  const q = useOverview(demo ? undefined : ig, 30), ps = usePosts(demo ? undefined : ig, undefined, 30);
  const o = demo ? demoOverview(30) : q.data, posts = (demo ? demoPosts(30) : ps.data)?.summary;
  const failed = !demo && q.isError && (signedOut || /\bconnect\w*\b.*\bagain\b/i.test(plainError(q.error))
    ? <Locked bare={!!o} retry={signedOut ? undefined : q.refetch} busy={q.isFetching} />
    : <ErrorNote what="your results" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} bare={!!o} />);
  if (!o) return failed || <div role="status" aria-label="Loading your results" className="h-28 rounded-2xl bg-soft md:h-84" />;
  const t = tell(o), fans = followers(o), days = o.insights.reach_daily.filter((d) => d.value != null), er = posts?.median_engagement_on_reach;
  return (
    <div>
      {failed && <div className="mb-2">{failed}<p className="text-ui text-muted-foreground">Loaded at {moment(new Date(q.dataUpdatedAt).toISOString())}</p></div>}
      <Link href="/analytics/" className={cn(card, "block p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden")}>
        <div className="flex items-baseline justify-between gap-3"><h2 className={h2}>{t.title}</h2><span className="shrink-0 text-ui text-muted-foreground">30 days</span></div>
        <p className="mt-0.5 text-ui text-muted-foreground tnum">{t.big}{t.big && (t.open ? ". " : ", ")}{t.line}</p>
        {fans && <p className="mt-1.5 text-ui text-muted-foreground tnum">{fans.total} {fans.word}{fans.change && `, ${fans.change} ${fans.since}`}</p>}
      </Link>
      <section className={cn(card, "hidden p-5 md:block")}>
        <div className="flex items-baseline justify-between gap-3"><h2 className={h2}>{t.title}</h2><span className="shrink-0 text-ui text-muted-foreground">Last 30 days</span></div>
        {t.big && <p className="mt-2 text-h1 font-semibold tracking-[-0.035em] text-ink tnum">{t.big}</p>}
        <p className="text-ui text-muted-foreground tnum">{t.line}</p>
        {days.length > 1 && days.some((d) => d.value > 0) && <Shape days={days} />}
        <div className={cn("flex flex-wrap items-start justify-between gap-4 border-t border-line pt-4", !t.big && "mt-4")}>
          <div className="grow-10">
            <p className="text-ui text-muted-foreground">Followers</p>
            <p className="text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{fans?.total || "–"}</p>
            {fans?.change && <p className="text-caption text-muted-foreground tnum">{fans.change}{fans.since && <span className="block">{fans.since}</span>}</p>}
          </div>
          {er != null && !!posts && (
            <div className="grow-10">
              <p className="text-ui text-muted-foreground"><Explain content="Out of 100 people who saw a post, how many liked, commented, saved or shared it">Engagement on reach</Explain></p>
              <p className="text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{pct(er, 1)}</p>
              <p className="text-caption text-muted-foreground tnum">{posts.posts === 1 ? "your last post" : `usual post, last ${posts.posts}`}</p>
            </div>
          )}
          <Link href="/analytics/" className={cn(btn.secondary, "grow self-end")}>See results</Link>
        </div>
      </section>
    </div>
  );
}
