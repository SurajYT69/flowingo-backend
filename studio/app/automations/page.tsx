"use client";
/* Messages: Rules | Inbox | Comments | Setup (?tab=). This file holds the shell and the Rules tab; the others live in components/app.
   Rules, layout A "List and detail" (docs/dashboard-redesign.html §6).
   Question: are my DM rules working, and is anything blocked?
   Status line → KPIs → rules list (left) + the selected rule drawn as the DM thread a person gets (right, the screen's moment)
   → delivery problems (only when there are any) → activity. Templates live in the New rule dialog, testers in "Try the filters". */
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Briefcase, CheckCircle2, ChevronDown, Download, History, MessageCircle, Pencil, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import {
  dmsSent,
  useAccount,
  useDemo,
  useDmLog,
  useHealth,
  useLeads,
  useRuleMutations,
  useRules,
  useRulesStats,
  useRulesStatsSummary,
  useTemplates,
  type CollabTriageResult,
  type LogRow,
  type ModerationResult,
  type RewindPreview,
  type Rule,
  type RuleStats,
  type Template,
} from "@/lib/v2";
import { demoHealth, demoLeads, demoLog, demoRules, demoRulesStats, demoRulesSummary } from "@/lib/demo";
import { call } from "@/lib/api";
import { compact } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { confirmAsk } from "@/components/app/ask";
import { RuleFunnelStrip } from "@/components/app/rule-funnel";
import { RuleEditor } from "@/components/app/rule-editor";
import { InboxTab } from "@/components/app/inbox";
import { CommentShield } from "@/components/app/comment-shield";
import { DmMenu } from "@/components/app/dm-menu";
import { sampleChats, sampleFlags, useChats, useFlags } from "@/lib/inbox";
import { Tabs } from "@/components/ui/tabs";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat";
import { Tip } from "@/components/ui/tooltip";

const TRIGGER: Record<string, string> = { comment: "Comment", dm: "DM", story_reply: "Story reply", story_mention: "Story mention" };
const FACTOR: Record<string, [string, number]> = { dm_success: ["Messages delivered", 15], automation_health: ["Inbox permissions", 15], velocity: ["Sending pace", 15], meta_api: ["Meta limits", 15], queue_backlog: ["Queue", 15], message_quality: ["Reply variety", 15], token_health: ["Connection", 10] };
const BUCKET: Record<string, string> = { most_relevant: "Worth replying first", less_relevant: "Lower priority", waiting: "Needs more details" };
const KIND: Record<string, string> = { public_reply: "Public reply", private_reply: "Reply to comment", dm: "DM", manual: "Typed reply" };
const NEED: Record<string, string> = { link: "Link to send", price_link: "Price list link", file_link: "File or freebie link", code: "Discount code", shop_link: "Shop link", form_link: "Form link", rules_link: "Giveaway rules link", email: "Email for collabs", freebie: "Freebie name", brand: "Brand name" };
// Server defaults (modules/automation.py) so the thread shows what really goes out when a text is left empty.
const OPENER = "Hey {username}! Tap the button below and I will send it right away.";
const GATE = "You are one step away {username}! This is for followers only. Follow the account, then tap the button below.";
const ASK = "Reply with your email or phone number and I will send the link.";
const btnList = (b: Rule["buttons"]) => { try { return typeof b === "string" ? (JSON.parse(b || "[]") as { title: string; url: string }[]) : b || []; } catch { return []; } };
const when = (at: string) => new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Status shape: filled circle = live, hollow = off, triangle = failing. Shape carries it, not only colour. */
function Shape({ s }: { s: "live" | "off" | "fail" }) {
  if (s === "fail") return <AlertTriangle aria-label="Failing" className="size-3.5 shrink-0 text-warn" strokeWidth={2} />;
  return <span aria-label={s === "live" ? "Live" : "Off"} className={cn("size-2.5 shrink-0 rounded-full", s === "live" ? "bg-live" : "border-[1.5px] border-faint")} />;
}

/** 14 daily send bars from the log. Only drawn when the log reaches back 14 days, so a short log never fakes a quiet fortnight. */
function Bars({ days, max }: { days: number[]; max: number }) {
  return (
    <span aria-hidden className="flex h-5 items-end gap-[2px]">
      {days.map((v, i) => (
        <motion.span key={i} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * 0.015, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className={cn("w-[3px] origin-bottom rounded-[1px]", v ? "bg-brand/70" : "bg-line-strong")} style={{ height: v ? `${Math.max(18, (v / max) * 100)}%` : 2 }} />
      ))}
    </span>
  );
}

