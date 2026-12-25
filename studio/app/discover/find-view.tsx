"use client";
/* Creators, Find: the people you know, and the way to get somebody new.
   ?add=1 opens "Add many at once", ?like=1 opens "Like the ones you saved" (the old pages /add/ and /suggestions/ lead here). */
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AtSign, Ellipsis, Plus, Search, X } from "lucide-react";
import { AddToCampaign } from "@/components/app/add-to-campaign";
import { plural } from "@/components/app/creators/campaign-words";
import { Alike, AlikeSheet } from "@/components/app/creators/find-alike";
import { anyFilter, fromAddress, inMore, MoreFilters, NONE, SIZE, TIER, toAddress, toQuery, type Filters, type SortKey } from "@/components/app/creators/find-filters";
import { AddMany } from "@/components/app/creators/find-many";
import { GetPerson, NameForm, NewPerson, useLeft } from "@/components/app/creators/find-new";
import { findPeople } from "@/components/app/creators/find-people";
import { CreatorCard, CreatorTable, type RowActions } from "@/components/app/creators/find-row";
import { useSaved } from "@/components/app/creators/saved-data";
import { SaveCreator } from "@/components/app/save-creator";
import { chip, FilterChip, MultiChip } from "@/components/discover/filter-chip";
import { SelectionBar } from "@/components/discover/selection-bar";
import { MobileTool } from "@/components/shell/mobile-bar";
import { CreatorsTabs } from "@/components/shell/section-tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { api, csvUrl, type SearchQuery } from "@/lib/api";
import { download, toCsv } from "@/lib/csv";
import { qk, useAllCreators, useNiches } from "@/lib/queries";
import type { CreatorRow } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

const PAGE = 24;

