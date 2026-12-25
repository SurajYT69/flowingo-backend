import { onDay } from "@/components/app/creators/campaign-words";
import { Fact } from "@/components/app/creators/person-rows";
import { RISK } from "@/components/app/creators/person-words";
import { compact, MIN_RELIABLE, pct } from "@/lib/format";
import type { Creator } from "@/lib/types";

/** The four numbers people choose by, each with what it means or why it is missing. */
export function Numbers({ c }: { c: Creator }) {
  const m = c.metrics, g = m.growth_30d, band = m.risk?.band || "unknown", why = (m.risk?.reasons || []).join(". ").replace(/\d{4}-\d\d-\d\d/g, onDay);
  const growth = g == null ? undefined : Math.abs(g) < 0.0005 ? "the same as 30 days ago" : `${g > 0 ? "up" : "down"} ${pct(Math.abs(g), 1)} in 30 days`;
  const engagement = m.er_median == null ? "Too few posts to say" : m.followers < MIN_RELIABLE ? "Under 1,000 followers, a few likes change this a lot" : m.likes_hidden ? "They hide their likes, so this is not the full picture" : "out of 100 followers, how many like or comment";
  return (
    <dl className="card-surface divide-y divide-line rounded-2xl px-4 py-1 md:px-5">
      <Fact label="Followers" note={growth} value={compact(m.followers)} />
      <Fact label="Usual views on a reel" note={m.views_median == null ? "No reels in their recent posts" : undefined} value={compact(m.views_median)} />
      <Fact label="Engagement on followers" note={engagement} value={pct(m.er_median, 1)} />
      <Fact label="Fake followers" note={band === "unknown" ? why || "Not enough public numbers to judge" : band === "low" ? "from public numbers, not proof" : `${why}${why && ". "}From public numbers, not proof`} value={RISK[band].word} className={band === "high" ? "text-bad" : band === "medium" ? "text-warn" : undefined} />
    </dl>
  );
}
