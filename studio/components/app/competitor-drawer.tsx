"use client";
/* One account you follow: its numbers, its best posts, when and what it posts, and whom it works with. Stop following is here, not on the list. */
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { useFollow } from "@/app/competitors/follow";
import { NewsRow } from "@/app/competitors/last-week";
import { METRICS, news, rhythm } from "@/app/competitors/words";
import { confirmAsk } from "@/components/app/ask";
import { AreaChart } from "@/components/charts/viz";
import { IgAvatar } from "@/components/shell/account-bar";
import { btn, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { hours, KIND, KINDS } from "@/lib/clients";
import { compact, shortDate } from "@/lib/format";
import { useCanEdit, useCompetitorDetail, type CompetitorDetail } from "@/lib/v2";

const Part = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
  <section><h3 className="text-lead font-semibold tracking-[-0.012em] text-ink">{title}</h3>{sub && <p className="text-ui text-muted-foreground">{sub}</p>}<div className="mt-3">{children}</div></section>
);
const Quiet = ({ children }: { children: React.ReactNode }) => <p className="text-body text-muted-foreground">{children}</p>;

export function CompetitorDrawer({ u, picture, onClose }: { u: string | null; picture?: string | null; onClose: () => void }) {
  const [last, setLast] = useState(u); // keeps the name on screen while the panel closes
  if (u && u !== last) setLast(u);
  const name = u || last || "", canEdit = useCanEdit(), { stop } = useFollow();
  const q = useCompetitorDetail(u || last), d = q.data;
  const ask = async () => {
    if (await confirmAsk({ title: `Stop following ${name}?`, body: "It leaves your comparison and your news. What we saved stays, so you can add it again later.", confirm: "Stop following" }))
      stop.mutate(name, { onSuccess: () => { onClose(); toast(`You no longer follow ${name}`); } });
  };
  return (
    <Sheet open={!!u} onClose={onClose} wide title={<span className="flex min-w-0 items-center gap-3"><IgAvatar src={d?.profile.picture || picture} name={name} className="size-9 shrink-0" /><span className="truncate">{name}</span></span>}
      footer={<>{canEdit && <button type="button" className={btn.ghost} disabled={stop.isPending} onClick={ask}>Stop following</button>}
        <a href={`https://www.instagram.com/${name}/`} target="_blank" rel="noreferrer" className={`${btn.secondary} ml-auto`}>Open on Instagram<ExternalLink className="max-sm:hidden" aria-hidden /></a></>}>
      {q.isError && <ErrorNote bare={!!d} what="this account" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />}
      {q.isLoading && <div role="status" aria-label="Loading" className="space-y-5"><div className="h-36 rounded-xl bg-soft" /><div className="h-52 rounded-xl bg-soft" /><div className="h-40 rounded-xl bg-soft" /></div>}
      {d && <Account d={d} name={name} />}
    </Sheet>
  );
}

