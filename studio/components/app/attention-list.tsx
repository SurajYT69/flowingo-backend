"use client";
/* What needs the customer, from GET /api/attention. The first thing stands on the one blue card with its button, the rest as rows, one per kind.
   People who wait are named: more of them in the same account share one line. Nothing is dropped: what does not fit stands behind "Show more". */
import Link from "next/link";
import { useEffect, useReducer, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarX2, ChevronRight, CirclePause, Clock3, FileText, ImageUp, MessageCircle, MessageSquareReply, MessageSquareWarning, MessageSquareX, PlugZap, TrendingUp, TriangleAlert, UserSearch, type LucideIcon } from "lucide-react";
import type { AttentionItem, AttentionResponse } from "@/lib/types";
import { IgAvatar } from "@/components/shell/account-bar";
import { Avatar } from "@/components/ui/avatar";
import { btn } from "@/components/ui/kit";
import { timeLeft } from "@/lib/format";
import { useAccounts, useCanEdit, useDemo } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useMedia } from "@/components/app/messages/hooks";

const ICON: Record<string, LucideIcon> = {
  chat_waiting: MessageCircle, chats_waiting: MessageCircle, dm_blocked: TriangleAlert, dm_failed: MessageSquareX, account_paused: CirclePause, account_problem: PlugZap, comments_flagged: MessageSquareWarning,
  client_answer: MessageSquareReply, plan_stuck: Clock3, plan_missed: CalendarX2, proofs_waiting: ImageUp, report_due: FileText, alerts_unseen: TrendingUp, lookups_high: UserSearch,
};
function Sign({ it, className }: { it: Pick<AttentionItem, "kind" | "severity">; className?: string }) {
  const I = ICON[it.kind] || (it.severity === "bad" ? TriangleAlert : Clock3);
  return <I className={className} strokeWidth={1.75} aria-hidden />;
}
/** On a phone the action is one word. */
const SHORT: Record<string, string> = { dm_blocked: "Fix", account_problem: "Connect", plan_stuck: "Remind", plan_missed: "Move", lookups_high: "See" };
/** Rows that stand open: a phone keeps the rest of Home near, a laptop has the room. */
const CHAT = "chat_waiting", ROWS = { phone: 4, laptop: 7 };

const said = (s: string) => `“${s}”`;
/** Old servers send one sentence (title), new ones say who and what. */
const words = (it: AttentionItem) => ({
  title: !it.who ? it.title : it.kind === CHAT ? `${it.who} is waiting` : it.who,
  text: it.text ? (it.kind === CHAT || it.kind === "comments_flagged" ? said(it.text) : it.text) : it.detail || "",
});
/** "Glowkart and Riya Sharma", or with many: "Glowkart, Riya Sharma and 3 more" */
function names(who: string[], all: number) {
  const some = all > 3 || who.length < all ? who.slice(0, 2) : who, more = all - some.length;
  const words = more && some.length ? [...some, `${more} more`] : some;
  return words.length < 2 ? words.join("") : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
}

interface Row { id: string; kind: string; severity: AttentionItem["severity"]; title: string; text: string; href: string; label: string; ig?: string; account?: string }

