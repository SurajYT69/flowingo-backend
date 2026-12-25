"use client";
/* All settings of one auto-reply, in the order a person meets the messages. Each part is one line that opens; the chat beside it changes as you type. */
import { useMemo, useRef, useState } from "react";
import { AtSign, Check, ChevronDown, CircleSlash, MessageSquare, Plus, Reply, Send, X } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { AddButton, ButtonField, LinkButton, MessageField } from "@/components/app/messages/fields";
import { Bubble, messagesOf } from "@/components/app/messages/preview";
import { fullUrl, isUrl } from "@/components/app/messages/url";
import { BOT, buttonsOf, lettersLeft, quote, warningWords, whenWords, whereWords, withName, type AutoReply } from "@/components/app/messages/words";
import { PostTarget, targetBody, targetOf, targetProblem } from "@/components/app/post-target";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { Switch, SwitchTrack } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useRuleActions } from "@/lib/inbox";
import type { Rule } from "@/lib/v2";
import { cn } from "@/lib/utils";

const TRIGGERS = [
  { k: "comment", label: "Comments on a post", icon: MessageSquare },
  { k: "dm", label: "Writes you a message", icon: Send },
  { k: "story_reply", label: "Replies to your story", icon: Reply },
  { k: "story_mention", label: "Mentions you in a story", icon: AtSign },
] as const;
type Text = keyof typeof BOT;
type Part = "when" | "public" | "opener" | "gate" | "ask" | "reward" | "name";

