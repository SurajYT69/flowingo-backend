"use client";
/* Two small windows about one day: pick another day for a post, and everything on a full day of the month. */
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/ui/kit";
import { clock, dayName, istDay } from "@/lib/format";
import { usePlan, type Festival, type PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { PostRow } from "./day-list";
import { MiniMonth } from "./mini-month";
import { OK_NOTE } from "./use-moves";
import { byTime, monthStart, monthWords, nameOf, plusDays } from "./words";

/** `copy`: the post was made a moment ago, so this asks for its first day. */
export function MoveDialog({ open, x, copy, fests, onPick, onClose }: { open: boolean; x: PlanItem; copy: boolean; fests: Festival[]; onPick: (day: string) => void; onClose: () => void }) {
  const [month, setMonth] = useState(monthStart(x.date > istDay() ? x.date : istDay()));
  const plan = usePlan(month, plusDays(monthStart(month, 1), -1), x.ig_user_id || undefined).data?.items || [];
  const note = OK_NOTE[x.status];
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="gap-0 sm:max-w-[420px]">
        <DialogTitle>{copy ? "Pick a day for the copy" : "Move to another day"}</DialogTitle>
        <DialogDescription className="mt-1 pr-8 text-ui [overflow-wrap:anywhere]">{copy ? `${nameOf(x)}. It stands on ${dayName(x.date)} until you pick another day` : `${nameOf(x)}, now ${dayName(x.date)}${x.time_ist ? ". The time stays " + clock(x.time_ist) : ""}`}</DialogDescription>
        <div className="mb-2 mt-4 flex items-center justify-between">
          <button type="button" aria-label="Month before" className={btn.icon} disabled={month <= monthStart(istDay())} onClick={() => setMonth(monthStart(month, -1))}><ChevronLeft /></button>
          <p aria-live="polite" className="text-body font-medium text-ink tnum">{monthWords(month)}</p>
          <button type="button" aria-label="Month after" className={btn.icon} onClick={() => setMonth(monthStart(month, 1))}><ChevronRight /></button>
        </div>
        <div className="min-h-85"><MiniMonth month={month} value={x.date} items={plan.filter((i) => i.status !== "skipped")} fests={fests} future onPick={onPick} /></div>
        {note && <p className="border-t border-line pt-3 text-ui text-muted-foreground">{note} when you change the day</p>}
      </DialogContent>
    </Dialog>
  );
}

export function DayDialog({ open, day, items, hidden, onOpen, onPlan, onClose }: { open: boolean; day: string; items: PlanItem[]; hidden: number; onOpen: (x: PlanItem) => void; onPlan?: (day: string) => void; onClose: () => void }) {
  const posts = items.filter((x) => x.date === day).sort(byTime);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex flex-col gap-0 sm:max-w-[520px]">
        <DialogTitle>{dayName(day)}</DialogTitle>
        <DialogDescription className="mt-0.5 text-ui">{posts.length} {posts.length === 1 ? "post" : "posts"}{hidden > 0 && `, ${hidden} hidden by the filter`}</DialogDescription>
        <ul className="-mx-1 mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-1 md:px-2">{posts.map((x) => <li key={x.id}><PostRow x={x} act={!!onPlan} onOpen={onOpen} /></li>)}</ul>
        {onPlan && day >= istDay() && <button type="button" className={cn(btn.secondary, btn.tall, "mt-4")} onClick={() => onPlan(day)}><Plus />Plan a post</button>}
      </DialogContent>
    </Dialog>
  );
}