function sortOut({ items, waiting }: AttentionResponse, room: number) {
  const [first, ...rest] = items;
  /** The people of one account in one line. The server names at most five of them and counts them all. */
  const crowd = (ig: string | undefined, skip = 0) => {
    const people = rest.filter((x) => x.kind === CHAT && x.ig === ig), n = Math.max(people.length, (waiting?.[ig || ""] ?? 0) - skip);
    return { n, people, href: "/automations/?tab=inbox" + (ig ? "&ig=" + ig : ""), names: names(people.flatMap((p) => p.who || []), n) };
  };
  const beside = first?.kind === CHAT ? crowd(first.ig, 1) : null;
  const rows: Row[] = [], met = new Set<string | undefined>(beside ? [first.ig] : []);
  for (const it of rest) {
    const row = { id: it.id, kind: it.kind, severity: it.severity, ig: it.ig, account: it.account };
    if (it.kind !== CHAT) { rows.push({ ...row, ...words(it), href: it.action.href, label: it.action.label }); continue; }
    if (met.has(it.ig)) continue;
    met.add(it.ig);
    const c = crowd(it.ig);
    rows.push(c.n === 1 ? { ...row, ...words(it), href: it.action.href, label: it.action.label } : { ...row, id: "people:" + it.ig, title: `${c.n} people are waiting`, text: c.names, href: c.href, label: "Open" });
  }
  // Too many for the room: one row per kind first. People who wait count per account: each account has its own inbox.
  const kind = (r: Row) => (r.kind === CHAT ? r.kind + r.ig : r.kind);
  const top = rows.length <= room ? rows : rows.filter((r, i) => rows.findIndex((x) => kind(x) === kind(r)) === i).slice(0, room);
  return { first, beside: beside?.n ? beside : null, rows, top };
}

/** Time runs out while nobody touches the screen. */
function useMinutes() {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const t = setInterval(tick, 30_000); return () => clearInterval(t); }, []);
}

/** Whose it is. Left out for the whole team, and when the title already says the name. */
function Account({ row, title, className }: { row: { ig?: string; account?: string }; title: string; className?: string }) {
  const picture = useAccounts().data?.find((a) => a.ig_user_id === row.ig)?.picture;
  if (!row.account || title.includes(row.account)) return null;
  return <span className={cn("flex min-w-0 items-center gap-1.5 text-caption", className)}><IgAvatar src={picture} name={row.account} className="size-4.5" /><span className="truncate">{row.account}</span></span>;
}

const onBlue = "bg-white bg-none text-brand-ink shadow-none hover:bg-white/90 hover:brightness-100 focus-visible:ring-white/70";
const face = "grid size-10! shrink-0 place-items-center rounded-full bg-white/18 text-ui font-medium text-white ring-0 md:size-12! md:text-body";

