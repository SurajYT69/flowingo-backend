"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Plus, Search, Sparkles } from "lucide-react";
import { PageHeader, Stat } from "@/components/ui/page-header";
import { FilterChip, MultiChip } from "@/components/discover/filter-chip";
import { CreatorRows, type SortKey } from "@/components/discover/creator-rows";
import { SelectionBar } from "@/components/discover/selection-bar";
import { ErrorNote, btn } from "@/components/ui/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { InfoTip } from "@/components/ui/tooltip";
import { api, csvUrl, type SearchQuery } from "@/lib/api";
import { qk, useNiches } from "@/lib/queries";
import type { CreatorRow, SearchFilters } from "@/lib/types";
import { MIN_RELIABLE, cap, compact, inr, lakh, median, pct } from "@/lib/format";

const SIZE = [
  { value: "1000-10000", label: "Nano · 1K–10K" },
  { value: "10000-100000", label: "Micro · 10K–100K" },
  { value: "100000-1000000", label: "Mid · 100K–1M" },
  { value: "1000000-", label: "Mega · 1M+" },
];
const ER = [
  { value: "1", label: "1%+ eng. on followers" },
  { value: "2", label: "2%+ eng. on followers" },
  { value: "3", label: "3%+ eng. on followers" },
  { value: "5", label: "5%+ eng. on followers" },
];
const RISK = [
  { value: "low", label: "Low risk only" },
  { value: "medium", label: "Low or medium risk" },
];
const LANG = ["english", "hinglish", "hindi/marathi", "tamil", "telugu", "bengali", "gujarati", "punjabi", "kannada", "malayalam"].map((v) => ({ value: v, label: cap(v) }));
const TIER = [
  { value: "tier-1", label: "Metro · tier 1" },
  { value: "tier-2/3", label: "Tier 2 and 3" },
];

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

const sortVal = (r: CreatorRow, k: SortKey) => (k === "cost" ? r.cost?.low : r[k]) ?? -Infinity;

/** What the Hinglish parser understood, in plain words. */
function readAs(f: SearchFilters | undefined) {
  if (!f) return [];
  const bits: string[] = [];
  if (f.niches?.length) bits.push(f.niches.map(cap).join(", "));
  if (f.cities?.length) bits.push(f.cities.map(cap).join(", "));
  if (f.min_followers && f.max_followers) bits.push(`${compact(f.min_followers)}–${compact(f.max_followers)} followers`);
  else if (f.min_followers) bits.push(`${compact(f.min_followers)}+ followers`);
  else if (f.max_followers) bits.push(`under ${compact(f.max_followers)} followers`);
  if (f.min_er) bits.push(`${pct(f.min_er)}+ engagement on followers`);
  if (f.languages?.length) bits.push(f.languages.map(cap).join(", "));
  if (f.city_tier) bits.push("tier 2 and 3 cities");
  if (f.max_risk) bits.push("low risk");
  if (f.brands?.length) bits.push("tagged " + f.brands.map((b) => "@" + b).join(", "));
  return bits;
}

