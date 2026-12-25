"use client";
/* Their posts: four or more pictures at a glance, and behind a row the chart post by post with every number. */
import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { plural } from "@/components/app/creators/campaign-words";
import { LineChart } from "@/components/charts/line-chart";
import { Segment } from "@/components/ui/tabs";
import { Thumb } from "@/components/ui/thumb";
import { img } from "@/lib/api";
import { cap, compact, pct, shortDate } from "@/lib/format";
import type { Creator, Post } from "@/lib/types";
import { cn } from "@/lib/utils";

const kindOf = (k: string) => (k === "image" ? "Photo" : cap(k));
const link = "group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function LatestPosts({ c }: { c: Creator }) {
  const posts = (c.metrics.posts || []).slice(0, 6);
  return (
    <section aria-labelledby="latest">
      <h2 id="latest" className="mb-2.5 text-lead font-semibold tracking-[-0.012em] text-ink">Latest posts</h2>
      {!posts.length && <p className="text-body text-muted-foreground">Instagram gives us no posts for this account</p>}
      <ul className="grid grid-cols-4 gap-1.5 md:grid-cols-6 md:gap-3">
        {posts.map((p, i) => <li key={p.id} className={cn(i > 3 && "max-md:hidden")}><a href={p.url} target="_blank" rel="noreferrer" className={link} aria-label={`${kindOf(p.kind)} of ${shortDate(p.date)}, opens Instagram`}><Thumb src={p.thumb} kind={p.kind} className="w-full transition-opacity group-hover:opacity-90" /></a></li>)}
      </ul>
    </section>
  );
}

type Metric = "er" | "views" | "likes" | "comments";
const WORD: Record<Metric, string> = { er: "Engagement", views: "Views", likes: "Likes", comments: "Comments" };

export function PostByPost({ c }: { c: Creator }) {
  const m = c.metrics, [metric, setMetric] = useState<Metric>("er");
  const posts = useMemo(() => [...(m.posts || [])].sort((a, b) => a.date.localeCompare(b.date)), [m.posts]);
  const say = (n: number | null) => (n == null ? "–" : metric === "er" ? pct(n, 1) : compact(n));
  const has = posts.some((p) => p[metric] != null), young = posts.some((p) => p.age_h < 48);
  const best = posts.reduce<Post | null>((a, p) => ((p[metric] || 0) > (a?.[metric] || 0) ? p : a), null)?.id; // the highest of what the switch shows
  return (
    <>
      <Segment className="max-sm:flex max-sm:justify-between max-sm:[&_button]:px-2 max-[24rem]:[&_button]:px-1.5" items={(Object.keys(WORD) as Metric[]).filter((k) => k !== "views" || posts.some((p) => p.views != null)).map((k) => ({ value: k, label: WORD[k] }))} value={metric} onChange={setMetric} />
      <div className="mt-4">
        {has ? (
          <LineChart label={`${WORD[metric]} of each post, oldest to newest`} height={220} format={say} xFormat={(d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
            data={posts.map((p) => ({ x: new Date(p.date + "T12:00:00"), y: p[metric], id: p.id }))}
            pin={(pt) => { const p = posts.find((x) => x.id === pt.id); return p?.thumb ? img(p.thumb) : null; }}
            tip={(pt) => { const p = posts.find((x) => x.id === pt.id)!; return <PostTip p={p} value={say(pt.y)} best={p.id === best} />; }} />
        ) : <p className="py-6 text-body text-muted-foreground">Instagram gives no {WORD[metric].toLowerCase()} for these posts</p>}
      </div>
      <p className="mt-2 text-ui text-muted-foreground">{metric === "er" ? "Engagement on followers: likes and comments for 100 followers. " : ""}Tap a point to see the post{young ? ". Posts under 2 days old are still counting" : ""}</p>
      <ul className="mt-4 divide-y divide-line">
        {[...posts].reverse().map((p) => (
          <li key={p.id}><a href={p.url} target="_blank" rel="noreferrer" className={cn(link, "flex min-h-16 items-center gap-3 py-2")}>
            <Thumb src={p.thumb} kind={p.kind} className={cn(p.age_h < 48 && "opacity-60")} />
            <span className="min-w-0 flex-1"><span className="line-clamp-1 text-body text-ink group-hover:underline">{p.caption || "No caption"}</span>
              <span className="block text-ui text-muted-foreground">{kindOf(p.kind)}, {shortDate(p.date)}{p.sponsored && ", paid"}{p.age_h < 48 && ", still counting"}{p.id === best && <span className="ml-1.5 inline-flex items-center gap-1 text-ink"><Star className="size-3.5 fill-current" aria-hidden />Best</span>}</span></span>
            <span className="shrink-0 text-right text-body font-medium text-ink tnum">{say(p[metric])}</span>
          </a></li>
        ))}
      </ul>
      <h3 className="mt-5 text-ui font-medium text-ink-2">By type</h3>
      <ul className="mt-1 divide-y divide-line">
        {Object.entries(m.by_kind || {}).sort((a, b) => (b[1].er ?? 0) - (a[1].er ?? 0)).map(([k, v]) => (
          <li key={k} className="flex items-baseline justify-between gap-3 py-2.5 text-body"><span className="text-ink-2">{plural(v.posts, kindOf(k).toLowerCase())}</span>
            <span className="text-right text-ink tnum">{pct(v.er, 1)}<span className="text-muted-foreground"> engagement{v.views != null && `, ${compact(v.views)} views`}</span></span></li>
        ))}
      </ul>
      {m.er_avg != null && <p className="mt-2 text-ui text-muted-foreground">Usual means the middle post. The average is {pct(m.er_avg, 1)}, which one strong post can lift</p>}
    </>
  );
}

function PostTip({ p, value, best }: { p: Post; value: string; best: boolean }) {
  return (
    <div className="flex w-[174px] gap-2.5">
      <Thumb src={p.thumb} kind={p.kind} />
      <div className="min-w-0">
        <div className="text-body font-semibold text-ink tnum">{value}{best && <Star className="ml-1 inline size-3.5 fill-ink" aria-label="Best post" />}</div>
        <div className="text-muted-foreground">{shortDate(p.date)}, {kindOf(p.kind)}{p.sponsored && ", paid"}{p.age_h < 48 && ", still counting"}</div>
        <div className="mt-0.5 line-clamp-1 text-ink-2">{p.caption}</div>
      </div>
    </div>
  );
}
