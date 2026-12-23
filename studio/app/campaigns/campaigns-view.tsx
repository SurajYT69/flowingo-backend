"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Copy, ExternalLink, FileText, Link2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { PostPin } from "@/components/charts/time-chart";
import { confirmAsk } from "@/components/app/ask";
import { CreatorLinks } from "@/components/app/creator-links";
import { DataTable } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat";
import { Empty, ErrorNote, btn, field } from "@/components/ui/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { qk, useAllCreators, useCampaigns } from "@/lib/queries";
import { METRICS, METRIC_WORD } from "@/lib/pages";
import type { CampaignReport, Deliverable, Kind } from "@/lib/types";
import { cap, compact, inr, rate, shortDate } from "@/lib/format";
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
                      <span className="relative font-mono text-micro text-muted-foreground tnum">{c.posted}/{c.deliverables}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-3 text-ui text-muted-foreground">No campaigns yet.</p>}
          </nav>
        </div>
        {id && camps.data?.some((c) => c.id === id) ? <Detail id={id} /> : <Empty title="Pick or create a campaign">Then add what each creator owes you, with fees and due dates.</Empty>}
      </div>
    </div>
  );
}

const FORMATS: Kind[] = ["reel", "carousel", "photo", "story"];
const day = (d: string) => shortDate(d.slice(0, 10));
const AD: Record<string, { text: string; tone?: string }> = {
  properly_disclosed: { text: "Labelled" },
  denied_sponsorship: { text: "Says not sponsored", tone: "text-down" },
  likely_hidden: { text: "Not found", tone: "text-warn" },
  unclear: { text: "Not found", tone: "text-warn" },
};

function StatusCell({ d }: { d: Deliverable }) {
  const [text, dot, tone] = d.status === "posted" && d.matched_by === "creator" && !d.stats_at && d.kind !== "story" ? ["Live, not read yet", "border border-ink-2", "text-ink-2"]
    : d.status === "posted" ? [`Live${d.posted_at ? ", " + day(d.posted_at) : ""}`, "bg-up", "text-ink"]
    : d.status === "cancelled" ? ["Cancelled", "bg-line-strong", "text-muted-foreground"]
    : d.missed ? [`Missed, was due ${day(d.due!)}`, "bg-warn", "text-warn"]
    : [d.due ? `Due ${day(d.due)}` : "Planned", "border border-ink-2", "text-ink-2"];
  return <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", tone)}><span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} />{text}</span>;
}

