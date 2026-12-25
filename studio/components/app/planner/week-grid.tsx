"use client";
/* Laptop: the week side by side, every post with its picture. Drag a post to another day, or use its menu. */
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { btn } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { dayName, istDay } from "@/lib/format";
import type { Festival, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useActs, Whose } from "./context";
import { DROP, grab, useDrop, useIsHeld } from "./drag";
import { PostMenu } from "./post-menu";
import { byTime, lineOf, nameOf, pill, standOf } from "./words";

const ring = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
type Plan = (day: string, occasion?: string) => void;

/** `small`: more than two posts on one day, so the pictures shrink and the day still fits the screen. */
function Tile({ x, small, onOpen }: { x: PlanItem; small: boolean; onOpen: (x: PlanItem) => void }) {
  const s = standOf(x), acts = useActs(), held = useIsHeld(x.id), low = small || !x.picture;
  return (
    <li className={cn("group relative transition-opacity", held && "opacity-35")}>
      <button type="button" onClick={() => onOpen(x)} onDragStart={(e) => e.preventDefault()} onPointerDown={acts ? (e) => grab(e, x, acts.onDrop, acts.onStep) : undefined}
        className={cn("block w-full select-none rounded-xl text-left", acts && x.status !== "posted" && "cursor-grab", ring)}>
        <Thumb src={x.picture} kind={x.format} className={cn("w-full rounded-xl transition-[filter] group-hover:brightness-95", low && "aspect-[5/3]")} />
        <span className="mt-2 line-clamp-3 text-ui font-medium text-ink [overflow-wrap:anywhere]">{nameOf(x)}</span>
        <span className="mt-0.5 block text-caption text-muted-foreground">{lineOf(x)}</span>
        <Whose x={x} className="mt-1" />
        <Badge tone={s.tone} className={cn(pill(s.tone), "mt-1.5 px-2 max-[1380px]:text-micro")}>{s.word}</Badge>
      </button>
      {/* Quiet until the mouse or the keyboard is on the post. The open post has the same menu. */}
      <PostMenu x={x} className="absolute right-0 top-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100 [&>span]:bg-card/95 [&>span]:text-ink [&>span]:shadow-sm" />
    </li>
  );
}

function Day({ day, now, posts, fests, open, onOpen, onPlan }: { day: string; now: boolean; posts: PlanItem[]; fests: Festival[]; open: Festival[]; onOpen: (x: PlanItem) => void; onPlan?: Plan }) {
  const drop = useDrop(day), [wd, n] = dayName(day).split(" ");
  return (
    <li data-day={day} aria-current={now ? "date" : undefined}
      className={cn("flex min-h-130 min-w-0 flex-col rounded-2xl bg-card p-3 transition-[background-color,box-shadow,opacity] duration-150", now ? "shadow-[0_0_0_2px_var(--brand)]" : "shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]", DROP[drop])}>
      <div className="-mt-1.5 mb-1 flex h-11 items-center justify-between">
        <h2 className="flex items-baseline gap-1.5 text-ui font-normal tracking-normal">
          <span className={now ? "text-brand" : "text-muted-foreground"}>{wd}</span>
          <span className={cn("text-title font-semibold tracking-[-0.02em] tnum", now ? "text-brand" : "text-ink")}>{n}{now && <span className="sr-only">, today</span>}</span>
        </h2>
        {onPlan && <button type="button" aria-label={`Plan a post for ${dayName(day)}`} onClick={() => onPlan(day)} className={cn(btn.icon, "-mr-2.5")}><Plus /></button>}
      </div>
      {fests.map((f) => <p key={f.name} className="mb-2 text-caption font-medium text-brand-ink">{f.name}</p>)}
      {posts.length > 0 && <ul className="space-y-4">{posts.map((x) => <Tile key={x.id} x={x} small={posts.length > 2} onOpen={onOpen} />)}</ul>}
      {open.map((f) => {
        const inner = <><span className="block text-ui font-medium text-ink">{f.name}</span><span className="mt-0.5 block text-ui text-muted-foreground">Nothing planned</span>{onPlan && <span className="mt-2 block text-ui font-medium text-brand">Plan a post</span>}</>;
        const box = cn("block w-full rounded-xl border-[1.5px] border-dashed border-line-strong px-2 py-3.5 text-center", posts.length > 0 && "mt-4");
        return onPlan ? <button key={f.name} type="button" onClick={() => onPlan(day, f.name)} className={cn(box, "transition-colors hover:bg-soft", ring)}>{inner}</button> : <div key={f.name} className={box}>{inner}</div>;
      })}
      {/* The free space of a day works like its plus sign, for the mouse only: the keyboard has the one above. */}
      {onPlan && <button type="button" tabIndex={-1} aria-hidden onClick={() => onPlan(day)} className="mt-2 grid min-h-11 w-full flex-1 place-items-start justify-center rounded-xl pt-3 text-ui text-muted-foreground opacity-0 outline-none transition-[background-color,opacity] hover:bg-soft hover:opacity-100"><span className="flex items-center gap-1.5"><Plus className="size-4.5" />Plan a post</span></button>}
    </li>
  );
}

export function WeekGrid({ days, items, fests, open, onOpen, onPlan }: { days: string[]; items: PlanItem[]; fests: Festival[]; open: Festival[]; onOpen: (x: PlanItem) => void; onPlan?: Plan }) {
  const today = istDay();
  return (
    <ol className="grid grid-cols-7 gap-3">
      {days.map((day) => <Day key={day} day={day} now={day === today} posts={items.filter((x) => x.date === day && x.status !== "skipped").sort(byTime)} fests={fests.filter((f) => f.date === day && !open.includes(f))} open={open.filter((f) => f.date === day)} onOpen={onOpen} onPlan={day >= today ? onPlan : undefined} />)}
    </ol>
  );
}
