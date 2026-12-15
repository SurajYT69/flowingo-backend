"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { btn } from "@/components/ui/kit";
import { api, img } from "@/lib/api";
import { compact, costRange, inr, lakh, median, pct, shortDate } from "@/lib/format";

function useTitle(t?: string) { useEffect(() => { if (t) document.title = t; }, [t]); }

const today = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

export function ReportView() {
  const sp = useSearchParams();
  const list = Number(sp.get("list")) || null, camp = Number(sp.get("campaign")) || null;
  return (
    <div className="min-h-dvh bg-[#EDEDEF] print:bg-white">
      <div className="sticky top-0 z-10 flex items-center justify-between bg-[#EDEDEF]/90 px-6 py-3 backdrop-blur print:hidden">
        <Link href={camp ? `/campaigns/?id=${camp}` : list ? `/lists/?id=${list}` : "/"} className={btn.ghost}><ArrowLeft aria-hidden />Back to Flowingo</Link>
        <button type="button" className={btn.primary} onClick={() => print()}><Printer aria-hidden />Print or save as PDF</button>
      </div>
      <article className="mx-auto mb-12 mt-2 w-[210mm] max-w-[calc(100vw-32px)] bg-white px-[16mm] py-[18mm] shadow-[0_8px_32px_-8px_rgb(0_0_0/.12)] print:m-0 print:w-auto print:max-w-none print:p-0 print:shadow-none">
        {camp ? <CampaignReport id={camp} /> : list ? <ListReport id={list} /> : <p>Open a report from a shortlist or a campaign.</p>}
        <footer className="mt-8 flex justify-between gap-6 border-t border-line pt-3 text-[11px] text-muted-foreground">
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
      <div><div className="text-[12px] text-muted-foreground">{kicker}</div>
        <h1 className="mt-1 text-[34px] font-semibold leading-tight tracking-[-0.03em] text-ink">{title}</h1>
        <div className="mt-1 text-[13px] text-muted-foreground">{meta}</div></div>
      <Logo className="h-[22px] w-auto" />
    </header>
  );
}
const Fig = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-surface-2 px-4 py-3"><div className="text-[11px] text-muted-foreground">{label}</div><div className="mt-1 text-[20px] font-semibold tracking-[-0.02em] text-ink tnum">{value}</div></div>
);

