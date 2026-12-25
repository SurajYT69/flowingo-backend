"use client";
/* "More numbers" of a profile check: older checks, the account beside others, its latest posts, what works, and the profile as it was read. */
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { CompareList, MetricSwitch } from "@/app/competitors/compare-list";
import type { Metric, Row } from "@/app/competitors/words";
import { btn, Card } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { AREA, hours, KIND, longDate, patternText, type AuditBrief, type AuditDetail, type AuditPost, type AuditResult } from "@/lib/clients";
import { compact, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const scored = (s: Record<string, number | null>) => Object.entries(s).filter((x): x is [string, number] => x[1] != null);
const FEW = 12; // older checks on screen before "Show more"
const count = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function Details({ id, d, r, run, own, onPick, onCompare }: { id: string; d: AuditDetail; r: AuditResult | null; run: AuditBrief; own: boolean; onPick: (id: number) => void; onCompare?: () => void }) {
  const rivals: Row[] = (r?.competitors || []).filter((c) => !c.error).map((c) => ({ username: c.username, own: false, followers: c.followers, er_median_pct: c.er_median_pct, views_median: c.reel_views_median, posts_per_week: c.posts_per_week }));
  const me: Row = { username: d.username, own: true, picture: r?.picture, followers: run.followers, er_median_pct: r?.engagement.er_median_pct ?? run.er_pct, views_median: run.views_median, posts_per_week: run.posts_per_week };
  const wf = r?.winning_formula, best = (r?.best_times_ist || []).filter((t) => t.posts > 1).slice(0, 3); // one post is luck, not a time
  const [every, setEvery] = useState(d.runs.indexOf(run) >= FEW), shown = every ? d.runs : d.runs.slice(0, FEW);
  const planned = Object.entries(r?.profile_plan?.fields || {}), odd = r?.crossposts?.possible || 0;
  return (
    <section id={id} aria-label="More numbers" className="mt-3 grid grid-cols-1 gap-3 md:mt-5 md:gap-5 xl:grid-cols-2 xl:items-start">
      <Card title="Older checks" className="rounded-2xl">
        <ul className="-my-1 divide-y divide-line">
          {shown.map((x) => (
            <li key={x.id}>
              <button type="button" disabled={x.id === run.id} onClick={() => onPick(x.id)} className="flex min-h-16 w-full items-center gap-3 py-2.5 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{longDate(x.at)}</span><span className="block text-ui text-muted-foreground tnum">{x.id === run.id ? "You are looking at it" : [x.followers != null && `${compact(x.followers)} followers`, `${count(x.problems, "thing")} to fix`].filter(Boolean).join(", ")}</span></span>
                <span className="text-lead font-semibold text-ink tnum">{x.score ?? "–"}</span>
                {x.id !== run.id && <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
        {d.runs.length > shown.length && <button type="button" className={cn(btn.ghost, "-ml-3 mt-1 text-brand hover:text-brand-ink")} onClick={() => setEvery(true)}>Show {d.runs.length - shown.length} more</button>}
        {d.runs.length < 2 && <p className="mt-2 text-ui text-muted-foreground">Check again next month to see what changed</p>}
      </Card>

      <Card title="Score by part" className="rounded-2xl md:hidden">
        <ul className="space-y-3">{scored(r?.section_scores || run.sections).map(([k, v]) => <li key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 text-body"><span className="text-ink">{AREA[k] || k}</span><span className="font-medium text-ink tnum">{v}</span><span aria-hidden className="col-span-2 h-2 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-faint/60" style={{ width: `${v}%` }} /></span></li>)}</ul>
      </Card>

      {r && (rivals.length > 0 ? <Beside rows={[me, ...rivals]} own={own} onCompare={onCompare} /> : onCompare && (
        <Card title="Beside other accounts" className="rounded-2xl">
          <p className="text-body text-muted-foreground">Name up to four accounts. The next check puts their numbers beside {own ? "yours" : "these"}</p>
          <button type="button" className={cn(btn.secondary, "mt-4")} onClick={onCompare}>Choose accounts</button>
        </Card>
      ))}

      {!!r?.posts?.length && <Posts posts={r.posts} line={r.engagement.benchmark_er_pct} basis={r.engagement.benchmark_basis} />}

      {(!!wf?.recipe?.length || best.length > 0) && (
        <Card title={own ? "What works for you" : "What works for them"} className="rounded-2xl">
          <div className="space-y-4">
            {!!wf?.recipe?.length && <Lines title="The best posts have in common" lines={wf.recipe.map(patternText)} />}
            {!!wf?.avoid?.length && <Lines title="The weakest posts have in common" lines={wf.avoid.map(patternText)} />}
            {best.length > 0 && <Lines title="Best times, Indian time" lines={best.map((t) => `${t.weekday}, ${hours(t.block_ist)} (${count(t.posts, "post")})`)} />}
          </div>
        </Card>
      )}

      {r && (
        <Card title="The profile we read" className="rounded-2xl">
          <dl className="space-y-3.5">
            <Field k="Name" v={r.profile.name} n={`${r.profile.name_chars} letters`} />
            <Field k="Bio" v={r.profile.biography} n={`${r.profile.bio_chars} of 150 letters`} />
            <Field k="Link" v={r.profile.website} />
          </dl>
          {planned.length > 0 && <p className="mt-4 border-t border-line pt-3 text-ui text-muted-foreground">Planned change: {planned.map(([k, v]) => `${k === "biography" ? "bio" : k === "website" ? "link" : k} ${v.applied ? "is live" : "is not live yet"}`).join(", ")}</p>}
        </Card>
      )}
      {odd > 0 && <Card title="Check these views" className="rounded-2xl"><p className="text-body text-ink-2">{odd === 1 ? "One reel has" : `${odd} reels have`} far more views per like than usual. Facebook views or ads can cause that. {own ? "Look at the reel’s Insights in Instagram before you quote the number" : "Ask for the reel’s Insights before you quote the number"}</p></Card>}
    </section>
  );
}

const Lines = ({ title, lines }: { title: string; lines: string[] }) => <div><h3 className="text-ui text-muted-foreground">{title}</h3><ul className="mt-1 space-y-1 text-body text-ink">{lines.map((x) => <li key={x}>{x}</li>)}</ul></div>;
const Field = ({ k, v, n }: { k: string; v: string | null; n?: string }) => (
  <div><dt className="flex justify-between gap-3 text-ui text-muted-foreground"><span>{k}</span>{n && v && <span className="tnum">{n}</span>}</dt><dd className={cn("mt-0.5 whitespace-pre-line break-words text-body", v ? "text-ink" : "text-muted-foreground")}>{v || "Empty"}</dd></div>
);

function Beside({ rows, own, onCompare }: { rows: Row[]; own: boolean; onCompare?: () => void }) {
  const [metric, setMetric] = useState<Metric>("er_median_pct");
  return (
    <Card title="Beside other accounts" aside={onCompare && <button type="button" className="hit font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring" onClick={onCompare}>Change</button>} className="min-w-0 rounded-2xl">
      <MetricSwitch value={metric} onChange={setMetric} metrics={["er_median_pct", "followers", "views_median", "posts_per_week"]} />
      <CompareList bare rows={rows} metric={metric} mark={own ? "You" : "This account"} />
    </Card>
  );
}

/** Every post of the check under a bar for its engagement on followers, newest first. On a phone you swipe through them. */
function Posts({ posts, line, basis }: { posts: AuditPost[]; line: number | null; basis: string }) {
  const top = Math.max(line || 0, ...posts.map((p) => p.er_pct || 0)) || 1;
  return (
    <Card title={`The last ${count(posts.length, "post")}`} aside="Newest first" className="rounded-2xl min-w-0 xl:col-span-2">
      <div role="group" aria-label="Engagement of each post" tabIndex={0} className="no-scrollbar -mx-4 overflow-x-auto px-4 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:mx-0 md:px-0">
        <ol className="relative flex w-max gap-1.5 md:w-auto">
          {line != null && <li aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-ink/50" style={{ top: 112 - (line / top) * 104 }} />}
          {posts.map((p) => {
            const name = `${KIND[p.kind] || "Post"}, ${shortDate(p.date)}: ${p.er_pct == null ? "no engagement number" : `${p.er_pct}% engagement on followers`}`;
            const body = <><span className="flex h-28 items-end"><span className={cn("block w-full rounded-t-[3px]", (p.er_pct || 0) >= (line || 0) ? "bg-brand" : "bg-faint/50")} style={{ height: Math.max(2, ((p.er_pct || 0) / top) * 104) }} /></span><Thumb src={p.thumb} kind={p.kind} className="mt-1.5 w-full" /><span className="mt-1 block text-center text-micro text-muted-foreground tnum">{p.er_pct ?? "–"}</span></>;
            return <li key={p.id} className="w-11 shrink-0 md:w-auto md:max-w-20 md:flex-1 md:shrink" title={name}>{p.url ? <a href={p.url} target="_blank" rel="noreferrer" aria-label={`${name}. Opens on Instagram`} className="block rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</a> : <><span className="sr-only">{name}</span><span aria-hidden>{body}</span></>}</li>;
          })}
        </ol>
      </div>
      <p className="mt-3 text-ui text-muted-foreground">Engagement on followers of each post, in %{line != null && `. The line is ${line}%, usual for ${/brand/i.test(basis) ? "brand accounts" : "accounts of this size"}`}</p>
    </Card>
  );
}
