"use client";
/* Everything else, for people who want it. Phone: rows that unfold (and only then ask Instagram). Wider: a list with one chart beside it, then cards. */
import { useState } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { isBars, TimeChart } from "@/components/charts/time-chart";
import { Heatmap } from "@/components/charts/viz";
import { Card, ErrorNote } from "@/components/ui/kit";
import { RankedList } from "@/components/ui/ranked-list";
import { call } from "@/lib/api";
import { KINDS } from "@/lib/clients";
import { compact, shortDate } from "@/lib/format";
import { useAccount, useAudience, useWeeklyBrief, type Posts, type WeeklyBrief } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { inFull, type Metric, type Part, type Results } from "./data";
import { change, missingPosts, rate, slotWords, TYPE } from "./insight";
import { useMedia, useWide } from "./media";

const show = (m: Metric) => (m.loading ? <span role="status" aria-label="Loading" className="inline-block h-5 w-12 rounded bg-soft align-middle" /> : m.key === "engagement" ? rate(m.value) : m.key === "followers" && m.value != null ? inFull(m.value) : compact(m.value));
function Change({ m, compare }: { m: Metric; compare: boolean }) {
  const c = m.grown ?? (compare ? change(m.value, m.before) : null);
  return c && <span className={cn("text-ui tnum", c.dir === "up" ? "text-up" : c.dir === "down" ? "text-down" : "text-muted-foreground")}>{c.text}</span>;
}

/** What stands behind one number: what it means, its parts, and its days. */
function Detail({ m, r, compare, tall }: { m: Metric; r: Results; compare: boolean; tall?: boolean }) {
  const total = m.key === "followers", days = m.daily || [], first = days.find((d) => d.value != null)?.date, bars = isBars(days), old = compare && m.dailyBefore?.length ? m.dailyBefore : undefined;
  const mark = (dashed: boolean) => <span aria-hidden className={bars ? cn("h-2.5 w-2 rounded-[2px]", dashed ? "border border-dashed border-faint" : "bg-brand") : cn("w-3.5", dashed ? "border-t-[1.5px] border-dashed border-faint" : "h-0.5 rounded bg-brand")} />;
  return (
    <div>
      <p className="max-w-[62ch] text-ui text-muted-foreground">{m.value == null && m.missing && !m.loading ? m.missing : m.about}</p>
      {m.key === "total_interactions" && r.reactions && (
        <dl className="mt-3 grid grid-cols-4 gap-2">{r.reactions.map((x) => <div key={x.key}><dt className="text-caption text-muted-foreground">{x.key}</dt><dd className="text-lead font-medium text-ink tnum">{compact(x.value)}</dd></div>)}</dl>
      )}
      {first && (
        <div className="mt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-caption text-muted-foreground">
            <span>{first > days[0].date ? `Day by day since ${shortDate(first)}` : "Day by day"}</span>
            {old && <span className="flex items-center gap-3"><span className="flex items-center gap-1.5">{mark(false)}Now</span><span className="flex items-center gap-1.5">{mark(true)}The time before</span></span>}
          </div>
          <TimeChart height={tall ? 256 : 200} data={days} previous={old} previousLabel="Before" label={m.label} tight={total} format={total ? inFull : undefined} />
        </div>
      )}
    </div>
  );
}

function Numbers({ r, compare }: { r: Results; compare: boolean }) {
  const laptop = useMedia("(min-width: 1280px)"), [open, setOpen] = useState<string | null>(null);
  const pick = (key: string | null) => r.metrics.find((m) => m.key === key), picked = laptop ? pick(open) || pick("views") : undefined;
  return (
    <Card pad={false} className="overflow-hidden rounded-2xl xl:flex">
      <ul className="divide-y divide-line xl:w-[404px] xl:shrink-0 xl:divide-y-0 xl:border-r xl:border-line xl:p-2">
        {r.metrics.map((m) => {
          const on = m.key === (laptop ? picked?.key : open);
          return (
            <li key={m.key}>
              <button type="button" {...(laptop ? { "aria-pressed": on } : { "aria-expanded": on })} onClick={() => setOpen(on ? null : m.key)}
                className={cn("flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring xl:min-h-14 xl:rounded-xl xl:px-3.5 xl:py-2", laptop && (on ? "bg-brand-soft/70" : "hover:bg-soft"))}>
                <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink xl:text-body">{m.label}</span><span className="xl:hidden"><Change m={m} compare={compare} /></span></span>
                <span className="hidden shrink-0 xl:block"><Change m={m} compare={compare} /></span>
                <span className="shrink-0 text-right text-lead font-medium text-ink tnum xl:min-w-16">{show(m)}</span>
                <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-faint transition-transform xl:hidden", on && "rotate-180")} />
              </button>
              {on && !laptop && <div className="px-4 pb-5 pt-1"><Detail m={m} r={r} compare={compare} /></div>}
            </li>
          );
        })}
      </ul>
      {picked && <div className="min-w-0 flex-1 p-5"><h3 className="mb-1 text-lead font-semibold tracking-[-0.012em] text-ink">{picked.label}</h3><Detail key={picked.key} m={picked} r={r} compare={compare} tall /></div>}
    </Card>
  );
}