function Detail({ id }: { id: number }) {
  const qc = useQueryClient();
  const router = useRouter();
  const q = useQuery({ queryKey: qk.campaign(id), queryFn: () => api.campaign(id) });
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<Deliverable | null>(null);
  const changed = () => { qc.invalidateQueries({ queryKey: qk.campaign(id) }); qc.invalidateQueries({ queryKey: qk.campaigns }); qc.invalidateQueries({ queryKey: ["creator"] }); };
  const match = useMutation({
    mutationFn: () => api.matchCampaign(id),
    onSuccess: (r) => { changed(); toast(r.errors[0] || `${r.matched ? `${r.matched} live post${r.matched === 1 ? "" : "s"} found` : "No new live posts"}, ${r.refreshed} updated`); },
    onError: (e) => toast(e.message),
  });
  const drop = useMutation({ mutationFn: () => api.deleteCampaign(id), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.campaigns }); router.push("/campaigns/"); toast("Campaign deleted"); }, onError: (e) => toast(e.message) });
  if (q.isError) return <ErrorNote error={q.error} />;
  if (!q.data) return <Skeleton className="h-[480px] rounded-xl" />;
  const { campaign: c, totals: t, status: s, deliverables: ds, ad_label: ad } = q.data;
  const active = ds.filter((d) => d.status !== "cancelled");
  const creators = [...new Set(active.map((x) => x.username))];
  const over = t.budget_left != null && t.budget_left < 0;
  const next = active.filter((d) => d.status === "planned" && d.due && !d.missed).map((d) => d.due!).sort()[0];
  return (
    <motion.div key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0"><h2 className="text-h3 font-semibold tracking-[-0.02em] text-ink">{c.name}</h2>
          <p className="text-ui text-muted-foreground">{[c.client || "No client", c.brand && "@" + c.brand, c.hashtags, c.starts && `${day(c.starts)}${c.ends ? "–" + day(c.ends) : " onwards"}`].filter(Boolean).join(" · ")}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn.icon} aria-label="Delete campaign" onClick={async () => { if (await confirmAsk({ title: `Delete “${c.name}”?`, body: "Its deliverables and numbers go too. Creators stay saved.", confirm: "Delete campaign" })) drop.mutate(); }}><Trash2 /></button>
          <button type="button" className={btn.ghost} onClick={() => setEditing(true)}><Pencil aria-hidden />Edit</button>
          <button type="button" className={btn.secondary} onClick={() => match.mutate()} disabled={match.isPending || !active.length}><RefreshCw aria-hidden className={cn(match.isPending && "animate-spin")} />{match.isPending ? "Checking…" : "Find live posts"}</button>
          <a className={btn.primary} href={`/report/?campaign=${id}`} target="_blank" rel="noreferrer"><FileText aria-hidden />Client report</a>
        </div>
      </div>

      <StatGrid cols={3} items={[
        {
          label: t.budget == null ? "Committed" : over ? "Over budget" : "Budget left", hero: true,
          value: t.budget == null ? (t.fee ? inr(t.fee) : null) : inr(Math.abs(t.budget_left!)),
          note: t.budget ? (
            <span className="flex w-full items-center gap-2">{inr(t.fee)} of {inr(t.budget)} committed
              <span aria-hidden className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20"><span className={cn("block h-full rounded-full", over ? "bg-[#FFC2C2]" : "bg-white")} style={{ width: `${Math.min(100, (t.fee / t.budget) * 100)}%` }} /></span>
            </span>) : t.fee ? "Fees for planned and live posts" : "Add a budget or fees",
        },
        { label: "Posts live", value: active.length ? `${s.posted} of ${active.length}` : null, tone: s.missed ? "warn" : "default",
          note: !active.length ? "Add the first deliverable" : s.missed ? `${s.missed} missed` : next ? `Next due ${day(next)}` : s.planned ? "No due dates set" : "All live" },
        { label: "Views", value: t.views ? compact(t.views) : null, note: active.some((d) => d.from_creator.includes("views")) ? "Reels, and posts with a confirmed screenshot" : t.views ? "Reels only" : "From reels, or a confirmed screenshot" },
        { label: "Cost per 1K views", value: t.cpm ? rate(t.cpm) : null, note: t.cpm ? "Fees of posts with views ÷ views" : "Needs views and a fee" },
        { label: "Engagements", value: t.engagements ? compact(t.engagements) : null, note: s.posted && !t.engagements ? "Not read yet" : s.posted ? (t.cpe ? `${rate(t.cpe)} each` : `${compact(t.likes)} likes, ${compact(t.comments)} comments`) : "Nothing live yet" },
        { label: "Media value", value: t.emv ? inr(t.emv) : null, note: t.emv ? "What this reach would cost as ads" : s.posted ? "Not read yet" : "Nothing live yet", info: "Earned media value: an estimate from views and engagement, not money received." },
      ]} />

      {!c.brand && !c.hashtags && active.some((d) => d.status === "planned") && (
        <p className="text-ui text-ink-2">Live posts can&apos;t be found on their own yet. <button type="button" className="font-medium text-brand-ink hover:underline" onClick={() => setEditing(true)}>Add the brand handle or a hashtag</button></p>
      )}

      <AddDeliverable id={id} onAdded={changed} />

      {ds.length ? (
        <DataTable rows={ds} rowKey={(d) => d.id} title="Deliverables" onRowClick={setOpen} columns={[
          { key: "creator", header: "Creator", sort: (d) => d.username, cell: (d) => (
            <button type="button" className="flex items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <PostPin thumb={d.thumb} kind={d.kind} className="w-8 shrink-0" />
              <span className="min-w-0"><span className="block truncate font-medium text-ink">@{d.username}</span><span className="block text-caption text-muted-foreground">{cap(d.kind)}</span></span>
            </button>) },
          { key: "status", header: "Status", sort: (d) => (d.missed ? "0" : d.status) + (d.due || ""), cell: (d) => <StatusCell d={d} /> },
          { key: "fee", header: "Fee", align: "right", hide: "sm", sort: (d) => d.fee, cell: (d) => (d.fee != null ? inr(d.fee) : "–") },
          { key: "views", header: "Views", align: "right", hide: "md", sort: (d) => d.views, cell: (d) => compact(d.views) },
          { key: "eng", header: "Engagements", align: "right", hide: "md", sort: (d) => d.engagements, cell: (d) => compact(d.engagements) },
          { key: "ad", header: "#ad", hide: "md", info: ad.note, cell: (d) => <span className={cn("whitespace-nowrap", AD[d.disclosure || ""]?.tone)}>{AD[d.disclosure || ""]?.text || "–"}</span> },
          { key: "open", header: <span className="sr-only">Instagram</span>, align: "right", cell: (d) => d.url ? <a href={d.url} target="_blank" rel="noreferrer" aria-label={`Open @${d.username}'s post on Instagram`} onClick={(e) => e.stopPropagation()} className={btn.icon}><ExternalLink /></a> : null },
        ]} />
      ) : <Empty title="No deliverables yet">Add what each creator owes you. Live posts that tag the brand are then found for you.</Empty>}
      {ad.missing > 0 && <p className="text-ui text-muted-foreground"><span className="font-medium text-ink">{ad.missing} of {ad.checked} live posts have no #ad in the caption.</span> {ad.note}</p>}

      <CreatorLinks id={id} deliverables={ds} />
      <Utm name={c.name} creators={creators} />
      {editing && <CampaignDialog c={c} onClose={() => setEditing(false)} onSaved={changed} />}
      {open && <DeliverableDialog d={open} onClose={() => setOpen(null)} onSaved={changed} />}
    </motion.div>
  );
}

