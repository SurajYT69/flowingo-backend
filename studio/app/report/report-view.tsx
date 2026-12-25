"use client";
/* Two pages you read first and then send as a PDF: /report/?list= is a list of creators for a client, /report/?campaign= is what a campaign brought.
   The page and the PDF are drawn from the same words and numbers, so they always match. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpDown, Download, FileQuestion, Loader2, Printer } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { aboutOf } from "@/components/app/creators/saved-data";
import { inline, kindWord, liveWords, onDay, plural, rupees } from "@/components/app/creators/campaign-words";
import { Avatar } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { api, ApiError, img } from "@/lib/api";
import { longDate } from "@/lib/clients";
import { cap, compact, costRange, inr, istDay, lakh, median, pct, rate } from "@/lib/format";
import type { PdfDoc } from "@/lib/pdf";
import { qk } from "@/lib/queries";
import { cn } from "@/lib/utils";

const SORTS = { er: "Engagement on followers", followers: "Followers", views: "Usual views", cost: "Price, lowest first" } as const;
type Sort = keyof typeof SORTS;
const today = () => longDate(istDay());
const FOOTER = "Prices and what it would cost as ads are estimates. Public numbers from Instagram. Made with Flowingo";

export function ReportView() {
  const sp = useSearchParams();
  const list = Number(sp.get("list")) || null, camp = Number(sp.get("campaign")) || null;
  const [doc, setDoc] = useState<PdfDoc | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { import("jspdf"); }, []); // fetch the PDF code while the page loads, so the tap starts at once
  useEffect(() => { // and get every photo ready in the background, so there is nothing left to fetch
    if (!doc) return;
    document.title = doc.title;
    const t = setTimeout(() => import("@/lib/pdf").then((m) => m.warm(doc)), 1500);
    return () => clearTimeout(t);
  }, [doc]);
  const download = async () => {
    if (!doc) return;
    setBusy(true);
    try { await (await import("@/lib/pdf")).savePdf(doc); }
    catch { toast(matchMedia("(min-width: 768px)").matches ? "The PDF could not be made. Try again, or use Print and choose Save as PDF" : "The PDF could not be made. Check your internet connection and try again"); } // Print stands only on wider screens
    finally { setBusy(false); }
  };
  const back = camp ? `/campaigns/?id=${camp}` : list ? `/lists/?id=${list}` : "/lists/";
  return (
    <div className="min-h-dvh print:bg-white">
      <div className="mx-auto max-w-[960px] px-4 pb-10 md:px-8 print:max-w-none print:p-0">
        <div className="flex h-20 items-center justify-between gap-2 print:hidden">
          <span className="flex items-center gap-1.5"><Link href={back} aria-label={camp ? "Back to the campaign" : "Back to the list"} className={cn(btn.icon, "-ml-2.5 text-ink")}><ArrowLeft /></Link><Logo className="h-5 w-auto md:h-5.5" /></span>
          <span className="flex items-center gap-2">
            <button type="button" className={cn(btn.ghost, "hidden md:inline-flex", !doc && "invisible")} onClick={() => print()}><Printer aria-hidden />Print</button>
            <button type="button" className={cn(btn.secondary, "md:h-12", !doc && "invisible")} onClick={download} disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}{busy ? "Making it" : <span><span className="hidden md:inline">Download </span>PDF</span>}</button>
          </span>
        </div>
        {camp ? <CampaignResults id={camp} onDoc={setDoc} /> : list ? <ListForClient id={list} onDoc={setDoc} />
          : <Empty icon={FileQuestion} title="Nothing to show here" action={<Link href="/lists/" className={btn.primary}>See my lists</Link>}>Open this page from a list or from a campaign</Empty>}
        {doc && <p className="mt-6 text-ui text-muted-foreground print:mt-2.5 print:text-caption">{FOOTER}</p>}
      </div>
      <style>{"@page { size: A4; margin: 14mm; } @media print { html, body { background: #fff; } }"}</style>
    </div>
  );
}

const Facts = ({ d, className }: { d: PdfDoc; className?: string }) => <dl className={cn("card-surface divide-y divide-line rounded-2xl px-4 md:hidden print:hidden", className)}>{d.figs.map(([k, v]) => <div key={k} className="flex min-h-13 items-center justify-between gap-4"><dt className="text-ui text-ink-2">{k}</dt><dd className="text-body font-medium text-ink tnum">{v}</dd></div>)}</dl>;

function Cover({ d }: { d: PdfDoc }) {
  return (
    <>
      <header className="mb-3.5 md:mb-5"><p className="text-ui text-muted-foreground md:text-body">{d.kicker.replace(/ \d{4}$/, "")}</p><h1 className="text-head font-semibold tracking-[-0.03em] text-ink [overflow-wrap:anywhere] md:text-h1">{d.title}</h1><p className="mt-1 text-ui text-muted-foreground md:text-body">{d.meta}</p></header>
      {/* The one blue card. Phones show the sentence and list the other numbers in Facts, wider screens and paper show both here. */}
      <section className="cobalt-hero flex flex-wrap items-center justify-between gap-x-10 gap-y-4 rounded-2xl px-5 py-4 shadow-none! [print-color-adjust:exact] md:px-7 md:py-6">
        <div><p className="text-ui text-white/82">{d.hero.top}</p><p className="mt-0.5 text-h1 font-semibold tracking-[-0.035em] text-white tnum">{d.hero.big}</p><p className="mt-1 text-ui text-white/82">{d.hero.bottom}</p></div>
        <dl className="hidden gap-9 md:flex print:flex">{d.figs.map(([k, v]) => <div key={k}><dt className="text-ui text-white/82">{k}</dt><dd className="text-h3 font-semibold tracking-[-0.02em] text-white tnum">{v}</dd></div>)}</dl>
      </section>    </>
  );
}