const Lines = ({ what }: { what: string }) => <div role="status" aria-label={`Loading ${what}`} className="space-y-3 py-1">{[90, 70, 80].map((w) => <div key={w} className="h-5 rounded bg-soft" style={{ width: w + "%" }} />)}</div>;
/** Loading, failed or the content, for a part that loads by itself. */
function Wait({ q, what, children }: { q: UseQueryResult<unknown>; what: string; children: React.ReactNode }) {
  if (q.isPending) return <Lines what={what} />;
  if (q.isError && !q.data) return <ErrorNote bare what={what} error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />;
  return children;
}
/** RankedList wants a number: -1 stands for "Instagram gave none" and shows as a dash, never as 0. */
const orDash = (v: number) => (v < 0 ? "–" : compact(v));
const Quiet = ({ children }: { children: React.ReactNode }) => <p className="text-ui text-muted-foreground">{children}</p>;

function Audience({ ig, now }: { ig: string; now?: number | null }) {
  const q = useAudience(ig), a = q.data?.audience, saved = useAccount().account?.latest?.followers, followers = now ?? saved;
  // The share is of all followers. Of the five listed here it would be too high.
  const share = (v: number) => (!followers ? undefined : v / followers < 0.005 ? "<1%" : `${Math.round((v / followers) * 100)}%`);
  const part = (name: string, xs: Part[], label: (k: string) => string) => <div><p className="mb-1 text-caption text-muted-foreground">{name}</p><RankedList share={false} rows={xs.slice(0, 5).map((x) => ({ key: x.key, label: label(x.key), value: x.value, aside: share(x.value) }))} /></div>;
  return (
    <Wait q={q} what="who follows you">
      {a && (a.age.length || a.city.length) ? <div className="@container"><div className="grid gap-x-6 gap-y-5 @md:grid-cols-2">{part("Followers by age", a.age, (k) => k.replace("-", " to "))}{part("Followers by city", a.city, (k) => k.split(",")[0])}</div></div>
        : <Quiet>Instagram shows age and city once 100 people follow you{followers != null && followers < 100 && `. You have ${followers}`}</Quiet>}
    </Wait>
  );
}

interface Story { media_id: string; posted_at: string; reach: number | null; permalink?: string }
function Stories({ ig }: { ig: string }) {
  const q = useQuery({ queryKey: ["stories", ig], queryFn: () => call<{ stories: Story[] }>(`/api/metrics/stories?ig=${encodeURIComponent(ig)}&days=30`), retry: false });
  const all = q.data?.stories || [], when = (at: string) => new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <Wait q={q} what="your stories">
      <RankedList share={false} format={orDash} empty="No story in the last 30 days" rows={all.slice(0, 4).map((x) => ({ key: x.media_id, href: x.permalink, value: x.reach ?? -1, aside: "people", label: when(x.posted_at) }))} />
      {all.length > 4 && <p className="mt-2 text-caption text-muted-foreground">The newest 4 of {all.length}</p>}
    </Wait>
  );
}

interface Tagged { id: string; username?: string; caption?: string; permalink?: string; like_count?: number }
function Tags({ ig }: { ig: string }) {
  const q = useQuery({ queryKey: ["tags", ig], queryFn: () => call<{ tagged_media: Tagged[] }>(`/api/metrics/tags?ig=${encodeURIComponent(ig)}&limit=12`), retry: false });
  const all = (q.data?.tagged_media || []).filter((m, i, a) => a.findIndex((y) => y.id === m.id || (y.permalink && y.permalink === m.permalink)) === i);
  return (
    <Wait q={q} what="posts that tag you">
      <RankedList share={false} format={orDash} empty="No one has tagged you yet" rows={all.slice(0, 4).map((m) => ({ key: m.id, href: m.permalink, value: m.like_count ?? -1, aside: "likes", label: `@${m.username || "someone"}: ${m.caption || "a post with you"}` }))} />
    </Wait>
  );
}

/** The backend writes "Views: 33,100 (+20% vs prior 7d)". It also sends the numbers, so this page can say it in its own words. */
type Brief = WeeklyBrief & { current?: Record<string, number | null>; previous?: Record<string, number | null>; top_post?: { product_type?: string; reach?: number | null } | null };
function briefLines(b: Brief): string[] {
  if (!b.current) return b.bullets?.length ? b.bullets : [b.summary];
  const line = (k: string, words: string) => {
    const v = b.current![k] ?? null, c = change(v, b.previous?.[k] ?? null);
    return v == null ? [] : [`${compact(v)} ${words}${!c ? "" : c.text === "The same" ? ", as many as in the 7 days before" : `, ${c.text} than in the 7 days before`}`];
  };
  const top = b.top_post, n = b.stories_7d;
  return [...line("views", "views"), ...line("total_interactions", "likes, comments, saves and shares"), ...line("profile_views", "profile visits"),
    ...(top?.reach ? [`Your strongest post was a ${top.product_type || "post"} that reached ${compact(top.reach)} people`] : []), ...(n ? [`${n} ${n === 1 ? "story" : "stories"} went out`] : [])];
}
function LastWeek({ ig }: { ig: string }) {
  const q = useWeeklyBrief(ig), b = q.data, none = !b?.summary || /not enough/i.test(b.summary);
  return <Wait q={q} what="your last 7 days">{b && !none ? <ul className="divide-y divide-line text-ui text-ink-2">{briefLines(b).map((l) => <li key={l} className="py-2.5">{l}</li>)}</ul> : <Quiet>Not enough days are saved yet. Flowingo saves your numbers every night</Quiet>}</Wait>;
}

