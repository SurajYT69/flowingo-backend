"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api, img } from "@/lib/api";
import { compact, costRange, inr, rate, lakh, median, pct, shortDate } from "@/lib/format";
import type { PdfCreator, PdfDoc } from "@/lib/pdf";

function useTitle(t?: string) { useEffect(() => { if (t) document.title = t; }, [t]); }

const SORTS = { er: "Engagement on followers", followers: "Followers", views: "Median views", cost: "Est. cost (low first)" } as const;
type Sort = keyof typeof SORTS;

const today = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

export function ReportView() {
  const sp = useSearchParams();
  const list = Number(sp.get("list")) || null, camp = Number(sp.get("campaign")) || null;
  const [sort, setSort] = useState<Sort>("er");
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  useEffect(() => { import("jspdf"); }, []); // fetch the PDF code while the report loads, so the click starts at once
  useEffect(() => { // and get every photo PDF-ready in the background, so Download has nothing left to fetch
    if (!doc) return;
    const t = setTimeout(() => import("@/lib/pdf").then((m) => m.warm(doc)), 1500);
    return () => clearTimeout(t);
  }, [doc]);
  async function download() {
    if (!doc) return;
    setBusy(true);
    try { await (await import("@/lib/pdf")).savePdf(doc); }
    catch (e) { toast("PDF failed: " + (e as Error).message + ". Use Print instead"); }
    finally { setBusy(false); }
  }
  return (
    <div className="min-h-dvh bg-[#EDEDEF] print:bg-white">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-[#EDEDEF]/90 px-4 py-3 sm:px-6 backdrop-blur print:hidden">
        <Link href={camp ? `/campaigns/?id=${camp}` : list ? `/lists/?id=${list}` : "/"} className={btn.ghost}><ArrowLeft aria-hidden />Back to Flowingo</Link>
        <div className="flex flex-wrap items-center gap-2">
          {list ? (
            <label className="flex items-center gap-2 text-ui text-ink-2">Sort by
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 rounded-md border border-line-strong bg-white px-2 text-ui text-ink">
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          ) : null}
          <button type="button" className={btn.secondary} onClick={() => print()}><Printer aria-hidden />Print</button>
          <button type="button" className={btn.primary} onClick={download} disabled={busy || !doc}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}{busy ? "Making PDF…" : "Download PDF"}</button>
        </div>
      </div>
      <article className="mx-auto mb-12 mt-2 w-[210mm] max-w-[calc(100vw-32px)] bg-white px-5 py-8 sm:px-[16mm] sm:py-[18mm] shadow-[0_8px_32px_-8px_rgb(0_0_0/.12)] print:m-0 print:w-auto print:max-w-none print:p-0 print:shadow-none">
        {camp ? <CampaignReport id={camp} onDoc={setDoc} /> : list ? <ListReport id={list} sort={sort} onDoc={setDoc} /> : <p>Open a report from a shortlist or a campaign.</p>}
        <footer className="mt-8 flex justify-between gap-6 border-t border-line pt-3 text-micro text-muted-foreground">
          <span>Prepared {today()}</span>
          <span className="text-right">Engagement is the median of posts older than 48 hours. Costs and media value are estimates. Public data via Instagram.</span>
        </footer>
      </article>
      <style>{"@page { size: A4; margin: 14mm; }"}</style>
    </div>
  );
}

function Cover({ kicker, title, meta }: { kicker: string; title: string; meta: string }) {
  return (
    <header className="mb-7 flex items-start justify-between border-b border-line pb-5">
      <div><div className="text-caption text-muted-foreground">{kicker}</div>
        <h1 className="mt-1 text-h1 font-medium leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        <div className="mt-1 text-ui text-muted-foreground">{meta}</div></div>
      <Logo className="h-[22px] w-auto" />
    </header>
  );
}
/** Headline figures. The first is the report's one cobalt figure (prints with its colour). */
const Fig = ({ label, value, hero }: { label: string; value: string; hero?: boolean }) => (
  <div className={hero ? "cobalt-hero rounded-lg px-4 py-3 [print-color-adjust:exact]" : "rounded-lg bg-surface-2 px-4 py-3"}>
    <div className={hero ? "text-micro text-white/75" : "text-micro text-muted-foreground"}>{label}</div>
    <div className={hero ? "mt-1 text-h3 font-medium tracking-[-0.02em] text-white tnum" : "mt-1 text-h3 font-medium tracking-[-0.02em] text-ink tnum"}>{value}</div>
  </div>
);

