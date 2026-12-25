"use client";
/* Which posts are on screen. The filter only hides: what it hides is always counted beside it. */
import { ListFilter, X } from "lucide-react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { cap } from "@/lib/format";
import type { PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { missed, TYPES } from "./words";

const STATES = [["draft", "Draft", "Also when a change was asked for"], ["in_review", "Waiting for OK"], ["approved", "Approved"], ["posted", "Posted"], ["missed", "Did not go out", "Also when we could not check"]] as const;
export interface Filter { states: string[]; types: string[] }
export const NO_FILTER: Filter = { states: [], types: [] };
export const filterCount = (f: Filter) => f.states.length + f.types.length;

/** A post that is late counts for what it is (approved) and for what happened to it (did not go out). */
const inState = (x: PlanItem, s: string) => (s === "missed" ? missed(x) : s === "draft" ? ["idea", "draft", "changes"].includes(x.status) : x.status === s);
export const fits = (x: PlanItem, f: Filter) => (!f.states.length || f.states.some((s) => inState(x, s))) && (!f.types.length || f.types.includes(x.format));

const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export type Scope = "this" | "all";
export const SCOPES = [{ value: "this" as const, label: "This account" }, { value: "all" as const, label: "All accounts" }];

/** `scope`: phones and tablets have no room for the account choice beside the dates, so it stands on top of this menu. */
export function FilterMenu({ value, onChange, scope, onScope, small }: { value: Filter; onChange: (f: Filter) => void; scope?: Scope; onScope: (s: Scope) => void; small: boolean }) {
  const n = filterCount(value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={n ? `Filter, ${n} on` : "Filter"} className={cn(btn.secondary, "ml-auto", small && "min-w-11 px-3", n > 0 && "border-ink")}>
        <ListFilter aria-hidden />{!small && "Filter"}{n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-micro font-medium text-white tnum">{n}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {scope && <>
          <DropdownMenuRadioGroup aria-label="Accounts" value={scope} onValueChange={(v) => onScope(v as Scope)}>{SCOPES.map((s) => <DropdownMenuRadioItem key={s.value} value={s.value}>{s.label}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
        </>}
        <DropdownMenuGroup>
          <DropdownMenuLabel>Where it stands</DropdownMenuLabel>
          {STATES.map(([k, l, more]) => <DropdownMenuCheckboxItem key={k} checked={value.states.includes(k)} onCheckedChange={() => onChange({ ...value, states: flip(value.states, k) })}><span><span className="block">{l}</span>{more && <span className="block text-caption text-muted-foreground">{more}</span>}</span></DropdownMenuCheckboxItem>)}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Type</DropdownMenuLabel>
          {TYPES.map((t) => <DropdownMenuCheckboxItem key={t} checked={value.types.includes(t)} onCheckedChange={() => onChange({ ...value, types: flip(value.types, t) })}>{cap(t)}</DropdownMenuCheckboxItem>)}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!n} onClick={() => onChange(NO_FILTER)}><X />Clear the filter</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FilterNote({ shown, all, onClear }: { shown: number; all: number; onClear: () => void }) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-3 rounded-2xl bg-soft py-1 pl-4 pr-1.5 text-ui text-ink-2 md:pl-5">
      <p role="status" className="tnum">{shown ? `${shown} of ${all} posts fit the filter` : <><span className="font-medium text-ink">No post fits the filter.</span> {all === 1 ? "1 post is hidden" : `${all} posts are hidden`}</>}</p>
      <button type="button" className={cn(btn.ghost, "text-brand hover:text-brand")} onClick={onClear}>Clear</button>
    </div>
  );
}
