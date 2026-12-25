"use client";
/* The next posts of the plan with their pictures, and the festival nobody has planned for yet. */
import Link from "next/link";
import type { UseQueryResult } from "@tanstack/react-query";
import { isDue, PostingDay } from "@/components/app/planner/posting-day";
import { Badge, type Tone } from "@/components/ui/badge";
import { ErrorNote } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { cap, clock, dayName, istDay } from "@/lib/format";
import { useCanEdit, useFestivals, type PlanItem, type PlanList, type PlanStatus } from "@/lib/v2";
import { cn } from "@/lib/utils";

const STATE: Partial<Record<PlanStatus, [string, Tone]>> = { idea: ["Draft", "neutral"], draft: ["Draft", "neutral"], in_review: ["Waiting for OK", "warn"], changes: ["Change asked", "warn"], approved: ["Approved", "good"] };

/** What is still to come, soonest first. A post of today whose time is over is late, not next. One without a time stands at the end of its day. */
export const upcoming = (items: PlanItem[]) => {
  const at = (i: PlanItem) => i.date.slice(0, 10) + (i.time_ist || "99").slice(0, 5), now = istDay() + new Date(Date.now() + 5.5 * 36e5).toISOString().slice(11, 16);
  return items.filter((i) => at(i) >= now && i.status !== "posted" && i.status !== "skipped").sort((a, b) => at(a).localeCompare(at(b)));
};
export const nameOf = (i: PlanItem) => i.title || i.hook || cap(i.format);
export const whenOf = (i: PlanItem) => [dayName(i.date, true), clock(i.time_ist)].filter(Boolean).join(", ");

const inDays = (n: number) => istDay(Date.now() + n * 864e5);
/** "Today", or the weekday of one of the next six days. */
const weekday = (d: string) => (d === istDay() ? "Today" : new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" }));

/** `said` = the card above already says that nothing is planned. */
export function NextUp({ items, q, said }: { items?: PlanItem[]; q: UseQueryResult<PlanList>; said?: boolean }) {
  const canEdit = useCanEdit(), feasts = useFestivals().data;
  const failed = q.isError && !items && <ErrorNote what="your plan" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />;
  if (!items) return failed || <div role="status" aria-label="Loading your plan" className="h-52 rounded-2xl bg-soft" />;
  // An approved post of today stays here after its hour: until it is out, its text is needed.
  const today = items.filter((i) => isDue(i) && i.date.slice(0, 10) === istDay()), next = [...today, ...upcoming(items).filter((i) => !today.includes(i))], soon = next.filter((i) => i.date.slice(0, 10) <= inDays(14)).slice(0, Math.max(3, today.length));
  const feast = feasts?.find((f) => f.date >= istDay() && f.date <= inDays(6) && !items.some((i) => i.date.slice(0, 10) === f.date && i.status !== "skipped"));
  const gap = feast ? `${weekday(feast.date)} is ${feast.name}. Nothing planned` : !soon.length ? "Nothing planned for the next 2 weeks" : null;
  if (said && !soon.length && !feast) return null;
  const box = "flex min-h-12 items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong px-3.5 py-2.5 text-ui text-ink";
  return (
    <section className="card-surface rounded-2xl p-4 md:p-5">
      <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Next up</h2>
      {soon.length > 0 && (
        <ul className="mt-1 divide-y divide-line">
          {soon.map((i) => {
            const [word, tone] = STATE[i.status] || ["Draft", "neutral"];
            return (
              <li key={i.id}>
                <Link href={`/planner/?open=${i.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 outline-none transition-colors hover:bg-soft/70 focus-visible:ring-2 focus-visible:ring-ring">
                  <Thumb src={i.picture} kind={i.format} className="w-10" />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="min-w-0 flex-1 basis-36"><span className="line-clamp-2 text-lead font-medium text-ink [overflow-wrap:anywhere]">{nameOf(i)}</span><span className="block text-ui text-muted-foreground tnum">{whenOf(i)}</span></span>
                    <Badge tone={tone} className="rounded-md">{word}</Badge>
                  </span>
                </Link>
                {today.includes(i) && <PostingDay x={i} className="pb-3.5 md:pl-13" />}
              </li>
            );
          })}
        </ul>
      )}
      {gap && (canEdit
        ? <Link href={"/planner/?new=1" + (feast ? "&date=" + feast.date : "")} className={cn(box, "group mt-2 outline-none transition-colors hover:bg-soft/70 focus-visible:ring-2 focus-visible:ring-ring")}><span>{gap}</span><span className="shrink-0 font-medium text-brand">Plan a post</span></Link>
        : <p className={cn(box, "mt-2")}>{gap}</p>)}
    </section>
  );
}
