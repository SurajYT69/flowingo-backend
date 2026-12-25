"use client";
/* Laptop: the month by stage. Drag a post to another column, or use its menu. */
import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import type { PlanItem, PlanStatus } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { Whose } from "./context";
import { mayMove, nameOf, pill, standOf, whenOf } from "./words";

const STAGES: { s: PlanStatus; l: string }[] = [{ s: "draft", l: "Draft" }, { s: "changes", l: "Change asked" }, { s: "in_review", l: "Waiting for OK" }, { s: "approved", l: "Approved" }, { s: "posted", l: "Posted" }];
const stageOf = (x: PlanItem): PlanStatus => (x.status === "idea" ? "draft" : x.status);

export function Stages({ items, manager, onOpen, onMove }: { items: PlanItem[]; manager: boolean; onOpen: (x: PlanItem) => void; onMove?: (x: PlanItem, to: PlanStatus) => void }) {
  const [held, setHeld] = useState<PlanItem | null>(null), [over, setOver] = useState<PlanStatus | null>(null);
  const can = (x: PlanItem | null, to: PlanStatus) => !!x && !!onMove && stageOf(x) !== to && mayMove(manager, x.status, to);
  return (
    <div className="grid grid-cols-5 gap-3">
      {STAGES.map(({ s, l }) => {
        const list = items.filter((x) => stageOf(x) === s);
        return (
          <section key={s} aria-label={l}
            onDragOver={(e) => { if (can(held, s)) { e.preventDefault(); setOver(s); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); if (can(held, s)) onMove!(held!, s); setHeld(null); setOver(null); }}
            className={cn("min-h-100 min-w-0 rounded-2xl bg-soft p-2 transition-[box-shadow,opacity]", over === s && "shadow-[0_0_0_2px_var(--brand)]", held && !can(held, s) && stageOf(held) !== s && "opacity-60")}>
            <h2 className="flex items-baseline justify-between px-2 pb-2.5 pt-2 text-ui font-medium tracking-normal text-ink">{l}<span className="font-normal text-muted-foreground tnum">{list.length}</span></h2>
            <ul className="space-y-2">
              {list.map((x) => {
                const late = standOf(x), to = STAGES.filter((t) => can(x, t.s));
                return (
                  <li key={x.id} draggable={!!to.length} onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(x.id)); e.dataTransfer.effectAllowed = "move"; setHeld(x); }} onDragEnd={() => { setHeld(null); setOver(null); }}
                    className={cn("relative rounded-xl bg-card shadow-[0_0_0_1px_var(--line)] transition-shadow hover:shadow-[0_0_0_1px_var(--line-strong)]", to.length && "cursor-grab active:cursor-grabbing", held?.id === x.id && "opacity-50")}>
                    <button type="button" onClick={() => onOpen(x)} className="flex w-full items-start gap-2.5 rounded-xl p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Thumb src={x.picture} kind={x.format} className="w-9" />
                      <span className="min-w-0 flex-1">
                        <span className={cn("line-clamp-3 text-ui font-medium text-ink [overflow-wrap:anywhere]", to.length > 0 && "mr-7")}>{nameOf(x)}</span>
                        <span className="mt-0.5 block text-caption text-muted-foreground">{whenOf(x)}</span>
                        <Whose x={x} className="mt-1" />
                        {late.word !== l && <Badge tone={late.tone} className={cn(pill(late.tone), "mt-1.5 px-2 text-micro")}>{late.word}</Badge>}
                      </span>
                    </button>
                    {to.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label={`Move ${nameOf(x)}`} className={cn(btn.icon, "absolute right-0 top-0")}><MoreHorizontal /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end"><DropdownMenuGroup><DropdownMenuLabel>Move to</DropdownMenuLabel>{to.map((t) => <DropdownMenuItem key={t.s} onClick={() => onMove!(x, t.s)}>{t.l}</DropdownMenuItem>)}</DropdownMenuGroup></DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </li>
                );
              })}
            </ul>
            {!list.length && <p className="grid h-20 place-items-center rounded-xl border-[1.5px] border-dashed border-line-strong text-caption text-muted-foreground">Nothing here</p>}
          </section>
        );
      })}
    </div>
  );
}
