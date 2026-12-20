"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { FlaskConical, Plus, Trash2, X } from "lucide-react";
import { useRuleMutations, type Rule, type RuleTest } from "@/lib/v2";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const TRIGGERS = [["comment", "Someone comments on a post"], ["dm", "Someone sends a DM"], ["story_reply", "Someone replies to a Story"], ["story_mention", "Someone mentions you in a Story"]] as const;
const bytes = (s: string) => new TextEncoder().encode(s).length;
const list = (b: Rule["buttons"]) => (typeof b === "string" ? (JSON.parse(b || "[]") as { title: string; url: string }[]) : b || []);

function Toggle({ on, set, label, hint }: { on: boolean; set: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3">
      <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={on} onChange={(e) => set(e.target.checked)} />
      <span><span className="block text-[13px] font-medium text-ink">{label}</span><span className="text-[12px] text-muted-foreground">{hint}</span></span>
    </label>
  );
}

/** Edit every part of a DM rule, see the message as the person will get it, and dry-run it. */
export function RuleEditor({ rule, onClose }: { rule: Rule; onClose: () => void }) {
  const m = useRuleMutations();
  const [f, setF] = useState({
    name: rule.name, trigger: rule.trigger, keywords: (rule.keywords || []).join(", "), match: rule.match || "word",
    dm_text: rule.dm_text || "", buttons: list(rule.buttons), public_replies: (rule.public_replies || []).join("\n"),
    follow_gate: !!rule.follow_gate, follow_gate_text: rule.follow_gate_text || "", opener: rule.opener !== false, opener_text: rule.opener_text || "",
    ask_contact: !!rule.ask_contact, ask_text: rule.ask_text || "", enabled: rule.enabled,
  });
  const [probe, setProbe] = useState("");
  const [res, setRes] = useState<RuleTest | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((c) => ({ ...c, [k]: v }));
  const isComment = f.trigger === "comment";
  const len = bytes(f.dm_text);
  const badButton = f.buttons.some((b) => !b.title.trim() || !/^https?:\/\//.test(b.url));

  const save = () => m.save.mutate({
    id: rule.id, name: f.name.trim() || rule.name, trigger: f.trigger, match: f.match as Rule["match"], dm_text: f.dm_text,
    keywords: f.keywords.split(/[,\n]+/).map((k) => k.trim()).filter(Boolean),
    buttons: f.buttons.map((b) => ({ title: b.title.trim(), url: b.url.trim() })),
    public_replies: f.public_replies.split("\n").map((x) => x.trim()).filter(Boolean),
    follow_gate: f.follow_gate, follow_gate_text: f.follow_gate_text || null, opener: f.opener, opener_text: f.opener_text || null,
    ask_contact: f.ask_contact, ask_text: f.ask_text || null, enabled: f.enabled,
  }, { onSuccess: onClose });


  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px]" onClick={onClose} />
      <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        role="dialog" aria-label="Edit rule" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-3xl flex-col border-l border-line bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-[18px] font-semibold">Edit rule</h2>
          <button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="grid flex-1 gap-6 overflow-y-auto px-6 py-5 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="space-y-4">
            <label className="block text-[12px] text-muted-foreground">Name<input className={cn(field, "mt-1")} value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label className="block text-[12px] text-muted-foreground">When<select className={cn(field, "mt-1")} value={f.trigger} onChange={(e) => set("trigger", e.target.value)}>{TRIGGERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            {f.trigger !== "story_mention" && (
              <div className="grid grid-cols-[minmax(0,1fr)_140px] gap-3">
                <label className="block text-[12px] text-muted-foreground">Keywords, comma separated (empty = any message)<input className={cn(field, "mt-1")} value={f.keywords} onChange={(e) => set("keywords", e.target.value)} placeholder="link, price" /></label>
                <label className="block text-[12px] text-muted-foreground">Match<select className={cn(field, "mt-1")} value={f.match} onChange={(e) => set("match", e.target.value as "word" | "partial")}><option value="word">Whole word</option><option value="partial">Part of a word</option></select></label>
              </div>
            )}
            <label className="block text-[12px] text-muted-foreground">
              <span className="flex justify-between"><span>The DM they get (write {"{username}"} for their name)</span><span className={cn("tnum", len > 1000 && "text-rose-700")}>{len}/1000 bytes</span></span>
              <textarea rows={4} className={cn(field, "mt-1 h-auto py-2")} value={f.dm_text} onChange={(e) => set("dm_text", e.target.value)} />
            </label>
            <div>
              <div className="mb-1 text-[12px] text-muted-foreground">Buttons under the DM (up to 3, title 20 characters)</div>
              <div className="space-y-2">
                {f.buttons.map((b, i) => (
                  <div key={i} className="grid grid-cols-[130px_minmax(0,1fr)_auto] gap-2">
                    <input className={field} maxLength={20} value={b.title} placeholder="Get the link" onChange={(e) => set("buttons", f.buttons.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} aria-label="Button title" />
                    <input className={field} value={b.url} placeholder="https://" onChange={(e) => set("buttons", f.buttons.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} aria-label="Button link" />
                    <button type="button" className={btn.icon} aria-label="Remove button" onClick={() => set("buttons", f.buttons.filter((_, j) => j !== i))}><Trash2 /></button>
                  </div>
                ))}
                {f.buttons.length < 3 && <button type="button" className={cn(btn.ghost, btn.sm)} onClick={() => set("buttons", [...f.buttons, { title: "", url: "" }])}><Plus />Add button</button>}
              </div>
            </div>
            {isComment && (
              <label className="block text-[12px] text-muted-foreground">Public reply under the comment, one option per line (picked at random)
                <textarea rows={3} className={cn(field, "mt-1 h-auto py-2")} value={f.public_replies} onChange={(e) => set("public_replies", e.target.value)} placeholder={"Sent you a DM\nCheck your inbox"} /></label>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {isComment && <Toggle on={f.opener} set={(v) => set("opener", v)} label="Ask before sending" hint="First DM has a button; the link comes after they tap it. Opens the 24 h chat window." />}
              <Toggle on={f.follow_gate} set={(v) => set("follow_gate", v)} label="Followers only" hint="People who don't follow get a follow reminder first." />
              <Toggle on={f.ask_contact} set={(v) => set("ask_contact", v)} label="Collect email or phone" hint="Asks for contact details before the reward; saved to Leads." />
              <Toggle on={f.enabled} set={(v) => set("enabled", v)} label="Rule is on" hint="Off = nothing is sent, settings are kept." />
            </div>
            {f.follow_gate && <label className="block text-[12px] text-muted-foreground">Follow reminder text (empty = default)<textarea rows={2} className={cn(field, "mt-1 h-auto py-2")} value={f.follow_gate_text} onChange={(e) => set("follow_gate_text", e.target.value)} /></label>}
            {f.opener && isComment && <label className="block text-[12px] text-muted-foreground">First DM text (empty = default)<textarea rows={2} className={cn(field, "mt-1 h-auto py-2")} value={f.opener_text} onChange={(e) => set("opener_text", e.target.value)} /></label>}
            {f.ask_contact && <label className="block text-[12px] text-muted-foreground">Contact question (empty = default)<textarea rows={2} className={cn(field, "mt-1 h-auto py-2")} value={f.ask_text} onChange={(e) => set("ask_text", e.target.value)} /></label>}
          </div>

          <div className="space-y-4">
            <div>
              <div className="mb-2 text-[12px] font-medium text-muted-foreground">Preview</div>
              <div className="rounded-2xl bg-surface-2 p-3">
                <div className="max-w-full whitespace-pre-wrap rounded-2xl rounded-bl-md bg-white px-3 py-2 text-[12.5px] text-ink shadow-xs">{(f.dm_text || "Your message").replaceAll("{username}", "@priya")}</div>
                {f.buttons.filter((b) => b.title).map((b, i) => <div key={i} className="mt-1 rounded-xl bg-white px-3 py-2 text-center text-[12.5px] font-medium text-brand-ink shadow-xs">{b.title}</div>)}
              </div>
            </div>
            <form className="rounded-xl border border-line p-3" onSubmit={(e) => { e.preventDefault(); if (probe.trim()) m.test.mutate({ id: rule.id, text: probe }, { onSuccess: setRes }); }}>
              <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-ink"><FlaskConical className="size-3.5 text-brand" />Test, sends nothing</div>
              <input className={field} value={probe} onChange={(e) => setProbe(e.target.value)} placeholder="Type a comment, like: link pls" aria-label="Test message" />
              <button type="submit" className={cn(btn.secondary, btn.sm, "mt-2 w-full")} disabled={m.test.isPending}>{m.test.isPending ? "Checking…" : "Would it reply?"}</button>
              {res && (
                <div className={cn("mt-2 rounded-lg px-2.5 py-2 text-[12px]", res.matches ? "bg-emerald-50 text-emerald-800" : "bg-surface-2 text-muted-foreground")}>
                  {res.matches ? <>Yes. First message: <span className="text-ink">{res.would_send}</span></> : res.note || "No match."}
                </div>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">Tests the saved rule. Save first to test changes.</p>
            </form>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
          {badButton && <span className="mr-auto text-[12px] text-rose-700">Each button needs a title and a link starting with https://</span>}
          <button type="button" className={btn.ghost} onClick={onClose}>Cancel</button>
          <button type="button" className={btn.primary} disabled={m.save.isPending || !f.dm_text.trim() || len > 1000 || badButton} onClick={save}>{m.save.isPending ? "Saving…" : "Save rule"}</button>
        </div>
      </motion.aside>
    </>
  );
}
