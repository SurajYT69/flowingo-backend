"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, MessageCircle, ShieldCheck, Trash2, UserCheck, X, Zap } from "lucide-react";
import { AccountBar, SampleBadge } from "@/components/shell/account-bar";
import { useAccount, useDemo, useDmLog, useHealth, useLeads, useRuleMutations, useRules, useTemplates, type Template } from "@/lib/v2";
import { demoHealth, demoLeads, demoLog } from "@/lib/demo";
import { btn, Card, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const TRIGGER: Record<string, string> = { comment: "Comment", dm: "DM", story_reply: "Story reply" };
const NEED: Record<string, string> = { link: "Link to send", price_link: "Price list link", file_link: "File or freebie link", code: "Discount code", shop_link: "Shop link", form_link: "Form link", rules_link: "Giveaway rules link", email: "Email for collabs" };

export default function Automations() {
  const demo = useDemo();
  const { account } = useAccount();
  const rules = useRules(), tpl = useTemplates(), health = useHealth(), log = useDmLog(), leads = useLeads();
  const m = useRuleMutations();
  const [pick, setPick] = useState<Template | null>(null);
  const hl = (demo ? demoHealth : health.data || []).find((h) => demo || h.ig_user_id === account?.ig_user_id);
  const logRows = demo ? demoLog() : log.data || [];
  const month = Date.now() - 30 * 864e5;
  const sent = logRows.filter((r) => r.kind === "dm" && r.status === "sent" && new Date(r.created_at).getTime() > month).length;
  const myRules = (rules.data || []).filter((r) => !account || r.ig_user_id === account.ig_user_id);

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-[38px] text-ink">Automations</h1>
          <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted-foreground">Comment-to-DM, keyword replies and story replies through Meta's official API.{demo && <SampleBadge />}</p>
        </div>
        <AccountBar />
      </header>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line shadow-[0_0_0_1px_var(--line)] md:grid-cols-4">
        {[["DMs sent, 30 days", sent.toLocaleString("en-IN")], ["Leads", (demo ? demoLeads : leads.data?.length ?? 0).toLocaleString("en-IN")], ["Sent this hour", hl ? `${hl.sent_last_hour} of ${hl.hourly_cap}` : "–"], ["Rules live", String(demo ? 5 : myRules.filter((r) => r.enabled).length)]].map(([l, v]) => (
          <div key={l} className="bg-white p-5"><div className="text-[12px] text-muted-foreground">{l}</div><div className="mt-1 font-display text-[26px] font-semibold tracking-[-0.03em] tnum">{v}</div></div>
        ))}
      </div>
      {hl?.paused_until && <div className="mt-3 rounded-xl border border-red/20 bg-red-soft px-4 py-3 text-[13px] text-red-ink">Paused until {new Date(hl.paused_until).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}: Instagram refused several messages in a row.</div>}

      <h2 className="mb-3 mt-8 font-display text-[20px] font-semibold">Start from a template</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(tpl.data || []).map((t, i) => (
          <motion.button key={t.key} type="button" onClick={() => setPick(t)} disabled={demo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className="group card-surface flex flex-col items-start p-4 text-left transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60">
            <span className="grid size-8 place-items-center rounded-lg bg-surface-2 transition-colors group-hover:bg-red group-hover:text-white"><Zap className="size-4" /></span>
            <span className="mt-3 text-[14px] font-medium leading-snug text-ink">{t.title}</span>
            <span className="mt-1 text-[12.5px] leading-snug text-muted-foreground">{t.about}</span>
          </motion.button>
        ))}
      </div>

      <div className="mt-8 grid grid-cols-12 gap-4">
        <Card title="Your rules" aside={`${myRules.length}`} className="col-span-12 xl:col-span-7" pad={false}>
          <ul className="divide-y divide-line">
            {myRules.map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", r.enabled ? "bg-red-soft text-red" : "bg-surface-2 text-faint")}><MessageCircle className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium text-ink">{r.name}</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                    {TRIGGER[r.trigger] || r.trigger}{(r.keywords || []).slice(0, 4).map((k) => <span key={k} className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink-2">{k}</span>)}
                    {r.follow_gate && <span className="inline-flex items-center gap-1"><UserCheck className="size-3" />Follow check</span>}
                    {r.ask_contact && <span>· Asks for email</span>}
                  </div>
                </div>
                <button type="button" role="switch" aria-checked={r.enabled} aria-label={`${r.enabled ? "Pause" : "Turn on"} ${r.name}`} onClick={() => m.toggle.mutate({ id: r.id, enabled: !r.enabled })}
                  className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", r.enabled ? "bg-red" : "bg-black/15")}>
                  <motion.span layout className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow", r.enabled ? "right-0.5" : "left-0.5")} />
                </button>
                <button type="button" className={btn.icon} aria-label={`Delete ${r.name}`} onClick={() => m.remove.mutate(r.id)}><Trash2 /></button>
              </li>
            ))}
            {!myRules.length && <li className="px-5 py-10 text-center text-[13px] text-muted-foreground">{demo ? "Sample mode hides rules." : "No rules yet. Pick a template above."}</li>}
          </ul>
        </Card>

        <Card title="Recent activity" aside={!demo && <a href="/api/automation/leads.csv" className="inline-flex items-center gap-1 text-red-ink"><Download className="size-3.5" />Leads CSV</a>} className="col-span-12 xl:col-span-5" pad={false}>
          <ul className="max-h-[440px] divide-y divide-line overflow-y-auto">
            {(demo ? [] : logRows).slice(0, 40).map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-[12.5px]">
                <span className={cn("size-1.5 shrink-0 rounded-full", r.status === "sent" ? "bg-emerald-500" : r.status === "failed" ? "bg-red" : "bg-amber-400")} />
                <span className="min-w-0 flex-1 truncate">{r.kind === "public_reply" ? "Public reply" : "DM"}{r.username ? ` to @${r.username}` : ""}{r.body ? `: ${r.body}` : ""}</span>
                <span className="shrink-0 text-muted-foreground">{new Date(r.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </li>
            ))}
            {(demo || !logRows.length) && <li className="px-5 py-10 text-center text-[13px] text-muted-foreground">{demo ? "Sample mode hides the log." : "Messages Flowingo sends show up here."}</li>}
          </ul>
        </Card>
      </div>

      <p className="mt-6 flex items-center gap-2 text-[12.5px] text-muted-foreground"><ShieldCheck className="size-4 text-emerald-600" />Flowingo writes only to people who commented or messaged first, at most 90 DMs an hour, and pauses when Instagram refuses messages.</p>

      <AnimatePresence>{pick && <TemplateDialog t={pick} ig={account?.ig_user_id} onClose={() => setPick(null)} create={m.fromTemplate} />}</AnimatePresence>
    </div>
  );
}