const Waiting = () => <div role="status" aria-label="Loading" className="space-y-3"><div className="h-4 w-48 rounded bg-soft" /><div className="h-9 w-72 max-w-full rounded-lg bg-soft" /><div className="h-28 rounded-2xl bg-soft" /><div className="grid gap-3 md:grid-cols-2 md:gap-4"><div className="h-72 rounded-2xl bg-soft" /><div className="h-72 rounded-2xl bg-soft" /></div></div>;
/** Deleted is not the same as failed. */
const Failed = ({ q, what, href, all }: { q: { error: unknown; isFetching: boolean; refetch: () => unknown }; what: string; href: string; all: string }) =>
  q.error instanceof ApiError && q.error.status === 404 ? <Empty icon={FileQuestion} title={`This ${what} does not exist any more`} action={<Link href={href} className={btn.primary}>{all}</Link>} />
    : <ErrorNote what={`this ${what}`} error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />;

/* ---------- a list of creators for a client ---------- */
type Full = Awaited<ReturnType<typeof api.creator>>;
/** One creator, for the page and for the PDF. */
function block(c: Full) {
  const m = c.metrics, paid = (m.collabs || []).filter((x) => x.sponsored).slice(0, 3).map((x) => "@" + x.handle), why = m.risk?.reasons?.[0];
  const fakes = { low: "No warning signs of fake followers", medium: "Some signs of fake followers", high: "Strong signs of fake followers", unknown: "Fake followers not checked" }[m.risk?.band || "unknown"];
  const best = [...m.posts].filter((x) => x.age_h >= 48).sort((a, b) => (b.er || 0) - (a.er || 0)).slice(0, 3);
  return {
    name: c.name || "@" + c.username, handle: "@" + c.username, about: aboutOf(m), avatar: img(c.profile_picture_url),
    followers: compact(m.followers), views: compact(m.views_median), price: costRange(m.cost), er: pct(m.er_median, 1),
    note: [m.posts_per_week ? `${m.posts_per_week} posts a week` : "", fakes + (why && m.risk?.band !== "low" ? `: ${why.charAt(0).toLowerCase() + why.slice(1)}` : ""), paid.length ? `Paid posts lately for ${paid.join(", ")}` : ""].filter(Boolean).join(". "),
    languages: (m.languages || []).map(cap).join(", "), posts: best.map((x) => ({ id: x.id, kind: x.kind, src: x.thumb || null })),
  };
}