const FOOTER: [string, string] = ["", "Engagement is the median of posts older than 48 hours. Costs and media value are estimates. Public data via Instagram."];
const footer = (): [string, string] => ["Prepared " + today(), FOOTER[1]];

type Full = Awaited<ReturnType<typeof api.creator>>;
/** One creator's report block: the page and the PDF both draw from this, so they always match. */
function block(c: Full) {
  const m = c.metrics;
  const top = [...m.posts].filter((x) => x.age_h >= 48).sort((a, b) => (b.er || 0) - (a.er || 0)).slice(0, 3);
  const spons = (m.collabs || []).filter((x) => x.sponsored).slice(0, 3);
  return {
    name: c.name || c.username,
    sub: `@${c.username} · ${(m.niches || []).join(", ") || "–"}${m.languages?.length ? " · " + m.languages.join(", ") : ""}`,
    avatar: img(c.profile_picture_url),
    stats: [["Followers", compact(m.followers)], ["Eng. on followers", pct(m.er_median)], ["Median views", compact(m.views_median)], ["Est. cost", costRange(m.cost)]] as [string, string][],
    note: (m.by_kind?.reel ? `Reels: ${pct(m.by_kind.reel.er)} eng. on followers. ` : "") + (m.posts_per_week ? `Posts ${m.posts_per_week}× a week. ` : "")
      + `Authenticity: ${m.risk?.band || "unknown"}${m.risk?.band === "low" ? ", no warning signs" : m.risk?.reasons?.[0] ? " · " + m.risk.reasons[0] : ""}.`
      + (spons.length ? " Recent sponsored work: " + spons.map((x) => "@" + x.handle).join(", ") + "." : ""),
    thumbs: top.map((x) => img(x.thumb)),
    ids: top.map((x) => x.id),
  };
}

function ListReport({ id, sort, onDoc }: { id: number; sort: Sort; onDoc: (d: PdfDoc | null) => void }) {
  const q = useQuery({
    queryKey: ["report-list", id],
    queryFn: async () => {
      const [lists, res] = await Promise.all([api.lists(), api.creators({ list: id })]);
      const full = await Promise.all(res.results.map((r) => api.creator(r.username)));
      return { l: lists.find((x) => x.id === id), rows: res.results, full };
    },
  });
  useTitle(q.data ? `${q.data.l?.name || "Shortlist"} · creator shortlist` : undefined);
  const view = useMemo(() => {
    if (!q.data) return null;
    const { l, rows } = q.data;
    const key = (c: Full) => {
      const m = c.metrics;
      return sort === "followers" ? m.followers : sort === "views" ? m.views_median : sort === "cost" ? -(m.cost?.low ?? Infinity) : m.er_median;
    };
    const blocks = [...q.data.full].sort((a, b) => (key(b) ?? -Infinity) - (key(a) ?? -Infinity)).map((c) => ({ u: c.username, ...block(c) }));
    const sum = (f: (r: (typeof rows)[number]) => number | null | undefined) => rows.reduce((s, r) => s + (f(r) || 0), 0);
    const cover = { kicker: `Creator shortlist${l?.client ? " · for " + l.client : ""}`, title: l?.name || "Shortlist", meta: `${rows.length} creators · ${today()}` };
    const figs: [string, string][] = [
      ["Combined followers", compact(sum((r) => r.followers))], ["Est. views, one post each", compact(sum((r) => r.views_median))],
      ["Median eng. on followers", pct(median(rows.map((r) => r.er_median)))], ["Est. budget", `${inr(sum((r) => r.cost?.low))}–${lakh(sum((r) => r.cost?.high))}`],
    ];
    const creators: PdfCreator[] = blocks.map(({ name, sub, avatar, stats, note, thumbs }) => ({ name, sub, avatar, stats, note, thumbs }));
    return { cover, figs, blocks, doc: { file: `${cover.title} creator shortlist`, ...cover, figs, creators, footer: footer() } as PdfDoc };
  }, [q.data, sort]);
  useEffect(() => { onDoc(view?.doc || null); }, [view, onDoc]);
  if (!view) return <p className="text-muted-foreground">{q.isError ? "Could not build the report: " + (q.error as Error).message : "Loading…"}</p>;
  return (
    <>
      <Cover {...view.cover} />
      <div className="mb-7 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">{view.figs.map(([k, v], i) => <Fig key={k} label={k} value={v} hero={i === 0} />)}</div>
      {view.blocks.map((b) => (
        <section key={b.u} className="grid grid-cols-[1fr_210px] gap-5 border-t border-line py-4 [break-inside:avoid]">
          <div>
            <div className="flex items-center gap-3"><Avatar src={b.avatar} name={b.name} size={42} />
              <div><div className="text-lead font-medium text-ink">{b.name}</div><div className="text-caption text-muted-foreground">{b.sub}</div></div></div>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-micro text-muted-foreground">
              {b.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="mt-0.5 text-body font-medium text-ink tnum">{v}</dd></div>)}
            </dl>
            <p className="mt-2 text-caption leading-5 text-ink-2">{b.note}</p>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {b.thumbs.map((t, i) => t ? <img key={b.ids[i]} src={t} alt="" className="aspect-[4/5] w-full rounded object-cover" /> : <span key={b.ids[i]} className="aspect-[4/5] rounded bg-surface-2" />)}
          </div>
        </section>
      ))}
    </>
  );
}

