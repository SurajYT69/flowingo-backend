"use client";
/* One creator in Find. Phones: a card with the three numbers people choose by. Wider screens: a table that can be sorted, and shows as many columns as fit. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Bookmark } from "lucide-react";
import type { Filters, SortKey } from "@/components/app/creators/find-filters";
import { nameOf, pageOf, RISK } from "@/components/app/creators/person-words";
import { aboutOf } from "@/components/app/creators/saved-data";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { btn } from "@/components/ui/kit";
import { img } from "@/lib/api";
import { compact, costRange, MIN_RELIABLE, pct } from "@/lib/format";
import type { CreatorRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface RowActions { canEdit: boolean; saved: (u: string) => boolean; onSave: (u: string) => void; onCampaign: (u: string) => void; picked: Set<string>; onPick: (us: string[], on: boolean) => void }

function SaveButton({ r, a, className }: { r: CreatorRow; a: RowActions; className?: string }) {
  const on = a.saved(r.username);
  return (
    <button type="button" onClick={() => a.onSave(r.username)} aria-label={on ? `${nameOf(r)} is saved. Change lists` : `Save ${nameOf(r)}`} aria-pressed={on} className={cn(btn.icon, on && "text-brand hover:text-brand", className)}>
      <Bookmark className={cn(on && "fill-brand/15")} />
    </button>
  );
}

/** `choosing`: the person picks several, so a tap anywhere on the card ticks it. */
export function CreatorCard({ r, a, sort, choosing }: { r: CreatorRow; a: RowActions; sort: SortKey; choosing: boolean }) {
  const on = a.picked.has(r.username), risk = RISK[r.risk?.band || "unknown"], cover = "after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring outline-none";
  const name = <span className="block truncate text-lead font-medium text-ink">{nameOf(r)}</span>;
  return (
    <li className={cn("card-surface relative rounded-2xl p-3.5", on && choosing && "bg-brand-soft shadow-[0_0_0_1.5px_var(--brand)]")}>
      <div className="flex items-center gap-3">
        <Avatar src={img(r.picture)} name={nameOf(r)} size={48} />
        <div className="min-w-0 flex-1">
          {choosing ? <span>{name}</span> : <Link href={pageOf(r.username)} className={cover}>{name}</Link>}
          <p className="truncate text-ui text-muted-foreground">{aboutOf(r) || "@" + r.username}</p>
        </div>
        {choosing ? <Checkbox aria-label={`Choose ${nameOf(r)}`} checked={on} onCheckedChange={(c) => a.onPick([r.username], !!c)} className="mr-2 static after:rounded-2xl after:inset-0" />
          : a.canEdit && <SaveButton r={r} a={a} className="relative z-[1] -mr-1" />}
      </div>
      <dl className="mt-3 grid grid-cols-[1fr_1fr_1.5fr] gap-2">
        {[["Followers", compact(r.followers)], sort === "er_median" ? ["Engagement", pct(r.er_median, 1)] : ["Usual views", compact(r.views_median)], ["Price for a reel", costRange(r.cost)]].map(([k, v]) => <div key={k} className="min-w-0"><dt className="truncate text-caption text-muted-foreground">{k}</dt><dd className="whitespace-nowrap text-ui font-medium text-ink tnum">{v}</dd></div>)}
      </dl>
      {risk !== RISK.low && <Badge className={cn("mt-3", risk.fill, risk.ink)}>{risk.long}</Badge>}
    </li>
  );
}

const COLS: { key: SortKey; label: string; end: string }[] = [
  { key: "followers", label: "", end: "Followers" }, { key: "views_median", label: "Usual reel", end: "views" },
  { key: "er_median", label: "Engagement on", end: "followers" }, { key: "cost", label: "Price for a", end: "reel" },
];
/** On a tablet there is room for views or engagement. The number that orders the list is the one that stays. */
const wide = (key: SortKey, sort: SortKey) => key === (sort === "er_median" ? "views_median" : "er_median") && "hidden @4xl:table-cell";
const RISKY = "hidden @3xl:table-cell", tick = "mx-auto after:-inset-3", num = "px-2.5 text-right text-body text-ink tnum whitespace-nowrap";

