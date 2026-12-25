"use client";
/* One post. Question: is it doing better than my usual post, and where did its views come from?
   Moment = the growth curve on cobalt: this post vs the median post of the same format on the same day of its life. */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { TimeChart } from "@/components/charts/time-chart";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Thumb } from "@/components/ui/thumb";
import { Explain } from "@/components/ui/tooltip";
import { KIND } from "@/lib/clients";
import { demoCurve } from "@/lib/demo";
import { plainError } from "@/lib/errors";
import { compact, dayName, pct } from "@/lib/format";
import { usePostCurve, type CurveMetric, type Post, type PostCurve } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useWide } from "./results/media";

const METRICS: Record<CurveMetric, string> = { views: "Views", reach: "People reached", interactions: "Likes, comments, saves and shares" };
const NOUN: Record<string, string> = { reel: "reel", carousel: "carousel", photo: "photo" };

function headline(c: PostCurve, noun: string): string {
  const l = c.latest;
  if (!l) return "";
  if (l.times == null || l.times === 1) return `Level with your usual ${noun} on day ${l.day}`;
  return `${l.times} times your usual ${noun} on day ${l.day}`;
}

/** Why the comparison is missing, in words. Never a line drawn from too few posts. */
function reason(c: PostCurve, noun: string, ageDays: number): string {
  const has = c.days.some((d) => d.value != null);
  if (!has) return ageDays > 30 ? "Flowingo saves the first 30 days of a post. This one is older" : "The first number arrives within 6 hours";
  const more = c.needs - c.compared_posts;
  return more > 0 ? `${more} more ${noun}${more === 1 ? "" : "s"} with daily numbers and you can compare` : `Not enough ${noun}s have a number for the same day yet`;
}

