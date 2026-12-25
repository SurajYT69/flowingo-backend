// Who stands in Find for the typed words and the filters, and how the line above them reads.
import { plural } from "@/components/app/creators/campaign-words";
import { anyFilter, type Filters } from "@/components/app/creators/find-filters";
import { cityNames, readName } from "@/components/app/creators/person-words";
import { cap, compact, MIN_RELIABLE, pct } from "@/lib/format";
import type { CreatorRow, SearchFilters } from "@/lib/types";

const TIER: Record<string, string> = { "tier-1": "big cities", "tier-2/3": "smaller cities" }, RISK: Record<string, string> = { low: "low risk", medium: "low or some risk" };
/** What the server read in the typed words: "for Food in Kochi with over 50K followers who tagged @kadakcafe". Null when it read nothing in them: then the words are a name.
    `used`: the same with the filter buttons on top. A button wins over the words, so its value is the one to say. */
function readAs(read: SearchFilters = {}, used: SearchFilters = read): string | null {
  const list = (words: string, all: (string | false | 0 | undefined)[]) => { const xs = all.filter(Boolean); return xs.length ? `${words} ${xs.join(", ")}` : ""; };
  const { min_followers: min, max_followers: max } = used, size = (read.min_followers || read.max_followers) && (min && max ? `${compact(min)} to ${compact(max)} followers` : min ? `over ${compact(min)} followers` : max && `under ${compact(max)} followers`);
  return [
    read.niches?.length && list("for", (used.niches || []).map(cap)),
    list("in", [...cityNames(read.cities || []), read.city_tier && TIER[used.city_tier || ""]]),
    read.languages?.length && list("speaking", (used.languages || []).map((l) => l.split("/").map(cap).join(" or "))),
    list("with", [size, read.min_er && `${pct(used.min_er, 0)} engagement or more`, read.max_risk && `${RISK[used.max_risk || ""] || "any risk"} of fake followers`]),
    read.brands?.length && `who tagged ${read.brands.map((b) => "@" + b).join(" or ")}`,
  ].filter(Boolean).join(" ") || null;
}

const flat = (s: string) => " " + s.toLowerCase().replace(/[\s._]+/g, " ").trim();
/** A word of their name or @name starts like this: "tara" is Tara Menon and tara.eats, "food" is not dev.streetfood. */
const isCalled = (r: CreatorRow, typed: string) => (flat(r.name || "") + flat(r.username)).includes(flat(typed));
/** Every word stands somewhere in their name, topic, place or bio. */
function fits(r: CreatorRow, typed: string) {
  const text = [r.username, r.name, r.sub_niche, r.biography, ...(r.niches || []), ...(r.city?.tier1 || []), ...(r.city?.tier2 || [])].join(" ").toLowerCase();
  return typed.toLowerCase().split(/\s+/).every((w) => text.includes(w));
}
/** Followers from high to low, a price by its lower end. Blanks stand last, whatever the direction. */
function sorted(rows: CreatorRow[], { sort, dir }: Filters) {
  const of = (r: CreatorRow) => (sort === "cost" ? r.cost?.low : r[sort]) ?? null, d = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    // Under 1,000 followers a few likes swing engagement wildly: those stand below the others.
    if (sort === "er_median" && a.followers >= MIN_RELIABLE !== b.followers >= MIN_RELIABLE) return a.followers >= MIN_RELIABLE ? -1 : 1;
    const x = of(a), y = of(b);
    return x === y ? 0 : x === null ? 1 : y === null ? -1 : (x - y) * d;
  });
}
const join = (first: CreatorRow[], rest: CreatorRow[]) => [...first, ...rest.filter((r) => !first.some((x) => x.username === r.username))];

export interface Found {
  rows: CreatorRow[];
  /** "12 creators who tagged @kadakcafe". Null for nobody, and for one person who was asked for by @name. */
  line: string | null;
  /** How the server read the words, to explain why nobody fits. */
  says: string | null;
  /** An @name was asked for. `unknown`: nobody has looked it up yet. */
  one: boolean; unknown: string | null;
}

/** `got`: the server's answer to words and filters, `used` how it understood both, `read` how it understood the words alone. The server knows topics, cities, sizes and brands, but never looks for names, so names are found here.
    Where it read something its whole answer stands, and people who are called like the words only come on top. */
export function findPeople({ typed, f, got, used, read = used, everyone }: { typed: string; f: Filters; got: CreatorRow[]; used?: SearchFilters; read?: SearchFilters; everyone?: CreatorRow[] }): Found {
  const filtered = anyFilter(f), answer = sorted(got, f), says = typed ? readAs(read, used) : null, name = readName(typed);
  const found = (rows: CreatorRow[], words: string, unknown: string | null = null, line = `${plural(rows.length, "creator")} ${words}`): Found => ({ rows, says, unknown: everyone ? unknown : null, one: !!unknown, line: rows.length ? line : null });
  if (!typed) return found(answer, filtered ? "fit" : "you already know");

  // "@name" or a link is one person. The server reads an @name as a brand, so whoever tagged them comes along.
  if (name && /^@|instagram\.com\//i.test(typed)) {
    const person = everyone?.find((r) => r.username === name), taggers = read?.brands?.includes(name) ? answer : [];
    if (person) return { rows: join([person], taggers), says, one: true, unknown: null, line: taggers.length ? `@${name}, and ${plural(taggers.length, "creator")} who tagged them` : null };
    const near = sorted((everyone || []).filter((r) => r.username.startsWith(name)), f); // half a name
    return found(join(near, taggers), near.length || !says ? `for “@${name}”` : says, name);
  }

  const called = sorted((filtered ? got : everyone) || [], f).filter((r) => isCalled(r, typed));
  const rows = join(called, says === null ? answer.filter((r) => fits(r, typed)) : answer);
  // A dot or an underscore makes it an @name without the @. "1.5m" is a number.
  const handle = !!name && /[._]/.test(name) && !/^[\d.]+[a-z]*$/.test(name);
  return found(rows, says === null ? `for “${typed}”` : called.length && !says.toLowerCase().endsWith(" " + typed.toLowerCase()) ? `for “${typed}” or ${says}` : says,
    !called.length && (handle || (says === null && !rows.length && !filtered)) ? name : null);
}
