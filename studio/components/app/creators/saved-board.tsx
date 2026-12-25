"use client";
/* Saved, by stage. Laptop: six columns to drag between. Tablet: the same in two rows. Phone: one list with headings.
   Every card also has a small button with all stages, for a finger, a keyboard, or a stage that shares a column. */
import { useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import { StageMenu, STAGES, stageWord, useMoveStage } from "@/components/app/stage-menu";
import { Avatar } from "@/components/ui/avatar";
import { btn } from "@/components/ui/kit";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { personLine, type SavedPerson } from "./saved-data";

/* The database has 8 stages, the screen has room for 6 columns: "Replied" stands with "Talking" and says so on the card, "Not now" lies under the columns. */
const COLUMNS = [["shortlisted"], ["contacted"], ["negotiating", "replied"], ["confirmed"], ["posted"], ["paid"], ["declined"]];
const columnOf = (stage?: string | null) => { const i = COLUMNS.findIndex((c) => c.includes(stage || "shortlisted")); return i < 0 ? 2 : i; };
const SHOWN = 20;

export function SavedBoard({ people, onOpen }: { people: SavedPerson[]; onOpen: (u: string) => void }) {
  const { set } = useMoveStage();
  const canEdit = useCanEdit();
  const [over, setOver] = useState<number | null>(null), [open, setOpen] = useState<number[]>([]);
  const drop = (col: number) => (e: React.DragEvent) => {
    e.preventDefault(); setOver(null);
    const p = people.find((x) => x.username === e.dataTransfer.getData("text/plain"));
    if (p && columnOf(p.stage) !== col) set(p.username, p.stage || "shortlisted", COLUMNS[col][0], p.name);
  };
  const column = (keys: string[], i: number) => {
    const mine = people.filter((p) => columnOf(p.stage) === i), away = keys[0] === "declined";
    const shown = open.includes(i) ? mine : mine.slice(0, SHOWN);
    return (
      <section key={keys[0]} aria-label={stageWord(keys[0])} onDrop={drop(i)}
        onDragOver={(e) => { if (canEdit) { e.preventDefault(); setOver(i); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
        className={cn("min-w-0 rounded-xl bg-soft p-2 shadow-[inset_0_0_0_1px_transparent] transition-[background-color,box-shadow] duration-150", away ? "col-span-full" : "min-h-56 @min-[1000px]:min-h-[calc(100dvh-400px)]", over === i && "bg-brand-soft shadow-[inset_0_0_0_1.5px_var(--brand)]")}>
        <h2 className={cn("flex items-baseline justify-between px-2 pt-1.5 text-lead font-medium text-ink", away && !mine.length ? "pb-1.5" : "pb-2.5")}>{stageWord(keys[0])}<span className="text-ui font-normal text-muted-foreground tnum">{mine.length}</span></h2>
        {mine.length ? <ul className={cn("grid gap-2", away && "grid-cols-3 @min-[1000px]:grid-cols-6")}>{shown.map((p) => <Card key={p.username} p={p} canEdit={canEdit} onOpen={onOpen} />)}</ul>
          : !away && <p className="px-2 pb-1.5 text-ui text-muted-foreground">Nobody yet</p>}
        {shown.length < mine.length && <button type="button" className={cn(btn.ghost, "mt-1 w-full")} onClick={() => setOpen([...open, i])}>Show {mine.length - shown.length} more</button>}
      </section>
    );
  };
  return <LayoutGroup><div className="@container"><div className="grid grid-cols-3 gap-3 @min-[1000px]:grid-cols-6">{COLUMNS.map(column)}</div></div></LayoutGroup>;
}

function Card({ p, canEdit, onOpen }: { p: SavedPerson; canEdit: boolean; onOpen: (u: string) => void }) {
  return (
    <motion.li layout layoutId={"saved-" + p.username} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">
      <div draggable={canEdit} onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.username); e.dataTransfer.effectAllowed = "move"; }} onClick={() => onOpen(p.username)}
        className={cn("hover-card rounded-lg bg-card p-2.5 shadow-[0_0_0_1px_var(--line)]", canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}>
        <div className="flex items-center gap-2.5">
          <Avatar src={p.picture} name={p.name} size={36} />
          <div className="min-w-0 flex-1">
            <button type="button" title={p.name} className="hit block max-w-full truncate rounded-sm text-left text-ui font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring">{p.name}</button>
            <p className="truncate text-caption text-muted-foreground">{p.about || "@" + p.username}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <p className="line-clamp-2 min-w-0 text-ui text-ink-2">{p.stage === "replied" && <span className="font-medium text-warn">{stageWord("replied")}. </span>}{personLine(p)}</p>
          <span className="-mr-1.5 shrink-0" onClick={(e) => e.stopPropagation()}><StageMenu username={p.username} stage={p.stage || "shortlisted"} name={p.name} look="move" /></span>
        </div>
      </div>
    </motion.li>
  );
}

/** Phone: the rows under the word of their stage, in the order the work goes. */
export function byStage(people: SavedPerson[]) {
  const known = STAGES.map((s) => s.key);
  const keys = [...known, ...new Set(people.map((p) => p.stage || "shortlisted").filter((s) => !known.includes(s)))];
  return keys.map((key) => ({ key, word: stageWord(key), people: people.filter((p) => (p.stage || "shortlisted") === key) })).filter((g) => g.people.length);
}
