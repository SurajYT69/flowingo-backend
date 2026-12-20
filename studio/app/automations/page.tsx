"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Briefcase, CheckCircle2, Download, History, MessageCircle, ShieldAlert, ShieldCheck, Trash2, UserCheck, X, Zap } from "lucide-react";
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
  type ModerationResult,
  type RewindPreview,
  type Rule,
  type Template,
} from "@/lib/v2";
import { demoHealth, demoLeads, demoLog, demoRules, demoRulesStats, demoRulesSummary } from "@/lib/demo";
import { call } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { confirmAsk } from "@/components/app/ask";
import { RuleEditor } from "@/components/app/rule-editor";
import { btn, Card, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatGrid } from "@/components/ui/stat";
import { Tip } from "@/components/ui/tooltip";

const TRIGGER: Record<string, string> = { comment: "Comment", dm: "DM", story_reply: "Story reply", story_mention: "Story mention" };
const FACTOR: Record<string, [string, number]> = { dm_success: ["Messages delivered", 15], automation_health: ["Inbox permissions", 15], velocity: ["Sending pace", 15], meta_api: ["Meta limits", 15], queue_backlog: ["Queue", 15], message_quality: ["Reply variety", 15], token_health: ["Connection", 10] };
const BUCKET: Record<string, string> = { most_relevant: "Worth replying first", less_relevant: "Lower priority", waiting: "Needs more details" };
const KIND: Record<string, string> = { public_reply: "Public reply", private_reply: "Reply to comment", dm: "DM" };
const NEED: Record<string, string> = { link: "Link to send", price_link: "Price list link", file_link: "File or freebie link", code: "Discount code", shop_link: "Shop link", form_link: "Form link", rules_link: "Giveaway rules link", email: "Email for collabs", freebie: "Freebie name", brand: "Brand name" };