/** Same test as the server (automation.matches): no words = everything; whole word, unless it may stand inside a longer one. */
function matches(keywords: string[], match: string, text: string) {
  const kws = keywords.map((k) => k.trim().toLowerCase()).filter(Boolean), t = text.toLowerCase();
  if (!kws.length) return true;
  if (match === "partial") return kws.some((k) => t.includes(k));
  return kws.some((k) => new RegExp(`(?<![\\p{L}\\p{N}_])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "u").test(t));
}

function draftOf(rule: AutoReply) {
  const txt = (k: Exclude<Text, "consent_text" | "thanks_text">) => rule[k] || BOT[k];
  const pub = (rule.public_replies || []).filter(Boolean);
  return {
    name: rule.name, trigger: rule.trigger, keywords: rule.keywords || [], match: rule.match || "word", target: targetOf(rule), enabled: rule.enabled,
    dm_text: rule.dm_text || "", buttons: buttonsOf(rule), public_replies: pub, publicOn: pub.length > 0,
    opener: rule.opener !== false, opener_text: txt("opener_text"), opener_button_text: txt("opener_button_text"),
    follow_gate: !!rule.follow_gate, follow_gate_text: txt("follow_gate_text"), not_following_text: txt("not_following_text"),
    follow_button_text: txt("follow_button_text"), profile_button_text: txt("profile_button_text"), showProfile: rule.profile_button_text !== "",
    ask_contact: !!rule.ask_contact, ask_text: txt("ask_text"),
  };
}

export function RuleEditor({ rule, onClose }: { rule: AutoReply; onClose: () => void }) {
  const { save } = useRuleActions();
  const start = useMemo(() => draftOf(rule), [rule]);
  const [f, setF] = useState(start);
  const [open, setOpen] = useState<Part[]>(["reward"]);
  const [word, setWord] = useState(""), [probe, setProbe] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((c) => ({ ...c, [k]: v }));
  const dirty = JSON.stringify(f) !== JSON.stringify(start);
  const isComment = f.trigger === "comment", hasWords = f.trigger !== "story_mention";
  const bad = f.buttons.find((b) => !b.title.trim() || !isUrl(b.url));
  const left = lettersLeft(f.dm_text, f.buttons.length > 0, f.ask_contact ? rule.thanks_text || BOT.thanks_text : null);
  const problem = (isComment && targetProblem(f.target)) || (!f.dm_text.trim() ? "Write what they get" : left < 0 ? "The message is too long for Instagram" : bad ? (bad.title.trim() ? "Check the link of the button" : "Give the button a name") : null);
  // The auto-reply as it would be saved now, for the chat beside the form.
  const now: AutoReply = { ...rule, ...f, buttons: f.buttons, media_ids: f.target.mode === "pick" ? f.target.ids : null, next_post_since: f.target.mode === "next" ? "next" : null, match: f.match as Rule["match"],
    public_replies: isComment && f.publicOn ? f.public_replies : [], keywords: hasWords ? f.keywords : [], profile_button_text: f.showProfile ? f.profile_button_text : "" };

  const close = async () => { if (!dirty || await confirmAsk({ title: "Leave without saving?", body: "What you changed here is lost", confirm: "Leave" })) onClose(); };
  const orNull = (k: Text, v: string) => (v.trim() === BOT[k] || !v.trim() ? null : v.trim());
  const send = () => save.mutate({
    id: rule.id, name: f.name.trim() || rule.name, trigger: f.trigger, match: f.match as Rule["match"], keywords: hasWords ? f.keywords : [], enabled: f.enabled,
    dm_text: f.dm_text.trim(), buttons: f.buttons.map((b) => ({ title: b.title.trim(), url: fullUrl(b.url) })),
    public_replies: isComment && f.publicOn ? f.public_replies.map((s) => s.trim()).filter(Boolean) : [], opener: isComment ? f.opener : false,
    follow_gate: f.follow_gate, ask_contact: f.ask_contact, ...(isComment ? targetBody(f.target) : { media_ids: null }),
    opener_text: orNull("opener_text", f.opener_text), follow_gate_text: orNull("follow_gate_text", f.follow_gate_text), ask_text: orNull("ask_text", f.ask_text),
    ...({ opener_button_text: orNull("opener_button_text", f.opener_button_text), not_following_text: orNull("not_following_text", f.not_following_text), follow_button_text: orNull("follow_button_text", f.follow_button_text),
      profile_button_text: f.showProfile ? orNull("profile_button_text", f.profile_button_text) : "" } as Partial<AutoReply>),
  }, { onSuccess: (r) => { toast(r.warnings?.length ? `Saved. ${warningWords(r.warnings[0])}` : "Saved"); onClose(); } });

  const addWords = (raw: string) => {
    const add = raw.split(/[,\n]+/).map((k) => k.trim()).filter((k, i, a) => k && a.indexOf(k) === i && !f.keywords.some((x) => x.toLowerCase() === k.toLowerCase()));
    if (add.length) set("keywords", [...f.keywords, ...add]);
    setWord("");
  };
  const flip = (k: Part) => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  const jump = (k: Part) => { setOpen((o) => (o.includes(k) ? o : [...o, k])); requestAnimationFrame(() => list.current?.querySelector(`[data-part=${k}]`)?.scrollIntoView({ behavior: "smooth", block: "center" })); };
  const turn = (k: Part, key: "publicOn" | "opener" | "follow_gate" | "ask_contact") => (v: boolean) => {
    setF((c) => ({ ...c, [key]: v, ...(key === "publicOn" && v && !c.public_replies.length ? { public_replies: ["Sent you a DM {username}", "Check your inbox {username}"] } : {}) }));
    setOpen((o) => (v ? [...new Set([...o, k])] : o.filter((x) => x !== k)));
  };
  const say = (s: string) => quote(withName(s, "@name"));
  const part = (k: Part, title: string, sum: string, children: React.ReactNode, sw?: { on: boolean; onChange: (v: boolean) => void }) => {
    const shown = open.includes(k) && (!sw || sw.on);
    return (
      <section key={k} data-part={k} className="rounded-2xl bg-card shadow-xs ring-1 ring-line">
        <div className="flex items-center gap-2 pr-3 md:pr-4">
          <button type="button" aria-expanded={shown} disabled={sw && !sw.on} onClick={() => flip(k)} className="flex min-h-17 min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring md:pl-5">
            <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{title}</span><span className={cn("block text-ui text-muted-foreground", !shown && "truncate")}>{sum}</span></span>
            {(!sw || sw.on) && <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-ink transition-transform", shown && "rotate-180")} />}
          </button>
          {sw && <Switch on={sw.on} onChange={sw.onChange} label={title} />}
        </div>
        {shown && <div className="space-y-4 border-t border-line p-4 md:p-5">{children}</div>}
      </section>
    );
  };
  const tested = probe.trim() ? matches(hasWords ? f.keywords : [], f.match, probe) : null;

  const preview = (
    <div className="space-y-4">
      <div className="cobalt-hero rounded-2xl p-5">
        <h2 className="mb-4 text-title font-semibold text-white">This is what they see</h2>
        <ol className="space-y-2.5">
          {messagesOf(now, true).map((m) => (
            <li key={m.key}>
              {m.note && <p className="mb-1.5 mt-3 text-center text-caption text-white/85">{m.note}</p>}
              <button type="button" aria-label={`Change: ${typeof m.text === "string" ? m.text.slice(0, 60) : "when it answers"}`} onClick={() => jump(m.key === "contact" ? "ask" : (m.key as Part))} className="block min-h-11 w-full rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-white/70"><Bubble out={m.out} buttons={m.buttons}>{m.text}</Bubble></button>
            </li>
          ))}
        </ol>
      </div>
      <form className="card-surface p-4" onSubmit={(e) => e.preventDefault()}>
        <label className="block text-ui font-medium text-ink-2">Try it out, nothing is sent<input className={cn(field, "mt-1.5 font-normal")} value={probe} onChange={(e) => setProbe(e.target.value)} placeholder={isComment ? "Type a comment" : "Type a message"} /></label>
        <p aria-live="polite" className={cn("flex items-start gap-2 text-ui font-medium", tested != null && "mt-2.5", tested ? "text-good" : "text-ink-2")}>{tested == null ? null : tested ? <><Check aria-hidden className="size-5 shrink-0" />It answers</> : <><CircleSlash aria-hidden className="size-5 shrink-0" />No answer. It waits for {f.keywords.map(quote).join(" or ")}</>}</p>
      </form>
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent showCloseButton={false} className="inset-0 flex max-h-none w-full flex-col gap-0 overflow-hidden rounded-none bg-page p-0 pb-0 ring-0 sm:inset-0 sm:top-0 sm:left-0 sm:max-h-none sm:max-w-none sm:translate-x-0 sm:translate-y-0 sm:rounded-none sm:p-0">
        <header className="flex min-h-15 shrink-0 items-center gap-2 border-b border-line bg-card px-2 pt-[env(safe-area-inset-top)] md:min-h-18 md:px-5">
          <button type="button" className={cn(btn.icon, "text-ink")} aria-label="Close" onClick={close}><X className="size-5.5!" /></button>
          <div className="min-w-0 flex-1"><DialogTitle className="truncate pr-0 text-lead text-ink">All settings</DialogTitle><p className="truncate text-ui text-muted-foreground max-md:hidden">{whenWords(now)}</p></div>
          <button type="button" role="switch" aria-checked={f.enabled} aria-label={`Auto-reply: ${whenWords(now)}`} onClick={() => set("enabled", !f.enabled)} className="flex h-11 items-center gap-2.5 rounded-full px-2 text-body text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">{f.enabled ? "On" : "Off"}<SwitchTrack on={f.enabled} /></button>
          <span className="flex items-center gap-3 max-md:hidden">{problem && dirty && <span role="status" className="max-w-60 text-ui text-ink-2">{problem}</span>}<button type="button" className={btn.primary} disabled={save.isPending || !!problem || !dirty} onClick={send}>{save.isPending ? "Saving" : "Save"}</button></span>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="mx-auto grid w-full max-w-[1120px] gap-6 px-4 py-5 md:px-6 md:py-7 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
            <div ref={list} className="min-w-0 space-y-3">
              {part("when", "When it answers", `${whenWords(now)}${isComment ? ", " + whereWords(now).toLowerCase() : ""}`, (
                <>
                  <div role="group" aria-label="What starts it" className="grid gap-2 sm:grid-cols-2">
                    {TRIGGERS.map((t) => <button key={t.k} type="button" aria-pressed={f.trigger === t.k} onClick={() => set("trigger", t.k)} className={cn("flex min-h-13 items-center gap-3 rounded-xl border px-3.5 text-left text-body outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", f.trigger === t.k ? "border-brand/50 bg-brand-soft font-medium text-brand-ink" : "border-line-strong bg-card text-ink-2 hover:bg-soft")}><t.icon aria-hidden className={cn("size-5 shrink-0", f.trigger === t.k ? "text-brand" : "text-muted-foreground")} strokeWidth={1.75} />{t.label}</button>)}
                  </div>
                  {isComment && <PostTarget ig={rule.ig_user_id} ruleId={rule.id} value={f.target} onChange={(v) => set("target", v)} />}
                  {hasWords && (
                    <div>
                      <label htmlFor="ar-word" className="block text-ui font-medium text-ink-2">{isComment ? "Words they comment" : "Words they write"}</label>
                      {f.keywords.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{f.keywords.map((k) => <li key={k} className="inline-flex h-11 items-center rounded-full bg-brand-soft pl-4 text-body font-medium text-brand-ink">{k}<button type="button" aria-label={`Remove ${k}`} onClick={() => set("keywords", f.keywords.filter((x) => x !== k))} className="grid size-11 place-items-center rounded-full outline-none hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-ring"><X className="size-4.5" /></button></li>)}</ul>}
                      <div className="mt-2 flex gap-2.5">
                        <input id="ar-word" className={field} value={word} autoCapitalize="none" placeholder={f.keywords.length ? "Another word" : "link"} onBlur={() => word.trim() && addWords(word)}
                          onChange={(e) => (e.target.value.includes(",") ? addWords(e.target.value) : setWord(e.target.value))}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWords(word); } }} />
                        <button type="button" className={cn(btn.secondary, btn.tall)} disabled={!word.trim()} onClick={() => addWords(word)}>Add</button>
                      </div>
                      <p className="mt-1.5 text-ui text-muted-foreground">{f.keywords.length ? "Any one of them is enough, big or small letters" : `Without a word it answers every ${isComment ? "comment" : f.trigger === "dm" ? "message" : "reply"}`}</p>
                      <button type="button" role="switch" aria-checked={f.match === "partial"} onClick={() => set("match", f.match === "partial" ? "word" : "partial")} className="mt-2 flex min-h-14 w-full items-center gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="min-w-0 flex-1"><span className="block text-body text-ink">Also inside longer words</span><span className="block text-ui text-muted-foreground">“link” then also answers “linkpls”, but “unlinked” too</span></span><SwitchTrack on={f.match === "partial"} /></button>
                    </div>
                  )}
                </>
              ))}
              {isComment && part("public", "Reply under the comment", f.publicOn ? (f.public_replies.length > 1 ? `${f.public_replies.length} versions, one is picked each time` : say(f.public_replies[0] || "")) : "Everyone sees it, so others know it works", (
                <>
                  {f.public_replies.map((p, j) => <MessageField key={j} label={f.public_replies.length > 1 ? `Version ${j + 1}` : "Your reply"} rows={1} value={p} onChange={(v) => set("public_replies", f.public_replies.map((x, i) => (i === j ? v : x)))} onRemove={f.public_replies.length > 1 ? () => set("public_replies", f.public_replies.filter((_, i) => i !== j)) : undefined} />)}
                  {f.public_replies.length < 5 && <button type="button" className={btn.secondary} onClick={() => set("public_replies", [...f.public_replies, ""])}><Plus />Add a version</button>}
                  <p className="text-ui text-muted-foreground">With several versions your replies do not all look the same</p>
                </>
              ), { on: f.publicOn, onChange: turn("public", "publicOn") })}
              {isComment && part("opener", "First message", f.opener ? say(f.opener_text) : "Off. They get everything in one message", (
                <>
                  <MessageField label="Message" value={f.opener_text} onChange={(v) => set("opener_text", v)} />
                  <ButtonField label="Name of the button" value={f.opener_button_text} placeholder={BOT.opener_button_text} onChange={(v) => set("opener_button_text", v)} />
                  <p className="text-ui text-muted-foreground">Their tap opens the chat. Only then can Flowingo check if they follow you, or send more than one message</p>
                </>
              ), { on: f.opener, onChange: turn("opener", "opener") })}
              {part("gate", "Only for followers", f.follow_gate ? "Others are asked to follow you first" : "Off. Everyone gets it", (
                <>
                  <MessageField label="Message for people who do not follow you" value={f.follow_gate_text} onChange={(v) => set("follow_gate_text", v)} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ButtonField label="Button when they follow" value={f.follow_button_text} placeholder={BOT.follow_button_text} onChange={(v) => set("follow_button_text", v)} />
                    {f.showProfile && <ButtonField label="Button to your profile" value={f.profile_button_text} placeholder={BOT.profile_button_text} onChange={(v) => set("profile_button_text", v)} />}
                  </div>
                  <button type="button" role="switch" aria-checked={f.showProfile} onClick={() => set("showProfile", !f.showProfile)} className="flex min-h-13 w-full items-center gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="min-w-0 flex-1 text-body text-ink">Show a button to your profile</span><SwitchTrack on={f.showProfile} /></button>
                  <MessageField label="When they tap it but do not follow yet" value={f.not_following_text} onChange={(v) => set("not_following_text", v)} />
                </>
              ), { on: f.follow_gate, onChange: turn("gate", "follow_gate") })}
              {part("ask", "Ask for a phone or email", f.ask_contact ? say(f.ask_text) : "Off. They do not leave a contact", (
                <>
                  <MessageField label="Question" value={f.ask_text} onChange={(v) => set("ask_text", v)} />
                  <p className="text-ui text-muted-foreground">Under it stands, for their privacy: “{rule.consent_text || BOT.consent_text}” What they send is in the Inbox under Contacts</p>
                </>
              ), { on: f.ask_contact, onChange: turn("ask", "ask_contact") })}
              {part("reward", "What they get", f.dm_text.trim() ? `${say(f.dm_text)}${f.buttons.length ? `, ${f.buttons.length} ${f.buttons.length === 1 ? "button" : "buttons"}` : ""}` : "Your link, code or answer", (
                <>
                  <MessageField label="Message" value={f.dm_text} rows={3} left={left} placeholder="Here is the link you asked for" onChange={(v) => set("dm_text", v)} />
                  {f.buttons.map((b, j) => <LinkButton key={j} n={j + 1} title={b.title} url={b.url} onChange={(v) => set("buttons", f.buttons.map((x, i) => (i === j ? v : x)))} onRemove={() => set("buttons", f.buttons.filter((_, i) => i !== j))} />)}
                  <AddButton room={f.buttons.length < 3} onButton={(b) => set("buttons", [...f.buttons, b])} onText={(s) => set("dm_text", `${f.dm_text.trim()}\n${s}`.trim())} />
                </>
              ))}
              {part("name", "Name", f.name, <label className="block text-ui font-medium text-ink-2">Only your team sees it, for example in the planner<input className={cn(field, "mt-1.5 font-normal")} value={f.name} maxLength={80} onChange={(e) => set("name", e.target.value)} /></label>)}
            </div>
            <aside aria-label="Preview" className="min-w-0 lg:sticky lg:top-7 lg:self-start">{preview}</aside>
          </div>
        </div>

        <footer className="shrink-0 border-t border-line bg-card px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 md:hidden">
          {problem && dirty && <p role="status" className="mb-2.5 text-ui text-ink-2">{problem}</p>}
          <button type="button" className={cn(btn.primary, "w-full")} disabled={save.isPending || !!problem || !dirty} onClick={send}>{save.isPending ? "Saving" : dirty ? "Save" : "Nothing changed yet"}</button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
