"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Copy, FileText, Link2, Plus, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat";
import { Empty, ErrorNote, btn, field } from "@/components/ui/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api, img } from "@/lib/api";
import { qk, useCampaigns } from "@/lib/queries";
import type { Campaign } from "@/lib/types";
import { compact, inr, pct, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function CampaignsView() {
  const id = Number(useSearchParams().get("id")) || null;
  const router = useRouter();
  const qc = useQueryClient();
  const camps = useCampaigns();
  const [f, setF] = useState({ name: "", client: "", brand: "", budget: "" });
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onNew = () => nameRef.current?.focus();
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, []);
  const create = useMutation({
    mutationFn: () => api.createCampaign({ name: f.name.trim(), client: f.client.trim(), brand: f.brand.trim().replace(/^@/, ""), budget: f.budget ? Number(f.budget) : null }),
    onSuccess: (r) => { setF({ name: "", client: "", brand: "", budget: "" }); qc.invalidateQueries({ queryKey: qk.campaigns }); router.push(`/campaigns/?id=${r.id}`); },
    onError: (e) => toast(e.message),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="min-w-0">
      <PageHeader title="Campaigns" />
      <div className="grid min-w-0 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <form className="card-surface space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) create.mutate(); }}>
            <input ref={nameRef} className={cn(field, "h-9")} value={f.name} onChange={set("name")} placeholder="Campaign name" aria-label="Campaign name" required />
            <input className={cn(field, "h-9")} value={f.client} onChange={set("client")} placeholder="Client (optional)" aria-label="Client" />
            <div className="grid grid-cols-2 gap-2">
              <input className={cn(field, "h-9 min-w-0")} value={f.brand} onChange={set("brand")} placeholder="@brand" aria-label="Brand handle" />
              <input className={cn(field, "h-9 min-w-0")} value={f.budget} onChange={set("budget")} placeholder="Budget ₹" type="number" min="0" aria-label="Budget in rupees" />
            </div>
            <button className={cn(btn.primary, "w-full")} disabled={create.isPending}><Plus aria-hidden />New campaign</button>
          </form>
          <nav aria-label="Campaigns">
            {!camps.data ? <Skeleton className="h-24 rounded-xl" /> : camps.data.length ? (
              <ul className="space-y-0.5">
                {camps.data.map((c) => (
                  <li key={c.id}>
                    <Link href={`/campaigns/?id=${c.id}`} aria-current={c.id === id ? "page" : undefined}
                      className={cn("relative flex items-center gap-3 rounded-md px-3 py-2 transition-colors", c.id === id ? "text-ink" : "text-ink-2 hover:bg-black/[.035]")}>
                      {c.id === id && <motion.span layoutId="camp-pill" className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgb(0_0_0/.05),0_0_0_1px_var(--line)]" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
                      <span className="relative min-w-0 flex-1"><span className="block truncate text-body font-medium">{c.name}</span><span className="block truncate text-caption text-muted-foreground">{c.client || (c.brand ? "@" + c.brand : "No client")}</span></span>
                      <span className="relative font-mono text-micro text-muted-foreground tnum">{c.posts}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-3 text-ui text-muted-foreground">No campaigns yet.</p>}
          </nav>
        </div>
        {id && camps.data?.some((c) => c.id === id) ? <Detail id={id} /> : <Empty title="Pick or create a campaign">Then paste the links of live posts to track them.</Empty>}
      </div>
    </div>
  );
}

function Detail({ id }: { id: number }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.campaign(id), queryFn: () => api.campaign(id) });
  const refresh = useMutation({ mutationFn: () => api.refreshCampaign(id), onSuccess: (c) => { qc.setQueryData(qk.campaign(id), c); toast("Numbers updated"); }, onError: (e) => toast(e.message) });
  const [p, setP] = useState({ url: "", username: "", cost: "" });
  const add = useMutation({
    mutationFn: () => api.addCampaignPost(id, p.url.trim(), p.username.trim().replace(/^@/, ""), p.cost ? Number(p.cost) : null),
    onSuccess: (r) => { toast(r.message); if (r.ok) setP({ url: "", username: "", cost: "" }); qc.invalidateQueries({ queryKey: qk.campaign(id) }); qc.invalidateQueries({ queryKey: qk.campaigns }); },
    onError: (e) => toast(e.message),
  });
  if (q.isError) return <ErrorNote error={q.error} />;
  if (!q.data) return <Skeleton className="h-[480px] rounded-xl" />;
  const c = q.data, t = c.totals;
  const creators = [...new Set(c.posts.map((x) => x.username))];
  return (
    <motion.div key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-h3 font-semibold tracking-[-0.02em] text-ink">{c.name}</h2>
          <p className="text-ui text-muted-foreground">{c.client || "No client"}{c.brand ? " · @" + c.brand : ""}{c.budget ? " · budget " + inr(c.budget) : ""}</p></div>
        <div className="flex gap-2">
          <button type="button" className={btn.secondary} onClick={() => refresh.mutate()} disabled={refresh.isPending}><RefreshCw aria-hidden className={cn(refresh.isPending && "animate-spin")} />Refresh numbers</button>
          <a className={btn.primary} href={`/report/?campaign=${id}`} target="_blank" rel="noreferrer"><FileText aria-hidden />Client report</a>
        </div>
      </div>

      <StatGrid cols={3} items={[
        {
          label: "Spend", hero: true,
          value: t.cost ? inr(t.cost) : null,
          note: c.budget ? (
            <span className="flex w-full items-center gap-2">{pct(t.cost / c.budget)} of {inr(c.budget)}
              <span aria-hidden className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20"><span className={cn("block h-full rounded-full", t.cost > c.budget ? "bg-[#FFC2C2]" : "bg-white")} style={{ width: `${Math.min(100, (t.cost / c.budget) * 100)}%` }} /></span>
            </span>) : "Add a cost to each post",
        },
        { label: "Views", value: t.views ? compact(t.views) : null, note: t.views ? `${c.posts.length} posts · ${creators.length} creators` : "Views come only from reels and videos" },
        { label: "Cost per 1K views", value: t.cpm ? "₹" + t.cpm : null, note: t.cpm ? "Spend ÷ views × 1,000" : "Needs spend and views" },
        { label: "Engagements", value: compact(t.engagements), note: `${compact(t.likes)} likes · ${compact(t.comments)} comments` },
        { label: "Cost per engagement", value: t.cpe ? "₹" + t.cpe : null, note: t.cpe ? "Spend ÷ likes and comments" : "Needs spend" },
        { label: "Media value", value: inr(t.emv), note: "Estimate, what this reach would cost as ads", info: "Earned media value: an estimate from views and engagement, not money received." },
      ]} />

      <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_120px_auto]" onSubmit={(e) => { e.preventDefault(); if (p.url && p.username) add.mutate(); }}>
        <input className={field} value={p.url} onChange={(e) => setP({ ...p, url: e.target.value })} placeholder="Post or reel link, like instagram.com/reel/…" aria-label="Post link" required />
        <input className={field} value={p.username} onChange={(e) => setP({ ...p, username: e.target.value })} placeholder="@creator" aria-label="Creator handle" required />
        <input className={field} value={p.cost} onChange={(e) => setP({ ...p, cost: e.target.value })} placeholder="Cost ₹" type="number" min="0" aria-label="Cost in rupees" />
        <button className={cn(btn.primary, "h-10")} disabled={add.isPending}><Plus aria-hidden />{add.isPending ? "Fetching…" : "Track post"}</button>
      </form>

      {c.posts.length ? <PostsTable c={c} /> : <Empty title="No posts tracked yet">Paste a live post link and the creator&apos;s handle above.</Empty>}
      <Utm name={c.name} creators={creators} />
    </motion.div>
  );
}

function PostsTable({ c }: { c: Campaign }) {
  const G = "grid grid-cols-[44px_minmax(0,1fr)_72px_80px] md:grid-cols-[44px_minmax(0,1.4fr)_repeat(6,minmax(64px,1fr))] items-center gap-x-4";
  return (
    <div className="card-surface overflow-hidden">
      <div className={cn(G, "h-10 border-b border-line px-4 text-right text-caption text-muted-foreground")}>
        <span /><span className="text-left">Creator</span><span className="hidden md:block">Views</span><span>Likes</span><span className="hidden md:block">Comments</span><span className="hidden md:block">Eng. on followers</span><span className="hidden md:block">Media value</span><span>Cost</span>
      </div>
      <ul>
        {c.posts.map((p) => (
          <li key={p.shortcode} className={cn(G, "h-16 border-b border-line px-4 text-right text-body text-ink last:border-0 tnum")}>
            <a href={p.url} target="_blank" rel="noreferrer" className="block size-11 overflow-hidden rounded-md bg-surface-2 ring-1 ring-line">
              {p.thumb && <img src={img(p.thumb)!} alt="" className="size-full object-cover" />}
            </a>
            <span className="min-w-0 text-left"><Link href={`/creator/?u=${encodeURIComponent(p.username)}`} className="block truncate font-medium hover:underline">@{p.username}</Link>
              <span className="block truncate text-caption text-muted-foreground">{p.kind || "post"} {p.date ? shortDate(p.date) : ""} · {p.snapshots.length} snapshot{p.snapshots.length === 1 ? "" : "s"}</span></span>
            <span className="hidden md:block">{compact(p.views)}</span><span>{compact(p.likes)}</span><span className="hidden md:block">{compact(p.comments)}</span>
            <span className="hidden md:block">{pct(p.er)}</span><span className="hidden md:block">{inr(p.emv)}</span><span>{p.cost ? inr(p.cost) : "–"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Utm({ name, creators }: { name: string; creators: string[] }) {
  const [url, setUrl] = useState("");
  const [links, setLinks] = useState<[string, string][]>([]);
  const make = useMutation({
    mutationFn: async () => Promise.all((creators.length ? creators : ["creator"]).map(async (u) => [u, (await api.utm(url.trim(), name, u)).url] as [string, string])),
    onSuccess: setLinks, onError: (e) => toast(e.message),
  });
  return (
    <section className="card-surface p-5" aria-labelledby="utm-h">
      <h3 id="utm-h" className="text-lead font-semibold text-ink">Tracking links</h3>
      <p className="mt-0.5 text-ui text-muted-foreground">One UTM link per creator in this campaign, for Google Analytics.</p>
      <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (url.trim()) make.mutate(); }}>
        <input className={cn(field, "min-w-0 flex-1")} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Landing page, like yourbrand.in/diwali" aria-label="Landing page" required />
        <button className={cn(btn.secondary, "h-10 shrink-0")}><Link2 aria-hidden />Make links</button>
      </form>
      {!!links.length && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
          {links.map(([u, l]) => (
            <li key={u} className="flex items-center gap-3 px-3.5 py-2.5 text-ui">
              <span className="w-32 shrink-0 truncate font-medium text-ink">@{u}</span>
              <code className="min-w-0 flex-1 truncate font-mono text-caption text-ink-2">{l}</code>
              <button type="button" className={btn.icon} aria-label={`Copy link for @${u}`} onClick={() => navigator.clipboard.writeText(l).then(() => toast("Link copied"))}><Copy /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