function Account({ d, name }: { d: CompetitorDetail; name: string }) {
  const [now] = useState(() => Date.now());
  const p = d.profile, er = METRICS.er_median_pct, plus = METRICS.followers_7d.show;
  const fresh = d.alerts.filter((a) => a.subject === name && a.kind !== "weekly" && now - Date.parse(a.created_at) < 8 * 864e5).slice(0, 2).map(news);
  const line = d.series.filter((s) => s.followers != null).map((s) => ({ date: s.date, value: s.followers as number }));
  const mix = [...d.format_mix].sort((a, b) => b.posts - a.posts), most = Math.max(1, ...mix.map((f) => f.posts));
  const quiet = p.last_post_days_ago;
  const stats: [string, string][] = [
    ["Followers", compact(p.followers)], ["Gained in 30 days", p.followers_30d != null ? plus(p.followers_30d) : "–"], ["Engagement on followers", p.er_median_pct != null ? er.show(p.er_median_pct) : "–"],
    ["Usual reel views", compact(p.views_median)], ["Posts a week", p.posts_per_week != null ? String(p.posts_per_week) : "–"], ["Last post", quiet == null ? "–" : quiet === 0 ? "Today" : quiet === 1 ? "Yesterday" : `${quiet} days ago`],
  ];
  return (
    <div className="space-y-7">
      {fresh.length > 0 && <ul className="-mt-3 mb-3 divide-y divide-line">{fresh.map((n) => <li key={n.id}><NewsRow n={n} picture={p.picture} /></li>)}</ul>}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
        {stats.map(([k, v]) => <div key={k} className="flex flex-col justify-between gap-1 bg-card p-3.5"><dt className="text-ui leading-5 text-muted-foreground">{k}</dt><dd className="text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{v}</dd></div>)}
      </dl>

      <Part title="Their best posts" sub="By engagement on followers, last 90 days">
        {d.top_posts.length ? (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
            {d.top_posts.map((x) => (
              <li key={x.media_id}>
                <a href={x.url} target="_blank" rel="noreferrer" className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="relative block"><Thumb src={x.thumb} kind={x.kind} className="w-full" />{x.sponsored && <span className="absolute left-2 top-2 rounded-full bg-ink/75 px-2 py-0.5 text-micro font-medium text-white">Paid</span>}</span>
                  <span className="mt-1.5 block text-body font-medium text-ink tnum">{x.er_pct}%</span>
                  <span className="block text-ui text-muted-foreground tnum">{x.views != null ? `${compact(x.views)} views` : x.likes != null ? `${compact(x.likes)} likes` : "Likes are hidden"}</span>
                  <span className="sr-only">{KIND[x.kind] || "Post"} of {shortDate(x.posted_at)}, opens on Instagram</span>
                </a>
              </li>
            ))}
          </ul>
        ) : <Quiet>A post counts here once it is 2 days old</Quiet>}
      </Part>

      <Part title="What they post" sub={`${d.posts_90d} ${d.posts_90d === 1 ? "post" : "posts"} in the last 90 days${rhythm(p.posts_per_week) ? `, ${rhythm(p.posts_per_week)}` : ""}`}>
        {mix.length ? (
          <ul className="space-y-3">
            {mix.map((f, i) => (
              <li key={f.format} className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-x-3 text-body">
                <span className="text-ink">{KINDS[f.format] || "Other posts"}</span>
                <span aria-hidden className="h-2 overflow-hidden rounded-full bg-soft"><span className={`block h-full rounded-full ${i ? "bg-faint/60" : "bg-brand"}`} style={{ width: `${(f.posts / most) * 100}%` }} /></span>
                <span className="col-start-2 text-ui text-muted-foreground tnum">{f.posts} {f.posts === 1 ? "post" : "posts"}{f.er_median_pct != null && `, ${f.er_median_pct}% engagement on followers`}</span>
              </li>
            ))}
          </ul>
        ) : <Quiet>No posts yet</Quiet>}
      </Part>

      <Part title="When they post" sub="Indian time">
        {d.posting_times_ist.length ? (
          <ul className="divide-y divide-line text-body">{d.posting_times_ist.slice(0, 5).map((t) => <li key={t.day + t.block_ist} className="flex justify-between gap-3 py-2.5"><span className="text-ink">{t.day}, {hours(t.block_ist)}</span><span className="text-muted-foreground tnum">{t.posts} {t.posts === 1 ? "post" : "posts"}</span></li>)}</ul>
        ) : <Quiet>No posts yet</Quiet>}
      </Part>

      <Part title="Followers over time">
        {line.length > 1 ? <AreaChart data={line} height={180} label="Followers" format={(v) => compact(v)} /> : <Quiet>One day is saved so far. The line starts tomorrow</Quiet>}
      </Part>

      <Part title="Brands and creators they tag">
        {d.collabs.length ? (
          <ul className="divide-y divide-line text-body">{d.collabs.map((c) => <li key={c.handle} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5"><span className="min-w-0 break-words text-ink">{c.handle}</span><span className="text-ui text-muted-foreground tnum">{c.posts} {c.posts === 1 ? "post" : "posts"}{c.sponsored > 0 && `, ${c.sponsored} paid`}, last {shortDate(c.last)}</span></li>)}</ul>
        ) : <Quiet>Nobody in their latest posts</Quiet>}
      </Part>

      <p className="text-ui text-muted-foreground">From what anyone can see on Instagram: their newest 25 posts each time, kept since you follow them. People reached, saves and stories are private</p>
    </div>
  );
}
