"use client";
/* Clients: who has last month's report and who has not, at a glance. One card per connected account, and the accounts that were only checked. */
import Link from "next/link";
import { useState } from "react";
import { BriefcaseBusiness, ChevronRight, Plus, ScanSearch } from "lucide-react";
import { AddClient } from "@/components/app/clients/add-client";
import { ClientSheet, reportHref, scoreWord, sentWord, unseen, waitingWord } from "@/components/app/clients/client-sheet";
import { RowWords, rowCls } from "@/components/app/clients/pieces";
import { NotConnected } from "@/components/app/connect";
import { IgAvatar } from "@/components/shell/account-bar";
import { Badge } from "@/components/ui/badge";
import { btn, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { demoAudits, demoClients, monthWord, useAudits, useClients, type AuditAccount, type Client, type ClientList } from "@/lib/clients";
import { ago, cap } from "@/lib/format";
import { cn } from "@/lib/utils";
import { setAccount, useAccount, useCanEdit, useCanManage, useDemo } from "@/lib/v2";

function summary(d: ClientList) {
  const n = d.clients.length, sent = d.clients.filter((c) => c.report.state === "sent").length, word = monthWord(d.month);
  if (n === 1) return sent ? `${word} report sent` : `${word} report not sent yet`;
  return `${word} reports: ${sent === n ? `all ${n} sent` : `${sent ? `${sent} sent, ` : ""}${n - sent} to send`}`;
}

export function ClientsView() {
  const demo = useDemo(), manage = useCanManage(), canEdit = useCanEdit(), { accounts } = useAccount();
  const q = useClients(!demo && accounts.length > 0), checks = useAudits(!demo);
  const d = demo ? demoClients() : q.data, a = demo ? demoAudits() : checks.data;
  const [open, setOpen] = useState<Client | null>(null), [adding, setAdding] = useState(false);
  const only = (a?.accounts || []).filter((x) => x.last && !a!.connected.includes(x.username) && !d?.clients.some((c) => c.username === x.username));
  const none = !demo && !accounts.length;
  return (
    <div>
      <PageHeader title="Clients" sub={d?.clients.length ? summary(d) : undefined} className="mb-4! md:mb-6!">
        {canEdit && <Link href="/audits/?new=1" className={cn(btn.secondary, "max-md:hidden")}><ScanSearch />Check any account</Link>}
        {manage && !none && <button type="button" className={cn(btn.primary, btn.sm, "max-md:hidden")} onClick={() => setAdding(true)}><Plus />Add a client</button>}
      </PageHeader>

      <div className="space-y-3 md:space-y-8">
        {none ? <NotConnected icon={BriefcaseBusiness} title="Connect your first client">See who still needs a monthly report, whose posts wait for an OK, and how good each profile is</NotConnected>
          : d ? <List d={d} demo={demo} canEdit={canEdit} onOpen={setOpen} />
          : q.isError ? <ErrorNote what="your clients" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />
          : <div role="status" aria-label="Loading your clients" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-33 rounded-2xl bg-soft md:h-20" />)}</div>}

        <ul className="divide-y divide-line px-1 empty:hidden md:hidden">
          {canEdit && <li><Link href="/audits/?new=1" className={rowCls}><ScanSearch className="size-6 shrink-0 text-brand" strokeWidth={1.75} aria-hidden /><RowWords title="Check any other account" sub={`Before you pitch to a new client${a ? `. ${a.left_today ? `${a.left_today} left today` : "None left today, more tomorrow"}` : ""}`} /><ChevronRight className="size-5 shrink-0 text-ink-2" aria-hidden /></Link></li>}
          {manage && !none && <li><button type="button" onClick={() => setAdding(true)} className={rowCls}><Plus className="size-6 shrink-0 text-brand" strokeWidth={1.75} aria-hidden /><RowWords title="Add a client" sub="Connect their Instagram account" /><ChevronRight className="size-5 shrink-0 text-ink-2" aria-hidden /></button></li>}
        </ul>

        {only.length > 0 && <Checked list={only} left={canEdit ? a?.left_today : undefined} />}
        {!demo && checks.isError && !a && <ErrorNote what="the accounts you checked" error={checks.error} onRetry={() => checks.refetch()} retrying={checks.isFetching} />}
      </div>
      <ClientSheet c={open} month={d?.month || ""} demo={demo} onClose={() => setOpen(null)} />
      <AddClient open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

const name = (c: Client) => c.name || c.username;

/** Send, or See when it is out. The label says for whom, because on this page the word stands there many times. */
function Go({ c, month, demo, canEdit, long }: { c: Client; month: string; demo: boolean; canEdit: boolean; long?: boolean }) {
  const send = c.report.state !== "sent" && canEdit, w = send ? "Send" : "See";
  return <Link href={reportHref(c, month)} onClick={(e) => { e.stopPropagation(); if (!demo) setAccount(c.ig); }} className={cn(send ? cn(btn.primary, btn.sm) : btn.secondary, "relative z-10")}>{w}{long && " report"}<span className="sr-only">{!long && " report"}, {monthWord(month)}, {name(c)}</span></Link>;
}

function List({ d, demo, canEdit, onOpen }: { d: ClientList; demo: boolean; canEdit: boolean; onOpen: (c: Client) => void }) {
  const word = monthWord(d.month), th = "py-3 pr-4 text-left font-medium";
  return (
    <>
      <ul className="space-y-3 md:hidden">
        {d.clients.map((c) => (
          <li key={c.ig} className="card-surface relative rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <IgAvatar src={c.picture} name={name(c)} className="size-11 shrink-0" />
              <button type="button" onClick={() => onOpen(c)} className="min-w-0 flex-1 text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"><span className="block truncate text-lead font-medium text-ink">{name(c)}</span><span className="block truncate text-ui text-muted-foreground">@{c.username}</span></button>
              {c.score && <span className="shrink-0 text-right"><span className="block text-lead font-semibold text-ink tnum">{c.score.score}</span><span className="block text-caption text-muted-foreground">score</span></span>}
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="min-w-0 text-ui">
                <span className={cn("block", c.report.state === "sent" && !unseen(c) ? "text-muted-foreground" : "text-warn")}>{c.report.state === "sent" ? `Report ${sentWord(c)}` : `${word} report not sent`}</span>
                {c.waiting_posts.count > 0 && <span className="block text-muted-foreground">{c.waiting_posts.count === 1 ? "1 post waits" : `${c.waiting_posts.count} posts wait`} for an OK</span>}
              </span>
              <Go c={c} month={d.month} demo={demo} canEdit={canEdit} />
            </div>
          </li>
        ))}
      </ul>
      <div className="card-surface hidden rounded-2xl px-5 md:block">
        <table className="w-full text-body">
          <thead><tr className="border-b border-line text-caption text-muted-foreground"><th className={th}>Client</th><th className={th}>{word} report</th><th className={cn(th, "hidden xl:table-cell")}>Posts waiting for their OK</th><th className={th}>Profile score</th><th className="w-px"><span className="sr-only">Open the report</span></th></tr></thead>
          <tbody>
            {d.clients.map((c) => (
              <tr key={c.ig} onClick={() => onOpen(c)} className="h-20 cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-soft/50">
                <td className="max-w-0 py-3 pr-4 md:w-[32%] xl:w-[27%]"><span className="flex items-center gap-3"><IgAvatar src={c.picture} name={name(c)} className="size-11 shrink-0" /><button type="button" onClick={(e) => { e.stopPropagation(); onOpen(c); }} className="min-w-0 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="block truncate text-lead font-medium text-ink">{name(c)}</span><span className="block truncate text-ui text-muted-foreground">@{c.username}</span></button></span></td>
                <td className="py-3 pr-4">
                  {c.report.state === "sent" ? <><Badge tone={unseen(c) ? "warn" : "good"} className={cn("max-xl:hidden", unseen(c) ? "h-auto bg-warn/7 py-1 whitespace-normal" : "bg-up/7")}>{cap(sentWord(c))}</Badge><span className={cn("text-ui xl:hidden", unseen(c) ? "text-warn" : "text-up")}>{cap(sentWord(c))}</span></> : <Badge tone="warn" className="bg-warn/7">Not sent</Badge>}
                  {c.waiting_posts.count > 0 && <span className="mt-1 block text-ui text-muted-foreground xl:hidden">{c.waiting_posts.count === 1 ? "1 post waits" : `${c.waiting_posts.count} posts wait`} for an OK</span>}
                </td>
                <td className="hidden py-3 pr-4 text-ink-2 xl:table-cell">{waitingWord(c)}</td>
                <td className={cn("py-3 pr-4 tnum", c.score ? "text-ink-2" : "text-muted-foreground")}>{scoreWord(c)}</td>
                <td className="py-3 text-right"><Go c={c} month={d.month} demo={demo} canEdit={canEdit} long /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Accounts that are not connected: someone looked at the public profile, usually before a pitch. */
function Checked({ list, left }: { list: AuditAccount[]; left?: number }) {
  return (
    <section className="max-md:pt-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4"><h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Accounts you checked before a pitch</h2>{left != null && <span className="text-ui text-muted-foreground max-md:hidden">{left ? `${left} more checks today` : "No checks left today, more tomorrow"}</span>}</div>
      <ul className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">
        {list.map((x) => {
          const l = x.last!, fix = l.problems ? `${l.problems} ${l.problems === 1 ? "thing" : "things"} to fix` : "nothing to fix", res = `Score ${l.score ?? "–"}, ${fix}`;
          return (
            <li key={x.username}>
              <Link href={`/audits/?u=${encodeURIComponent(x.username)}`} className={cn(rowCls, "md:min-h-20")}>
                <IgAvatar src={x.picture} name={x.username} className="size-11 shrink-0" />
                <RowWords title={<span className="block truncate">{x.username}</span>} sub={<>{x.client && "Client, not connected. "}<span className="md:hidden">{res}</span><span className="max-md:hidden">Checked {ago(l.at)}</span></>} />
                <span className="shrink-0 text-body text-ink-2 max-md:hidden">{res}</span>
                <span className={cn(btn.secondary, "max-md:hidden")} aria-hidden>Open</span>
                <ChevronRight className="size-5 shrink-0 text-ink-2 md:hidden" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
