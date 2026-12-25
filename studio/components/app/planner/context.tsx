"use client";
/* What every post in the planner needs to know, whichever view draws it: whose post it is, and what this person may do with it. */
import { createContext, useContext } from "react";
import { IgAvatar } from "@/components/shell/account-bar";
import type { IgAccount, PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";

export interface Acts { onMove: (x: PlanItem) => void; onCopy: (x: PlanItem) => void; onDrop: (x: PlanItem, day: string) => void; onStep: (n: number) => void }
/** Null for people who may only look, and for sample data. */
export const ActsContext = createContext<Acts | null>(null);
export const useActs = () => useContext(ActsContext);

/** The connected accounts while all of them show, else null: with one account its name on every post says nothing. */
export const WhoseContext = createContext<IgAccount[] | null>(null);
export function Whose({ x, className }: { x: PlanItem; className?: string }) {
  const accounts = useContext(WhoseContext);
  if (!accounts) return null;
  const a = accounts.find((i) => i.ig_user_id === x.ig_user_id), name = a?.username || x.username;
  return <span className={cn("flex min-w-0 items-center gap-1.5 text-caption text-ink-2", className)}>{name && <IgAvatar src={a?.picture} name={name} className="size-4.5 shrink-0" />}<span className="truncate">{name || "No account"}</span></span>;
}