type BestTimes = Posts["best_times"] | "loading" | undefined;
function Times({ t }: { t: BestTimes }) {
  if (t === "loading") return <Lines what="your best times" />;
  if (!t) return <Quiet>Your posts did not load, so there are no times to show</Quiet>;
  const slots = t.enough ? t.slots : [], more = missingPosts(t);
  if (!slots.length) return <Quiet>Post {more} more {more === 1 ? "time" : "times"} to see your best times</Quiet>;
  return (
    <>
      <ol className="mb-4 divide-y divide-line">
        {slots.slice(0, 3).map((s) => <li key={`${s.weekday}-${s.block}`} className="flex items-baseline justify-between gap-3 py-2.5"><span className="text-body text-ink">{slotWords(s)}</span><span className="shrink-0 text-caption text-muted-foreground">{s.posts} {s.posts === 1 ? "post" : "posts"}</span></li>)}
      </ol>
      <Heatmap slots={slots} label={`Your best times: ${slots.map(slotWords).join("; ")}`} />
      <p className="mt-3 text-caption text-muted-foreground">Each box is 3 hours. Darker means more likes, comments, saves and shares. Only your {slots.length} best times have a colour</p>
    </>
  );
}

/** Phone: a row that unfolds. Wider: a card that is always open. */
function Fold({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  const wide = useWide(), [open, setOpen] = useState(false);
  if (wide) {
    return (
      <section className="card-surface mb-4 break-inside-avoid rounded-2xl p-5 xl:mb-5">
        <div className="mb-2 flex items-baseline justify-between gap-3"><h3 className="text-lead font-semibold tracking-[-0.012em] text-ink">{title}</h3>{aside && <span className="shrink-0 text-ui text-muted-foreground">{aside}</span>}</div>
        {children}
      </section>
    );
  }
  return (
    <section>
      <h3 className="tracking-normal">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{title}</span>{aside && <span className="block text-ui font-normal text-muted-foreground">{aside}</span>}</span>
          <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-faint transition-transform", open && "rotate-180")} />
        </button>
      </h3>
      {open && <div className="px-4 pb-5">{children}</div>}
    </section>
  );
}

const WHO: Record<string, string> = { FOLLOWER: "Your followers", NON_FOLLOWER: "New people" };

/** Without `r` (the totals did not load) everything that loads by itself is still here. */
export function MoreNumbers({ r, compare, times, ig }: { r?: Results; compare: boolean; times: BestTimes; ig?: string }) {
  const wide = useWide(), views = (xs: Part[], names: Record<string, string>) => <RankedList rows={xs.map((x) => ({ key: x.key, label: names[x.key] || "Other", value: x.value }))} empty="No views in this time" />;
  const folds = (
    <>
      {r?.types && <Fold title="Views by type of post" aside={r.partsOf}>{views(r.types, TYPE)}</Fold>}
      {r?.people && (
        <Fold title="Views by followers and new people" aside={r.partsOf}>
          {views(r.people, WHO)}
          {r.people.length > 0 && <p className="mt-3 text-caption text-muted-foreground">These are views, not people. One person can see you many times</p>}
        </Fold>
      )}
      {r?.typeResults && <Fold title="Types of post" aside="Engagement on reach"><RankedList share={false} format={(v) => (v ? v + "%" : "–")} empty="No post went out in this time" rows={r.typeResults.map((x) => ({ key: x.kind, label: `${KINDS[x.kind] || "Posts"}, ${x.posts} ${x.posts === 1 ? "post" : "posts"}`, value: x.engagement || 0 }))} /></Fold>}
      <Fold title="All times to post"><Times t={times} /></Fold>
      {ig && <>
        <Fold title="Who follows you"><Audience ig={ig} now={r?.followers} /></Fold>
        <Fold title="Stories" aside="Last 30 days"><Stories ig={ig} /></Fold>
        <Fold title="Posts that tag you"><Tags ig={ig} /></Fold>
        <Fold title="The last 7 days in short"><LastWeek ig={ig} /></Fold>
      </>}
    </>
  );
  return (
    <section aria-labelledby="more-numbers">
      <h2 id="more-numbers" className="mb-3 pt-2 text-title font-semibold tracking-[-0.02em] text-ink md:pt-3">More numbers</h2>
      {r?.metrics.some((m) => m.value != null) && <Numbers r={r} compare={compare} />}
      {wide ? <div className="-mb-4 mt-4 columns-2 gap-4 xl:-mb-5 xl:mt-5 xl:gap-5">{folds}</div> : <Card pad={false} className="mt-3 divide-y divide-line rounded-2xl">{folds}</Card>}
    </section>
  );
}
