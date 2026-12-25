"use client";
/* What Find can filter by, how it stands in the address, and the panel with the filters that people use less often. */
import { chip, type Option } from "@/components/discover/filter-chip";
import { btn } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import type { SearchQuery } from "@/lib/api";
import { cap } from "@/lib/format";
import { cn } from "@/lib/utils";

export type SortKey = "followers" | "views_median" | "er_median" | "cost";
export interface Filters { q: string; size: string; tier: string; niches: string[]; er: string; risk: string; lang: string; sort: SortKey; dir: "asc" | "desc" }
export const NONE: Filters = { q: "", size: "", tier: "", niches: [], er: "", risk: "", lang: "", sort: "followers", dir: "desc" };

export const SIZE: Option[] = [["1000-10000", "1K to 10K"], ["10000-100000", "10K to 100K"], ["100000-1000000", "100K to 1M"], ["1000000-", "Over 1M"]].map(([value, short]) => ({ value, short, label: short + " followers" }));
export const TIER: Option[] = [{ value: "tier-1", label: "Big cities" }, { value: "tier-2/3", label: "Smaller cities" }];
const ER: Option[] = ["1", "2", "3", "5"].map((v) => ({ value: v, label: `${v}% or more` }));
const RISK: Option[] = [{ value: "low", label: "Low risk" }, { value: "medium", label: "Low or some risk" }];
const LANG: Option[] = ["english", "hinglish", "hindi/marathi", "tamil", "telugu", "bengali", "gujarati", "punjabi", "kannada", "malayalam"].map((v) => ({ value: v, label: v.split("/").map(cap).join(" or ") }));
export const SORTS: { value: SortKey; label: string }[] = [{ value: "followers", label: "Followers" }, { value: "views_median", label: "Usual views" }, { value: "er_median", label: "Engagement" }, { value: "cost", label: "Price" }];

/* ---------- in the address, so the way back and a shared link show the same people ---------- */
export function fromAddress(sp: { get: (k: string) => string | null }): Filters {
  const sort = SORTS.find((s) => s.value === sp.get("sort"))?.value;
  return { q: sp.get("q") || "", size: sp.get("size") || "", tier: sp.get("city") || "", niches: (sp.get("topic") || "").split(",").filter(Boolean), er: sp.get("er") || "", risk: sp.get("risk") || "", lang: sp.get("lang") || "", sort: sort || NONE.sort, dir: sp.get("dir") === "asc" ? "asc" : "desc" };
}
export function toAddress(f: Filters) {
  const p = new URLSearchParams();
  const put = (k: string, v: string) => { if (v) p.set(k, v); };
  put("q", f.q.trim()); put("size", f.size); put("city", f.tier); put("topic", f.niches.join(",")); put("er", f.er); put("risk", f.risk); put("lang", f.lang);
  if (f.sort !== NONE.sort) p.set("sort", f.sort);
  if (f.dir !== NONE.dir) p.set("dir", f.dir);
  return p;
}
/** Only what is set, so an untouched Find asks the same question as every other screen and shares its answer. */
export function toQuery(f: Filters): SearchQuery {
  return { ...(f.q.trim() && { q: f.q.trim() }), ...(f.size && { size: f.size }), ...(f.er && { minEr: f.er }), ...(f.risk && { risk: f.risk }), ...(f.lang && { lang: f.lang }), ...(f.tier && { tier: f.tier }), ...(f.niches.length > 0 && { niches: f.niches }) };
}
export const inMore = (f: Filters) => [f.er, f.risk, f.lang].filter(Boolean).length;
export const anyFilter = (f: Filters) => !!(f.size || f.tier || f.niches.length || inMore(f));

/* ---------- the panel behind "More" ---------- */
function Choice({ title, note, any = true, value, options, onChange }: { title: string; note?: string; any?: boolean; value: string; options: Option[]; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="text-lead font-medium text-ink">{title}</legend>
      {note && <p className="mt-0.5 text-ui text-muted-foreground">{note}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {[...(any ? [{ value: "", label: "Any" }] : []), ...options].map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} className={chip(o.value === value)} onClick={() => onChange(o.value)}>{o.label}</button>)}
      </div>
    </fieldset>
  );
}

export function MoreFilters({ open, onClose, f, set, found }: { open: boolean; onClose: () => void; f: Filters; set: (p: Partial<Filters>) => void; found: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="More filters" footer={<>
      <button type="button" className={cn(btn.secondary, btn.tall)} disabled={!inMore(f)} onClick={() => set({ er: "", risk: "", lang: "" })}>Clear</button>
      <button type="button" className={cn(btn.primary, "flex-1")} onClick={onClose}>{found}</button>
    </>}>
      <div className="space-y-7">
        <Choice title="Engagement on followers" note="Out of 100 followers, how many like or comment" value={f.er} options={ER} onChange={(er) => set({ er })} />
        <Choice title="Fake followers" note="A risk read from public numbers, not proof" value={f.risk} options={RISK} onChange={(risk) => set({ risk })} />
        <Choice title="Language" value={f.lang} options={LANG} onChange={(lang) => set({ lang })} />
        {/* From 1280 px on, the table has all its headings and is sorted by them. */}
        <div className="space-y-5 xl:hidden">
          <Choice any={false} title="Who comes first" value={f.sort} options={SORTS} onChange={(v) => set({ sort: v as SortKey })} />
          <Choice any={false} title="In which order" value={f.dir} options={[{ value: "desc", label: "High to low" }, { value: "asc", label: "Low to high" }]} onChange={(v) => set({ dir: v as Filters["dir"] })} />
        </div>
      </div>
    </Sheet>
  );
}