export default function Discover() {
  const [q, setQ] = useState("");
  const [size, setSize] = useState("");
  const [er, setEr] = useState("");
  const [risk, setRisk] = useState("");
  const [lang, setLang] = useState("");
  const [tier, setTier] = useState("");
  const [niches, setNiches] = useState<string[]>([]);
  const [sort, setSort] = useState<SortKey>("followers");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const input = useRef<HTMLInputElement>(null);
  const allNiches = useNiches();

  const dq = useDebounced(q, 220);
  const query: SearchQuery = { q: dq.trim(), size, minEr: er, risk, lang, tier, niches };
  const res = useQuery({ queryKey: qk.creators(query), queryFn: () => api.creators(query), placeholderData: keepPreviousData });

  const rows = useMemo(() => {
    const d = dir === "asc" ? 1 : -1;
    return [...(res.data?.results || [])].sort((a, b) => {
      if (sort === "er_median") {
        const ra = +(a.followers >= MIN_RELIABLE);
        const rb = +(b.followers >= MIN_RELIABLE);
        if (ra !== rb) return rb - ra;
      }
      const av = sortVal(a, sort);
      const bv = sortVal(b, sort);
      return (av > bv ? 1 : av < bv ? -1 : 0) * d;
    });
  }, [res.data, sort, dir]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName || "")) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const stats = useMemo(() => {
    const withRisk = rows.filter((r) => r.risk?.band && r.risk.band !== "unknown");
    const ok = rows.filter((r) => r.followers >= MIN_RELIABLE);
    const lowRisk = withRisk.filter((r) => r.risk?.band === "low").length;
    const notChecked = rows.length - withRisk.length;
    const costRows = rows.filter((r) => r.cost && !r.cost.small);
    const medLow = median(costRows.map((r) => r.cost!.low));
    const medHigh = median(costRows.map((r) => r.cost!.high));
    return {
      n: rows.length,
      er: median(ok.map((r) => r.er_median)),
      lowRisk,
      withRisk: withRisk.length,
      notChecked,
      medLow,
      medHigh,
    };
  }, [rows]);

  const initialLoading = res.isPending && !res.data;
  const anyFilter = !!(q || size || er || risk || lang || tier || niches.length);
  const bits = dq.trim() ? readAs(res.data?.filters) : [];
  const picked = rows.filter((r) => selected.has(r.username));

  return (
    <>
      <PageHeader title="Discover creators">
        <Link href="/suggestions/" className={btn.secondary}><Sparkles aria-hidden />Suggestions</Link>
        <Link href="/add/" className={btn.primary}><Plus aria-hidden />Add creators</Link>
        <a href={csvUrl({ q: dq.trim(), name: "flowingo-search" })} className={btn.ghost}><Download aria-hidden />Export CSV</a>
      </PageHeader>

      <label className="group relative flex h-14 items-center gap-3 rounded-xl bg-card px-5 shadow-[0_0_0_1px_var(--line-strong),0_2px_12px_-4px_rgb(0_0_0/.08)] transition-shadow duration-200 focus-within:shadow-[0_0_0_1px_var(--ink),0_8px_28px_-8px_rgb(0_0_0/.16)]">
        <Search className="size-[18px] text-muted-foreground" aria-hidden />
        <span className="sr-only">Search creators</span>
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
          autoComplete="off"
          placeholder="Food creators in Delhi, 50k se zyada followers, 2%+ engagement"
          className="h-full min-w-0 flex-1 bg-transparent text-lead text-ink outline-none placeholder:text-faint"
        />
        {res.isFetching && <span className="size-3.5 animate-spin rounded-full border-[1.5px] border-line-strong border-t-ink" aria-label="Searching" />}
        <kbd className="hidden rounded-sm border border-line bg-soft px-1.5 font-mono text-micro leading-[18px] text-muted-foreground sm:block">/</kbd>
      </label>
      <p className="mt-2.5 min-h-5 px-1 text-ui text-muted-foreground" aria-live="polite">
        {dq.trim() ? (bits.length ? <>Reading this as <span className="font-medium text-ink">{bits.join(" · ")}</span></> : "No filters found in that sentence, showing name and bio matches") : null}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <FilterChip label="Size" value={size} options={SIZE} onChange={setSize} />
        <FilterChip label="Engagement on followers" value={er} options={ER} onChange={setEr} />
        <FilterChip label="Risk" value={risk} options={RISK} onChange={setRisk} />
        <FilterChip label="Language" value={lang} options={LANG} onChange={setLang} />
        <FilterChip label="City" value={tier} options={TIER} onChange={setTier} />
        <MultiChip label="Niche" values={niches} options={allNiches.data || []} onChange={setNiches} />
        {anyFilter && (
          <button
            type="button"
            onClick={() => { setQ(""); setSize(""); setEr(""); setRisk(""); setLang(""); setTier(""); setNiches([]); }}
            className="ml-1 h-8 rounded-full px-2 text-ui text-muted-foreground underline-offset-4 hover:text-ink hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      <section aria-label="Summary" className="mt-8 grid grid-cols-2 gap-6 md:grid-cols-4">
        <Stat
          label="Creators"
          value={initialLoading ? <Skeleton className="mt-1 h-6 w-16" /> : stats.n}
          hint={initialLoading ? undefined : anyFilter ? "Matching your search" : "Saved in database"}
        />
        <Stat
          label="Median engagement on followers"
          value={initialLoading ? <Skeleton className="mt-1 h-6 w-16" /> : pct(stats.er)}
          hint="Accounts over 1K followers"
        />
        <Stat
          label={
            <span className="inline-flex items-center gap-1">
              Low risk
              {!initialLoading && (
                <InfoTip>
                  {stats.withRisk ? `${stats.lowRisk} of ${stats.withRisk} with data` : "No risk data yet"}
                </InfoTip>
              )}
            </span>
          }
          value={initialLoading ? <Skeleton className="mt-1 h-6 w-20" /> : stats.withRisk ? `${stats.lowRisk} of ${stats.withRisk}` : "–"}
          hint={initialLoading ? undefined : stats.notChecked > 0 ? `${stats.notChecked} not checked` : "With data"}
        />
        <Stat
          label="Median cost per reel"
          value={initialLoading ? <Skeleton className="mt-1 h-6 w-24" /> : stats.medLow != null && stats.medHigh != null ? `${inr(stats.medLow)}–${lakh(stats.medHigh)}` : "–"}
          hint="Before agency fee"
        />
      </section>

      <div className="mt-8">
        {res.isError ? <ErrorNote error={res.error} /> : (
          <CreatorRows
            rows={rows}
            loading={res.isPending}
            sort={sort}
            dir={dir}
            onSort={(k) => { if (k === sort) setDir(dir === "desc" ? "asc" : "desc"); else { setSort(k); setDir("desc"); } }}
            selected={selected}
            onSelect={(u, on) => setSelected((s) => { const n = new Set(s); if (on) n.add(u); else n.delete(u); return n; })}
          />
        )}
      </div>

      <SelectionBar rows={picked} onClear={() => setSelected(new Set())} />
    </>
  );
}