function TemplateDialog({ t, ig, onClose, create }: { t: Template; ig?: string; onClose: () => void; create: ReturnType<typeof useRuleMutations>["fromTemplate"] }) {
  const [vars, setVars] = useState<Record<string, string>>({});
  const [kw, setKw] = useState("");
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-ink/25 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <motion.form initial={{ y: 10, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, scale: 0.98 }} onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); create.mutate({ key: t.key, ig, vars, ...(kw.trim() ? { keywords: kw.split(/[,\s]+/).filter(Boolean) } : {}) }, { onSuccess: onClose }); }}
        className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4"><div><h2 className="font-display text-[20px] font-semibold">{t.title}</h2><p className="mt-1 text-[13px] text-muted-foreground">{t.about}</p></div><button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button></div>
        <div className="mt-5 space-y-3">
          {t.needs.map((n) => (
            <label key={n} className="block text-[12px] text-muted-foreground">{NEED[n] || n}<input required className={cn(field, "mt-1")} value={vars[n] || ""} onChange={(e) => setVars({ ...vars, [n]: e.target.value })} placeholder={n.includes("link") ? "https://" : ""} /></label>
          ))}
          <label className="block text-[12px] text-muted-foreground">Keywords (optional, the template has its own)<input className={cn(field, "mt-1")} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="link, guide" /></label>
        </div>
        <button type="submit" className={cn(btn.primary, "mt-6 w-full")} disabled={create.isPending}>{create.isPending ? "Creating…" : "Create and turn on"}</button>
      </motion.form>
    </motion.div>
  );
}
