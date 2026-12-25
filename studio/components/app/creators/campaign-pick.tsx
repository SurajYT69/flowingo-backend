"use client";
/* Choose creators for a campaign. Saved people stand first, then the others Flowingo already knows. Only a really new @name costs one of the month's lookups. */
import { useMemo, useState } from "react";
import { AtSign, Search } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { compact, costRange } from "@/lib/format";
import { useAllCreators, useLookup } from "@/lib/queries";
import { useInfluencerUsage } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { lookupProblem } from "./person-words";
import { useSaved } from "./saved-data";

const SHOWN = 40;
const handleOf = (q: string) => { const m = q.trim().toLowerCase().match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com\/)?@?([a-z0-9._]{2,30})\/?$/); return m ? m[1] : null; };

export function PickCreators({ open, onClose, campaign, inside, onPick }: { open: boolean; onClose: () => void; campaign: string; inside: string[]; onPick: (usernames: string[]) => void }) {
  const saved = useSaved(open), all = useAllCreators(open), usage = useInfluencerUsage().data, get = useLookup();
  const [q, setQ] = useState(""), [sel, setSel] = useState<string[]>([]), [problem, setProblem] = useState("");
  const [was, setWas] = useState(open);
  if (open !== was) { setWas(open); if (open) { setQ(""); setSel([]); setProblem(""); } }

  const groups = useMemo(() => {
    const mine = saved.people.map((p) => ({ u: p.username, name: p.name, picture: p.picture, followers: p.row?.followers, cost: p.row?.cost }));
    const known = new Set(mine.map((p) => p.u));
    const rest = (all.data?.results || []).filter((r) => !known.has(r.username)).map((r) => ({ u: r.username, name: r.name || "@" + r.username, picture: img(r.picture), followers: r.followers, cost: r.cost })).sort((a, b) => a.name.localeCompare(b.name));
    const need = q.trim().toLowerCase().replace(/^@/, ""), fits = (p: { u: string; name: string }) => !need || (p.u + " " + p.name).toLowerCase().includes(need);
    return [{ title: "Saved", people: mine.filter(fits) }, { title: "Others you know", people: rest.filter(fits) }].filter((g) => g.people.length);
  }, [saved.people, all.data, q]);
  const people = groups.flatMap((g) => g.people), nameOf = (u: string) => people.find((p) => p.u === u)?.name || "@" + u;
  const fresh = handleOf(q), isNew = fresh && !saved.people.some((p) => p.username === fresh) && !all.data?.results.some((r) => r.username === fresh);
  const toggle = (u: string) => setSel((s) => (s.includes(u) ? s.filter((x) => x !== u) : [...s, u]));
  const loading = saved.loading || all.isPending, error = saved.error || (all.isError && !all.data ? all.error : null);
  const lookUp = () => {
    setProblem("");
    get.mutate({ handles: [fresh!] }, {
      onSuccess: ([r]) => { if (r?.ok) { setSel((s) => [...new Set([...s, r.handle])]); setQ(""); toast(`We have the numbers of @${r.handle}`); } else setProblem(lookupProblem(r?.message || "")); },
      onError: (e) => setProblem(plainError(e)),
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add a creator" sub={campaign}
      footer={<button type="button" className={cn(btn.primary, "min-w-0 flex-1")} disabled={!sel.length} onClick={() => onPick(sel)}><span className="truncate">{!sel.length ? "Choose someone" : sel.length === 1 ? `Next with ${nameOf(sel[0])}` : `Next with ${sel.length} creators`}</span></button>}>
      <label className="relative mb-4 flex items-center">
        <Search aria-hidden className="pointer-events-none absolute left-3.5 size-5 text-muted-foreground" />
        <input className={cn(field, "pl-11")} value={q} onChange={(e) => { setQ(e.target.value); setProblem(""); }} placeholder="Name or @name" aria-label="Search your creators, or type a new @name" autoCapitalize="none" autoCorrect="off" />
      </label>
      {isNew && !loading && (
        <button type="button" disabled={get.isPending || usage?.left === 0} onClick={lookUp} className="mb-4 flex min-h-16 w-full items-center gap-3 rounded-xl bg-brand-soft px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
          <AtSign aria-hidden className="size-6 shrink-0 text-brand" />
          <span className="min-w-0"><span className="block text-lead font-medium text-ink [overflow-wrap:anywhere]">{get.isPending ? "Getting their numbers" : `Get the numbers of @${fresh}`}</span>
            <span role={problem ? "alert" : undefined} className={cn("block text-ui", problem ? "text-bad" : "text-ink-2")}>{problem || (usage ? (usage.left ? `Someone new. ${usage.left} of ${usage.limit} new creators left this month` : "No new creators left this month") : "Someone new")}</span></span>
        </button>
      )}
      {error && !!people.length && <ErrorNote bare what="all your creators" error={error} onRetry={() => { saved.retry(); if (all.isError) all.refetch(); }} retrying={saved.fetching || all.isFetching} className="mb-3" />}
      {loading && !people.length ? (
        <div role="status" aria-label="Loading your creators" className="divide-y divide-line">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex min-h-16 items-center gap-3"><div className="size-11 rounded-full bg-soft" /><div className="space-y-2"><div className="h-4 w-32 rounded bg-soft" /><div className="h-3.5 w-44 rounded bg-soft" /></div></div>)}</div>
      ) : !people.length ? (
        error ? <ErrorNote bare what="your creators" error={error} onRetry={() => { saved.retry(); if (all.isError) all.refetch(); }} retrying={saved.fetching || all.isFetching} />
          : q ? !isNew && <p className="py-6 text-center text-body text-muted-foreground">Nobody matches “{q}”</p>
          : <Empty bare title="You do not know any creators yet">Type the @name of a creator you like. We get their numbers, and you add them here</Empty>
      ) : groups.map((g) => (
        <fieldset key={g.title} className="mb-5">
          <legend className="mb-1 text-ui font-medium text-muted-foreground">{g.title}</legend>
          <div className="divide-y divide-line">
            {g.people.slice(0, SHOWN).map((p) => (
              <label key={p.u} className="flex min-h-16 cursor-pointer items-center gap-3 py-2.5 has-focus-visible:bg-soft">
                <span aria-hidden className="shrink-0"><Avatar src={p.picture} name={p.name} size={44} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-lead font-medium text-ink">{p.name}</span>
                  <span className="block truncate text-ui text-muted-foreground tnum">{inside.includes(p.u) ? "Already in this campaign" : p.followers == null ? "@" + p.u : `${compact(p.followers)} followers${p.cost ? `, ${costRange(p.cost).replace("Under", "under")}` : ""}`}</span></span>
                <input type="checkbox" checked={sel.includes(p.u)} onChange={() => toggle(p.u)} className="size-6 shrink-0 accent-[var(--brand)]" />
              </label>
            ))}
          </div>
          {g.people.length > SHOWN && <p className="pt-2 text-ui text-muted-foreground">{g.people.length - SHOWN} more. Type a name to find them</p>}
        </fieldset>
      ))}
    </Sheet>
  );
}
