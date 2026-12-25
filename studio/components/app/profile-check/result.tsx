"use client";
/* The answer of a check: the score on cobalt, what to fix, then (folded) what is already good and where the advice comes from. */
import { Check } from "lucide-react";
import { Card } from "@/components/ui/kit";
import { AREA, longDate, type AuditBrief, type AuditDetail, type AuditResult } from "@/lib/clients";
import { cn } from "@/lib/utils";
import { scored } from "./details";
import { PHONE, PointList, WIDE } from "./point-list";
import { doneText, goodOf, isPoint, pointsOf, pointText, type Point } from "./points";

/** "23 December". */
export const dayMonth = (at: string) => longDate(at).replace(/ \d{4}$/, "");
/** When the check before this one was: "November", or the day when it was in the same month. */
function since(was: string, at: string) {
  const a = new Date(was), b = new Date(at), sameYear = a.getFullYear() === b.getFullYear();
  if (sameYear && a.getMonth() === b.getMonth()) return dayMonth(was);
  return a.toLocaleDateString("en-IN", { month: "long", year: sameYear ? undefined : "numeric" });
}

export function Result({ d, r, run, idx, texts, own, ig, canEdit, all, onAll, onBio }: { d: AuditDetail; r: AuditResult | null; run: AuditBrief; idx: number; texts: string[]; own: boolean; ig?: string; canEdit: boolean; all: boolean; onAll: () => void; onBio: () => void }) {
  // Of older checks only the text of each point was kept.
  const points: Point[] = r ? pointsOf(r, own) : texts.filter(isPoint).map((t) => ({ key: t, text: t, urgent: false, title: pointText(t, own), why: null, source: null, act: null, send: t }));
  const latest = idx === 0, good = r ? goodOf(r, own) : [], sources = points.filter((p) => p.source), fixed = latest ? d.since_last?.fixed || [] : [], before = d.runs[idx + 1];
  const n = points.length, extra = (seen: number) => n - Math.min(n, seen);
  const todo = !n ? "Nothing to fix" : `${n} ${n === 1 ? "thing" : "things"} to fix`, urgent = points.filter((p) => p.urgent).length;
  const tail = (seen: number, rest: string) => (extra(seen) ? `Show ${extra(seen)} more, ${rest}` : `See ${rest}`);
  return (
    <div className="grid grid-cols-1 gap-3 md:gap-5 xl:grid-cols-[320px_minmax(0,1fr)] xl:items-start">
      <section className="cobalt-hero rounded-2xl px-5 py-4 md:grid md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] md:items-center md:gap-x-8 md:p-6 xl:block">
        <div className="flex items-start justify-between gap-4 md:block">
          <div>
            <h2 className="text-ui text-white/85">{own ? "Your profile score" : "Profile score"}</h2>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-ui text-white/85 md:mt-1 md:block"><span className="text-h1 font-semibold tracking-[-0.03em] text-white tnum md:block md:text-score">{run.score ?? "–"}</span><Change now={run} was={before} /></p>
          </div>
          <div className="text-right md:hidden"><p className="text-title font-semibold tracking-[-0.02em] text-white">{todo}</p>{urgent > 0 && <p className="mt-0.5 text-ui text-white/85">{urgent === n ? (n === 1 ? "It matters" : "All of them matter") : `${urgent} ${urgent === 1 ? "matters" : "matter"} most`}</p>}</div>
        </div>
        <ul className="hidden space-y-3.5 md:block xl:mt-7">
          {scored(r?.section_scores || run.sections).map(([k, v]) => (
            <li key={k}><p className="flex justify-between gap-3 text-ui text-white"><span>{AREA[k] || k}</span><span className="tnum">{v}</span></p><p aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/22"><span className="block h-full rounded-full bg-white" style={{ width: `${v}%` }} /></p></li>
          ))}
        </ul>
      </section>

      <div className="min-w-0">
        <h2 className="mb-3 text-title font-semibold tracking-[-0.02em] text-ink max-md:sr-only">{todo}{n > 1 && ", most useful first"}</h2>
        {n ? <PointList points={points} fresh={latest ? d.since_last?.new : undefined} all={all} acts={latest && !!r} own={own} ig={ig} canEdit={canEdit} onBio={onBio} /> : <Card className="rounded-2xl"><p className="text-body text-muted-foreground">Every part of the check passed. Look again next month</p></Card>}
        {!r && <p className="mt-3 text-ui text-muted-foreground">Only the summary of this older check was kept. Check again for the posts, the reasons and the PDF</p>}
        {(r || extra(PHONE) > 0) && (
          <button type="button" aria-expanded={all} onClick={onAll} className={cn("mt-1.5 min-h-12 w-full py-2.5 text-center text-body font-medium text-brand outline-none hover:underline focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring md:mt-2 md:w-auto md:text-left md:text-ui", !r && !extra(WIDE) && "md:hidden")}>
            {all ? "Show less" : !r ? <><span className="md:hidden">Show {extra(PHONE)} more</span><span className="max-md:hidden">Show {extra(WIDE)} more</span></> : <><span className="md:hidden">{tail(PHONE, extra(PHONE) ? "and what is already good" : "what is already good")}</span><span className="max-md:hidden">{tail(WIDE, "what is already good, and where this advice comes from")}</span></>}
          </button>
        )}
        {all && r && (
          <div className="mb-3 mt-1 space-y-3">
            <Card title="What is already good" className="rounded-2xl">{good.length ? <ul className="space-y-3">{good.map((g) => <Good key={g.title} title={g.title} why={g.why} />)}</ul> : <p className="text-body text-muted-foreground">Nothing passed yet. Start with the first point above</p>}</Card>
            {sources.length > 0 && <Card title="Where this advice comes from" className="rounded-2xl"><dl className="space-y-3.5">{sources.map((p) => <div key={p.key}><dt className="text-body font-medium text-ink">{p.title}</dt><dd className="mt-0.5 break-words text-ui text-muted-foreground">{p.source}</dd></div>)}</dl></Card>}
          </div>
        )}
        {fixed.length > 0 && before && <Card title={`Fixed since ${since(before.at, run.at)}`} className="mt-1.5 rounded-2xl"><ul className="space-y-3">{fixed.map((t) => <Good key={t} title={doneText(t, own)} />)}</ul></Card>}
      </div>
    </div>
  );
}

const Good = ({ title, why }: { title: string; why?: string }) => <li className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-good" aria-hidden /><div className="min-w-0"><p className="break-words text-body text-ink">{title}</p>{why && <p className="text-ui text-muted-foreground">{why}</p>}</div></li>;

/** "of 100, up 7 since November". The date only where there is room for it. */
function Change({ now, was }: { now: AuditBrief; was?: AuditBrief }) {
  if (now.score == null) return <span>No score</span>;
  if (was?.score == null) return <span>of 100</span>;
  const diff = now.score - was.score;
  return <span className="tnum">of 100, {diff ? `${diff > 0 ? "up" : "down"} ${Math.abs(diff)}` : "no change"}<span className="max-md:hidden"> since {since(was.at, now.at)}</span></span>;
}