const L = ({ text, wide, children }: { text: string; wide?: boolean; children: React.ReactNode }) => (
  <label className={cn("block min-w-0", wide && "sm:col-span-2")}><span className="mb-1.5 block text-caption text-muted-foreground">{text}</span>{children}</label>
);

function AddDeliverable({ id, onAdded }: { id: number; onAdded: () => void }) {
  const known = useAllCreators().data?.results || [];
  const [f, setF] = useState({ users: "", kind: "reel" as Kind, due: "", fee: "", url: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const users = f.users.split(/[\s,]+/).map((u) => u.replace(/^@/, "").toLowerCase()).filter(Boolean);
  const add = useMutation({
    mutationFn: async () => {
      await api.addDeliverables(id, users.map((username) => ({ username, kind: f.kind, due: f.due || null, fee: f.fee ? Number(f.fee) : null, ...(f.url ? { url: f.url.trim() } : {}) })));
      if (f.url) await api.matchCampaign(id).catch(() => null); // it is saved; numbers also arrive with the next check
    },
    onSuccess: () => { toast(users.length === 1 ? "Deliverable added" : `${users.length} deliverables added`); setF({ ...f, users: "", url: "" }); onAdded(); },
    onError: (e) => toast(e.message),
  });
  return (
    <form className="card-surface grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_112px_144px_112px_minmax(0,1.2fr)_auto] xl:items-end" onSubmit={(e) => { e.preventDefault(); if (users.length) add.mutate(); }}>
      <L text="Creators"><input className={field} list="camp-creators" value={f.users} onChange={set("users")} placeholder="@one, @two" required /></L>
      <datalist id="camp-creators">{known.map((r) => <option key={r.username} value={r.username}>{r.name}</option>)}</datalist>
      <L text="Format"><select className={field} value={f.kind} onChange={set("kind")}>{FORMATS.map((k) => <option key={k} value={k}>{cap(k)}</option>)}</select></L>
      <L text="Due"><input className={field} type="date" value={f.due} onChange={set("due")} /></L>
      <L text="Fee each ₹"><input className={field} type="number" min="0" value={f.fee} onChange={set("fee")} /></L>
      <L text="Link, if already live"><input className={field} value={f.url} onChange={set("url")} disabled={users.length > 1} placeholder="instagram.com/reel/…" /></L>
      <button className={cn(btn.primary, "h-10 self-end")} disabled={add.isPending || !users.length}><Plus aria-hidden />{add.isPending ? "Adding…" : "Add"}</button>
    </form>
  );
}

function DeliverableDialog({ d, onClose, onSaved }: { d: Deliverable; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ kind: d.kind, due: d.due || "", fee: d.fee?.toString() || "", url: d.url || "", notes: d.notes || "", status: d.status });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const done = (m: string) => () => { onSaved(); onClose(); toast(m); };
  const save = useMutation({
    mutationFn: () => {
      const url = f.url.trim(), newLink = url !== (d.url || "");
      return api.editDeliverable(d.id, { kind: f.kind, due: f.due || null, fee: f.fee === "" ? null : Number(f.fee), notes: f.notes,
        ...(newLink ? { url } : {}), ...(newLink && url ? { status: "posted" as const } : f.status !== d.status ? { status: f.status } : {}) });
    },
    onSuccess: done("Saved"), onError: (e) => toast(e.message),
  });
  const drop = useMutation({ mutationFn: () => api.deleteDeliverable(d.id), onSuccess: done("Deliverable removed"), onError: (e) => toast(e.message) });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-32px)] gap-0 overflow-y-auto rounded-2xl p-6 shadow-lg sm:max-w-[520px]">
        <DialogTitle className="text-title font-semibold tracking-[-0.01em] text-ink">@{d.username}</DialogTitle>
        <DialogDescription className="mt-1 text-ui text-muted-foreground"><Link href={`/creator/?u=${encodeURIComponent(d.username)}`} className="hover:text-ink hover:underline">Open profile</Link></DialogDescription>
        {d.insights && (
          <dl className="mt-4 grid grid-cols-2 gap-x-6 rounded-xl border border-line px-4 py-2 text-ui">
            <dt className="col-span-2 py-1.5 text-caption text-muted-foreground">Confirmed from the creator&apos;s Insights</dt>
            {METRICS.filter((k) => d.insights![k] != null).map((k) => <div key={k} className="flex justify-between gap-3 py-1.5"><dt className="text-ink-2">{METRIC_WORD[k]}</dt><dd className="font-medium text-ink tnum">{d.insights![k].toLocaleString("en-IN")}</dd></div>)}
          </dl>
        )}
        <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <L text="Status"><select className={field} value={f.status} onChange={set("status")}><option value="planned">Planned</option><option value="posted">Live</option><option value="cancelled">Cancelled</option></select></L>
          <L text="Format"><select className={field} value={f.kind} onChange={set("kind")}>{FORMATS.map((k) => <option key={k} value={k}>{cap(k)}</option>)}</select></L>
          <L text="Due"><input className={field} type="date" value={f.due} onChange={set("due")} /></L>
          <L text="Fee ₹"><input className={field} type="number" min="0" value={f.fee} onChange={set("fee")} /></L>
          <L text="Post link" wide><input className={field} value={f.url} onChange={set("url")} placeholder="instagram.com/reel/…" /></L>
          <L text="Notes" wide><textarea className={cn(field, "h-20 resize-y py-2")} value={f.notes} onChange={set("notes")} maxLength={1000} /></L>
          <div className="mt-1 flex items-center justify-between gap-2 sm:col-span-2">
            <button type="button" className={cn(btn.ghost, "text-bad hover:text-bad")} onClick={() => drop.mutate()} disabled={drop.isPending}><Trash2 aria-hidden />Remove</button>
            <button className={btn.primary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CampaignDialog({ c, onClose, onSaved }: { c: CampaignReport["campaign"]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: c.name, client: c.client, brand: c.brand, hashtags: c.hashtags, starts: c.starts || "", ends: c.ends || "", budget: c.budget?.toString() || "", goal: c.goal, brief: c.brief });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = useMutation({
    mutationFn: () => api.editCampaign(c.id, { ...f, starts: f.starts || null, ends: f.ends || null, budget: f.budget === "" ? null : Number(f.budget) }),
    onSuccess: () => { onSaved(); onClose(); toast("Campaign saved"); }, onError: (e) => toast(e.message),
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-32px)] gap-0 overflow-y-auto rounded-2xl p-6 shadow-lg sm:max-w-[560px]">
        <DialogTitle className="text-title font-semibold tracking-[-0.01em] text-ink">Edit campaign</DialogTitle>
        <DialogDescription className="mt-1 text-ui text-muted-foreground">A post counts when it tags the brand or uses a campaign hashtag, from the start date on</DialogDescription>
        <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <L text="Name"><input className={field} value={f.name} onChange={set("name")} required /></L>
          <L text="Client"><input className={field} value={f.client} onChange={set("client")} /></L>
          <L text="Brand handle"><input className={field} value={f.brand} onChange={set("brand")} placeholder="@brand" /></L>
          <L text="Hashtags"><input className={field} value={f.hashtags} onChange={set("hashtags")} placeholder="#DiwaliDrop" /></L>
          <L text="Starts"><input className={field} type="date" value={f.starts} onChange={set("starts")} /></L>
          <L text="Ends"><input className={field} type="date" value={f.ends} onChange={set("ends")} /></L>
          <L text="Budget ₹"><input className={field} type="number" min="0" value={f.budget} onChange={set("budget")} /></L>
          <L text="Goal"><input className={field} value={f.goal} onChange={set("goal")} maxLength={500} /></L>
          <L text="Brief for creators" wide><textarea className={cn(field, "h-28 resize-y py-2")} value={f.brief} onChange={set("brief")} maxLength={5000} /></L>
          <div className="mt-1 flex justify-end gap-2 sm:col-span-2"><button type="button" className={btn.ghost} onClick={onClose}>Cancel</button><button className={btn.primary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</button></div>
        </form>
      </DialogContent>
    </Dialog>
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
        <input className={cn(field, "min-w-0 sm:flex-1")} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Landing page, like yourbrand.in/diwali" aria-label="Landing page" required />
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