export default function Automations() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const rules = useRules();
  const stats = useRulesStats(ig, 30);
  const statsSummary = useRulesStatsSummary(ig, 30);
  const tpl = useTemplates();
  const health = useHealth();
  const log = useDmLog();
  const leads = useLeads();
  const m = useRuleMutations();
  const [pick, setPick] = useState<Template | null>(null);
  const [rewind, setRewind] = useState<RewindPreview | null>(null);
  const [edit, setEdit] = useState<Rule | null>(null);
  const [modText, setModText] = useState("");
  const [modStrict, setModStrict] = useState("usual");
  const [modRes, setModRes] = useState<ModerationResult | null>(null);
  const [collabText, setCollabText] = useState("");
  const [collabRes, setCollabRes] = useState<CollabTriageResult | null>(null);

  useEffect(() => {
    const onNew = () => {
      document.getElementById("templates")?.scrollIntoView({ behavior: "smooth" });
    };
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, []);

  const hl = (demo ? demoHealth : health.data || []).find((h) => demo || h.ig_user_id === account?.ig_user_id);
  const logRows = demo ? demoLog() : log.data || [];
  const summary = demo ? demoRulesSummary : statsSummary.data;
  const messagesSent = summary?.total_messages ?? dmsSent(logRows);
  const publicRepliesTotal = summary?.total_public_replies ?? 0;
  const removed = summary?.removed_rules;
  const hasRemoved = !!removed && (removed.messages > 0 || removed.public_replies > 0 || removed.leads > 0);
  const myRules = demo ? demoRules : (rules.data || []).filter((r) => !account || r.ig_user_id === account.ig_user_id);
  const statsMap = new Map((demo ? demoRulesStats : stats.data || []).map((s) => [s.rule_id, s]));

  const score = hl?.health?.score;
  const healthTone = score == null ? "default" : score >= 80 ? "default" : score >= 60 ? "warn" : "bad";
  const errs = hl?.errors || [];

  const checkMod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modText.trim()) return;
    try { setModRes(await call<ModerationResult>("/api/moderation/check", { method: "POST", body: { text: modText, strictness: modStrict } })); }
    catch (err) { toast((err as Error).message); }
  };

  const checkCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collabText.trim()) return;
    try { setCollabRes(await call<CollabTriageResult>("/api/automation/collabs/triage", { method: "POST", body: { text: collabText } })); }
    catch (err) { toast((err as Error).message); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Messages">
        <Tip content="Webhook events arrive in real time; missed comments sweep every 5 minutes.">
          <span tabIndex={0} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-caption text-muted-foreground">
            <span className="size-1.5 rounded-full bg-live" aria-hidden />
            Updated
          </span>
        </Tip>
      </PageHeader>

      <StatGrid cols={5} loading={!demo && (health.isLoading || log.isLoading || statsSummary.isLoading)} items={[
        {
          label: "Health score",
          value: score != null ? `${score}/100` : null,
          tone: healthTone,
          info: "How safely this account can send right now: delivery, Instagram permissions, sending pace and Meta limits. Below 80 means check below.",
        },
        {
          label: "Messages sent",
          value: messagesSent.toLocaleString("en-IN"),
          note: publicRepliesTotal > 0 ? `30 days · ${publicRepliesTotal} public replies` : "30 days",
          info: "Private replies and DMs sent in the last 30 days. Public comment replies are counted separately.",
        },
        {
          label: "Leads",
          value: (demo ? demoLeads : summary?.total_leads ?? leads.data?.length ?? 0).toLocaleString("en-IN"),
          info: "Emails or phone numbers people shared in DMs, with their consent.",
        },
        {
          label: "This hour",
          value: hl ? `${hl.sent_last_hour} / ${hl.hourly_cap}` : null,
          info: "Flowingo stops at 500 an hour per account. Meta allows 750 private replies an hour.",
        },
        {
          label: "Rules live",
          value: String(myRules.filter((r) => r.enabled).length),
        },
      ]} />

      {hl?.paused_until && (
        <div className="rounded-xl border border-bad/30 bg-bad/10 px-4 py-3 text-ui text-bad">
          Paused until {new Date(hl.paused_until).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}: {hl.pause_reason || "Instagram temporarily paused messaging (code 368)."}
        </div>
      )}

      {/* Diagnostics row: Error table + Health breakdown */}
      {hl && (errs.length > 0 || hl.health?.breakdown || hl.checks) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Account health breakdown" aside={hl.next_slot_in_seconds ? `Next slot in ${Math.ceil(hl.next_slot_in_seconds / 60)}m` : "Ready to send"}>
            {hl.health?.breakdown ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {Object.entries(hl.health.breakdown).filter(([k]) => k !== "webhook_penalty").map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-line bg-page px-3 py-2">
                    <div className="text-micro text-muted-foreground">{FACTOR[k]?.[0] || k.replace(/_/g, " ")}</div>
                    <div className={cn("font-mono text-body font-semibold tnum", FACTOR[k] && v < FACTOR[k][1] ? "text-warn" : "text-ink")}>
                      {v}<span className="font-normal text-faint">/{FACTOR[k]?.[1] ?? 15}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : <p className="text-ui text-muted-foreground">Health metrics populate as messages run.</p>}
            {hl.checks && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3 text-caption">
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5", hl.checks.token_active ? "bg-soft text-ink" : "bg-bad/10 text-bad")}>
                  <CheckCircle2 className="size-3.5" />Token {hl.checks.token_active ? "active" : "expired"}
                </span>
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5", hl.checks.connected_tools_ok ? "bg-soft text-ink" : "bg-warn/15 text-warn")}>
                  Connected tools {hl.checks.connected_tools_ok ? "OK" : "check"}
                </span>
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5", hl.checks.routing_ok ? "bg-soft text-ink" : "bg-warn/15 text-warn")}>
                  Routing {hl.checks.routing_ok ? "OK" : "conflict"}
                </span>
              </div>
            )}
          </Card>

          <Card title="Recent Meta errors (7 days)" aside={errs.filter((e) => !e.resolved).length ? `${errs.filter((e) => !e.resolved).length} open` : errs.length ? "All resolved" : "Clean"}>
            {errs.length ? (
              <ul className="divide-y divide-line">
                {errs.slice(0, 5).map((e) => (
                  <li key={`${e.code}-${e.subcode}`} className={cn("py-2.5 text-ui", e.resolved && "opacity-60")}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                        {e.resolved ? <CheckCircle2 className="size-3.5 text-ink-2" /> : <AlertTriangle className="size-3.5 text-warn" />}
                        <code className="rounded bg-soft px-1.5 py-0.5 font-mono text-micro">{e.code}{e.subcode ? `/${e.subcode}` : ""}</code>
                        <span>{e.reason}</span>
                      </span>
                      <span className="shrink-0 font-mono text-micro text-muted-foreground tnum">×{e.count}</span>
                    </div>
                    <div className="mt-1 pl-5 text-caption text-muted-foreground">
                      {e.resolved ? "Messages have gone out since, so this looks fixed." : `Fix: ${e.fix}`} Last seen {new Date(e.last_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="py-3 text-ui text-muted-foreground">No Meta messaging errors in the last 7 days.</p>}
          </Card>
        </div>
      )}

      {/* Balanced 2-column row: Rules | Recent activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card
          title="Your rules"
          aside={`${myRules.length} active · ${messagesSent.toLocaleString("en-IN")} messages · ${publicRepliesTotal.toLocaleString("en-IN")} public replies`}
          pad={false}
        >
          <ul className="divide-y divide-line">
            {myRules.map((r) => {
              const st = statsMap.get(r.id);
              const ruleMsgs = st ? (st.messages ?? st.dms + st.private_replies) : 0;
              return (
                <li key={r.id} className="flex items-center gap-3 px-5 py-3.5">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", r.enabled ? "bg-brand-soft text-brand" : "bg-soft text-faint")}><MessageCircle className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => !demo && setEdit(r)} className="block max-w-full truncate text-left text-body font-medium text-ink hover:text-brand-ink hover:underline">{r.name}</button>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-caption text-muted-foreground">
                      <span>{TRIGGER[r.trigger] || r.trigger}</span>
                      {(r.keywords || []).slice(0, 4).map((k) => <span key={k} className="rounded-md bg-soft px-1.5 py-0.5 font-mono text-micro text-ink-2">{k}</span>)}
                      {r.follow_gate && <span className="inline-flex items-center gap-1"><UserCheck className="size-3" />Follow gate</span>}
                      {r.ask_contact && <span>· Lead</span>}
                    </div>
                    {st && (
                      <div className="mt-1 text-caption text-muted-foreground tnum">
                        {ruleMsgs} messages · {st.public_replies} public replies · {st.failed} failed · {st.leads} leads
                      </div>
                    )}
                  </div>
                  {!demo && r.trigger === "comment" && (
                    <button type="button" className={cn(btn.ghost, btn.sm, "text-caption")} title="Preview 7-day rewind"
                      onClick={() => m.rewind.mutate({ id: r.id, dry_run: true }, { onSuccess: (res) => setRewind(res) })}>
                      <History className="size-3.5" />Rewind
                    </button>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={r.enabled}
                    disabled={demo}
                    aria-label={`${r.enabled ? "Pause" : "Turn on"} ${r.name}`}
                    onClick={() => m.toggle.mutate({ id: r.id, enabled: !r.enabled })}
                    className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-60", r.enabled ? "bg-brand" : "bg-ink/15")}
                  >
                    <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", r.enabled ? "right-0.5" : "left-0.5")} />
                  </button>
                  {!demo && <button type="button" className={cn(btn.ghost, btn.sm, "text-caption")} onClick={() => setEdit(r)}>Edit</button>}
                  {!demo && (
                    <button
                      type="button"
                      className={btn.icon}
                      aria-label={`Delete ${r.name}`}
                      onClick={async () => {
                        if (await confirmAsk({ title: `Delete "${r.name}"?`, body: r.enabled ? "This rule is live. People who comment or DM after this get no reply. To stop it for now, switch it off instead." : "The rule and its settings are removed. Sent messages stay in the log." })) m.remove.mutate(r.id);
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                </li>
              );
            })}
            {hasRemoved && (
              <li className="flex items-center gap-3 bg-soft/40 px-5 py-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-soft text-muted-foreground"><Trash2 className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-body font-medium text-ink-2">Removed rules</div>
                  <div className="mt-0.5 text-caption text-muted-foreground tnum">
                    {removed.messages} messages · {removed.public_replies} public replies · {removed.leads} leads
                  </div>
                </div>
              </li>
            )}
            {!myRules.length && !hasRemoved && <li className="px-5 py-10 text-center text-ui text-muted-foreground">No rules yet. Pick a template below.</li>}
          </ul>
        </Card>

        <Card title="Recent activity" aside={!demo && <a href="/api/automation/leads.csv" className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline"><Download className="size-3.5" />Leads CSV</a>} pad={false}>
          <ul className="max-h-[440px] divide-y divide-line overflow-y-auto">
            {logRows.slice(0, 40).map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-ui">
                <span className={cn("size-1.5 shrink-0 rounded-full", r.status === "sent" ? "bg-live" : r.status === "failed" ? "bg-bad" : "bg-warn")} />
                <span className="min-w-0 flex-1 truncate text-ink">{KIND[r.kind] || "DM"}{r.recipient_username ? ` to @${r.recipient_username}` : ""}{r.status === "failed" && r.reason ? ` failed: ${r.reason}` : r.text ? `: ${r.text}` : ""}</span>
                <span className="shrink-0 text-muted-foreground">{new Date(r.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </li>
            ))}
            {!logRows.length && <li className="px-5 py-10 text-center text-ui text-muted-foreground">Messages Flowingo sends show up here.</li>}
          </ul>
        </Card>
      </div>

      {/* Templates */}
      <section id="templates" className="scroll-mt-20">
        <h2 className="mb-3 font-display text-h3 font-semibold text-ink">Start from a template</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(tpl.data || []).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setPick(t)}
              disabled={demo}
              className="group card-surface flex flex-col items-start p-4 text-left transition-colors hover:bg-soft/60 disabled:opacity-60"
            >
              <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand transition-colors group-hover:bg-brand group-hover:text-white"><Zap className="size-4" /></span>
              <span className="mt-3 text-body font-medium leading-snug text-ink">{t.title}</span>
              <span className="mt-1 text-ui leading-snug text-muted-foreground">{t.about}</span>
            </button>
          ))}
        </div>
      </section>

      {/* AI Comment Shield tester | Brand Collab Triage tester */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="AI Comment Shield (dry run)" aside="Hindi + Hinglish + English">
          <form onSubmit={checkMod} className="space-y-3">
            <input className={field} value={modText} onChange={(e) => setModText(e.target.value)} placeholder="Paste a comment to test (e.g. spam link, abuse)..." />
            <div className="flex items-center gap-2">
              <select className={cn(field, "w-36")} value={modStrict} onChange={(e) => setModStrict(e.target.value)}>
                <option value="less">Less strict</option>
                <option value="usual">Usual</option>
                <option value="more">More strict</option>
              </select>
              <button type="submit" className={btn.secondary}><ShieldAlert className="size-4" />Test comment</button>
            </div>
          </form>
          {modRes && (
            <div className={cn("mt-3 rounded-lg border px-3.5 py-2.5 text-ui", modRes.action === "hide" ? "border-bad/30 bg-bad/10 text-bad" : "border-good/30 bg-good/10 text-good")}>
              <b>Action: {modRes.action.toUpperCase()}</b> · {modRes.reason}
            </div>
          )}
        </Card>

        <Card title="Brand Collab Inbox Triage (dry run)" aside="Auto-sorts inbound DMs">
          <form onSubmit={checkCollab} className="space-y-3">
            <input className={field} value={collabText} onChange={(e) => setCollabText(e.target.value)} placeholder="Paste a brand DM (e.g. Paid reel Rs 15000 next week)..." />
            <button type="submit" className={btn.secondary}><Briefcase className="size-4" />Classify DM</button>
          </form>
          {collabRes && (
            <div className="mt-3 rounded-lg border border-line bg-page px-3.5 py-2.5 text-ui text-ink">
              <div><b>{BUCKET[collabRes.bucket] || collabRes.bucket}</b>{collabRes.budget_text ? ` · Budget: ${collabRes.budget_text}` : ""}</div>
              {collabRes.follow_up_questions.length > 0 && (
                <ul className="mt-1.5 list-disc pl-4 text-muted-foreground">
                  {collabRes.follow_up_questions.map((q) => <li key={q}>{q}</li>)}
                </ul>
              )}
            </div>
          )}
        </Card>
      </div>

      <p className="flex items-center gap-2 text-ui text-muted-foreground">
        <ShieldCheck className="size-4 text-brand" />
        Official API only, up to {hl?.hourly_cap || 500} messages/hour.
      </p>

      <AnimatePresence>{edit && <RuleEditor key={edit.id} rule={edit} onClose={() => setEdit(null)} />}</AnimatePresence>
      <AnimatePresence>{pick && <TemplateDialog t={pick} ig={account?.ig_user_id} onClose={() => setPick(null)} create={m.fromTemplate} />}</AnimatePresence>
      <AnimatePresence>{rewind && <RewindDialog preview={rewind} onClose={() => setRewind(null)} onRun={() => m.rewind.mutate({ id: rewind.rule_id, dry_run: false }, { onSuccess: (r) => { toast(`Queued ${r.queued_now} missed comments`); setRewind(null); } })} running={m.rewind.isPending} />}</AnimatePresence>
    </div>
  );
}

function RewindDialog({ preview, onClose, onRun, running }: { preview: RewindPreview; onClose: () => void; onRun: () => void; running: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-ink/25 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <motion.div initial={{ y: 10, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, scale: 0.98 }} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div><h2 className="font-display text-h3 font-semibold">7-day comment rewind</h2><p className="mt-1 text-ui text-muted-foreground">Preview for rule #{preview.rule_id} across {preview.posts_scanned} recent posts.</p></div>
          <button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {[["Comments (7d)", preview.total_comments_7d], ["Matched", preview.matched], ["Already sent", preview.already_sent], ["Runnable now", preview.runnable]].map(([l, v]) => (
            <div key={String(l)} className="rounded-lg border border-line bg-page p-3"><div className="text-caption text-muted-foreground">{l}</div><div className="font-display text-h3 font-semibold tnum">{v}</div></div>
          ))}
        </div>
        {preview.sample.length > 0 && (
          <ul className="mt-4 divide-y divide-line rounded-lg border border-line px-3 text-caption">
            {preview.sample.map((s) => <li key={s.id} className="truncate py-2"><b>@{s.username || "user"}:</b> {s.text}</li>)}
          </ul>
        )}
        <div className="mt-5 flex gap-2">
          <button type="button" className={cn(btn.secondary, "flex-1")} onClick={onClose}>Cancel</button>
          <button type="button" className={cn(btn.primary, "flex-1")} disabled={!preview.runnable || running} onClick={onRun}>
            {running ? "Queueing…" : `Send to ${Math.min(preview.runnable, 50)}`}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function TemplateDialog({ t, ig, onClose, create }: { t: Template; ig?: string; onClose: () => void; create: ReturnType<typeof useRuleMutations>["fromTemplate"] }) {
  const [vars, setVars] = useState<Record<string, string>>({});
  const [kw, setKw] = useState("");
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-ink/25 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <motion.form initial={{ y: 10, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, scale: 0.98 }} onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); create.mutate({ key: t.key, ig, vars, ...(kw.trim() ? { keywords: kw.split(/[,\s]+/).filter(Boolean) } : {}) }, { onSuccess: onClose }); }}
        className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4"><div><h2 className="font-display text-h3 font-semibold">{t.title}</h2><p className="mt-1 text-ui text-muted-foreground">{t.about}</p></div><button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button></div>
        <div className="mt-5 space-y-3">
          {t.needs.map((n) => (
            <label key={n} className="block text-caption text-muted-foreground">{NEED[n] || n}<input required className={cn(field, "mt-1")} value={vars[n] || ""} onChange={(e) => setVars({ ...vars, [n]: e.target.value })} placeholder={n.includes("link") ? "https://" : ""} /></label>
          ))}
          <label className="block text-caption text-muted-foreground">Keywords (optional, the template has its own)<input className={cn(field, "mt-1")} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="link, guide" /></label>
        </div>
        <button type="submit" className={cn(btn.primary, "mt-6 w-full")} disabled={create.isPending}>{create.isPending ? "Creating…" : "Create and turn on"}</button>
      </motion.form>
    </motion.div>
  );
}