/* ---------- The thread: one rule as the conversation a person gets ---------- */

/** Bot texts carry {username}: show it as the person's handle, the way they will read it. */
const fill = (t: string) => t.replace(/\{username\}/g, "@riya.cooks");

function Bubble({ me, children, i, count, countLabel }: { me?: boolean; children: React.ReactNode; i: number; count?: number | null; countLabel?: string }) {
  return (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={cn("flex items-end gap-3", me ? "flex-row-reverse" : "")}>
      <div className={cn("max-w-[78%] rounded-[20px] px-3.5 py-2.5 text-ui leading-snug",
        me ? "rounded-br-md bg-brand bg-(image:--cobalt-btn) text-white" : "rounded-bl-md bg-white text-ink shadow-[0_0_0_1px_var(--line)]")}>
        {children}
      </div>
      {count != null && (
        <span className="mb-1 shrink-0 text-caption text-white/60 tnum">
          <span className="font-medium text-white">{compact(count)}</span> {countLabel}
        </span>
      )}
    </motion.li>
  );
}
function ButtonChips({ titles }: { titles: string[] }) {
  return <span className="mt-2 flex flex-col gap-1">{titles.map((t) => <span key={t} className="rounded-lg bg-white/15 px-3 py-1.5 text-center text-caption font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/.25)]">{t}</span>)}</span>;
}
function Note({ i, children }: { i: number; children: React.ReactNode }) {
  return (
    <motion.li initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.06 * i }} className="py-0.5 text-center text-micro text-white/60">{children}</motion.li>
  );
}

function Thread({ r, st }: { r: Rule; st?: RuleStats }) {
  const kw = (r.keywords || [])[0] || "link";
  const isComment = r.trigger === "comment";
  const bts = btnList(r.buttons).map((b) => b.title);
  const pub = (r.public_replies || []).filter(Boolean);
  let i = 0;
  const steps: React.ReactNode[] = [];
  const trig = r.trigger === "story_mention" ? "Mentioned you in their Story" : r.trigger === "story_reply" ? `Replied to your Story: "${kw}"` : r.trigger === "dm" ? kw : `Commented "${kw}"`;
  steps.push(<Bubble key="in" i={i++}>{r.trigger === "dm" ? kw : <span className="text-ink-2">{trig}</span>}</Bubble>);
  if (isComment && pub.length) steps.push(<Bubble key="pub" me i={i++} count={st?.public_replies} countLabel="public">{fill(pub[0])}<span className="mt-1 block text-micro text-white/65">Public reply under the post{pub.length > 1 ? `, ${pub.length} variants` : ""}</span></Bubble>);
  if (isComment && r.opener !== false) {
    steps.push(<Note key="n1" i={i++}>In their inbox</Note>);
    steps.push(<Bubble key="op" me i={i++} count={st ? st.private_replies : null} countLabel="sent">{fill(r.opener_text || OPENER)}<ButtonChips titles={["Send it"]} /></Bubble>);
  }
  if (r.follow_gate) steps.push(<Bubble key="gate" me i={i++}>{fill(r.follow_gate_text || GATE)}<ButtonChips titles={["Visit profile", "I am following"]} /></Bubble>);
  if (r.ask_contact) {
    steps.push(<Bubble key="ask" me i={i++}>{fill(r.ask_text || ASK)}</Bubble>);
    steps.push(<Bubble key="lead" i={i++}><span className="text-ink-2">name@email.com</span></Bubble>);
  }
  steps.push(<Bubble key="dm" me i={i++} count={st ? (r.ask_contact ? st.leads : st.dms) : null} countLabel={r.ask_contact ? "leads" : "DMs"}>{fill(r.dm_text || "…")}{bts.length > 0 && <ButtonChips titles={bts} />}</Bubble>);
  return <ul className="space-y-2.5">{steps}</ul>;
}

/** 14-day bars per rule from the log. ok = the log reaches back 14 days (it holds the newest 200 rows). */
function sendBars(logRows: LogRow[], now: number) {
  const out = new Map<number, number[]>();
  if (!logRows.length) return { out, max: 1, ok: false };
  const oldest = Math.min(...logRows.map((r) => new Date(r.at).getTime()));
  const ok = logRows.length < 200 || oldest < now - 14 * 864e5;
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  let max = 1;
  for (const r of logRows) {
    if (r.kind === "public_reply" || r.kind === "manual" || r.status !== "sent" || !r.automation_id) continue;
    const d = Math.floor((day0.getTime() - new Date(r.at).setHours(0, 0, 0, 0)) / 864e5);
    if (d < 0 || d > 13) continue;
    const arr = out.get(r.automation_id) || Array(14).fill(0);
    arr[13 - d] += 1; max = Math.max(max, arr[13 - d]);
    out.set(r.automation_id, arr);
  }
  return { out, max, ok };
}

