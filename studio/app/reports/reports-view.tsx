"use client";
// Client reports: choose a month and what to show, read it exactly as the client will, then make a private link or a PDF.
import Link from "next/link";
import { useRef, useState } from "react";
import { Copy, Download, ExternalLink, FileText, ImageUp, Link2, Link2Off, Loader2, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { Switch } from "@/components/app/comment-shield";
import { Paper, ReportPaper } from "@/components/app/report-paper";
import { Card, Empty, ErrorNote, btn, field } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { Segment } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { SECTIONS, demoReport, demoSaved, longDate, monthName, prevMonth, useReportMutations, useReportPreview, useReports, type Brand, type Report, type SavedReport, type Section } from "@/lib/clients";
import { ago } from "@/lib/format";
import { useAccount, useDemo } from "@/lib/v2";
import { cn } from "@/lib/utils";

const PARTS: Record<Section, [string, string]> = {
  metrics: ["Numbers", "Views, followers, interactions"], posts: ["Posts", "Best posts and formats"], plan: ["Content plan", "Planned and published"],
  dms: ["Messages", "DMs, leads and link opens"], competitors: ["Competitors", "Share of likes and comments"],
};
const STATE: Record<SavedReport["state"], [string, string]> = { live: ["bg-good", "Link works"], expired: ["border-[1.5px] border-faint", "Expired"], off: ["border-[1.5px] border-faint", "Turned off"] };
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const copy = (url: string) => navigator.clipboard.writeText(url).then(() => toast("Link copied"), () => toast("Copy failed. Open the link and copy it from the address bar"));

/** Shrink the logo in the browser first, so a large file never has to travel. */
async function logoData(f: File): Promise<string> {
  const im = await createImageBitmap(f), k = Math.min(1, 480 / im.width, 160 / im.height), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export function ReportsView() {
  const demo = useDemo();
  const { account, loading } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const [month, setMonth] = useState(() => prevMonth(thisMonth()));
  const [parts, setParts] = useState<Section[]>([...SECTIONS]);
  const [note, setNote] = useState("");
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [pdf, setPdf] = useState<number | null>(null);
  const saved = useReports(ig), preview = useReportPreview(ig, month, parts), m = useReportMutations(ig);
  const r = demo ? demoReport(month, parts) : preview.data;
  const brand: Brand = demo ? { name: "Chai & Code", logo: null } : saved.data?.brand || { name: "", logo: null };
  const list = demo ? demoSaved() : saved.data?.reports || [];
  const months = Array.from({ length: 12 }, (_, i) => { let x = thisMonth(); for (let j = 0; j < i; j++) x = prevMonth(x); return x; });

  async function download(id: number, get: () => Promise<{ report: Report; note: string; brand: Brand }>) {
    setPdf(id);
    try { const s = await import("@/lib/sheet"), d = await get(); await s.saveSheet(s.reportSheet(d.report, d.note, d.brand)); }
    catch (e) { toast("PDF failed: " + (e as Error).message); }
    setPdf(null);
  }

  if (!demo && !loading && !account) return (
    <><PageHeader title="Client reports" /><Empty icon={FileText} title="Connect an Instagram account first" action={<Link href="/settings/" className={btn.primary}>Open Settings</Link>}>Reports are built from the account&apos;s own numbers. For an account you cannot connect, run an audit instead</Empty></>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Client reports" sub={demo ? "Sample account @chaiandcode" : account ? `Monthly report for @${account.username}` : undefined}>
        <button type="button" className={btn.secondary} disabled={!r || pdf !== null} onClick={() => download(0, async () => ({ report: r!, note, brand }))}>{pdf === 0 ? <Loader2 className="animate-spin" /> : <Download />}Download PDF</button>
        <button type="button" className={btn.primary} disabled={demo || !r || m.create.isPending || preview.isPlaceholderData}
          onClick={() => m.create.mutate({ month, sections: parts, note, days: Number(days) }, { onSuccess: (x) => { if (x.url) copy(x.url); } })}>
          <Link2 />{m.create.isPending ? "Making the link…" : "Create link"}
        </button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-4 lg:self-start">
          <Card>
            <div className="space-y-5">
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink">Month</span>
                <select className={field} value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((x, i) => <option key={x} value={x}>{monthName(x)}{i ? "" : " (so far)"}</option>)}</select></label>
              <fieldset className="space-y-3">
                <legend className="sr-only">What the report shows</legend>
                {SECTIONS.map((s) => <Switch key={s} label={PARTS[s][0]} sub={PARTS[s][1]} on={parts.includes(s)} disabled={parts.length === 1 && parts[0] === s} onChange={(on) => setParts(SECTIONS.filter((x) => (x === s ? on : parts.includes(x))))} />)}
              </fieldset>
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink">Note to the client</span>
                <textarea rows={3} maxLength={2000} className={cn(field, "h-auto py-2")} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What went well, what is next" /></label>
              <div><span className="mb-1.5 block text-ui font-medium text-ink">Link works for</span>
                <Segment value={days} onChange={setDays} items={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
                <p className="mt-2 text-caption text-muted-foreground">Anyone with the link can read the report. You can turn it off any time</p></div>
            </div>
          </Card>
          <BrandCard key={`${ig}:${brand.name}`} brand={brand} off={demo} m={m} />
          <Card title="Saved reports" aside={list.length || undefined}>
            {!list.length ? <p className="text-ui text-muted-foreground">{saved.isLoading ? "Loading" : "Links you create are listed here"}</p> : (
              <ul className="divide-y divide-line">
                {list.map((x) => (
                  <li key={x.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-ui font-medium text-ink">{monthName(x.month)}</span>
                      <span className="flex items-center gap-1.5 text-caption text-muted-foreground"><span aria-hidden className={cn("size-2 rounded-full", STATE[x.state][0])} />{STATE[x.state][1]}{x.state === "live" && ` until ${longDate(x.expires_at).replace(/ \d{4}$/, "")}`}</span>
                    </div>
                    <p className="mt-0.5 text-caption text-muted-foreground">Made {ago(x.created_at)}, {x.opens ? `opened ${x.opens === 1 ? "once" : `${x.opens} times`}, last ${ago(x.last_open_at)}` : "not opened yet"}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {x.url ? <button type="button" className={cn(btn.secondary, btn.sm)} onClick={() => copy(x.url!)} disabled={demo}><Copy />Copy link</button>
                        : <button type="button" className={cn(btn.secondary, btn.sm)} disabled={demo || m.renew.isPending} onClick={() => m.renew.mutate({ id: x.id, days: Number(days) })}><Link2 />New link</button>}
                      {x.url && <a className={cn(btn.icon, demo && "pointer-events-none opacity-40")} href={x.url} target="_blank" rel="noreferrer" aria-label={`Open the ${monthName(x.month)} report`}><ExternalLink /></a>}
                      <button type="button" className={btn.icon} disabled={demo || pdf !== null} aria-label={`PDF of the ${monthName(x.month)} report`} onClick={() => download(x.id, () => call(`/api/reports/${x.id}`))}>{pdf === x.id ? <Loader2 className="animate-spin" /> : <Download />}</button>
                      {x.state === "live" && <button type="button" className={btn.icon} disabled={demo} aria-label={`Turn off the ${monthName(x.month)} link`} onClick={async () => { if (await confirmAsk({ title: `Turn off the ${monthName(x.month)} link?`, body: "Anyone who has it will see that the report is no longer available. You can make a new link later.", confirm: "Turn off" })) m.revoke.mutate(x.id); }}><Link2Off /></button>}
                      <button type="button" className={btn.icon} disabled={demo} aria-label={`Delete the ${monthName(x.month)} report`} onClick={async () => { if (await confirmAsk({ title: `Delete the ${monthName(x.month)} report?`, body: "The link stops working and the saved copy is gone. Your Instagram numbers stay." })) m.remove.mutate(x.id); }}><Trash2 /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="min-w-0 lg:col-span-8">
          {!demo && preview.error && !r ? <ErrorNote error={preview.error} /> : r ? (
            <Paper className={cn("transition-opacity", !demo && preview.isPlaceholderData && "opacity-60")}><ReportPaper r={r} note={note} brand={brand} /></Paper>
          ) : <Paper><p className="py-24 text-center text-ui text-muted-foreground" role="status">Reading the saved numbers</p></Paper>}
        </div>
      </div>
    </div>
  );
}

function BrandCard({ brand, off, m }: { brand: Brand; off: boolean; m: ReturnType<typeof useReportMutations> }) {
  const [name, setName] = useState(brand.name);
  const pick = useRef<HTMLInputElement>(null);
  return (
    <Card title="Client's name and logo">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-28 shrink-0 place-items-center rounded-md border border-line bg-white p-1.5">{brand.logo ? <img src={brand.logo} alt="Client logo" className="max-h-full max-w-full object-contain" /> : <span className="text-caption text-muted-foreground">No logo</span>}</span>
          <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { m.brand.mutate({ logo: await logoData(f) }); } catch { toast("That file is not a PNG, JPG or WebP image"); } }} />
          <button type="button" className={cn(btn.secondary, btn.sm)} disabled={off || m.brand.isPending} onClick={() => pick.current?.click()}><ImageUp />{brand.logo ? "Replace" : "Add logo"}</button>
          {brand.logo && <button type="button" className={cn(btn.ghost, btn.sm)} disabled={off} onClick={() => m.brand.mutate({ logo: null })}>Remove</button>}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); m.brand.mutate({ name }, { onSuccess: () => toast("Name saved") }); }}>
          <input className={cn(field, "h-9")} aria-label="Client name on the report" placeholder="Name on the report" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} disabled={off} />
          <button type="submit" className={btn.secondary} disabled={off || name.trim() === brand.name}>Save</button>
        </form>
      </div>
    </Card>
  );
}