const HEAD = ["Creator", "Post", "Views", "Likes", "Comments", "Eng. on followers", "Media value", "Cost"];

function CampaignReport({ id, onDoc }: { id: number; onDoc: (d: PdfDoc | null) => void }) {
  const q = useQuery({ queryKey: ["campaign", id], queryFn: () => api.campaign(id) });
  useTitle(q.data ? `${q.data.campaign.name} · campaign report` : undefined);
  const view = useMemo(() => {
    if (!q.data) return null;
    const { campaign: c, totals: t } = q.data;
    const posts = q.data.deliverables.filter((d) => d.status === "posted");
    const cover = { kicker: `Campaign report${c.client ? " · for " + c.client : ""}${c.brand ? " · @" + c.brand : ""}`, title: c.name,
      meta: `${posts.length} posts · ${new Set(posts.map((p) => p.username)).size} creators · ${today()}` };
    const figs: [string, string][] = [["Views", compact(t.views)], ["Engagements", compact(t.engagements)], ["Est. media value", inr(t.emv)],
      [t.cpe ? "Cost per engagement" : "Spend", t.cpe ? rate(t.cpe) : t.fee_posted ? inr(t.fee_posted) : "–"]];
    const rows = posts.map((p) => [`@${p.username}`, `${p.kind} ${p.posted_at ? shortDate(p.posted_at.slice(0, 10)) : ""}`, compact(p.views), compact(p.likes), compact(p.comments), pct(p.er), inr(p.emv), p.fee ? inr(p.fee) : "–"]);
    return { cover, figs, posts, doc: { file: `${c.name} campaign report`, ...cover, figs, table: { head: HEAD, rows }, footer: footer() } as PdfDoc };
  }, [q.data]);
  useEffect(() => { onDoc(view?.doc || null); }, [view, onDoc]);
  if (!view) return <p className="text-muted-foreground">{q.isError ? "Could not build the report: " + (q.error as Error).message : "Loading…"}</p>;
  return (
    <>
      <Cover {...view.cover} />
      <div className="mb-7 grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">{view.figs.map(([k, v], i) => <Fig key={k} label={k} value={v} hero={i === 0} />)}</div>
      <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full min-w-[560px] border-collapse print:min-w-0 text-caption">
        <thead><tr className="border-b border-line text-left text-muted-foreground">
          {HEAD.map((h, i) => <th key={h} className={"py-2 font-normal " + (i > 1 ? "text-right" : "")}>{h}</th>)}
        </tr></thead>
        <tbody>{view.posts.map((p) => (
          <tr key={p.id} className="border-b border-line tnum">
            <td className="py-2.5 font-medium text-ink">@{p.username}</td>
            <td><a href={p.url || undefined} className="text-ink-2 underline decoration-line-strong underline-offset-2">{p.kind} {p.posted_at ? shortDate(p.posted_at.slice(0, 10)) : ""}</a></td>
            <td className="text-right">{compact(p.views)}</td><td className="text-right">{compact(p.likes)}</td><td className="text-right">{compact(p.comments)}</td>
            <td className="text-right">{pct(p.er)}</td><td className="text-right">{inr(p.emv)}</td><td className="text-right">{p.fee ? inr(p.fee) : "–"}</td>
          </tr>
        ))}</tbody>
      </table>
      </div>
    </>
  );
}