/* ---------- Page ---------- */

type Tab = "rules" | "inbox" | "comments" | "setup";
export default function Messages() {
  return <Suspense fallback={null}><Shell /></Suspense>;
}

function Shell() {
  const demo = useDemo();
  const { account } = useAccount();
  const router = useRouter();
  const want = useSearchParams().get("tab") as Tab | null;
  const tab: Tab = want && ["inbox", "comments", "setup"].includes(want) ? want : "rules";
  const go = (t: Tab) => router.replace(t === "rules" ? "/automations/" : `/automations/?tab=${t}`, { scroll: false });
  const chats = useChats(account?.ig_user_id, "all", "", 50, !demo);
  const flags = useFlags(account?.ig_user_id, "suggested", !demo);
  const waiting = demo ? sampleChats("all", "").counts.unanswered : chats.data?.counts.unanswered;
  const toCheck = demo ? sampleFlags().length : flags.data?.counts.suggested;
  // "New rule" from the command palette works from any tab.
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (tab === "rules") return;
    const onNew = () => { setPending(true); router.replace("/automations/", { scroll: false }); };
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, [tab, router]);
  return (
    <div className="space-y-5">
      <PageHeader title="Messages">
        {tab === "rules" && <button type="button" className={btn.primary} disabled={demo} onClick={() => window.dispatchEvent(new Event("fg:new"))}><Plus className="size-4" />New rule</button>}
      </PageHeader>
      <Tabs<Tab> value={tab} onChange={go} className="max-sm:justify-between max-sm:gap-2" items={[
        { value: "rules", label: "Rules" }, { value: "inbox", label: "Inbox", count: waiting || undefined }, { value: "comments", label: "Comments", count: toCheck || undefined }, { value: "setup", label: "Setup" },
      ]} />
      {tab === "inbox" ? <InboxTab key={account?.ig_user_id} /> : tab === "comments" ? <CommentShield /> : tab === "setup" ? <div className="space-y-5"><DmMenu /><Labs /></div> : <RulesTab startNew={pending} />}
    </div>
  );
}