function Growth({ post, ig, demo }: { post: Post; ig?: string; demo: boolean }) {
  const [metric, setMetric] = useState<CurveMetric>("views");
  const [now] = useState(() => Date.now());
  const q = usePostCurve(demo ? undefined : ig, post.id, metric);
  const c = demo ? demoCurve(post, metric) : q.data;
  const noun = NOUN[post.kind] || "post", start = new Date(post.date.slice(0, 10) + "T00:00:00"), ageDays = Math.floor((now - start.getTime()) / 864e5);
  const readings = c?.days.filter((d) => d.value != null).length ?? 0;
  const dateOf = (n: number) => { const d = new Date(start); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  return (
    <section className="cobalt-hero overflow-hidden rounded-2xl p-4 md:p-5">
      <h3 className="text-title font-semibold tracking-[-0.02em] text-white">{!c ? "Since it went out" : c.enough ? headline(c, noun) : readings > 1 ? "Since it went out" : "Not enough numbers yet"}</h3>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`Show: ${METRICS[metric]}`} className="mt-2.5 inline-flex h-11 max-w-full items-center gap-1.5 rounded-full bg-white/14 pl-4 pr-3.5 text-ui font-medium text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white"><span className="truncate">{METRICS[metric]}</span><ChevronDown className="size-4.5 shrink-0" aria-hidden /></DropdownMenuTrigger>
        <DropdownMenuContent className="w-72">
          <DropdownMenuRadioGroup value={metric} onValueChange={(v) => setMetric(v as CurveMetric)}>
            {Object.entries(METRICS).map(([k, l]) => <DropdownMenuRadioItem key={k} value={k} closeOnClick>{l}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="mt-5">
        {!demo && q.isError ? (
          <div className="grid min-h-[180px] place-content-center justify-items-center gap-3 text-center text-ui text-white/82"><p className="max-w-[40ch]">We could not load the days of this post. {plainError(q.error)}</p><button type="button" className={cn(btn.secondary, "border-0")} disabled={q.isFetching} onClick={() => q.refetch()}>{q.isFetching ? "Trying" : "Try again"}</button></div>
        ) : !c ? <div role="status" aria-label="Loading" className="h-[208px] rounded-lg bg-white/8" />
          : readings > 1 ? (
            <TimeChart key={metric} tone="hero" height={180} label={METRICS[metric]}
              data={c.days.map((d) => ({ date: dateOf(d.day), value: d.value }))} previous={c.enough ? c.days.map((d) => d.usual) : undefined}
              previousLabel="Usual" tick={(i) => (i === 0 ? "Posted" : `Day ${i}`)} />
          ) : <p className="grid min-h-[96px] place-items-center px-4 text-center text-ui text-white/82">{reason(c, noun, ageDays)}</p>}
      </div>
      {c && readings > 1 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-white/82">
          {c.enough ? <>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-3.5 rounded bg-white" />This {noun}</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="w-3.5 border-t-[1.5px] border-dashed border-white/60" />Your usual {noun}, from {c.compared_posts} others</span>
          </> : <span>{reason(c, noun, ageDays)}</span>}
        </div>
      )}
    </section>
  );
}

function Watched({ post }: { post: Post }) {
  const fb = post.facebook_views, igv = post.instagram_views, total = fb != null && igv != null ? fb + igv : 0;
  return (
    <section>
      <h3 className="text-lead font-semibold tracking-[-0.012em] text-ink">Where it was watched</h3>
      {fb != null && igv != null && total > 0 ? (
        <>
          <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden><span className="bg-brand" style={{ width: `${(igv / total) * 100}%` }} /><span className="flex-1 bg-line-strong" /></div>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            {([["Instagram", igv, "bg-brand"], ["Facebook", fb, "bg-line-strong"]] as const).map(([l, v, dot]) => (
              <div key={l}><dt className="flex items-center gap-1.5 text-ui text-muted-foreground"><span aria-hidden className={cn("size-2 rounded-full", dot)} />{l}</dt>
                <dd className="mt-0.5 text-lead font-medium text-ink tnum">{compact(v)} <span className="text-ui font-normal text-muted-foreground">{Math.round((v / total) * 100)}% of views</span></dd></div>
            ))}
          </dl>
        </>
      ) : <p className="mt-1 text-ui text-muted-foreground">Instagram sent no Facebook views for this reel, so there is no split to show</p>}
    </section>
  );
}

export function PostDrawer({ post, ig, demo, onClose }: { post: Post | null; ig?: string; demo: boolean; onClose: () => void }) {
  const wide = useWide();
  // The last post stays while the sheet closes.
  const [last, setLast] = useState(post);
  if (post && post !== last) setLast(post);
  // Opened from a table row or a picture, the browser would draw a ring around the first button. The sheet itself takes the focus, Tab goes on from there.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!post) return; const t = setTimeout(() => body.current?.focus({ preventScroll: true }), 60); return () => clearTimeout(t); }, [post]);
  const p = post || last;
  if (!p) return null;
  const watched = p.kind === "reel" && p.watch_s != null, beside = wide ? (watched ? 4 : 3) : 2; // how many numbers stand next to the picture
  const stats: [string, string, string?][] = [
    ["People reached", compact(p.reach)], ["Views", compact(p.views)],
    ["Engagement on reach", pct(p.engagement_on_reach, 1), "Out of 100 people who saw it, how many liked, commented, saved or shared"],
    ...(watched ? [["Watched for", `${p.watch_s} s`, "How long people watch on average"] as [string, string, string]] : []),
    ["Likes", compact(p.likes)], ["Comments", compact(p.comments)], ["Saves", compact(p.saves)], ["Shares", compact(p.shares)],
  ];
  const stat = ([l, v, info]: (typeof stats)[number], big: boolean) => <div key={l}><dt className="text-ui text-muted-foreground"><Explain content={info}>{l}</Explain></dt><dd className={cn("text-ink tnum", big ? "text-h3 font-semibold tracking-[-0.02em]" : "text-lead font-medium")}>{v}</dd></div>;
  const words = p.caption?.trim() || "";
  return (
    <Sheet open={!!post} onClose={onClose} title={<span className="line-clamp-2">{words.split("\n")[0] || "Post without a caption"}</span>} sub={`${KIND[p.kind] || "Post"}, ${dayName(p.date)}`}
      aside={!demo && p.url ? <a href={p.url} target="_blank" rel="noreferrer" aria-label="Open on Instagram" className={btn.icon}><ExternalLink /></a> : undefined}>
      <div ref={body} tabIndex={-1} className="space-y-6 outline-none">
        <div className="flex gap-4">
          <Thumb src={p.thumb} kind={p.kind} className="w-24 rounded-xl md:w-28" />
          <dl className="grid min-w-0 flex-1 content-between gap-x-4 gap-y-3 md:grid-cols-2 md:content-evenly">{stats.slice(0, beside).map((s) => stat(s, true))}</dl>
        </div>
        <dl className="grid grid-cols-2 gap-4 border-y border-line py-4 md:grid-cols-4">{stats.slice(beside).map((s) => stat(s, false))}</dl>
        <Growth key={p.id} post={p} ig={ig} demo={demo} />
        {p.kind === "reel" && <Watched post={p} />}
      </div>
    </Sheet>
  );
}