function ListForClient({ id, onDoc }: { id: number; onDoc: (d: PdfDoc | null) => void }) {
  const [sort, setSort] = useState<Sort>("er");
  const q = useQuery({
    queryKey: ["report-list", id], retry: false,
    queryFn: async () => {
      const [lists, res] = await Promise.all([api.lists(), api.creators({ list: id })]), list = lists.find((x) => x.id === id);
      if (!list) throw new ApiError("list not found", 404);
      return { list, rows: res.results, full: await Promise.all(res.results.map((r) => api.creator(r.username))) };
    },
  });
  const view = useMemo(() => {
    if (!q.data) return null;
    const { list, rows, full } = q.data, n = rows.length;
    const key = ({ metrics: m }: Full) => (sort === "followers" ? m.followers : sort === "views" ? m.views_median : sort === "cost" ? -(m.cost?.low ?? Infinity) : m.er_median) ?? -Infinity;
    const people = [...full].sort((a, b) => key(b) - key(a)).map((c) => ({ u: c.username, ...block(c) }));
    const priced = rows.filter((r) => r.cost), seen = rows.filter((r) => r.views_median != null), sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    const doc: PdfDoc = {
      file: `${list.name} creators`, title: list.name, kicker: `${list.client ? `For ${list.client}, ` : ""}${today()}`, meta: plural(n, "creator"),
      hero: {
        top: !priced.length ? "Together" : n === 1 ? "One reel would cost about" : priced.length === n ? "One reel from each would cost about" : `One reel from ${priced.length} of them would cost about`,
        big: priced.length ? `${inr(sum(priced.map((r) => r.cost!.low)))} to ${lakh(sum(priced.map((r) => r.cost!.high)))}` : plural(n, "creator"),
        bottom: seen.length ? `and reach about ${compact(sum(seen.map((r) => r.views_median!)))} views${seen.length < n ? `, without ${plural(n - seen.length, "creator")} who ${n - seen.length === 1 ? "has" : "have"} no reels` : ""}` : "None of them has reels to count views from",
      },
      figs: [["Followers together", compact(sum(rows.map((r) => r.followers)))], ["Usual engagement on followers", pct(median(rows.map((r) => r.er_median)), 1)]],
      creators: people.map((p) => ({ name: p.name, handle: p.handle, sub: [p.handle, p.about, p.languages].filter(Boolean).join(", "), avatar: p.avatar, stats: [["Followers", p.followers], ["Usual views", p.views], ["Engagement on followers", p.er], ["Price for a reel", p.price]], note: p.note, thumbs: p.posts.map((x) => img(x.src)) })),
      footer: FOOTER,
    };
    return { doc, people };
  }, [q.data, sort]);
  useEffect(() => { onDoc(view?.people.length ? view.doc : null); }, [view, onDoc]);
  if (!view) return q.isError ? <Failed q={q} what="list" href="/lists/" all="See all saved creators" /> : <Waiting />;
  if (!view.people.length) return <Empty title="Nobody is in this list yet" action={<Link href={`/lists/?id=${id}`} className={btn.primary}>Open the list</Link>}>Add creators to the list, then come back for the PDF</Empty>;
  return (
    <>
      <Cover d={view.doc} />
      {view.people.length > 1 && (
        <div className="mt-3 flex justify-end print:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger className={cn(btn.ghost, "-mr-3")}><ArrowUpDown aria-hidden />Sorted by {SORTS[sort].toLowerCase()}</DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64"><DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>{Object.entries(SORTS).map(([k, v]) => <DropdownMenuRadioItem key={k} value={k} closeOnClick>{v}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <ul className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 print:mt-4 print:grid-cols-2", view.people.length > 1 ? "mt-1" : "mt-3")}>
        {view.people.map((p) => (
          <li key={p.u} className="card-surface rounded-2xl p-3.5 [break-inside:avoid] md:p-4 print:border print:border-line print:shadow-none!">
            <div className="flex items-center gap-3"><Avatar src={p.avatar} name={p.name} size={48} /><div className="min-w-0 [overflow-wrap:anywhere]"><h2 className="line-clamp-2 text-lead font-medium text-ink">{p.name}</h2>{p.name !== p.handle && <p className="text-ui text-ink-2">{p.handle}</p>}<p className="text-ui text-muted-foreground">{[p.about, p.languages].filter(Boolean).join(", ")}</p></div></div>
            {p.posts.length > 0 && <div className="my-3 grid grid-cols-3 gap-1.5 md:gap-2">{p.posts.map((x) => <Thumb key={x.id} src={x.src} kind={x.kind} className="aspect-[8/9] w-full rounded-[10px] print:aspect-[4/3]" />)}</div>}
            <dl className={cn("grid grid-cols-[1fr_1fr_1.5fr] gap-2", !p.posts.length && "mt-3")}>{[["Followers", p.followers], ["Usual views", p.views], ["Price for a reel", p.price]].map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="whitespace-nowrap text-ui font-medium text-ink tnum">{v}</dd></div>)}</dl>
            <p className="mt-2.5 border-t border-line pt-2.5 text-ui text-muted-foreground [overflow-wrap:anywhere]">{p.er === "–" ? "" : `${p.er} engagement on followers. `}{p.note}</p>
          </li>
        ))}
      </ul>
      {view.people.length > 1 && <Facts d={view.doc} className="mt-3" />}
    </>
  );
}

/* ---------- what a campaign brought ---------- */
function CampaignResults({ id, onDoc }: { id: number; onDoc: (d: PdfDoc | null) => void }) {
  const q = useQuery({ queryKey: qk.campaign(id), queryFn: () => api.campaign(id), retry: false });
  const view = useMemo(() => {
    if (!q.data) return null;
    const { campaign: c, totals: t, deliverables } = q.data, live = deliverables.filter((d) => d.status === "posted"), all = deliverables.filter((d) => d.status !== "cancelled").length;
    const people = new Set(live.map((d) => d.username)).size, when = c.starts ? (c.ends ? `${onDay(c.starts)} to ${onDay(c.ends)}` : `from ${onDay(c.starts)}`) : c.ends ? `until ${onDay(c.ends)}` : "";
    const posts = live.map((d) => ({
      id: d.id, name: d.name || "@" + d.username, handle: "@" + d.username, url: d.url, thumb: d.thumb, kind: d.kind, what: `${kindWord(d.kind)}${d.posted_at ? `, ${onDay(istDay(d.posted_at))}` : ""}`,
      numbers: [["Views", compact(d.views)], ["Likes", compact(d.likes)], ["Comments", compact(d.comments)], ["Engagement", pct(d.er, 1)], ["Cost as ads", d.emv ? inr(d.emv) : "–"], ["Fee", d.fee ? rupees(d.fee) : "–"]] as [string, string][],
    }));
    const doc: PdfDoc = {
      file: `${c.name} results`, title: c.name, kicker: `Campaign results${c.client ? ` for ${c.client}` : ""}, ${today()}`, meta: [when, inline(liveWords(live.length, all))].filter(Boolean).join(", ").replace(/^./, (x) => x.toUpperCase()),
      hero: t.views ? { top: "This campaign brought", big: `${compact(t.views)} views`, bottom: `from ${plural(live.length, "post")} by ${plural(people, "creator")}` }
        : { top: "This campaign brought", big: `${compact(t.engagements)} likes and comments`, bottom: `from ${plural(live.length, "post")} by ${plural(people, "creator")}` },
      figs: [...(t.views ? [["Likes and comments", compact(t.engagements)]] : []), t.cpm ? ["Cost per 1,000 views", rate(t.cpm)] : t.cpe ? ["Cost per like or comment", rate(t.cpe)] : ["Fees", t.fee_posted ? rupees(t.fee_posted) : "–"], ["Cost as ads", t.emv ? inr(t.emv) : "–"]] as [string, string][],
      table: { head: ["Creator", "Post", ...(posts[0]?.numbers.map(([k]) => k) || [])], rows: posts.map((p) => ({ sub: p.name === p.handle ? "" : p.handle, cells: [p.name, p.what, ...p.numbers.map(([, v]) => v)] })) },
      footer: FOOTER,
    };
    return { doc, posts, left: all - live.length };
  }, [q.data]);
  useEffect(() => { onDoc(view?.posts.length ? view.doc : null); }, [view, onDoc]);
  if (!view) return q.isError ? <Failed q={q} what="campaign" href="/campaigns/" all="See all campaigns" /> : <Waiting />;
  if (!view.posts.length) return <Empty title="Nothing is live yet" action={<Link href={`/campaigns/?id=${id}`} className={btn.primary}>Open the campaign</Link>}>Come back when the first post is out. Then its views, likes and cost stand here</Empty>;
  return (
    <>
      <Cover d={view.doc} />
      <Facts d={view.doc} className="mt-3" />
      <h2 className="mb-2.5 mt-6 text-title font-semibold tracking-[-0.015em] text-ink">Posts</h2>
      <ul className="card-surface divide-y divide-line rounded-2xl px-4 md:hidden print:hidden">
        {view.posts.map((p) => (
          <li key={p.id} className="py-4">
            <div className="flex items-center gap-3"><Thumb src={p.thumb} kind={p.kind} /><div className="min-w-0 flex-1"><h3 className="truncate text-lead font-medium text-ink">{p.name}</h3>{p.name !== p.handle && <p className="text-ui text-ink-2 [overflow-wrap:anywhere]">{p.handle}</p>}<p className="text-ui text-muted-foreground">{p.what}</p></div>{p.url && <a href={p.url} target="_blank" rel="noreferrer" aria-label={`See the post of ${p.name}`} className={cn(btn.ghost, "-mr-3 text-brand hover:text-brand")}>See</a>}</div>
            <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2.5">{p.numbers.map(([k, v]) => <div key={k}><dt className="text-caption text-muted-foreground">{k}</dt><dd className="text-ui font-medium text-ink tnum">{v}</dd></div>)}</dl>
          </li>
        ))}
      </ul>
      <div className="card-surface hidden rounded-2xl px-5 md:block print:block print:rounded-none print:px-0 print:shadow-none">
        <table className="w-full text-ui tnum">
          <thead><tr className="border-b border-line text-left text-caption text-muted-foreground"><th className="py-3 font-normal">Creator</th>{view.posts[0].numbers.map(([k]) => <th key={k} className="whitespace-nowrap py-3 pl-3 text-right font-normal">{k}</th>)}</tr></thead>
          <tbody>{view.posts.map((p) => (
            <tr key={p.id} className="border-b border-line last:border-0">
              <td className="py-3"><span className="flex items-center gap-3"><Thumb src={p.thumb} kind={p.kind} className="w-10" /><span className="min-w-0"><span className="block font-medium text-ink">{p.name}</span>{p.name !== p.handle && <span className="block text-ink-2">{p.handle}</span>}{p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="hit text-muted-foreground underline decoration-line-strong underline-offset-4 outline-none hover:text-ink focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">{p.what}</a> : <span className="text-muted-foreground">{p.what}</span>}</span></span></td>
              {p.numbers.map(([k, v]) => <td key={k} className="py-3 pl-3 text-right text-ink">{v}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="mt-3 text-ui text-muted-foreground">{view.left ? `${plural(view.left, "post")} ${view.left === 1 ? "is" : "are"} still to come. ` : ""}Engagement is likes and comments for every 100 followers. Cost as ads is what these views and likes would cost as adverts</p>
    </>
  );
}
