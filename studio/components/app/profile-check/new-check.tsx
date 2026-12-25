"use client";
/* Check any business or creator account by its @name, and every account that was checked before. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ChevronRight, Loader2 } from "lucide-react";
import { IgAvatar } from "@/components/shell/account-bar";
import { MobileBack } from "@/components/shell/mobile-bar";
import { btn, Card, ErrorNote, field } from "@/components/ui/kit";
import { demoAudits, igNames, useAuditMutations, useAudits, type AuditAccount } from "@/lib/clients";
import { plainError } from "@/lib/errors";
import { ago, compact } from "@/lib/format";
import { useDemo, useHasClients } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** Why a check failed, in words. A failed check is not saved, so it does not count against the day. */
export function checkError(e: unknown, name: string): string {
  const raw = e instanceof Error ? e.message : "";
  if (/are used|starts again at midnight/i.test(raw)) return "All checks for today are used. New ones come at midnight";
  if (/invalid user id|does not exist|cannot be found|type one instagram/i.test(raw)) return `We could not find ${name}. Check the spelling. It has to be a business or creator account`;
  if (/asked to be removed/i.test(raw)) return "This account asked not to be shown in Flowingo";
  return plainError(new Error(raw.replace(/^@[\w.]+: /, "").replace(/ \(Business\/Creator accounts only, exact handle\)$/, ""))) + " This did not use up a check";
}
export const leftWord = (n?: number, of?: number) => (n == null ? "" : n === 0 ? "No checks left today, new ones come at midnight" : `${n}${of ? ` of ${of}` : ""}\u{a0}${n === 1 && !of ? "check" : "checks"} left today`);
/** What is happening while a check runs. */
export const Reading = ({ name, own }: { name: string; own?: boolean }) => (
  <div role="status" className="card-surface rounded-2xl flex items-center gap-3.5 p-4 md:px-5"><Loader2 className="size-6 shrink-0 animate-spin text-brand" aria-hidden /><div><p className="text-lead font-medium text-ink">Reading {own ? "your profile and posts" : `the profile and posts of ${name}`}</p><p className="text-ui text-muted-foreground">This can take half a minute. Stay on this page</p></div></div>
);

/** The way back: in the top bar of a phone (with `children` beside it), above the title on a laptop. */
export const Back = ({ to: [href, label], children }: { to: [string, string]; children?: React.ReactNode }) => (
  <>
    <MobileBack href={href} label={label}>{children}</MobileBack>
    <Link href={href} className="-ml-2 mb-2 hidden h-11 w-fit items-center gap-2 rounded-lg px-2 text-body text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"><ArrowLeft className="size-5" aria-hidden />{label}</Link>
  </>
);

/** The box for a name. */
export function CheckForm() {
  const demo = useDemo(), router = useRouter(), q = useAudits(!demo), m = useAuditMutations(), [text, setText] = useState("");
  const d = demo ? demoAudits() : q.data, name = igNames(text)[0], busy = m.run.isPending, none = d?.left_today === 0;
  const run = (u: string) => { m.run.mutate({ handle: u }, { onSuccess: (r) => router.push(`/audits/?u=${encodeURIComponent(r.username)}`) }); };
  const before = d?.accounts.find((a) => a.username === name)?.last; // reading it again costs nothing, a new check does
  const mine = (d?.connected || []).filter((u) => !d!.accounts.some((a) => a.username === u && a.last));
  if (busy) return <Reading name={m.run.variables.handle} />;
  return (
    <Card className="rounded-2xl">
      <form onSubmit={(e) => { e.preventDefault(); if (name && !demo && !none) run(name); }}>
        <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Instagram name</span>
          <span className="flex flex-col gap-2.5 sm:flex-row">
            <input className={field} placeholder="@name" value={text} onChange={(e) => setText(e.target.value)} disabled={demo || none} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby="check-help" />
            <button type="submit" className={cn(btn.primary, "sm:min-w-36")} disabled={demo || none || !name}>{before ? "Check again" : "Check"}</button>
          </span></label>
        {before && <p role="status" className="mt-2.5 text-body text-ink-2">{name} was checked {ago(before.at)}. <Link href={`/audits/?u=${encodeURIComponent(name)}`} className="hit inline-block font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">Open that check</Link></p>}
        {m.run.isError && <p role="alert" className="mt-2.5 text-body text-bad">{checkError(m.run.error, m.run.variables!.handle)}</p>}
        <p id="check-help" className="mt-2.5 text-ui text-muted-foreground tnum">{demo ? "This is sample data. Show your own numbers to check an account" : `Any business or creator account${d ? `. ${leftWord(d.left_today, d.daily_limit)}` : ""}`}</p>
      </form>
      {mine.length > 0 && !demo && !none && <div className="mt-4 flex flex-wrap gap-2.5 border-t border-line pt-4">{mine.map((u) => <button key={u} type="button" className={btn.secondary} onClick={() => run(u)}>Check {u}</button>)}</div>}
    </Card>
  );
}

/** Without clients your own account is left out: it has its tab under Results. `quiet`: beside other things on a page, only when there is something to read. */
export function CheckedBefore({ quiet }: { quiet?: boolean }) {
  const demo = useDemo(), clients = useHasClients(), q = useAudits(!demo), d = demo ? demoAudits() : q.data;
  const list = d?.accounts.filter((a) => clients || !d.connected.includes(a.username));
  if (quiet && !list?.length && !q.isError) return null;
  return (
    <section aria-labelledby="before" className="mt-7">
      <h2 id="before" className="text-title font-semibold tracking-[-0.015em] text-ink">Checked before</h2>
      <div className="mt-3">
        {!demo && q.isError && <ErrorNote bare={!!d} className="rounded-2xl" what="the accounts checked before" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />}
        {list ? (list.length ? <ul className="card-surface rounded-2xl divide-y divide-line px-4 md:px-5">{list.map((a) => <Before key={a.username} a={a} />)}</ul> : <p className="text-body text-muted-foreground">Nothing yet. Every other account that gets checked stays here, so you can see what changed</p>)
          : !q.isError && <div role="status" aria-label="Loading" className="space-y-3"><div className="h-17 rounded-xl bg-soft" /><div className="h-17 rounded-xl bg-soft" /></div>}
      </div>
    </section>
  );
}

function Before({ a }: { a: AuditAccount }) {
  const l = a.last, diff = l?.score != null && a.previous?.score != null ? l.score - a.previous.score : null;
  const under = [a.client && "Client", l ? ago(l.at) : "Not checked yet"].filter(Boolean).join(", ");
  return (
    <li>
      <Link href={`/audits/?u=${encodeURIComponent(a.username)}`} className="flex min-h-17 items-center gap-3 py-3 outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
        <IgAvatar src={a.picture} name={a.username} className="size-11 shrink-0" />
        <span className="min-w-0 flex-1"><span className="block truncate text-lead font-medium text-ink">{a.username}</span><span className="block text-ui text-muted-foreground first-letter:uppercase">{under}<span className="hidden md:inline">{l && `, ${compact(l.followers)} followers, ${l.problems} ${l.problems === 1 ? "thing" : "things"} to fix`}</span></span></span>
        <span className="text-right"><span className="block text-lead font-semibold text-ink tnum">{l?.score ?? "–"}</span>{diff != null && <span className={cn("block text-ui tnum", diff > 0 ? "text-up" : diff < 0 ? "text-down" : "text-muted-foreground")}>{diff ? `${diff > 0 ? "Up" : "Down"} ${Math.abs(diff)}` : "Same"}</span>}</span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