function RulesTab({ startNew }: { startNew: boolean }) {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const rules = useRules();
  const stats = useRulesStats(ig, 30);
  const statsSummary = useRulesStatsSummary(ig, 30);
  const health = useHealth();
  const log = useDmLog();
  const leads = useLeads();
  const m = useRuleMutations();
  const [sel, setSel] = useState<number | null>(null);
  const [newOpen, setNewOpen] = useState(startNew);
  const [pick, setPick] = useState<Template | null>(null);
  const [rewind, setRewind] = useState<RewindPreview | null>(null);
  const [edit, setEdit] = useState<Rule | null>(null);

  useEffect(() => {
    const onNew = () => setNewOpen(true);
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, []);

  const hl = (demo ? demoHealth : health.data || []).find((h) => demo || h.ig_user_id === account?.ig_user_id);
  const logRows: LogRow[] = demo ? demoLog() : log.data || [];
  const summary = demo ? demoRulesSummary : statsSummary.data;
  const messagesSent = summary?.total_messages ?? dmsSent(logRows);
  const publicRepliesTotal = summary?.total_public_replies ?? 0;
  const removed = summary?.removed_rules;
  const hasRemoved = !!removed && (removed.messages > 0 || removed.public_replies > 0 || removed.leads > 0);
  const myRules = demo ? demoRules : (rules.data || []).filter((r) => !account || r.ig_user_id === account.ig_user_id);
  const statsMap = new Map((demo ? demoRulesStats : stats.data || []).map((s) => [s.rule_id, s]));
  const cur = myRules.find((r) => r.id === sel) || myRules.find((r) => r.enabled) || myRules[0];
  const curSt = cur ? statsMap.get(cur.id) : undefined;

  const [now] = useState(() => Date.now());
  const bars = sendBars(logRows, now);

  const score = hl?.health?.score;
  const errs = hl?.errors || [];
  const open = errs.filter((e) => !e.resolved);
  const failedRule = (id: number) => (statsMap.get(id)?.failed || 0) > 0;
  const failed24 = hl?.failed_24h || 0;
  const hourPct = hl ? Math.min(100, (hl.sent_last_hour / Math.max(1, hl.hourly_cap)) * 100) : 0;

  // One status line, by shape: paused > failing > sending > idle.
  const status = hl?.paused_until
    ? { s: "fail" as const, text: `Paused by Instagram until ${new Date(hl.paused_until).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`, sub: hl.pause_reason || "Code 368: too many messages too fast. Sending resumes on its own." }
    : open.length
      ? { s: "fail" as const, text: `${open.length} ${open.length === 1 ? "problem" : "problems"} from Meta`, sub: open[0].fix }
      : myRules.some((r) => r.enabled)
        ? { s: "live" as const, text: "Sending", sub: failed24 ? `${failed24} failed in 24 hours` : hl?.queued ? `${hl.queued} waiting in the queue` : "Nothing failed in 24 hours" }
        : { s: "off" as const, text: "No rule is on", sub: "Turn a rule on to start replying" };

  return (
    <div className="space-y-5">
      <Tip content="Comments and DMs arrive from Meta in real time; missed comments are swept every 5 minutes.">
        <div tabIndex={0} className={cn("flex w-full min-w-0 items-center gap-2 text-ui outline-none sm:w-fit sm:max-w-full", status.s === "fail" ? "text-warn" : "text-muted-foreground")}>
          <Shape s={status.s} />
          <span className={cn("shrink-0 font-medium", status.s === "fail" ? "text-warn" : "text-ink")}>{status.text}</span>
          <span className="min-w-0 truncate">· {status.sub}</span>
          {score != null && score < 80 && <span className="hidden shrink-0 sm:inline">· Health {score}/100</span>}
        </div>
      </Tip>

      <StatGrid loading={!demo && (health.isLoading || log.isLoading || statsSummary.isLoading)} items={[
        {
          label: "Messages sent",
          value: messagesSent.toLocaleString("en-IN"),
          note: `30 days · ${publicRepliesTotal.toLocaleString("en-IN")} public replies`,
          info: "Private replies and DMs your rules sent in 30 days, deleted rules included. Public comment replies are counted separately.",
          hero: true,
        },
        {
          label: "Leads",
          value: (demo ? demoLeads : summary?.total_leads ?? leads.data?.length ?? 0).toLocaleString("en-IN"),
          note: messagesSent ? `from ${compact(messagesSent)} messages` : "30 days",
          info: "Emails or phone numbers people shared in DMs, with their consent.",
        },
        {
          label: "This hour",
          value: hl ? (hl.paused_until ? "Paused" : String(hl.sent_last_hour)) : null,
          note: hl ? <span className="flex w-full items-center gap-2">of {hl.hourly_cap}<span aria-hidden className="h-[3px] flex-1 overflow-hidden rounded-full bg-soft"><span className={cn("block h-full rounded-full", hourPct >= 80 ? "bg-warn" : "bg-brand")} style={{ width: `${hourPct}%` }} /></span></span> : undefined,
          tone: hl?.paused_until ? "bad" : hourPct >= 80 ? "warn" : "default",
          info: "Flowingo stops at its hourly cap per account (Meta allows 750 private replies an hour). Extra messages wait in the queue.",
        },
        {
          label: "Rules on",
          value: String(myRules.filter((r) => r.enabled).length),
          note: `of ${myRules.length}`,
        },
      ]} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Rules list */}
        <section className="card-surface min-w-0 overflow-hidden lg:col-span-5">
          <div className="flex items-baseline justify-between px-5 pb-2 pt-5">
            <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Rules</h2>
            <span className="text-caption text-muted-foreground">{bars.ok ? "Sent per day, 14 days" : "30 days"}</span>
          </div>
          {myRules.length ? (
            <ul className="px-2 pb-2">
              {myRules.map((r) => {
                const st = statsMap.get(r.id);
                const msgs = st ? (st.messages ?? st.dms + st.private_replies) : 0;
                const on = cur?.id === r.id;
                return (
                  <li key={r.id} className="relative">
                    {on && <motion.span layoutId="rule-sel" className="absolute inset-0 rounded-xl bg-brand-soft/70 shadow-[inset_0_0_0_1px_rgb(27_54_209/.18)]" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                    <button type="button" onClick={() => setSel(r.id)} aria-pressed={on}
                      className="relative flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left outline-none transition-colors hover:bg-soft/60 focus-visible:ring-2 focus-visible:ring-ring">
                      <Shape s={!r.enabled ? "off" : failedRule(r.id) ? "fail" : "live"} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-ui font-medium", r.enabled ? "text-ink" : "text-ink-2")}>{r.name}</span>
                        <span className="mt-0.5 block truncate text-caption text-muted-foreground">
                          {TRIGGER[r.trigger] || r.trigger}{r.keywords?.length ? ` · ${r.keywords.slice(0, 3).join(", ")}` : ""}
                        </span>
                      </span>
                      {bars.ok && <span className="hidden sm:block"><Bars days={bars.out.get(r.id) || Array(14).fill(0)} max={bars.max} /></span>}
                      <span className="w-16 shrink-0 text-right tnum">
                        <span className="block text-ui font-medium text-ink">{compact(msgs)}</span>
                        <span className="block text-micro text-muted-foreground">{st?.leads ? `${st.leads} leads` : "sent"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {hasRemoved && (
                <li className="flex items-center gap-3 px-3 py-3 text-caption text-muted-foreground">
                  <Trash2 className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">Deleted rules</span>
                  <span className="w-16 shrink-0 text-right tnum"><span className="block text-ui text-ink-2">{compact(removed.messages)}</span><span className="block text-micro">{removed.leads ? `${removed.leads} leads` : "sent"}</span></span>
                </li>
              )}
            </ul>
          ) : (
            <div className="px-5 pb-6 pt-2">
              <p className="text-ui text-muted-foreground">No rules yet. Start from a template: someone comments a word, they get your link in DMs.</p>
              <button type="button" disabled={demo} className={cn(btn.secondary, "mt-3")} onClick={() => setNewOpen(true)}><Plus className="size-4" />New rule</button>
            </div>
          )}
        </section>

        {/* Selected rule: the conversation, the screen's one rich surface */}
        <section className="cobalt-hero relative min-w-0 overflow-hidden rounded-2xl lg:col-span-7">
          {cur ? (
            <div className="flex h-full flex-col">
              <div className="flex flex-wrap items-center gap-2 border-b border-white/15 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-body font-semibold text-white">{cur.name}</h2>
                  <p className="text-caption text-white/65">{TRIGGER[cur.trigger] || cur.trigger}{cur.follow_gate ? " · Follow gate" : ""}{cur.ask_contact ? " · Collects leads" : ""}{curSt ? ` · ${curSt.failed} failed in 30 days` : ""}</p>
                </div>
                {!demo && cur.trigger === "comment" && (
                  <button type="button" className={cn(btn.sm, "inline-flex items-center gap-1.5 rounded-md px-2.5 text-ui text-white/85 transition-colors hover:bg-white/10 hover:text-white")}
                    onClick={() => m.rewind.mutate({ id: cur.id, dry_run: true }, { onSuccess: (res) => setRewind(res) })}>
                    <History className="size-4" />Rewind
                  </button>
                )}
                {!demo && (
                  <button type="button" className={cn(btn.sm, "inline-flex items-center gap-1.5 rounded-md px-2.5 text-ui text-white/85 transition-colors hover:bg-white/10 hover:text-white")} onClick={() => setEdit(cur)}>
                    <Pencil className="size-4" />Edit
                  </button>
                )}
                <button type="button" role="switch" aria-checked={cur.enabled} disabled={demo}
                  aria-label={`${cur.enabled ? "Pause" : "Turn on"} ${cur.name}`}
                  onClick={() => m.toggle.mutate({ id: cur.id, enabled: !cur.enabled })}
                  className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-60", cur.enabled ? "bg-white" : "bg-white/25")}>
                  <span className={cn("absolute top-0.5 size-5 rounded-full shadow transition-[left,background-color] duration-200", cur.enabled ? "left-[18px] bg-brand" : "left-0.5 bg-white")} />
                </button>
                {!demo && (
                  <button type="button" aria-label={`Delete ${cur.name}`} className="inline-grid size-8 place-items-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                    onClick={async () => {
                      if (await confirmAsk({ title: `Delete "${cur.name}"?`, body: cur.enabled ? "This rule is live. People who comment or DM after this get no reply. To stop it for now, switch it off instead." : "The rule and its settings are removed. Sent messages stay in the log." })) { m.remove.mutate(cur.id); setSel(null); }
                    }}>
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
              <div className="flex-1 bg-[linear-gradient(180deg,rgb(255_255_255/.06),transparent_40%)] px-5 py-5">
                <AnimatePresence mode="wait">
                  <motion.div key={cur.id} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
                    <Thread r={cur} st={curSt} />
                  </motion.div>
                </AnimatePresence>
              </div>
              <RuleFunnelStrip key={cur.id} id={cur.id} demo={demo} />
            </div>
          ) : (
            <div className="grid h-full min-h-[280px] place-items-center p-8 text-center">
              <div>
                <MessageCircle className="mx-auto size-6 text-white/70" strokeWidth={1.5} />
                <p className="mt-3 text-body font-medium text-white">Your first rule shows up here</p>
                <p className="mt-1 text-ui text-white/65">As the conversation a follower gets, step by step</p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Delivery: only when there is something to say */}
      {hl && (errs.length > 0 || (score != null && score < 80)) && (
        <section className="card-surface p-5">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Delivery problems</h2>
            <span className="text-caption text-muted-foreground">{open.length ? `${open.length} open` : "All fixed"} · 7 days</span>
          </div>
          <ul className="divide-y divide-line">
            {errs.slice(0, 5).map((e) => (
              <li key={`${e.code}-${e.subcode}`} className={cn("flex gap-3 py-3 text-ui", e.resolved && "opacity-60")}>
                {e.resolved ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium text-ink">{e.reason}</span>
                    <span className="font-mono text-micro text-muted-foreground">{e.code}{e.subcode ? `/${e.subcode}` : ""} · {e.count}×</span>
                  </div>
                  <p className="mt-0.5 text-caption text-muted-foreground">{e.resolved ? "Messages have gone out since, so this looks fixed." : e.fix} Last seen {when(e.last_at)}.</p>
                </div>
              </li>
            ))}
          </ul>
          {hl.health?.breakdown && (
            <details className="group mt-2 border-t border-line pt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1 text-caption text-muted-foreground hover:text-ink">
                Health {score}/100, by part<ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
                {Object.entries(hl.health.breakdown).filter(([k]) => k !== "webhook_penalty").map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-2 text-caption">
                    <dt className="truncate text-muted-foreground">{FACTOR[k]?.[0] || k.replace(/_/g, " ")}</dt>
                    <dd className={cn("tnum", FACTOR[k] && v < FACTOR[k][1] ? "font-medium text-warn" : "text-ink")}>{v}/{FACTOR[k]?.[1] ?? 15}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </section>
      )}

      {/* Activity */}
      <section className="card-surface overflow-hidden">
        <div className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-5">
          <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">Activity</h2>
          {!demo && <a href="/api/automation/leads.csv" className="inline-flex items-center gap-1 text-ui font-medium text-brand-ink hover:underline"><Download className="size-3.5" />Leads CSV</a>}
        </div>
        {logRows.length ? (
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-ui">
              <thead className="sticky top-0 bg-card text-left text-caption text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="px-5 py-2 font-normal">Time</th>
                  <th className="px-3 py-2 font-normal">Person</th>
                  <th className="hidden px-3 py-2 font-normal md:table-cell">Rule</th>
                  <th className="px-3 py-2 font-normal">Kind</th>
                  <th className="px-5 py-2 text-right font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logRows.slice(0, 60).map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-soft/50" title={r.status === "failed" ? r.reason || undefined : r.text || undefined}>
                    <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground tnum">{when(r.at)}</td>
                    <td className="max-w-[160px] truncate px-3 py-2.5 text-ink">{r.recipient_username ? `@${r.recipient_username}` : "Someone"}</td>
                    <td className="hidden max-w-[200px] truncate px-3 py-2.5 text-ink-2 md:table-cell">{myRules.find((x) => x.id === r.automation_id)?.name || (r.kind === "manual" ? "–" : "Deleted rule")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-ink-2">{KIND[r.kind] || "DM"}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-right">
                      <span className={cn("inline-flex items-center gap-1.5", r.status === "failed" ? "font-medium text-bad" : r.status === "sent" ? "text-ink-2" : "text-warn")}>
                        {r.status === "failed" ? <AlertTriangle className="size-3.5" /> : <span className={cn("size-2 rounded-full", r.status === "sent" ? "bg-live" : "border-[1.5px] border-warn")} />}
                        {r.status === "sent" ? "Sent" : r.status === "failed" ? "Failed" : "Queued"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="px-5 pb-6 pt-1 text-ui text-muted-foreground">Messages Flowingo sends show up here</p>}
      </section>

      <AnimatePresence>{newOpen && <NewRuleDialog onClose={() => setNewOpen(false)} onPick={(t) => { setNewOpen(false); setPick(t); }} />}</AnimatePresence>
      <AnimatePresence>{edit && <RuleEditor key={edit.id} rule={edit} onClose={() => setEdit(null)} />}</AnimatePresence>
      <AnimatePresence>{pick && <TemplateDialog t={pick} ig={account?.ig_user_id} onClose={() => setPick(null)} create={m.fromTemplate} onCreated={setEdit} />}</AnimatePresence>
      <AnimatePresence>{rewind && <RewindDialog preview={rewind} onClose={() => setRewind(null)} onRun={() => m.rewind.mutate({ id: rewind.rule_id, dry_run: false }, { onSuccess: (r) => { toast(`Queued ${r.queued_now} missed comments`); setRewind(null); } })} running={m.rewind.isPending} />}</AnimatePresence>
    </div>
  );
}

/** Comment filter + collab sorter dry runs. Folded away: useful, not daily. */
function Labs() {
  const [modText, setModText] = useState("");
  const [modStrict, setModStrict] = useState("usual");
  const [modRes, setModRes] = useState<ModerationResult | null>(null);
  const [collabText, setCollabText] = useState("");
  const [collabRes, setCollabRes] = useState<CollabTriageResult | null>(null);
  const run = async <T,>(e: React.FormEvent, url: string, body: object, set: (r: T) => void) => {
    e.preventDefault();
    try { set(await call<T>(url, { method: "POST", body })); } catch (err) { toast((err as Error).message); }
  };
  return (
    <details className="group card-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
        <span>
          <span className="block text-body font-semibold tracking-[-0.01em] text-ink">Try the filters</span>
          <span className="block text-caption text-muted-foreground">Test the comment filter and the collab sorter on any text. Nothing is sent</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid grid-cols-1 gap-6 border-t border-line p-5 lg:grid-cols-2">
        <form onSubmit={(e) => run<ModerationResult>(e, "/api/moderation/check", { text: modText, strictness: modStrict }, setModRes)} className="space-y-3">
          <h3 className="text-ui font-medium text-ink">Comment filter <span className="font-normal text-muted-foreground">· Hindi, Hinglish, English</span></h3>
          <input className={field} value={modText} onChange={(e) => setModText(e.target.value)} placeholder="Paste a comment" />
          <div className="flex items-center gap-2">
            <select className={cn(field, "w-36")} value={modStrict} onChange={(e) => setModStrict(e.target.value)}>
              <option value="less">Less strict</option><option value="usual">Usual</option><option value="more">More strict</option>
            </select>
            <button type="submit" className={btn.secondary} disabled={!modText.trim()}><ShieldAlert className="size-4" />Check</button>
          </div>
          {modRes && <p className={cn("text-ui", modRes.action === "hide" ? "text-bad" : "text-good")}><span className="font-medium">{modRes.action === "hide" ? "Would hide" : "Would keep"}</span> · {modRes.reason}</p>}
        </form>
        <form onSubmit={(e) => run<CollabTriageResult>(e, "/api/automation/collabs/triage", { text: collabText }, setCollabRes)} className="space-y-3">
          <h3 className="text-ui font-medium text-ink">Collab sorter <span className="font-normal text-muted-foreground">· brand DMs</span></h3>
          <input className={field} value={collabText} onChange={(e) => setCollabText(e.target.value)} placeholder="Paste a brand DM, like: Paid reel Rs 15000 next week" />
          <button type="submit" className={btn.secondary} disabled={!collabText.trim()}><Briefcase className="size-4" />Sort</button>
          {collabRes && (
            <div className="text-ui text-ink">
              <span className="font-medium">{BUCKET[collabRes.bucket] || collabRes.bucket}</span>{collabRes.budget_text ? <span className="text-muted-foreground"> · Budget {collabRes.budget_text}</span> : null}
              {collabRes.follow_up_questions.length > 0 && <ul className="mt-1.5 list-disc pl-4 text-caption text-muted-foreground">{collabRes.follow_up_questions.map((q) => <li key={q}>{q}</li>)}</ul>}
            </div>
          )}
        </form>
      </div>
    </details>
  );
}

function Modal({ onClose, children, wide }: { onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-ink/25 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <motion.div initial={{ y: 10, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, scale: 0.98 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()} className={cn("max-h-[calc(100vh-32px)] w-full overflow-y-auto rounded-2xl border border-line bg-card p-6 shadow-2xl", wide ? "max-w-2xl" : "max-w-md")}>
        {children}
      </motion.div>
    </motion.div>
  );
}
function ModalHead({ title, sub, onClose }: { title: string; sub?: string; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div><h2 className="text-h3 font-semibold tracking-[-0.01em] text-ink">{title}</h2>{sub && <p className="mt-1 text-ui text-muted-foreground">{sub}</p>}</div>
      <button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button>
    </div>
  );
}

function NewRuleDialog({ onClose, onPick }: { onClose: () => void; onPick: (t: Template) => void }) {
  const tpl = useTemplates();
  return (
    <Modal onClose={onClose} wide>
      <ModalHead title="New rule" sub="Pick what should happen. You fill in your link or text next" onClose={onClose} />
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {(tpl.data || []).map((t, i) => (
          <motion.button key={t.key} type="button" onClick={() => onPick(t)}
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className="rounded-xl border border-line p-3.5 text-left outline-none transition-colors hover:border-brand/30 hover:bg-brand-soft/40 focus-visible:ring-2 focus-visible:ring-ring">
            <span className="block text-ui font-medium text-ink">{t.title}</span>
            <span className="mt-0.5 block text-caption leading-snug text-muted-foreground">{t.about}</span>
          </motion.button>
        ))}
        {tpl.isLoading && Array.from({ length: 6 }, (_, i) => <span key={i} className="h-[72px] rounded-xl bg-soft" />)}
      </div>
    </Modal>
  );
}

function RewindDialog({ preview, onClose, onRun, running }: { preview: RewindPreview; onClose: () => void; onRun: () => void; running: boolean }) {
  return (
    <Modal onClose={onClose}>
      <ModalHead title="Reply to missed comments" sub={`Comments from the last 7 days on ${preview.posts_scanned} recent posts that got no DM`} onClose={onClose} />
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
        {[["Comments", preview.total_comments_7d], ["Matched the rule", preview.matched], ["Already sent", preview.already_sent], ["Can send now", preview.runnable]].map(([l, v]) => (
          <div key={String(l)}><dt className="text-caption text-muted-foreground">{l}</dt><dd className="text-h3 font-medium text-ink tnum">{v}</dd></div>
        ))}
      </dl>
      {preview.sample.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line px-3 text-caption">
          {preview.sample.map((s) => <li key={s.id} className="truncate py-2"><span className="font-medium text-ink">@{s.username || "someone"}</span> <span className="text-ink-2">{s.text}</span></li>)}
        </ul>
      )}
      <div className="mt-5 flex gap-2">
        <button type="button" className={cn(btn.secondary, "flex-1")} onClick={onClose}>Cancel</button>
        <button type="button" className={cn(btn.primary, "flex-1")} disabled={!preview.runnable || running} onClick={onRun}>
          {running ? "Queueing…" : preview.runnable ? `Send to ${Math.min(preview.runnable, 50)}` : "Nothing to send"}
        </button>
      </div>
    </Modal>
  );
}

function TemplateDialog({ t, ig, onClose, create, onCreated }: { t: Template; ig?: string; onClose: () => void; create: ReturnType<typeof useRuleMutations>["fromTemplate"]; onCreated?: (r: Rule) => void }) {
  const [vars, setVars] = useState<Record<string, string>>({});
  const [kw, setKw] = useState("");
  return (
    <Modal onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); create.mutate({ key: t.key, ig, vars, ...(kw.trim() ? { keywords: kw.split(/[,\s]+/).filter(Boolean) } : {}) }, { onSuccess: (r) => { onClose(); onCreated?.(r as Rule); } }); }}>
        <ModalHead title={t.title} sub={t.about} onClose={onClose} />
        <div className="mt-5 space-y-3">
          {t.needs.map((n) => (
            <label key={n} className="block text-caption text-muted-foreground">{NEED[n] || n}<input required className={cn(field, "mt-1")} value={vars[n] || ""} onChange={(e) => setVars({ ...vars, [n]: e.target.value })} placeholder={n.includes("link") ? "https://" : ""} /></label>
          ))}
          <label className="block text-caption text-muted-foreground">Keywords, optional (the template has its own)<input className={cn(field, "mt-1")} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="link, guide" /></label>
        </div>
        <button type="submit" className={cn(btn.primary, "mt-6 w-full")} disabled={create.isPending}>{create.isPending ? "Creating…" : "Create and turn on"}</button>
      </form>
    </Modal>
  );
}
