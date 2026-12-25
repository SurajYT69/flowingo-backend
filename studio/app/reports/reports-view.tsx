"use client";
/* The monthly report of one account: /reports/?ig=<account>&month=YYYY-MM.
   Two states. Not sent yet: read it, add a note, send. Sent: what the reader sees, how often it was opened, where the link is.
   A link freezes the numbers, so it is made when the customer taps Send or Copy, never before. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Copy, Download, FileText, Link2Off, Loader2, MoreHorizontal, RefreshCw, Send } from "lucide-react";
import { BrandForm } from "@/components/app/clients/brand-form";
import { Field, Fold, RowWords, rowCls, SwitchRow, useKept, useWide } from "@/components/app/clients/pieces";
import { Paper, ReportCard, ReportPaper } from "@/components/app/clients/report-paper";
import { linkState, SentReports, short, turnOff } from "@/components/app/clients/sent-reports";
import { NotConnected } from "@/components/app/connect";
import { CopyButton, WhatsAppButton, WhatsAppLink } from "@/components/app/share";
import { MobileBack } from "@/components/shell/mobile-bar";
import { BottomActions } from "@/components/ui/bottom-actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet } from "@/components/ui/sheet";
import { Segment } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { SECTIONS, dayWord, demoClients, demoReport, demoSaved, longDate, monthName, monthWord, openedWord, prevMonth, sentDay, useReport, useReportMutations, useReportPreview, useReports, type Brand, type Report, type ReportDetail, type SavedReport, type Section } from "@/lib/clients";
import { plainError } from "@/lib/errors";
import { istDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { setAccount, useAccount, useCanEdit, useDemo, useHasClients } from "@/lib/v2";

const PARTS: Record<Section, [string, string]> = {
  metrics: ["Numbers", "Views, new followers, profile visits"], posts: ["Best posts", "And which type did best"], plan: ["The plan", "What went out and what did not"],
  dms: ["Messages", "Sent, contacts, opened links"], competitors: ["Compared with others", "Share of likes and comments"],
};
const thisMonth = () => istDay().slice(0, 7);
const lastMonths = () => { const out = [thisMonth()]; while (out.length < 12) out.push(prevMonth(out[out.length - 1])); return out; };
const pick = (m: string | null) => (m && /^20\d\d-(0[1-9]|1[0-2])$/.test(m) && m <= thisMonth() ? m : prevMonth(thisMonth()));
/** "1 January": the first day of the next month. Then the report of the running month is ready. */
const nextFirst = () => { const [y, m] = thisMonth().split("-").map(Number); return longDate(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`).replace(/ \d{4}$/, "").replace(" ", "\u00a0"); };

interface Who { ig: string; username: string; name?: string | null }

export function ReportsView() {
  const demo = useDemo(), canEdit = useCanEdit(), clients = useHasClients(), router = useRouter(), sp = useSearchParams(), { account, accounts } = useAccount();
  const month = pick(sp.get("month")), all = demoClients().clients;
  const who: Who | undefined = demo ? all.find((c) => c.ig === sp.get("ig")) || all[0] : account && { ig: account.ig_user_id, username: account.username, name: account.name };
  // ?ig= names the client. Switch to that account first, then drop it from the address: from there on the account menu decides. Never show another client's report instead.
  const want = demo ? null : sp.get("ig"), there = !want || accounts.some((a) => a.ig_user_id === want), right = !want || who?.ig === want;
  useEffect(() => {
    if (!want || !there) return;
    if (right) router.replace(`/reports/?month=${month}`, { scroll: false }); else setAccount(want);
  }, [want, there, right, month, router]);
  if (who && !there) return (
    <>
      <MobileBack href="/clients/" label="Clients" />
      <PageHeader title="Monthly report" />
      <Empty icon={FileText} title="This account is not connected any more" action={<Link href="/clients/" className={btn.primary}>See your clients</Link>}>Connect it again to make a report. Links you already sent keep working.</Empty>
    </>
  );
  if (who && !right) return <Waiting wide={false} />;
  if (!who) return (
    <>
      <MobileBack href={clients ? "/clients/" : "/analytics/"} label={clients ? "Clients" : "Results"} />
      <PageHeader title="Monthly report" />
      <NotConnected icon={FileText} title="Connect Instagram to make a report">A page with the month in plain words, the numbers and the best posts. You send it as a link, and it opens without a login.</NotConnected>
      {canEdit && <p className="mt-4 text-center text-body text-muted-foreground">No access to the account yet? <Link href="/audits/?new=1" className="hit font-medium text-brand underline-offset-4 hover:underline">Check its public profile</Link></p>}
    </>
  );
  return <OneReport key={`${who.ig}:${month}`} who={who} month={month} demo={demo} clients={clients} />;
}

function MonthPick({ month, className }: { month: string; className?: string }) {
  const router = useRouter(), list = lastMonths();
  if (!list.includes(month)) list.push(month);
  return (
    <span className={cn("relative inline-flex", className)}>
      <select aria-label="Month" value={month} onChange={(e) => { router.replace(`/reports/?month=${e.target.value}`, { scroll: false }); window.scrollTo({ top: 0 }); }}
        className="h-13 w-full cursor-pointer appearance-none rounded-lg border border-line-strong bg-card pl-3.5 pr-10 text-ink shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-12 md:rounded-full md:pl-4.5">
        {list.map((x) => <option key={x} value={x}>{x === thisMonth() ? `${monthWord(x)}, so far` : monthName(x)}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-2" aria-hidden />
    </span>
  );
}

function OneReport({ who, month, demo, clients }: { who: Who; month: string; demo: boolean; clients: boolean }) {
  const canEdit = useCanEdit(), wide = useWide(), router = useRouter();
  const ig = demo ? undefined : who.ig;
  const [parts, setParts] = useState<Section[]>([...SECTIONS]);
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [note, setNote] = useKept(`note_${who.ig}_${month}`);
  const [made, setMade] = useState<(SavedReport & { note: string }) | null>(null); // the link made a moment ago, before the list knows it
  const [how, setHow] = useState<"sent" | "copied" | null>(null);
  const [again, setAgain] = useState(false); // writing a new one although a link exists
  const [panel, setPanel] = useState<"" | "read" | "list">("");
  const [pdf, setPdf] = useState(false);

  const saved = useReports(ig), m = useReportMutations(ig);
  const list = demo ? (who.ig === "demo-1" ? demoSaved() : []) : saved.data?.reports;
  const brand: Brand = demo ? { name: "Studio Asha", logo: null } : saved.data?.brand || { name: "", logo: null };
  const live = again ? undefined : made && !list?.some((x) => x.id === made.id) ? made : list?.find((x) => x.month === month && x.state === "live");
  const known = demo || !!saved.data || saved.isError; // until then we do not know if it was sent
  const ended = live || again ? undefined : list?.find((x) => x.month === month); // sent before, but that link is over
  const one = useReport(demo ? undefined : live?.id);
  const preview = useReportPreview(ig, month, parts, known && !live);
  const sample = demo ? { ...demoReport(month, parts), username: who.username, name: who.name || null } : undefined;
  const r: Report | undefined = sample || (live ? one.data?.report || (made?.id === live.id ? preview.data : undefined) : preview.data);
  const shown = live ? (demo ? "A good month. In December we go on with two reels a week" : one.data?.note ?? made?.note ?? "") : note;
  const failed = !r && (live ? one : preview).error ? (live ? one : preview) : null;

  const running = month === thisMonth(), word = monthWord(month);
  const title = clients ? (running ? `${word} so far` : `${word} report`) : running ? "Share this month" : `Share ${word}`;
  const back = clients ? { href: "/clients/", label: who.name || "@" + who.username } : { href: "/analytics/", label: "Results" };
  const nothing = !live && r?.metrics && !r.metrics.days_saved && !r.posts?.count && !r.plan?.planned && !r.dms?.messages;

  const message = (x: SavedReport) => (clients ? `Hello, here is your Instagram report for ${monthName(month)}: ${x.url}\n\nIt opens without a login and works until ${longDate(x.expires_at)}.` : `How @${who.username} did on Instagram in ${monthName(month)}: ${x.url}`);
  const make = async () => {
    const x = await m.create.mutateAsync({ month, sections: parts, note, days: Number(days) });
    setMade({ ...x, note }); setAgain(false); setNote("");
    window.scrollTo({ top: 0, behavior: "smooth" }); // the link and what to do next stand on top
    return x;
  };
  const savePdf = async (get: () => Promise<{ report: Report; note: string; brand: Brand }>) => {
    try { const s = await import("@/lib/sheet"), d = await get(); await s.saveSheet(s.reportSheet(d.report, d.note, d.brand)); }
    catch (e) { toast("The PDF was not made. " + plainError(e)); }
  };
  const thisPdf = async () => { if (!r) return; setPdf(true); await savePdf(async () => ({ report: r, note: shown, brand })); setPdf(false); };
  const startAgain = () => { if (one.data) { setNote(one.data.note); setParts(SECTIONS.filter((s) => one.data!.report.sections.includes(s))); } setHow(null); setAgain(true); };

  const no = () => toast("This is sample data, so nothing is sent"), ready = !!r && !(preview.isPlaceholderData && !live);
  const tight = "max-[389px]:px-3 max-[389px]:[&>svg]:hidden"; // the narrowest phones: words before icons
  const pdfBtn = (cls: string, short = false) => <button type="button" className={cls} disabled={!r || pdf} aria-label={short ? "Download PDF" : undefined} onClick={thisPdf}>{pdf ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}{!short && (pdf ? "Making the PDF" : "Download PDF")}</button>;
  const copyBtn = (cls?: string) => {
    const c = cn(btn.tall, tight, cls);
    if (demo) return <button type="button" onClick={no} className={cn(btn.secondary, c)}><Copy aria-hidden />Copy link</button>;
    if (live?.url) return <CopyButton text={live.url} className={c} />;
    return canEdit && <CopyButton text={async () => (await make()).url!} onCopied={() => setHow("copied")} disabled={!ready} className={c} />;
  };
  const mainBtn = (cls?: string) => {
    const c = cn(tight, cls), label = live ? "Send again" : "Send on WhatsApp";
    if (demo) return <button type="button" onClick={no} className={cn(btn.primary, c)}><Send aria-hidden />{label}</button>;
    if (live?.url) return <WhatsAppLink text={message(live)} onClick={() => setHow("sent")} className={c}>{label}</WhatsAppLink>;
    return canEdit ? <WhatsAppButton make={async () => { const x = await make(); setHow("sent"); return message(x); }} disabled={!ready} className={c} /> : pdfBtn(cn(btn.primary, c));
  };

  const settings = (
    <div className="space-y-5">
      <div className="divide-y divide-line">{SECTIONS.map((s) => <SwitchRow key={s} title={PARTS[s][0]} sub={PARTS[s][1]} on={parts.includes(s)} disabled={parts.length === 1 && parts[0] === s} onChange={(on) => setParts(SECTIONS.filter((x) => (x === s ? on : parts.includes(x))))} />)}</div>
      <div><p className="mb-1.5 text-ui font-medium text-ink-2">The link works for</p><Segment value={days} onChange={setDays} items={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} /></div>
      {!wide && <BrandForm key={brand.name + !!brand.logo} brand={brand} of={who.name || "@" + who.username} off={demo || !canEdit} m={m} />}
    </div>
  );
  const all = parts.length === SECTIONS.length ? "All 5 parts" : `${parts.length} of 5 parts`;
  const sentRow = !!list?.length && <div><button type="button" className={rowCls} onClick={() => setPanel("list")}><RowWords title="Reports you sent" sub={`${list.length === 1 ? "1 report" : `${list.length} reports`}, the last one ${sentDay(list[0].created_at)}`} /><ChevronRight className="size-5 shrink-0 text-ink-2" aria-hidden /></button></div>;

  return (
    <div>
      <MobileBack {...back}>
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(btn.icon, "text-ink")} aria-label="More for this report"><MoreHorizontal /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuItem disabled={!r || pdf} onClick={thisPdf}><Download />Download PDF</DropdownMenuItem>
            {!!list?.length && <DropdownMenuItem onClick={() => setPanel("list")}><FileText />Reports you sent</DropdownMenuItem>}
            {live && canEdit && !demo && <DropdownMenuItem onClick={() => turnOff(live, m)}><Link2Off />Turn the link off</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </MobileBack>
      <Link href={back.href} className="mb-1 hidden h-11 w-fit items-center gap-2 rounded-lg text-body text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring md:flex"><ArrowLeft className="size-4.5" aria-hidden />{clients ? "All clients" : "Results"}</Link>
      <PageHeader title={title} sub={wide ? [who.name, "@" + who.username].filter(Boolean).join(", ") : undefined} className="mb-4! md:mb-6!">
        {wide && <MonthPick month={month} className="w-48" />}
        {wide && !nothing && !failed && <div className="flex gap-2 xl:hidden">{(canEdit || live) && pdfBtn(cn(btn.secondary, btn.tall, "w-12 px-0"), true)}{copyBtn()}{mainBtn()}</div>}
      </PageHeader>

      {nothing ? (
        <div className="space-y-4">
          {!wide && <MonthPick month={month} className="flex" />}
          <Empty icon={FileText} title={running ? `${word} has no numbers yet` : `${word} was not recorded`} action={!running ? <button type="button" className={btn.primary} onClick={() => router.replace(`/reports/?month=${thisMonth()}`)}>See {monthWord(thisMonth())} so far</button> : <Link href={back.href} className={btn.secondary}>{clients ? "Back to clients" : "Back to results"}</Link>}>
            {running ? "Flowingo counts once a day, at night. The first numbers are here tomorrow." : `Flowingo has no numbers of this account for that month. The ${monthWord(thisMonth())} report is ready on ${nextFirst()}${canEdit ? ", and you can already send the month so far" : ""}.`}
          </Empty>
          {sentRow && <div className="card-surface rounded-2xl px-4">{sentRow}</div>}
        </div>
      ) : (
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr] xl:items-start xl:gap-x-7 xl:gap-y-0">
          {(live || ended) && <LinkState x={(live || ended)!} how={how} clients={clients} canEdit={canEdit} className="order-1 xl:order-none xl:col-start-2 xl:row-start-1 xl:mb-4" />}
          <div className="order-2 min-w-0 md:order-3 xl:order-none xl:col-start-1 xl:row-span-2 xl:row-start-1">
            {failed ? (
              <><ErrorNote what={`the ${word} report`} error={failed.error} onRetry={() => failed.refetch()} retrying={failed.isFetching} /><p className="mt-2.5 text-ui text-muted-foreground">Links you already sent keep working</p></>
            ) : !r ? <Waiting wide={wide} /> : wide ? (
              <Paper className={cn("transition-opacity", preview.isPlaceholderData && !live && "opacity-60")}><ReportPaper r={r} note={shown} brand={brand} inPage /></Paper>
            ) : (
              <>
                <ReportCard r={r} brand={brand} />
                <button type="button" className="mx-auto -mb-2 mt-1 flex h-11 items-center rounded-lg px-4 text-body font-medium text-brand outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setPanel("read")}>Read the whole report</button>
              </>
            )}
          </div>
          <div className="contents xl:sticky xl:top-9 xl:col-start-2 xl:row-start-2 xl:block xl:space-y-4 xl:[&:has(details[open])]:static">
            {!live && canEdit && (
              <div className="order-3 md:order-2">
                <Field label={clients ? "Say something to your client" : "Say something about the month"}><textarea rows={2} maxLength={2000} className={cn(field, "field-sizing-content h-auto min-h-19 max-h-60 py-3 md:h-auto md:min-h-25 xl:min-h-30")} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What went well, what is next" /></Field>
                {again && <button type="button" className={cn(btn.ghost, "-ml-3 mt-1")} onClick={() => setAgain(false)}>Back to the one you sent</button>}
              </div>
            )}
            {wide && <div className="hidden flex-col gap-2.5 xl:flex">{mainBtn("w-full")}{copyBtn("w-full")}{(canEdit || live) && pdfBtn(cn(btn.secondary, btn.tall, "w-full"))}</div>}
            <div className="order-4 divide-y divide-line empty:hidden md:card-surface max-md:-mt-1 md:rounded-2xl md:px-4">
              {!live && canEdit && <Fold title="Change what it shows" sub={wide ? `${all} are on` : `${all}, link works for ${days} days`}>{settings}</Fold>}
              {live && canEdit && !demo && <div><button type="button" className={rowCls} onClick={startAgain}><RowWords title="Make a new one" sub="With today's numbers and a new note" /><RefreshCw className="size-5 shrink-0 text-ink-2" aria-hidden /></button></div>}
              {(wide || live) && canEdit && <Fold title="Your name and logo" sub={`${brand.name || "No name yet"}, ${brand.logo ? "with your logo" : "no logo yet"}`}><BrandForm key={brand.name + !!brand.logo} brand={brand} of={who.name || "@" + who.username} off={demo} m={m} /></Fold>}
              {saved.isError && !saved.data && <ErrorNote bare what="the reports you sent" error={saved.error} onRetry={() => saved.refetch()} retrying={saved.isFetching} />}
              {!wide && <div className="flex min-h-17 items-center gap-3 py-2"><RowWords title="Month" /><MonthPick month={month} className="w-50" /></div>}
              {sentRow}
            </div>
            {!live && canEdit && <p className="order-3 text-ui text-muted-foreground max-md:-mt-2 md:order-5">Anyone with the link can read it for {days} days. You can turn it off any time</p>}
          </div>
        </div>
      )}

      {!nothing && !failed && <BottomActions>{copyBtn()}{mainBtn("min-w-0 flex-1")}</BottomActions>}
      <Sheet open={panel === "read"} onClose={() => setPanel("")} title={clients ? "What your client sees" : "What people see"} wide>{r && <ReportPaper r={r} note={shown} brand={brand} inPage />}</Sheet>
      <SentReports open={panel === "list"} onClose={() => setPanel("")} list={list || []} m={m} canEdit={canEdit} demo={demo} pdf={(id) => savePdf(() => call<ReportDetail>(`/api/reports/${id}`))} />
    </div>
  );
}

/** What happened to the link and where it is. */
function LinkState({ x, how, clients, canEdit, className }: { x: SavedReport; how: "sent" | "copied" | null; clients: boolean; canEdit: boolean; className?: string }) {
  const [title, sub] = how === "sent" ? ["WhatsApp is open with your message", "Pick the chat and press send"] : how === "copied" ? ["Link copied", clients ? "Paste it in the chat with your client" : "Paste it wherever you like"]
    : [`Sent ${sentDay(x.created_at)}`, x.opens ? `${openedWord(x.opens).replace(/^o/, "O")}, last ${dayWord(x.last_open_at || x.created_at)}` : "Not opened yet"];
  const over = x.state !== "live";
  return (
    <section role="status" className={cn("card-surface flex items-start gap-3.5 rounded-2xl p-4", className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", over ? "bg-soft text-muted-foreground" : "bg-up/10 text-up")}>{over ? <Link2Off className="size-5" aria-hidden /> : <Check className="size-5" aria-hidden />}</span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lead font-semibold text-ink">{title}</h2>
        <p className="text-ui text-muted-foreground">{sub}. {over ? linkState(x) : `Anyone with the link can read it until ${short(x.expires_at)}`}{canEdit && (over ? ". When you send it again, it gets a new link" : ". You can turn it off any time")}</p>
        {x.url && <p className="mt-1.5 select-all break-all text-ui text-ink-2">{x.url.replace(/^https?:\/\//, "")}</p>}
      </div>
    </section>
  );
}

function Waiting({ wide }: { wide: boolean }) {
  return (
    <div role="status" aria-label="Loading the report" className="card-surface rounded-2xl p-5 md:p-8">
      <div className="h-4 w-28 rounded bg-soft" /><div className="mt-3 h-8 w-4/5 rounded-lg bg-soft" /><div className="mt-4 h-4 w-full rounded bg-soft" /><div className="mt-2 h-4 w-3/5 rounded bg-soft" />
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: wide ? 4 : 2 }, (_, i) => <div key={i} className="h-22 rounded-xl bg-soft" />)}</div>
      <div className="mt-6 grid grid-cols-4 gap-2 md:grid-cols-6">{Array.from({ length: wide ? 6 : 4 }, (_, i) => <div key={i} className="aspect-[4/5] rounded-xl bg-soft" />)}</div>
    </div>
  );
}
