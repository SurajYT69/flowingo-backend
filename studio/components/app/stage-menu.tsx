"use client";
/* Where it stands with a creator. The label opens the list of stages, so nobody has to drag anything.
   The words are ours, the keys are what the database stores (STAGES in modules/influencers.py). */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cap } from "@/lib/format";
import { qk } from "@/lib/queries";
import type { Pipeline } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

const QUIET = "bg-soft text-ink-2", OPEN = "bg-warn/7 text-warn", DONE = "bg-up/7 text-up"; // 7%: any darker and the words are hard to read
export const STAGES = [
  { key: "shortlisted", word: "Saved", tone: QUIET },
  { key: "contacted", word: "Messaged", tone: QUIET },
  { key: "replied", word: "Replied", tone: OPEN },
  { key: "negotiating", word: "Talking", tone: OPEN },
  { key: "confirmed", word: "Agreed", tone: "bg-brand-soft text-brand-ink" },
  { key: "posted", word: "Posted", tone: DONE },
  { key: "paid", word: "Paid", tone: DONE },
  { key: "declined", word: "Not now", tone: "bg-soft text-muted-foreground" },
];
/** Nobody has set a stage yet: null. A stage we do not know still shows its own name, so none is ever lost. */
export const stageWord = (key: string | null | undefined) => (key ? STAGES.find((s) => s.key === key)?.word || cap(key) : "Where it stands");

interface Move { username: string; to: string | null; from?: string | null; name?: string | null }
/** Changes the stage at once on screen and offers Undo. `to: null` takes the stage away again. */
export function useMoveStage() {
  const qc = useQueryClient();
  const move = useMutation({
    mutationFn: ({ username, to }: Move) => (to ? api.setStage(username, to) : api.removeFromPipeline(username)),
    onMutate: async ({ username, to }) => {
      await qc.cancelQueries({ queryKey: qk.pipeline });
      const before = qc.getQueryData<Pipeline>(qk.pipeline);
      if (before) {
        const known = before.items.find((i) => i.username === username);
        const blank = { username, name: null, picture: null, followers: null, er_median: null, cost: null, email: null, phone: null, rate: null, notes: "", updated_at: new Date().toISOString() };
        const items = before.items.filter((i) => i.username !== username || to);
        qc.setQueryData<Pipeline>(qk.pipeline, { ...before, items: !to ? items : known ? items.map((i) => (i === known ? { ...i, stage: to } : i)) : [{ ...blank, stage: to }, ...items] });
      }
      return { before };
    },
    // Here and not beside mutate(): a card that changes its column is gone before the answer comes.
    onSuccess: (_r, { username, name, to, from }) => { if (from !== undefined) toast(`${name || "@" + username}: ${stageWord(to)}`, { undo: () => move.mutate({ username, to: from }) }); },
    onError: (e, _v, was) => { if (was?.before) qc.setQueryData(qk.pipeline, was.before); toast(plainError(e)); },
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: qk.pipeline }), qc.invalidateQueries({ queryKey: ["creator"] })]),
  });
  const set = (username: string, from: string | null, to: string, name?: string | null) => { if (from !== to) move.mutate({ username, to, from, name }); };
  return { set, pending: move.isPending ? move.variables : null };
}

/** `look="move"`: only a small button, for places that already say the stage (the columns in Saved). */
export function StageMenu({ username, stage, name, look = "label", className }: { username: string; stage: string | null; name?: string | null; look?: "label" | "move"; className?: string }) {
  const { set, pending } = useMoveStage();
  const canEdit = useCanEdit();
  const now = pending ? pending.to : stage;
  const label = cn("inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 text-caption font-medium", STAGES.find((s) => s.key === now)?.tone || QUIET);
  if (!canEdit) return look === "label" ? <span className={cn(label, className)}>{now ? stageWord(now) : "No stage yet"}</span> : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${stageWord(now)}. Change where it stands with ${name || "@" + username}`}
        className={cn("hit outline-none transition-[filter,background-color] focus-visible:ring-2 focus-visible:ring-ring", look === "label" ? cn(label, "hover:brightness-95") : "inline-grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-soft hover:text-ink", className)}>
        {look === "label" ? <>{stageWord(now)}<ChevronDown className="size-4 opacity-80" aria-hidden /></> : <ArrowRightLeft className="size-4" aria-hidden />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Where it stands</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={now || ""} onValueChange={(to) => set(username, stage, String(to), name)}>
            {STAGES.map((s) => <DropdownMenuRadioItem key={s.key} value={s.key} closeOnClick>{s.word}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
