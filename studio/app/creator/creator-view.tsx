"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, Columns3, Image as ImageIcon, Layers, Pencil, Play, RefreshCw, Star } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { RiskDot } from "@/components/ui/risk";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { LineChart } from "@/components/charts/line-chart";
import { Card, Empty, btn, field } from "@/components/ui/kit";
import { StatGrid } from "@/components/ui/stat";
import { AddToListMenu } from "@/components/app/add-to-list";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InfoTip } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import { api, img } from "@/lib/api";
import { qk, useAddToPipeline, useAllCreators, useFetchHandles, useNiches, usePipeline } from "@/lib/queries";
import type { Creator, Post } from "@/lib/types";
import { MIN_RELIABLE, ago, cap, compact, costRange, pct, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Metric = "er" | "views" | "likes" | "comments";
const kindIcon = { reel: Play, video: Play, carousel: Layers, image: ImageIcon } as const;

export function CreatorView() {
  const u = useSearchParams().get("u") || "";
  const q = useQuery({ queryKey: qk.creator(u), queryFn: () => api.creator(u), enabled: !!u, retry: false });
  if (!u || q.isError) return (
    <Empty title="Creator not found" action={<Link href="/discover/" className={btn.secondary}>Back to Discover</Link>}>
      {q.error instanceof Error ? q.error.message : "Pick a creator from Discover."}
    </Empty>
  );
  if (!q.data) return <Loading />;
  return <Profile c={q.data} />;
}

function Profile({ c }: { c: Creator }) {
  const m = c.metrics;
  const router = useRouter();
  const qc = useQueryClient();
  const [metric, setMetric] = useState<Metric>("er");
  const [editNiche, setEditNiche] = useState(false);
  const posts = useMemo(() => [...(m.posts || [])].sort((a, b) => a.date.localeCompare(b.date)), [m.posts]);
  const hasViews = posts.some((p) => p.views != null);
  const weak = m.followers < MIN_RELIABLE;
  const loc = [...(m.city?.tier1 || []), ...(m.city?.tier2 || [])].map(cap).join(", ");
  const fmt = metric === "er" ? (n: number) => pct(n, 1) : compact;
  const refetch = useFetchHandles();
  const pipe = useAddToPipeline();
  const stages = usePipeline().data?.stages || [];

  return (
    <article>
      <button type="button" onClick={() => (history.length > 1 ? router.back() : router.push("/discover/"))} className="group mb-6 inline-flex items-center gap-1.5 text-ui text-muted-foreground transition-colors hover:text-ink">
        <ArrowLeft className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden />Back
      </button>

      <header className="flex flex-wrap items-start gap-5">
        <Avatar src={img(c.profile_picture_url)} name={c.name || c.username} size={76} />
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 text-kpi font-medium leading-[34px] tracking-[-0.02em] text-ink">{c.name || c.username}</h1>
          <p className="mt-1 text-body text-muted-foreground">
            @{c.username}{loc ? ` · ${loc}` : ""}{m.languages?.length ? ` · ${m.languages.map(cap).join(", ")}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {m.niches.map((n) => <span key={n} className="rounded-full border border-line-strong px-2.5 py-0.5 text-caption text-ink-2">{cap(n)}</span>)}
            {m.sub_niche && <span className="rounded-full bg-black/[.045] px-2.5 py-0.5 text-caption text-ink-2">{m.sub_niche}</span>}
            <button type="button" onClick={() => setEditNiche(!editNiche)} aria-expanded={editNiche} className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-caption text-muted-foreground transition-colors hover:bg-black/5 hover:text-ink">
              <Pencil className="size-3" aria-hidden />Edit niche
            </button>
            <span className="text-caption text-faint">by {m.niche_source === "gemini" ? "Gemini" : m.niche_source === "manual" ? "you" : "keywords"}</span>
          </div>
          {editNiche && <NicheEditor u={c.username} current={m.niches} onDone={() => setEditNiche(false)} />}
          {c.biography && <p className="mt-3 line-clamp-2 max-w-[68ch] text-body text-ink-2">{c.biography.split(/\n+/).map((s) => s.trim()).filter((s) => s && !/^[-–•.]+$/.test(s)).join(" · ")}</p>}
          {m.brand_safe === false && <p className="mt-2 text-ui text-bad">Not brand safe{m.safety_note ? ": " + m.safety_note : ""}</p>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <a href={`https://www.instagram.com/${c.username}/`} target="_blank" rel="noreferrer" className={btn.ghost}>Instagram<ArrowUpRight aria-hidden /></a>
          <button type="button" className={btn.ghost} disabled={refetch.isPending}
            onClick={() => refetch.mutate({ handles: c.username }, { onSuccess: (r) => toast(r[0]?.ok ? "Refreshed from Instagram" : r[0]?.message || "Could not refresh") })}>
            <RefreshCw aria-hidden className={cn(refetch.isPending && "animate-spin")} />{refetch.isPending ? "Refreshing" : "Refresh"}
          </button>
          <AddToListMenu users={[c.username]} inLists={c.lists || []} className={btn.secondary} label={c.lists?.length ? `In ${c.lists.length} list${c.lists.length > 1 ? "s" : ""}` : "Add to list"} />
          <DropdownMenu>
            <DropdownMenuTrigger className={btn.primary}><Columns3 aria-hidden />{c.pipeline ? cap(c.pipeline.stage) : "Add to pipeline"}<ChevronDown className="opacity-70" aria-hidden /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5 shadow-lg">
              <DropdownMenuRadioGroup value={c.pipeline?.stage || ""} onValueChange={(s) => pipe.mutate({ users: [c.username], stage: String(s) })}>
                {stages.map((s) => <DropdownMenuRadioItem key={s} value={s} className="h-8 rounded-md text-ui">{cap(s)}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <StatGrid cols={3} className="mt-8" items={[
        { label: "Cost per reel", hero: true, value: m.cost ? costRange(m.cost) : null, note: m.cost ? "Estimate before agency fee" : "Not enough data to price" },
        {
          label: "Followers", value: compact(m.followers),
          ...(m.growth_30d != null ? { cur: m.followers, prev: Math.round(m.followers / (1 + m.growth_30d)), changeLabel: "in 30 days" } : {}),
          note: `${compact(m.total_posts)} posts · ${cap(m.tier || "")}`,
        },
        { label: "Engagement on followers", value: m.er_median != null ? pct(m.er_median) : null, tone: weak ? "warn" : "default",
          note: weak ? "Under 1K followers, read with care" : `Median, average ${pct(m.er_avg)}`, info: "Median post: (likes + comments) ÷ followers. Small accounts score higher, so compare similar sizes." },
        { label: "Median reel views", value: m.views_median != null ? compact(m.views_median) : null, note: m.views_median != null ? "Reels and videos" : "No reels in recent posts" },
        { label: "Posts a week", value: m.posts_per_week != null ? String(m.posts_per_week) : null, note: "Last post " + ago(m.last_post) },
        { label: "Sponsored", value: pct(m.sponsored_share ?? 0, 0), note: "Of recent posts" },
      ]} />

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="min-w-0 space-y-6">
          <section className="card-surface p-5" aria-labelledby="perf-h">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="perf-h" className="text-body font-semibold tracking-[-0.01em] text-ink">Last {posts.length} posts</h2>
                <p className="text-ui text-muted-foreground">Each pin is a post. Hover one, or use the arrow keys</p>
              </div>
              <Segmented label="Metric" value={metric} onChange={setMetric}
                options={[{ value: "er", label: "Eng. on followers" }, ...(hasViews ? [{ value: "views" as Metric, label: "Views" }] : []), { value: "likes", label: "Likes" }, { value: "comments", label: "Comments" }]} />
            </div>
            {posts.some((p) => p[metric] != null) ? (
              <LineChart label={`${metric} per post, oldest to newest`} height={250} format={fmt} xFormat={(d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                data={posts.map((p) => ({ x: new Date(p.date + "T12:00:00"), y: p[metric] as number | null, id: p.id }))}
                pin={(pt) => { const p = posts.find((x) => x.id === pt.id); return p?.thumb ? img(p.thumb) : null; }}
                tip={(pt) => { const p = posts.find((x) => x.id === pt.id)!; return <PostTip p={p} value={fmt(pt.y as number)} best={p.id === m.best_post} />; }} />
            ) : <p className="py-10 text-center text-ui text-muted-foreground">Instagram gives no {metric} for these posts (views come only for reels and videos).</p>}
          </section>

          <section aria-labelledby="posts-h">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="posts-h" className="text-body font-semibold tracking-[-0.01em] text-ink">Recent posts</h2>
              <span className="flex items-center gap-1 text-caption text-muted-foreground"><Star className="size-3 fill-ink text-ink" aria-hidden />Best post · faded = under 48 hours old</span>
            </div>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {(m.posts || []).slice(0, 12).map((p) => {
                const K = kindIcon[p.kind] || ImageIcon;
                const fresh = p.age_h < 48;
                return (
                  <li key={p.id}>
                    <a href={p.url} target="_blank" rel="noreferrer" className="group relative block aspect-[4/5] overflow-hidden rounded-lg bg-soft ring-1 ring-line">
                      {p.thumb && (
                        <img src={img(p.thumb)!} alt={p.caption?.slice(0, 80) || `Post from ${p.date}`} loading="lazy" className={cn("size-full object-cover transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.03]", fresh && "opacity-60")} />
                      )}
                      <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm"><K className="size-3" aria-hidden /></span>
                      {p.id === m.best_post && <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-white text-ink shadow-sm" title="Best post by engagement on followers"><Star className="size-3 fill-ink" aria-hidden /></span>}
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2.5 pb-2 pt-7 text-caption font-medium text-white">
                        <span className="inline-flex items-center gap-1 tnum">
                          {p.views != null && <Play className="size-3 fill-white" aria-hidden />}
                          {p.views != null ? compact(p.views) : `${compact(p.likes)} likes`}
                        </span>
                        <span className="text-white/85 tnum">{fresh ? "new" : pct(p.er, 1)}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>

          <Tagged c={c} />
        </div>

        <aside className="space-y-4">
          <Card title="Fake-follower risk">
            <RiskDot band={m.risk?.band} className="text-lead font-medium text-ink" />
            <ul className="mt-2 space-y-1.5 text-ui text-ink-2">{(m.risk?.reasons || []).map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="mt-3 text-caption text-muted-foreground">Signals from public numbers, not proof. Audience data needs the creator&apos;s own login.</p>
          </Card>
          <Card
            title="Cost estimate"
            aside={
              <span className="inline-flex items-center gap-1">
                How it is worked out
                <InfoTip label="How it is worked out">
                  Based on median reel views (or follower tier), primary niche, engagement on followers vs tier benchmark, city tier, and regional language. Before agency fee; usage rights, whitelisting, and exclusivity extra.
                </InfoTip>
              </span>
            }
          >
            <div className="text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{costRange(m.cost)}<span className="ml-1 text-ui font-normal text-muted-foreground">per reel</span></div>
            {m.cost?.basis && <p className="mt-2 text-ui leading-5 text-muted-foreground">{m.cost.basis}</p>}
          </Card>
          <Card title="Profile">
            <dl className="grid grid-cols-[104px_1fr] gap-y-2 text-ui">
              <dt className="text-muted-foreground">Style</dt><dd className="text-ink">{cap(m.content_style || "–")}</dd>
              <dt className="text-muted-foreground">Language</dt><dd className="text-ink">{m.content_language || (m.languages || []).map(cap).join(", ") || "–"}</dd>
              <dt className="text-muted-foreground">Location</dt><dd className="text-ink">{loc || "–"}{m.city?.tier ? <span className="text-muted-foreground"> · {m.city.tier}</span> : null}</dd>
              <dt className="text-muted-foreground">Brand safe</dt><dd className="text-ink">{m.brand_safe == null ? "–" : m.brand_safe ? "Yes" : "Check"}</dd>
              <dt className="text-muted-foreground">Contact</dt><dd className="break-all text-ink">{m.contact_email || m.contact_phone || "–"}</dd>
              {c.website && <><dt className="text-muted-foreground">Website</dt><dd className="truncate"><a className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink" href={c.website} target="_blank" rel="noreferrer">{c.website.replace(/^https?:\/\/(www\.)?/, "")}</a></dd></>}
            </dl>
          </Card>
          <Card title="By format" aside="Eng. on followers · views">
            <ul className="space-y-2 text-ui">
              {Object.entries(m.by_kind || {}).sort((a, b) => (b[1].er ?? 0) - (a[1].er ?? 0)).map(([k, v]) => (
                <li key={k} className="flex items-baseline justify-between"><span className="text-ink-2">{cap(k)}s · {v.posts}</span>
                  <span className="text-ink tnum">{pct(v.er)}{v.views != null && <span className="ml-2 text-muted-foreground">{compact(v.views)}</span>}</span></li>
              ))}
            </ul>
          </Card>
          <YouTubeCard c={c} onLinked={() => qc.invalidateQueries({ queryKey: qk.creator(c.username) })} />
          <p className="px-1 text-caption text-muted-foreground">Fetched {(c.fetched_at || "").replace("T", " ").slice(0, 16)} UTC{m.likes_hidden ? " · this creator hides like counts" : ""}</p>
        </aside>
      </div>
    </article>
  );
}

function NicheEditor({ u, current, onDone }: { u: string; current: string[]; onDone: () => void }) {
  const all = useNiches().data || [];
  const qc = useQueryClient();
  const [pick, setPick] = useState<string[]>(current);
  const save = useMutation({
    mutationFn: (n: string[]) => api.setNiche(u, n),
    onSuccess: (_r, n) => { toast(n.length ? "Niche saved" : "Back to automatic niche"); qc.invalidateQueries({ queryKey: ["creator"] }); qc.invalidateQueries({ queryKey: ["creators"] }); onDone(); },
    onError: (e) => toast(e.message),
  });
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="card-surface mt-3 max-w-[640px] p-4">
      <div className="flex flex-wrap gap-1.5">
        {all.map((n) => {
          const on = pick.includes(n);
          return <button key={n} type="button" aria-pressed={on} onClick={() => setPick(on ? pick.filter((x) => x !== n) : pick.length < 3 ? [...pick, n] : pick)}
            className={cn("h-7 rounded-full border px-2.5 text-caption transition-colors", on ? "border-ink bg-ink text-white" : "border-line-strong bg-white text-ink-2 hover:border-ink/30")}>{cap(n)}</button>;
        })}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" className={cn(btn.primary, btn.sm)} onClick={() => save.mutate(pick)} disabled={!pick.length}><Check aria-hidden />Save, up to 3</button>
        <button type="button" className={cn(btn.ghost, btn.sm)} onClick={() => save.mutate([])}>Use automatic</button>
      </div>
    </motion.div>
  );
}

function YouTubeCard({ c, onLinked }: { c: Creator; onLinked: () => void }) {
  const [h, setH] = useState(c.youtube_hint || "");
  const link = useMutation({ mutationFn: () => api.linkYouTube(c.username, h), onSuccess: (r) => { if (r?.error) toast(r.error.message); else { toast("YouTube channel linked"); onLinked(); } }, onError: (e) => toast(e.message) });
  return (
    <Card title="YouTube">
      {c.youtube ? (
        <dl className="grid grid-cols-[104px_1fr] gap-y-2 text-ui">
          <dt className="text-muted-foreground">Channel</dt><dd><a className="text-ink underline decoration-line-strong underline-offset-4" href={`https://youtube.com/${c.youtube.handle || "channel/" + c.youtube.id}`} target="_blank" rel="noreferrer">{c.youtube.title}</a></dd>
          <dt className="text-muted-foreground">Subscribers</dt><dd className="text-ink tnum">{compact(c.youtube.subscribers)}</dd>
          <dt className="text-muted-foreground">Median views</dt><dd className="text-ink tnum">{compact(c.youtube.median_views)}<span className="text-muted-foreground"> · last 15</span></dd>
        </dl>
      ) : c.youtube_enabled ? (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (h.trim()) link.mutate(); }}>
          <input className={cn(field, "h-9")} value={h} onChange={(e) => setH(e.target.value)} placeholder="@channelname" aria-label="YouTube handle" />
          <button className={btn.secondary} disabled={link.isPending}>Link</button>
        </form>
      ) : <p className="text-ui text-muted-foreground">YouTube numbers are not switched on for this workspace yet.</p>}
    </Card>
  );
}

function Tagged({ c }: { c: Creator }) {
  const saved = new Set((useAllCreators().data?.results || []).map((r) => r.username));
  const f = useFetchHandles();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const collabs = c.metrics.collabs || [];
  return (
    <section aria-labelledby="tag-h">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="tag-h" className="text-lead font-semibold text-ink">Tagged accounts</h2>
        <span className="flex items-center gap-1 text-caption text-muted-foreground"><Star className="size-3 fill-ink text-ink" aria-hidden />in a sponsored post</span>
      </div>
      {collabs.length ? (
        <ul className="card-surface divide-y divide-line">
          {collabs.map((x) => (
            <li key={x.handle} className="flex h-12 items-center gap-3 px-4 text-ui">
              <a href={`https://instagram.com/${x.handle}`} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium text-ink hover:underline">@{x.handle}</a>
              {x.sponsored > 0 && <Star className="size-3 shrink-0 fill-ink text-ink" aria-label="Sponsored" />}
              <span className="ml-auto shrink-0 text-muted-foreground tnum">{x.posts} post{x.posts > 1 ? "s" : ""} · {shortDate(x.last)}</span>
              {saved.has(x.handle) ? <Link href={`/creator/?u=${encodeURIComponent(x.handle)}`} className={cn(btn.ghost, btn.sm)}>Open</Link>
                : failed[x.handle] ? <span className="w-16 text-right text-caption text-faint" title={failed[x.handle]}>Not public</span>
                : <button type="button" className={cn(btn.ghost, btn.sm)} disabled={busy === x.handle}
                    onClick={() => { setBusy(x.handle); f.mutate({ handles: x.handle }, { onSettled: () => setBusy(null), onSuccess: ([r]) => { if (r?.ok) toast("@" + r.handle + " added"); else setFailed((s) => ({ ...s, [x.handle]: r?.message || "Failed" })); } }); }}>
                    {busy === x.handle ? "Fetching…" : "Fetch"}</button>}
            </li>
          ))}
        </ul>
      ) : <p className="text-ui text-muted-foreground">No tagged accounts in the last 25 posts.</p>}
    </section>
  );
}

function PostTip({ p, value, best }: { p: Post; value: string; best: boolean }) {
  return (
    <div className="flex w-[196px] gap-2.5">
      {p.thumb && (
        <img src={img(p.thumb)!} alt="" className="h-14 w-11 shrink-0 rounded-md object-cover" />
      )}
      <div className="min-w-0">
        <div className="text-body font-semibold text-ink tnum">{value}{best && <Star className="ml-1 inline size-3 fill-ink" aria-label="Best post" />}</div>
        <div className="text-muted-foreground">{shortDate(p.date)} · {cap(p.kind)}{p.sponsored ? " · sponsored" : ""}{p.age_h < 48 ? " · still counting" : ""}</div>
        <div className="mt-0.5 line-clamp-1 text-ink-2">{p.caption}</div>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div aria-busy>
      <Skeleton className="mb-6 h-4 w-20" />
      <div className="flex gap-5"><Skeleton className="size-[76px] rounded-full" /><div className="space-y-2 pt-1"><Skeleton className="h-7 w-64" /><Skeleton className="h-4 w-48" /><Skeleton className="h-5 w-40" /></div></div>
      <Skeleton className="mt-8 h-[84px] w-full rounded-xl" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]"><Skeleton className="h-[330px] rounded-xl" /><Skeleton className="h-[330px] rounded-xl" /></div>
    </div>
  );
}