function useSettled<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export function FindView() {
  const path = usePathname(), sp = useSearchParams(), canEdit = useCanEdit();
  const [f, setF] = useState<Filters>(() => fromAddress(sp));
  const set = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const typed = useSettled(f.q.trim(), 220), now = useMemo(() => ({ ...f, q: typed }), [f, typed]);
  const [more, setMore] = useState(false), [choosing, setChoosing] = useState(false), [picked, setPicked] = useState<Set<string>>(new Set());
  const [save, setSave] = useState<string[]>([]), [camp, setCamp] = useState<string[]>([]), [sheet, setSheet] = useState<"save" | "camp" | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const topics = useNiches().data || [], saved = useSaved(), { words: left } = useLeft();
  const mine = useMemo(() => new Set(saved.people.map((p) => p.username)), [saved.people]);

  /* ---------- the address follows the search ---------- */
  const panel = sp.get("add") === "1" ? "add" : sp.get("like") === "1" ? "like" : null;
  useEffect(() => {
    const p = toAddress(now);
    if (panel) p.set(panel, "1");
    const to = p.toString();
    if (to !== new URLSearchParams(location.search).toString()) window.history.replaceState(null, "", path + (to ? "?" + to : ""));
  }, [now, panel, path, sp]);
  const show = (p: "add" | "like" | null) => { const a = toAddress(now); if (p) a.set(p, "1"); window.history.replaceState(null, "", path + (a.size ? "?" + a : "")); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName || "")) { e.preventDefault(); box.current?.focus(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  /* ---------- who to show ---------- */
  const query = toQuery(now), ask = (x: SearchQuery) => ({ queryKey: qk.creators(x), queryFn: () => api.creators(x), staleTime: 60_000 });
  const res = useQuery({ ...ask(query), placeholderData: keepPreviousData }), all = useAllCreators(), everyone = all.data?.results;
  // With a filter on, the answer mixes it with the words. This one says what the words alone mean; without a filter it is the same answer.
  const words = useQuery({ ...ask(toQuery({ ...NONE, q: typed })), enabled: !!typed });
  const fresh = useMemo(() => ({ key: JSON.stringify(toQuery(now)), narrowed: !!typed || anyFilter(now), ...findPeople({ typed, f: now, got: res.data?.results || [], used: res.data?.filters, read: words.data?.filters, everyone }) }), [typed, now, res.data, words.data, everyone]);
  // While the next answer is on its way, the last one stays on screen.
  const settled = !res.isPending && !res.isPlaceholderData && !(typed && (words.isPending || all.isPending)), [last, setLast] = useState<typeof fresh | null>(null);
  if (settled && !res.isError && last !== fresh) setLast(fresh);
  const shown = settled ? fresh : last, rows = shown?.rows || [], line = shown?.line, waits = cn("transition-opacity", !settled && "opacity-60 delay-300");
  const unknown = canEdit ? shown?.unknown : null, hint = canEdit && !shown?.one, filtered = anyFilter(f);
  const empty = !!everyone && !everyone.length;
  const clear = () => setF({ ...NONE, sort: f.sort, dir: f.dir });
  const chosen = rows.filter((r) => picked.has(r.username));
  const open = (what: "save" | "camp", users: string[]) => { if (what === "save") setSave(users); else setCamp(users); setSheet(what); };
  const actions: RowActions = {
    canEdit, saved: (u) => mine.has(u), onSave: (u) => open("save", [u]), onCampaign: (u) => open("camp", [u]), picked,
    onPick: (us, on) => setPicked((s) => { const n = new Set(s); us.forEach((u) => (on ? n.add(u) : n.delete(u))); return n; }),
  };

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(btn.icon, "text-ink max-md:-mr-3 md:border md:border-line-strong md:bg-card")} aria-label="More"><Ellipsis /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {canEdit && <DropdownMenuItem className="md:hidden" onClick={() => show("add")}>Add many at once</DropdownMenuItem>}
        <DropdownMenuItem onClick={() => show("like")}>Like the ones you saved</DropdownMenuItem>
        <DropdownMenuItem className="md:hidden" onClick={() => { setChoosing(!choosing); setPicked(new Set()); }}>{choosing ? "Stop choosing" : "Choose several"}</DropdownMenuItem>
        {/* The server does not look for names, so after typing the file is made from the people on screen. */}
        {typed ? <DropdownMenuItem disabled={!rows.length} onClick={() => download("creators.csv", toCsv(rows))}>Download as a spreadsheet</DropdownMenuItem>
          : <DropdownMenuItem render={<a href={csvUrl({ ...query, name: "flowingo-creators" })} />}>Download as a spreadsheet</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <>
      <PageHeader title="Creators" className="md:min-h-11">
        <div className="hidden items-center gap-2.5 md:flex">{menu}{canEdit && <button type="button" className={btn.secondary} onClick={() => show("add")}><Plus aria-hidden />Add many at once</button>}</div>
      </PageHeader>
      <MobileTool>{menu}</MobileTool>
      <CreatorsTabs />

      {empty ? (
        <>
          <Empty className="[&>div]:text-balance" title="Type the @name of a creator you like" icon={AtSign} action={canEdit && <NameForm className="w-full max-w-lg" />}>
            {canEdit ? "You see their followers, usual views, usual price and the risk of fake followers. Then you compare, save and invite them" : "Nobody has added a creator yet. Someone in your team who can write does that here"}
          </Empty>
          {canEdit && <p className="mt-4 text-center"><button type="button" className={btn.ghost} onClick={() => show("add")}>Add many at once</button></p>}
        </>
      ) : (
        <div>
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3">
            <label className="relative block min-w-0 flex-1"><span className="sr-only">Search creators</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-2" aria-hidden />
              <input ref={box} type="text" role="searchbox" className={cn(field, "pl-11 pr-12")} value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Name, topic, city or @name" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
              {f.q && <button type="button" aria-label="Clear the search" onClick={() => { set({ q: "" }); box.current?.focus(); }} className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"><X className="size-5" /></button>}
            </label>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filters">
              <FilterChip label="Size" any="Any size" value={f.size} options={SIZE} onChange={(size) => set({ size })} />
              <FilterChip label="City" any="Any city" value={f.tier} options={TIER} onChange={(tier) => set({ tier })} hint="For one city, type its name in the search" />
              <MultiChip label="Topic" any="Any topic" values={f.niches} options={topics} onChange={(niches) => set({ niches })} />
              <button type="button" className={chip(inMore(f) > 0)} aria-label={`More filters${inMore(f) ? `, ${inMore(f)} on` : ""}`} onClick={() => setMore(true)}><span>More<span className="max-lg:hidden"> filters</span></span>{inMore(f) > 0 && <span className="tnum">{inMore(f)}</span>}</button>
              {filtered && <button type="button" className={cn(btn.ghost, "rounded-full max-md:hidden")} onClick={clear}>Clear</button>}
            </div>
          </div>

          {unknown && <GetPerson key={unknown} name={unknown} className="mt-3" />}
          {/* On phones only when something narrows the list. */}
          <div className={cn("mt-3 flex items-baseline gap-4 text-ui text-muted-foreground", waits, !line && !hint ? "sr-only" : !(line && shown?.narrowed) && "max-md:sr-only")}>
            <p aria-live="polite">{!shown ? "Loading" : <>{line}{hint && <span className="max-md:hidden">{line && ". "}Type an @name to get a new one{left && `, ${left}`}</span>}</>}</p>
            {filtered && line && <button type="button" onClick={clear} className="hit rounded-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring md:hidden">Clear</button>}
          </div>

          {res.isError && <ErrorNote what="your creators" error={res.error} onRetry={() => res.refetch()} retrying={res.isFetching} bare={!!res.data} className="mt-3" />}
          {canEdit && saved.error && !res.isError && <p role="alert" className="mt-3 text-ui text-warn">We could not load your lists, so nobody shows as saved. <button type="button" onClick={saved.retry} className="hit rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">Try again</button></p>}
          {!shown ? <Loading /> : rows.length > 0 ? (
            <div aria-busy={!settled} className={waits}>
              <Results key={shown.key} rows={rows} f={f} a={actions} choosing={choosing} onSort={(k: SortKey) => set(f.sort === k ? { dir: f.dir === "desc" ? "asc" : "desc" } : { sort: k, dir: "desc" })} ask={canEdit && !unknown} /></div>
          ) : !res.isError && !unknown && (
            <Empty className="mt-3" title="Nobody you know fits" action={<button type="button" className={btn.secondary} onClick={clear}>Clear the search and filters</button>}>{shown.says && `We looked for creators ${shown.says}. `}{canEdit ? "Try fewer words or filters, or type an @name to get somebody new" : "Try other words or fewer filters"}</Empty>
          )}
          <SelectionBar rows={chosen} canEdit={canEdit} onSave={() => open("save", chosen.map((r) => r.username))} onCampaign={() => open("camp", chosen.map((r) => r.username))} onClear={() => { setPicked(new Set()); setChoosing(false); }} />
          {shown && !res.isError && !typed && !filtered && <Alike canEdit={canEdit} onAll={() => show("like")} />}
        </div>
      )}

      <MoreFilters open={more} onClose={() => setMore(false)} f={f} set={set} found={!settled ? "Show them" : rows.length ? `Show ${plural(rows.length, "creator")}` : "Nobody fits"} />
      <AddMany open={panel === "add" && canEdit} onClose={() => show(null)} onSave={(us) => open("save", us)} />
      <AlikeSheet open={panel === "like"} onClose={() => show(null)} canEdit={canEdit} />
      <SaveCreator open={sheet === "save"} onClose={() => setSheet(null)} usernames={save} />
      <AddToCampaign open={sheet === "camp"} onClose={() => setSheet(null)} usernames={camp} />
    </>
  );
}

function Results({ rows, f, a, choosing, onSort, ask }: { rows: CreatorRow[]; f: Filters; a: RowActions; choosing: boolean; onSort: (k: SortKey) => void; ask: boolean }) {
  const [n, setN] = useState(PAGE), shown = rows.slice(0, n), rest = rows.length - shown.length;
  return (
    <div className="mt-3">
      <ul className="space-y-2.5 md:hidden">
        {shown.slice(0, 2).map((r) => <CreatorCard key={r.username} r={r} a={a} sort={f.sort} choosing={choosing} />)}
        {ask && !choosing && <li><NewPerson /></li>}
        {shown.slice(2).map((r) => <CreatorCard key={r.username} r={r} a={a} sort={f.sort} choosing={choosing} />)}
      </ul>
      <div className="max-md:hidden"><CreatorTable rows={shown} a={a} f={f} onSort={onSort} /></div>
      {rest > 0 && <div className="mt-4 text-center"><button type="button" className={btn.secondary} onClick={() => setN(n + PAGE)}>Show {Math.min(PAGE, rest)} more of {rest}</button></div>}
    </div>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading" className="mt-3">
      <div className="space-y-2.5 md:hidden">{[0, 1, 2, 3].map((i) => <div key={i} className="card-surface rounded-2xl p-3.5"><div className="flex items-center gap-3"><div className="size-12 rounded-full bg-soft" /><div className="space-y-2"><div className="h-4.5 w-36 rounded bg-soft" /><div className="h-3.5 w-24 rounded bg-soft" /></div></div><div className="mt-4 h-9 rounded-lg bg-soft" /></div>)}</div>
      <div className="card-surface divide-y divide-line rounded-2xl px-5 max-md:hidden">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="flex h-17 items-center gap-3"><div className="size-10 rounded-full bg-soft" /><div className="h-4.5 w-44 rounded bg-soft" /><div className="ml-auto h-4.5 w-1/2 rounded bg-soft" /></div>)}</div>
    </div>
  );
}
