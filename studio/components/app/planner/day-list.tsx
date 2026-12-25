"use client";
/* The days as a list: phones and tablets, and the month on a phone. What is missing stands in the list too. */
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { btn } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { dayName, istDay } from "@/lib/format";
import type { Festival, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { Whose } from "./context";
import { PostMenu } from "./post-menu";
import { byTime, lineOf, nameOf, pill, standOf } from "./words";

const ring = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** `act`: this person can change posts, so a post that did not go out says "Move" on a phone. Others read what happened. On phones the menu is inside the post: beside the title it would cost a line. */
export function PostRow({ x, act, onOpen }: { x: PlanItem; act: boolean; onOpen: (x: PlanItem) => void }) {
  const s = standOf(x), short = act || s.tone !== "bad";
  return (
    <div className="flex items-center gap-1 md:-mx-2 md:w-[calc(100%+16px)]">
      <button type="button" onClick={() => onOpen(x)}
        className={cn("flex min-h-17 min-w-0 flex-1 items-center gap-3 rounded-2xl border border-line bg-card p-2.5 pr-3 text-left transition-colors hover:bg-soft md:gap-4.5 md:border-0 md:bg-transparent md:px-2 md:py-1", ring, x.status === "skipped" && "opacity-70")}>
        <Thumb src={x.picture} kind={x.format} className="w-10 md:w-16 md:rounded-xl" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 text-lead font-medium leading-snug text-ink [overflow-wrap:anywhere] md:line-clamp-2">{nameOf(x)}</span>
          <span className="mt-0.5 block text-ui text-muted-foreground"><span className="md:hidden">{lineOf(x, short)}</span><span className="max-md:hidden">{lineOf(x)}</span></span>
          <Whose x={x} className="mt-1" />
        </span>
        <Badge tone={s.tone} className={pill(s.tone)}><span className="md:hidden">{short ? s.short : s.word}</span><span className="max-md:hidden">{s.word}</span></Badge>
      </button>
      <PostMenu x={x} className="max-md:hidden" />
    </div>
  );
}

/** A festival nobody has planned for: the reason to post is there, the post is not. */
function FestivalRow({ f, onPlan }: { f: Festival; onPlan?: () => void }) {
  const words = <span className="min-w-0 flex-1"><span className="block text-lead font-medium leading-snug text-ink">{f.name}</span><span className="block text-ui text-muted-foreground">Nothing planned</span></span>;
  if (!onPlan) return <div className="flex min-h-17 items-center rounded-2xl border-[1.5px] border-dashed border-line-strong px-4 py-2.5 md:border-0 md:px-0">{words}</div>;
  return (
    <button type="button" onClick={onPlan} className={cn("group flex min-h-17 w-full items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line-strong px-4 py-2.5 text-left transition-colors hover:bg-card md:-mx-2 md:w-[calc(100%+16px)] md:gap-4.5 md:border-0 md:px-2 md:py-1 md:hover:bg-soft", ring)}>
      <span aria-hidden className="grid aspect-[4/5] w-16 shrink-0 place-items-center rounded-xl border-[1.5px] border-dashed border-line-strong text-brand max-md:hidden"><Plus className="size-6" /></span>
      {words}
      <span className="shrink-0 text-ui font-medium text-brand md:hidden">Plan a post</span>
      <span className={cn(btn.secondary, "group-hover:bg-card max-md:hidden")}>Plan a post</span>
    </button>
  );
}

/** `open`: festivals nobody has planned for. `gaps`: days without a post stand in the list too. `hidden`: posts of a day that the filter hides, so an empty day never says "nothing planned" by mistake. */
export function DayList({ days, items, fests, open, onOpen, onPlan, gaps, hidden }: { days: string[]; items: PlanItem[]; fests: Festival[]; open: Festival[]; hidden?: (day: string) => number; onOpen: (x: PlanItem) => void; onPlan?: (day: string, occasion?: string) => void; gaps?: boolean }) {
  const today = istDay();
  const rows = days.map((day) => ({
    day, away: hidden?.(day) || 0, bare: open.filter((f) => f.date === day), fests: fests.filter((f) => f.date === day && !open.includes(f)),
    posts: items.filter((x) => x.date === day).sort(byTime),
  })).filter((r) => r.posts.length || r.bare.length || (gaps && (r.away || days.length === 1 || (onPlan && r.day >= today))));
  return (
    <ol>
      {rows.map(({ day, posts, ...r }) => {
        const [wd, n] = dayName(day).split(" "), now = day === today, add = onPlan && day >= today;
        return (
          <li key={day} aria-current={now ? "date" : undefined} className="flex items-start gap-3 border-t border-line py-2.5 md:gap-4.5 md:py-2">
            <div className="flex w-11 shrink-0 flex-col items-center md:w-12">
              <h2 className={cn("pt-2 text-center font-normal tracking-normal md:pt-4", now ? "text-brand" : "text-ink")}>
                <span className={cn("block text-caption", now ? "font-medium" : "text-muted-foreground")}>{wd}</span>
                <span className="block text-h3 font-semibold tracking-[-0.02em] tnum">{n}</span>
                <span className="sr-only">{now ? ", today" : " " + dayName(day).split(" ")[2]}</span>
              </h2>
              {add && posts.length > 0 && <button type="button" aria-label={`Plan a post for ${dayName(day)}`} onClick={() => onPlan(day)} className={cn(btn.icon, "text-brand")}><Plus /></button>}
            </div>
            <div className="min-w-0 flex-1 space-y-2 md:space-y-1">
              {r.fests.map((f) => <p key={f.name} className="px-1 pt-1 text-caption font-medium text-brand-ink md:px-0">{f.name}</p>)}
              {posts.map((x) => <PostRow key={x.id} x={x} act={!!onPlan} onOpen={onOpen} />)}
              {r.bare.map((f) => <FestivalRow key={f.name} f={f} onPlan={onPlan && (() => onPlan(day, f.name))} />)}
              {!posts.length && !r.bare.length && !add && <p className="px-4 py-4 text-ui text-muted-foreground md:px-0">{r.away ? `${r.away} hidden by the filter` : "Nothing planned"}</p>}
              {!posts.length && !r.bare.length && add && (
                <button type="button" onClick={() => onPlan(day)} className={cn("flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left text-ui text-muted-foreground transition-colors hover:bg-soft hover:text-ink md:-mx-2 md:w-[calc(100%+16px)] md:px-2", ring)}>
                  <span>{r.away ? `${r.away} hidden by the filter` : "Nothing planned"}<span className="sr-only">, plan a post for {dayName(day)}</span></span><Plus aria-hidden className="size-5 shrink-0" />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