export function CreatorTable({ rows, a, f, onSort }: { rows: CreatorRow[]; a: RowActions; f: Filters; onSort: (k: SortKey) => void }) {
  const router = useRouter();
  const all = rows.length > 0 && rows.every((r) => a.picked.has(r.username));
  return (
    <div className="card-surface @container overflow-hidden rounded-2xl px-3 lg:px-4">
      <table className="w-full">
        <thead>
          <tr className="border-b border-line text-caption text-muted-foreground">
            <th scope="col" className="w-11"><Checkbox className={tick} aria-label="Choose everyone on this page" checked={all} onCheckedChange={(c) => a.onPick(rows.map((r) => r.username), !!c)} /></th>
            <th scope="col" className="px-2.5 py-3 text-left font-medium">Creator</th>
            {COLS.map((c) => {
              const on = f.sort === c.key, Arrow = f.dir === "asc" ? ArrowUp : ArrowDown;
              return (
                <th key={c.key} scope="col" aria-sort={on ? (f.dir === "asc" ? "ascending" : "descending") : undefined} className={cn("px-2.5 py-3 text-right font-medium", wide(c.key, f.sort))}>
                  <button type="button" onClick={() => onSort(c.key)} className={cn("hit rounded-sm text-right outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ring", on && "text-ink")}>
                    <span className="whitespace-nowrap">{c.label}</span> <span className="whitespace-nowrap">{c.end}{on && <Arrow className="ml-1 inline size-3.5" aria-hidden />}</span></button>
                </th>
              );
            })}
            <th scope="col" className={cn("px-2.5 py-3 pl-4 text-left font-medium", RISKY)}><span className="block w-20">Fake followers</span></th>
            {a.canEdit && <th scope="col" className="w-px"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const risk = RISK[r.risk?.band || "unknown"], small = r.followers < MIN_RELIABLE;
            return (
              // The name is the real link; the rest of the row follows it for the mouse.
              <tr key={r.username} onClick={(e) => { if (!(e.target as Element).closest("a,button,label,[role=checkbox]")) router.push(pageOf(r.username)); }}
                className={cn("cursor-pointer border-b border-line transition-colors last:border-0", a.picked.has(r.username) ? "bg-brand-soft/60" : "hover:bg-soft/60")}>
                <td className="w-11"><Checkbox className={tick} aria-label={`Choose ${nameOf(r)}`} checked={a.picked.has(r.username)} onCheckedChange={(c) => a.onPick([r.username], !!c)} /></td>
                <td className="w-full max-w-0 px-2.5 py-3">
                  <Link href={pageOf(r.username)} className="flex min-h-11 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Avatar src={img(r.picture)} name={nameOf(r)} size={40} />
                    <span className="min-w-0"><span className="block truncate text-body font-medium text-ink">{nameOf(r)}</span><span className="block truncate text-caption text-muted-foreground">{aboutOf(r) || "@" + r.username}</span>
                      {risk !== RISK.low && <span className={cn("block text-caption @3xl:hidden", risk.ink)}>{risk === RISK.unknown ? "Risk not known" : risk.word}</span>}</span>
                  </Link>
                </td>
                <td className={num}>{compact(r.followers)}</td>
                <td className={cn(num, wide("views_median", f.sort))}>{compact(r.views_median)}</td>
                <td className={cn(num, wide("er_median", f.sort), small && "text-muted-foreground")} title={small ? "Under 1,000 followers: too few to compare fairly" : undefined}>{pct(r.er_median, 1)}</td>
                <td className={num}>{costRange(r.cost)}</td>
                <td className={cn("px-2.5 pl-4", RISKY)}><Badge className={cn(risk.fill, risk.ink)}>{risk.word}</Badge></td>
                {a.canEdit && <td className="py-3 pl-2.5"><span className="flex items-center justify-end gap-2">
                  <SaveButton r={r} a={a} className={cn("border bg-card", a.saved(r.username) ? "border-brand" : "border-line-strong text-ink")} />
                  <button type="button" className={cn(btn.secondary, "hidden @5xl:inline-flex")} onClick={() => a.onCampaign(r.username)}>Add to campaign</button>
                </span></td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line py-3 text-caption text-muted-foreground">Prices are our estimate, before agency fee
        <span className={cn(f.sort !== "er_median" && "hidden @4xl:inline")}>. Engagement: out of 100 followers, how many like or comment</span>. Risk of fake followers: from public numbers, not proof</p>
    </div>
  );
}
