"use client";

import { Info, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import data from "@/data/sample-creators.json";
import { CreatorCard } from "@/components/ui/CreatorCard";
import { AnimatedList } from "@/components/ui/magic/AnimatedList";
import { NumberTicker } from "@/components/ui/magic/NumberTicker";
import type { Creator } from "@/lib/format";

const CREATORS = data as Creator[];
const uniq = (k: "niche" | "city" | "lang") => [...new Set(CREATORS.map((c) => c[k].toLowerCase()))];
const NICHES = uniq("niche");
const CITIES = uniq("city");
const LANGS = uniq("lang");
const SYNONYMS: Record<string, string> = {
  gym: "fitness", workout: "fitness", beauty: "skincare", makeup: "skincare", gadgets: "tech", style: "fashion",
  clothes: "fashion", decor: "home decor", gamer: "gaming", games: "gaming", khana: "food", foodie: "food",
  bangalore: "bengaluru", gurgaon: "gurugram", bombay: "mumbai",
};

const SUGGESTIONS = ["food creators in Jaipur", "skincare Bengaluru low risk", "Hinglish ₹15k ke andar", "fashion Surat"];
const CHIP_FILLS = ["bg-sun", "bg-mint", "bg-coral", "bg-sun"] as const;

/**
 * Tiny keyword parser for the demo. ponytail: word matching against the sample data only;
 * the real product uses its own Hinglish parser server-side.
 */
function search(raw: string): Creator[] {
  const q = ` ${raw.toLowerCase().replace(/(\d),(\d)/g, "$1$2").replace(/[^a-z0-9₹.\s-]/g, " ").replace(/\s+/g, " ").trim()} `;
  if (!q.trim()) return CREATORS;
  const has = (w: string) => q.includes(` ${w} `);
  const synonyms = Object.entries(SYNONYMS).filter(([k]) => has(k)).map(([, v]) => v);
  const hit = (list: string[]) => list.filter((w) => has(w) || synonyms.includes(w));

  const found = hit(NICHES);
  const niches = found.filter((n) => !found.some((m) => m !== n && m.includes(n))); // "street food" beats "food"
  const cities = hit(CITIES);
  const langs = hit(LANGS);
  // Any ₹ amount is a ceiling: "under ₹20k", "₹15k ke andar", "20k tak", "1.5 lakh".
  const m = q.match(/₹\s*(\d+(?:\.\d+)?)\s*(k|l|lakh)?\b|(\d+(?:\.\d+)?)\s*(k|l|lakh)\b/);
  const unit = m?.[2] ?? m?.[4];
  const budget = m ? parseFloat(m[1] ?? m[3]) * (unit === "k" ? 1e3 : unit ? 1e5 : 1) : 0;
  const lowRisk = /low risk|kam risk|no fake|safe/.test(q);

  if (!niches.length && !cities.length && !langs.length && !budget && !lowRisk) return [];
  return CREATORS.filter(
    (c) =>
      (!niches.length || niches.some((n) => c.niche.toLowerCase().includes(n))) &&
      (!cities.length || cities.includes(c.city.toLowerCase())) &&
      (!langs.length || langs.includes(c.lang.toLowerCase())) &&
      (!budget || c.costInr <= budget) &&
      (!lowRisk || c.risk === "low"),
  );
}

export function LiveDemo() {
  const [input, setInput] = useState(SUGGESTIONS[0]);
  const [query, setQuery] = useState(SUGGESTIONS[0]);
  const results = search(query);

  const run = (q: string) => {
    setInput(q);
    setQuery(q);
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setQuery(input);
  };

  return (
    <section id="demo" aria-labelledby="demo-title" className="section-y">
      <div className="container-x grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div>
          <h2 id="demo-title" className="text-4xl font-bold tracking-[-0.02em] sm:text-5xl">
            Try a search
          </h2>
          <p className="mt-4 max-w-md text-muted">
            Type what you need in plain words or Hinglish. Niche, city, language, budget and risk all count.
          </p>

          <form role="search" onSubmit={onSubmit} className="mt-8">
            <label htmlFor="demo-q" className="mb-2 block font-bold">
              Describe the creators you need
            </label>
            <div className="flex items-center gap-3 rounded-[18px] bg-white py-2 pr-2 pl-4 shadow-[var(--shadow-pop)] outline-violet focus-within:outline-3 focus-within:outline-offset-3">
              <Search aria-hidden size={22} strokeWidth={2} className="shrink-0 text-violet" />
              <input
                id="demo-q"
                type="search"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="fitness creators in Pune under ₹20k"
                autoComplete="off"
                enterKeyHint="search"
                style={{ outline: "none" }}
                className="min-w-0 flex-1 bg-transparent py-2 text-[17px] placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
              />
              <button type="submit" className="btn btn-primary shrink-0 px-5">
                Search
              </button>
            </div>
          </form>

          <p id="demo-try" className="mt-6 mb-2 text-sm text-muted">
            Or try one
          </p>
          <ul aria-labelledby="demo-try" className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s, i) => (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => run(s)}
                  aria-pressed={query === s}
                  className={`chip min-h-11 ${CHIP_FILLS[i]} transition-[transform,box-shadow] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
                    query === s ? "shadow-[inset_0_0_0_2px_var(--color-ink)]" : ""
                  }`}
                >
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-h-[520px] lg:min-h-[600px]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="flex items-baseline gap-2" aria-hidden>
              <NumberTicker value={results.length} className="font-display text-3xl font-bold" />
              <span className="font-bold">{results.length === 1 ? "match" : "matches"}</span>
            </p>
            <p className="sr-only" aria-live="polite">
              {results.length} {results.length === 1 ? "match" : "matches"}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <Info aria-hidden size={14} strokeWidth={2} className="shrink-0" />
              Sample data, not real creators
            </p>
          </div>

          {results.length ? (
            <AnimatedList className="mt-4 grid gap-3">
              {results.map((c, i) => (
                <CreatorCard key={c.handle} c={c} tone={i} />
              ))}
            </AnimatedList>
          ) : (
            <div className="mt-4 rounded-[16px] bg-white px-6 py-10 text-center shadow-[var(--shadow-card)]">
              <p>No sample creators match that. Try &lsquo;food Jaipur&rsquo; or clear filters.</p>
              <button type="button" onClick={() => run("")} className="btn btn-secondary mt-5">
                Clear filters
              </button>
            </div>
          )}

          <p className="mt-5 text-sm text-muted">
            Sample data, not real creators. The real search covers Instagram Business and Creator accounts through the
            official API.
          </p>
        </div>
      </div>
    </section>
  );
}
