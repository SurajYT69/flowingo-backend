// One honest sentence about a period. Home and Results use the same words, so the two screens never tell different stories.
import { compact } from "./format";

export interface Story {
  title: string;                       // "More people saw you"
  big: string;                         // "48.2K people"
  change: string | null;               // "18% more"
  rest: string;                        // "than the 30 days before"
  dir: "up" | "down" | "same" | null;  // null: nothing to compare with
}

const WORDS = {
  people: { up: "More people saw you", down: "Fewer people saw you", same: "About as many people saw you", none: "People who saw you", one: "person", many: "people" },
  views: { up: "You were seen more often", down: "You were seen less often", same: "You were seen about as often", none: "How often you were seen", one: "view", many: "views" },
};

/**
 * `people` only for numbers where Instagram counts each person once (reach of a whole period). Months are sums of days: use `views`.
 * `than`: "than the 30 days before", "than in October". Below 100 a percentage shouts, so the plain difference is shown.
 */
export function story({ value, previous, unit, than }: { value: number | null | undefined; previous?: number | null; unit: "people" | "views"; than: string }): Story | null {
  if (value == null) return null;
  const w = WORDS[unit], big = `${compact(value)} ${value === 1 ? w.one : w.many}`;
  if (previous == null) return { title: w.none, big, change: null, rest: "Nothing to compare with yet", dir: null };
  const diff = value - previous, share = previous ? diff / previous : 1;
  if (previous < 100) {
    if (!diff) return { title: w.same, big, change: null, rest: `the same as${than.replace(/^than/, "")}`, dir: "same" };
    return { title: diff > 0 ? w.up : w.down, big, change: `${compact(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"}`, rest: than, dir: diff > 0 ? "up" : "down" };
  }
  const pct = Math.round(Math.abs(share) * 100);
  if (pct < 3) return { title: w.same, big, change: null, rest: `about the same as${than.replace(/^than/, "")}`, dir: "same" };
  return { title: diff > 0 ? w.up : w.down, big, change: `${pct.toLocaleString("en-IN")}% ${diff > 0 ? "more" : "fewer"}`, rest: than, dir: diff > 0 ? "up" : "down" };
}