function First({ it, beside, many }: { it: AttentionItem; beside: ReturnType<typeof sortOut>["beside"]; many: boolean }) {
  useMinutes();
  const { title, text } = words(it), left = timeLeft(it.until), canEdit = useCanEdit();
  const pill = "shrink-0 rounded-lg bg-white/18 px-2.5 py-1 text-caption font-medium text-white tnum";
  return (
    <section aria-labelledby="first-thing" className="cobalt-hero rounded-2xl p-4 md:p-6">
      <div className="flex items-start gap-3 md:gap-3.5">
        <span aria-hidden>{it.kind === CHAT && it.who ? <Avatar name={it.who} className={face} /> : <span className={face}><Sign it={it} className="size-5 md:size-6" /></span>}</span>
        <div className="flex min-h-10 min-w-0 flex-1 flex-col justify-center md:min-h-12 md:justify-start">
          <h2 id="first-thing" className="text-title font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]">{title}</h2>
          {many && <Account row={it} title={title} className="mt-0.5 text-white/82" />}
          {text && <p className="mt-1 hidden text-lead [overflow-wrap:anywhere] md:block">{text}</p>}
        </div>
        {left && <span className={cn(pill, "hidden md:block")}>{left} to reply</span>}
      </div>
      {text && <p className="mt-3 text-lead [overflow-wrap:anywhere] md:hidden">{text}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-4">
        <Link href={it.action.href} className={cn(btn.primary, onBlue, "px-7 md:px-6")}>{canEdit ? it.action.label : "Open"}</Link>
        {left && <span className={cn(pill, "ml-auto md:hidden")}>{left}</span>}
        {beside && (
          <Link href={beside.href} className="hero-line group -mb-2 flex min-h-13 w-full items-center gap-3 border-t pt-2 outline-none focus-visible:ring-2 focus-visible:ring-white/70 md:mb-0 md:min-h-11 md:w-auto md:flex-1 md:rounded-lg md:border-0 md:pt-0">
            <span className="min-w-0 flex-1 text-ui md:flex-none">
              <span className="block font-medium md:inline md:font-normal">{beside.n} more {beside.n === 1 ? "person is" : "people are"} waiting</span>
              {beside.names && <><span className="hidden md:inline">: </span><span className="block truncate text-white/82 md:inline">{beside.names}</span></>}
            </span>
            <ChevronRight className="size-5 shrink-0 opacity-80 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}

function Rows({ rows, many }: { rows: Row[]; many: boolean }) {
  const canEdit = useCanEdit();
  return (
    <AnimatePresence initial={false}>
      {/* What is solved slides out and the rows close the gap. Nothing moves on first paint. */}
      {rows.map((r) => (
        <motion.li key={r.id} layout="position" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
          <Link href={r.href} className={cn("group -mx-2 grid min-h-18 grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-2 py-3 outline-none transition-colors hover:bg-soft/70 focus-visible:ring-2 focus-visible:ring-ring", many ? "md:grid-cols-[24px_minmax(0,1fr)_120px_132px]" : "md:grid-cols-[24px_minmax(0,1fr)_132px]")}>
            <Sign it={r} className={cn("size-5.5", many && "max-md:row-span-2", r.severity === "bad" ? "text-bad" : "text-warn")} />
            <span className="min-w-0">
              <span className="line-clamp-2 text-lead font-medium text-ink [overflow-wrap:anywhere]">{r.title}</span>
              {r.text && <span className={cn("text-ui text-muted-foreground [overflow-wrap:anywhere] md:line-clamp-2", r.text.startsWith("“") ? "line-clamp-1" : "line-clamp-2")}>{r.text}</span>}
            </span>
            {many && <Account row={r} title={r.title} className="col-start-2 row-start-2 mt-0.5 text-muted-foreground md:col-start-3 md:row-start-1 md:mt-0" />}
            <span className={cn("col-start-3 row-start-1 text-ui font-medium text-brand md:hidden", many && "row-span-2")}>{canEdit ? SHORT[r.kind] || r.label : "Open"}</span>
            <span className={cn(btn.secondary, "hidden justify-self-end group-hover:bg-card md:inline-flex", many ? "md:col-start-4" : "md:col-start-3")}>{canEdit ? r.label : "Open"}</span>
          </Link>
        </motion.li>
      ))}
    </AnimatePresence>
  );
}

export function AttentionList({ data }: { data: AttentionResponse }) {
  const [all, setAll] = useState(false);
  const several = (useAccounts().data?.length ?? 0) > 1, many = !useDemo() && several, laptop = useMedia("(min-width: 1024px)");
  const { first, beside, rows, top } = sortOut(data, laptop ? ROWS.laptop : ROWS.phone);
  const hidden = rows.length - top.length;
  if (!first) return null;
  return (
    <div className="space-y-3 md:space-y-4">
      <First it={first} beside={beside} many={many} />
      {rows.length > 0 && (
        <ul className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">
          <Rows rows={all ? rows : top} many={many} />
          {hidden > 0 && <li><button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex h-13 w-full items-center justify-center rounded-xl text-ui font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{all ? "Show less" : `Show ${hidden} more`}</button></li>}
        </ul>
      )}
    </div>
  );
}

export function AttentionSkeleton() {
  return (
    <div role="status" aria-label="Loading what needs you" className="space-y-3 md:space-y-4">
      <div className="h-47 rounded-2xl bg-soft" />
      <div className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">{[0, 1, 2].map((i) => <div key={i} className="flex h-18 items-center gap-3"><span className="size-6 rounded-md bg-soft" /><span className="h-5 flex-1 rounded-md bg-soft" /><span className="h-5 w-14 rounded-md bg-soft" /></div>)}</div>
    </div>
  );
}