function ListReport({ id }: { id: number }) {
  const q = useQuery({
    queryKey: ["report-list", id],
    queryFn: async () => {
      const [lists, res] = await Promise.all([api.lists(), api.creators({ list: id })]);
      const full = await Promise.all(res.results.map((r) => api.creator(r.username)));
      return { l: lists.find((x) => x.id === id), rows: res.results, full };
    },
  });
  useTitle(q.data ? `${q.data.l?.name || "Shortlist"} · creator shortlist` : undefined);
  if (!q.data) return <p className="text-muted-foreground">{q.isError ? "Could not build the report: " + (q.error as Error).message : "Loading…"}</p>;
  const { l, rows, full } = q.data;
  const sum = (f: (r: (typeof rows)[number]) => number | null | undefined) => rows.reduce((s, r) => s + (f(r) || 0), 0);
  return (
    <>
      <Cover kicker={`Creator shortlist${l?.client ? " · for " + l.client : ""}`} title={l?.name || "Shortlist"} meta={`${rows.length} creators · ${today()}`} />
      <div className="mb-7 grid grid-cols-4 gap-2">
        <Fig label="Combined followers" value={compact(sum((r) => r.followers))} />
        <Fig label="Est. views, one post each" value={compact(sum((r) => r.views_median))} />
        <Fig label="Median engagement" value={pct(median(rows.map((r) => r.er_median)))} />
        <Fig label="Est. budget" value={`${inr(sum((r) => r.cost?.low))}–${lakh(sum((r) => r.cost?.high))}`} />
      </div>
      {full.map((c) => {
        const m = c.metrics;
        const top = [...m.posts].filter((x) => x.age_h >= 48).sort((a, b) => (b.er || 0) - (a.er || 0)).slice(0, 3);
        const spons = (m.collabs || []).filter((x) => x.sponsored).slice(0, 3);
        return (
          <section key={c.username} className="grid grid-cols-[1fr_210px] gap-5 border-t border-line py-4 [break-inside:avoid]">
            <div>
              <div className="flex items-center gap-3"><Avatar src={img(c.profile_picture_url)} name={c.name || c.username} size={42} />
                <div><div className="text-[15px] font-semibold text-ink">{c.name || c.username}</div><div className="text-[12px] text-muted-foreground">@{c.username} · {(m.niches || []).join(", ") || "–"}{m.languages?.length ? " · " + m.languages.join(", ") : ""}</div></div></div>
              <dl className="mt-3 grid grid-cols-4 gap-2 text-[11px] text-muted-foreground">
                {[["Followers", compact(m.followers)], ["Engagement", pct(m.er_median)], ["Median views", compact(m.views_median)], ["Est. cost", costRange(m.cost)]].map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd className="mt-0.5 text-[14px] font-medium text-ink tnum">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-2 text-[12px] leading-5 text-ink-2">
                {m.by_kind?.reel ? `Reels: ${pct(m.by_kind.reel.er)} engagement. ` : ""}{m.posts_per_week ? `Posts ${m.posts_per_week}× a week. ` : ""}
                Authenticity: {m.risk?.band || "unknown"}{m.risk?.band === "low" ? ", no warning signs" : m.risk?.reasons?.[0] ? " · " + m.risk.reasons[0] : ""}.
                {spons.length ? " Recent sponsored work: " + spons.map((x) => "@" + x.handle).join(", ") + "." : ""}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {top.map((x) => x.thumb ? <img key={x.id} src={img(x.thumb)!} alt="" className="aspect-[4/5] w-full rounded object-cover" /> : <span key={x.id} className="aspect-[4/5] rounded bg-surface-2" />)}
            </div>
          </section>
        );
      })}
    </>
  );
}

function CampaignReport({ id }: { id: number }) {
  const q = useQuery({ queryKey: ["campaign", id], queryFn: () => api.campaign(id) });
  useTitle(q.data ? `${q.data.name} · campaign report` : undefined);
  if (!q.data) return <p className="text-muted-foreground">{q.isError ? "Could not build the report: " + (q.error as Error).message : "Loading…"}</p>;
  const c = q.data, t = c.totals;
  return (
    <>
      <Cover kicker={`Campaign report${c.client ? " · for " + c.client : ""}${c.brand ? " · @" + c.brand : ""}`} title={c.name}
        meta={`${c.posts.length} posts · ${new Set(c.posts.map((p) => p.username)).size} creators · ${today()}`} />
      <div className="mb-7 grid grid-cols-4 gap-2">
        <Fig label="Views" value={compact(t.views)} /><Fig label="Engagements" value={compact(t.engagements)} />
        <Fig label="Est. media value" value={inr(t.emv)} /><Fig label={t.cost ? "Cost per engagement" : "Spend"} value={t.cpe ? "₹" + t.cpe : t.cost ? inr(t.cost) : "–"} />
      </div>
      <table className="w-full border-collapse text-[12px]">
        <thead><tr className="border-b border-line text-left text-muted-foreground">
          {["Creator", "Post", "Views", "Likes", "Comments", "Engagement", "Media value", "Cost"].map((h, i) => <th key={h} className={"py-2 font-normal " + (i > 1 ? "text-right" : "")}>{h}</th>)}
        </tr></thead>
        <tbody>{c.posts.map((p) => (
          <tr key={p.shortcode} className="border-b border-line tnum">
            <td className="py-2.5 font-medium text-ink">@{p.username}</td>
            <td><a href={p.url} className="text-ink-2 underline decoration-line-strong underline-offset-2">{p.kind || "post"} {p.date ? shortDate(p.date) : ""}</a></td>
            <td className="text-right">{compact(p.views)}</td><td className="text-right">{compact(p.likes)}</td><td className="text-right">{compact(p.comments)}</td>
            <td className="text-right">{pct(p.er)}</td><td className="text-right">{inr(p.emv)}</td><td className="text-right">{p.cost ? inr(p.cost) : "–"}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}
