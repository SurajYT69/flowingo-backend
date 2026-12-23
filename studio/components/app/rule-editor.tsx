"use client";
/* Rule editor: a full screen that reads in the order the person gets the messages.
   Left: the steps, each one a message you edit in place, with defaults written out (never an empty box).
   Right: the phone, the conversation as it will arrive, updating as you type. */
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, AtSign, Check, ChevronDown, Link2, MessageCircle, MessageSquare, Plus, Reply, Send, Trash2, UserPlus, X, Mail, Gift } from "lucide-react";
import { useAccount, usePosts, useRuleMutations, type Rule } from "@/lib/v2";
import { call, img } from "@/lib/api";
import { btn, field } from "@/components/ui/kit";
import { confirmAsk } from "@/components/app/ask";
import { Popover } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

// Same defaults the server sends when a text is left as is (modules/automation.py). Unchanged = saved as null, so the server default stays.
const D = {
  opener_text: "Hey {username}! Tap the button below and I will send it right away.",
  opener_button_text: "Send it",
  follow_gate_text: "You are one step away {username}! This is for followers only. Follow the account, then tap the button below.",
  not_following_text: "We cannot see your follow yet. Follow the account, then tap the button again.",
  follow_button_text: "I am following",
  profile_button_text: "Visit profile",
  ask_text: "Reply with your email or phone number and I will send the link.",
  consent_text: 'Your email or phone is used only for this offer. Reply "delete" anytime to remove it.',
};
const EASE = [0.22, 1, 0.36, 1] as const;
const NAME = "{username}";
const SAMPLE = "@riya.cooks";
const TRIGGERS = [
  { k: "comment", label: "Someone comments on a post", icon: MessageSquare },
  { k: "dm", label: "Someone sends you a DM", icon: Send },
  { k: "story_reply", label: "Someone replies to your Story", icon: Reply },
  { k: "story_mention", label: "Someone mentions you in a Story", icon: AtSign },
] as const;
const bytes = (s: string) => new TextEncoder().encode(s).length;
const list = (b: Rule["buttons"]) => (typeof b === "string" ? (JSON.parse(b || "[]") as { title: string; url: string }[]) : b || []);
const fill = (s: string) => s.replaceAll(NAME, SAMPLE);
const r2 = (r: Rule) => r as Rule & Record<string, unknown>;

/** Same test as the server (automation.matches): no keywords = everything; whole word unless "partial". */
function matches(keywords: string[], match: string, text: string) {
  const kws = keywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (!kws.length) return true;
  const t = text.toLowerCase();
  if (match === "partial") return kws.some((k) => t.includes(k));
  return kws.some((k) => new RegExp(`(?<![\\p{L}\\p{N}_])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "u").test(t));
}

type StepKey = "when" | "public" | "opener" | "gate" | "ask" | "reward";

function draft(rule: Rule) {
  const x = r2(rule);
  const txt = (k: keyof typeof D) => (typeof x[k] === "string" && (x[k] as string) !== "" ? (x[k] as string) : D[k]);
  const pub = (rule.public_replies || []).filter(Boolean);
  return {
    name: rule.name, trigger: rule.trigger, keywords: rule.keywords || [], match: rule.match || "word",
    media_ids: (x.media_ids as string[] | null) || [],
    dm_text: rule.dm_text || "", buttons: list(rule.buttons), public_replies: pub, publicOn: pub.length > 0,
    opener: rule.opener !== false, opener_text: txt("opener_text"), opener_button_text: txt("opener_button_text"),
    follow_gate: !!rule.follow_gate, follow_gate_text: txt("follow_gate_text"), not_following_text: txt("not_following_text"),
    follow_button_text: txt("follow_button_text"), profile_button_text: txt("profile_button_text"), showProfile: x.profile_button_text !== "",
    ask_contact: !!rule.ask_contact, ask_text: txt("ask_text"), enabled: rule.enabled,
  };
}
type Draft = ReturnType<typeof draft>;

export function RuleEditor({ rule, onClose }: { rule: Rule; onClose: () => void }) {
  const m = useRuleMutations();
  const { accounts } = useAccount();
  const handle = accounts.find((a) => a.ig_user_id === rule.ig_user_id)?.username || "youraccount";
  const posts = usePosts(rule.ig_user_id);
  const start = useMemo(() => draft(rule), [rule]);
  const [f, setF] = useState(start);
  const [active, setActive] = useState<StepKey>("reward");
  const [kwDraft, setKwDraft] = useState("");
  const [probe, setProbe] = useState("");
  const [more, setMore] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((c) => ({ ...c, [k]: v }));
  const dirty = JSON.stringify(f) !== JSON.stringify(start);
  const isComment = f.trigger === "comment";
  const hasKeywords = f.trigger !== "story_mention";
  const len = bytes(f.dm_text);
  const badButton = f.buttons.some((b) => !b.title.trim() || !/^https?:\/\//.test(b.url.trim()));
  const problem = !f.dm_text.trim() ? "Write the message they get" : len > 1000 ? "The message is too long for Instagram" : badButton ? "Each button needs a name and a link starting with https://" : null;

  const close = async () => {
    if (!dirty || await confirmAsk({ title: "Leave without saving?", body: "Your changes to this rule will be lost.", confirm: "Leave" })) onClose();
  };
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=dialog][data-open], [role=alertdialog]")) closeRef.current(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, []);

  const orNull = (k: keyof typeof D, v: string) => (v.trim() === D[k] || !v.trim() ? null : v.trim());
  const save = () => m.save.mutate({
    id: rule.id, name: f.name.trim() || rule.name, trigger: f.trigger, match: f.match as Rule["match"], keywords: hasKeywords ? f.keywords : [],
    dm_text: f.dm_text.trim(), buttons: f.buttons.map((b) => ({ title: b.title.trim(), url: b.url.trim() })),
    public_replies: isComment && f.publicOn ? f.public_replies.map((s) => s.trim()).filter(Boolean) : [],
    opener: isComment ? f.opener : false, opener_text: orNull("opener_text", f.opener_text), enabled: f.enabled,
    follow_gate: f.follow_gate, follow_gate_text: orNull("follow_gate_text", f.follow_gate_text), ask_contact: f.ask_contact, ask_text: orNull("ask_text", f.ask_text),
    ...({ media_ids: isComment && f.media_ids.length ? f.media_ids : null, opener_button_text: orNull("opener_button_text", f.opener_button_text),
      not_following_text: orNull("not_following_text", f.not_following_text), follow_button_text: orNull("follow_button_text", f.follow_button_text),
      profile_button_text: f.showProfile ? orNull("profile_button_text", f.profile_button_text) : "" } as Partial<Rule>),
  }, { onSuccess: onClose });

  const addKw = (raw: string) => {
    const add = raw.split(/[,\n]+/).map((k) => k.trim()).filter((k) => k && !f.keywords.some((x) => x.toLowerCase() === k.toLowerCase()));
    if (add.length) set("keywords", [...f.keywords, ...add]);
    setKwDraft("");
  };
  const tested = probe.trim() ? (hasKeywords ? matches(f.keywords, f.match, probe) : true) : null;

  // The steps, in the order the person meets them.
  const steps: StepKey[] = ["when", ...(isComment ? (["public", "opener"] as StepKey[]) : []), "gate", "ask", "reward"];
  const on: Record<StepKey, boolean> = { when: true, public: f.publicOn, opener: f.opener, gate: f.follow_gate, ask: f.ask_contact, reward: true };

  return (
    <motion.div role="dialog" aria-modal aria-label="Edit rule" className="fixed inset-0 z-50 flex flex-col bg-page"
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.3, ease: EASE }}>
      {/* Header: back, name, on/off, save */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-card px-4 md:px-6">
        <button type="button" onClick={close} className={cn(btn.ghost, btn.sm, "-ml-2 gap-1.5 text-muted-foreground")}><ArrowLeft /><span className="hidden sm:inline">Messages</span></button>
        <span aria-hidden className="h-5 w-px bg-line" />
        <input aria-label="Rule name" value={f.name} onChange={(e) => set("name", e.target.value)}
          className="min-w-0 flex-1 truncate rounded-md bg-transparent px-1.5 py-1 text-title font-medium text-ink outline-none transition-colors hover:bg-soft focus:bg-soft" />
        <button type="button" role="switch" aria-checked={f.enabled} onClick={() => set("enabled", !f.enabled)}
          className="flex shrink-0 items-center gap-2 rounded-full px-1.5 py-1 text-ui text-ink-2 transition-colors hover:bg-soft">
          <span className={cn("relative h-5 w-9 rounded-full transition-colors duration-200", f.enabled ? "bg-brand" : "bg-line-strong")}>
            <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 36 }} className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow-sm", f.enabled ? "right-0.5" : "left-0.5")} />
          </span>
          <span className="hidden sm:inline">{f.enabled ? "On" : "Off"}</span>
        </button>
        <AnimatePresence>{dirty && <motion.span initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="hidden text-caption text-muted-foreground md:block">Unsaved changes</motion.span>}</AnimatePresence>
        <button type="button" className={cn(btn.primary, btn.sm)} disabled={m.save.isPending || !!problem || !dirty} onClick={save}>{m.save.isPending ? "Saving…" : "Save"}</button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-4 py-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Steps */}
          <ol className="relative">
            <span aria-hidden className="absolute bottom-6 left-[15px] top-6 w-px bg-line" />
            {steps.map((k, i) => (
              <Step key={k} n={i + 1} k={k} active={active === k} on={on[k]} onFocus={() => setActive(k)}
                toggle={k === "public" ? (v) => { set("publicOn", v); if (v && !f.public_replies.length) set("public_replies", ["Sent you a DM {username}", "Check your inbox {username}"]); }
                  : k === "opener" ? (v) => set("opener", v) : k === "gate" ? (v) => set("follow_gate", v) : k === "ask" ? (v) => set("ask_contact", v) : undefined}>
                {k === "when" && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TRIGGERS.map((t) => (
                        <button key={t.k} type="button" onClick={() => set("trigger", t.k)} aria-pressed={f.trigger === t.k}
                          className={cn("relative flex flex-col items-start gap-2 rounded-xl border p-3 text-left text-ui transition-[border-color,background-color,transform] duration-150 active:scale-[.98]",
                            f.trigger === t.k ? "border-brand/40 bg-brand-soft text-brand-ink" : "border-line bg-card text-ink-2 hover:border-line-strong")}>
                          <t.icon className={cn("size-4", f.trigger === t.k ? "text-brand" : "text-muted-foreground")} strokeWidth={1.75} />
                          <span className="leading-snug">{t.label}</span>
                          {f.trigger === t.k && <motion.span layoutId="trig-check" className="absolute right-2.5 top-2.5 grid size-4 place-items-center rounded-full bg-brand text-white"><Check className="size-3" strokeWidth={3} /></motion.span>}
                        </button>
                      ))}
                    </div>
                    {hasKeywords && (
                      <div>
                        <div className="mb-2 text-ui text-ink-2">{f.trigger === "dm" ? "and the message says" : f.trigger === "story_reply" ? "and the reply says" : "and the comment says"}</div>
                        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-card p-2 focus-within:border-brand/40">
                          <AnimatePresence initial={false}>
                            {f.keywords.map((k) => (
                              <motion.span key={k} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.16 }}
                                className="inline-flex items-center gap-1 rounded-lg bg-brand-soft py-1 pl-2.5 pr-1 text-ui font-medium text-brand-ink">
                                {k}
                                <button type="button" aria-label={`Remove ${k}`} onClick={() => set("keywords", f.keywords.filter((x) => x !== k))} className="grid size-5 place-items-center rounded-md text-brand-ink/60 hover:bg-white/70 hover:text-brand-ink"><X className="size-3" /></button>
                              </motion.span>
                            ))}
                          </AnimatePresence>
                          <input value={kwDraft} onChange={(e) => { if (e.target.value.includes(",")) addKw(e.target.value); else setKwDraft(e.target.value); }}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKw(kwDraft); } if (e.key === "Backspace" && !kwDraft && f.keywords.length) set("keywords", f.keywords.slice(0, -1)); }}
                            onBlur={() => kwDraft && addKw(kwDraft)}
                            placeholder={f.keywords.length ? "Add another" : "Type a word, then Enter"} className="min-w-[140px] flex-1 bg-transparent px-1.5 py-1 text-ui outline-none placeholder:text-faint" />
                        </div>
                        <p className="mt-1.5 text-caption text-muted-foreground">{f.keywords.length ? "Any one of these words is enough. Capitals don't matter" : `With no words, it replies to every ${f.trigger === "comment" ? "comment" : "message"}`}</p>
                      </div>
                    )}
                    {isComment && <PostPicker posts={posts.data?.posts || []} loading={posts.isLoading} value={f.media_ids} onChange={(v) => set("media_ids", v)} />}
                    {hasKeywords && (
                      <div>
                        <button type="button" onClick={() => setMore(!more)} className="inline-flex items-center gap-1 text-caption text-muted-foreground hover:text-ink">
                          More options<ChevronDown className={cn("size-3.5 transition-transform", more && "rotate-180")} />
                        </button>
                        <AnimatePresence initial={false}>
                          {more && (
                            <motion.label initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex cursor-pointer items-start gap-2.5 overflow-hidden pt-2.5 text-ui text-ink-2">
                              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={f.match === "partial"} onChange={(e) => set("match", e.target.checked ? "partial" : "word")} />
                              <span>Also match inside longer words<span className="block text-caption text-muted-foreground">So &quot;link&quot; also matches &quot;linkpls&quot;. Off is safer: &quot;link&quot; won&apos;t match &quot;unlinked&quot;</span></span>
                            </motion.label>
                          )}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                )}

                {k === "public" && (
                  <div className="space-y-2">
                    {f.public_replies.map((p, j) => (
                      <div key={j} className="flex items-center gap-2">
                        <MessageField value={p} onChange={(v) => set("public_replies", f.public_replies.map((x, i2) => (i2 === j ? v : x)))} rows={1} />
                        {f.public_replies.length > 1 && <button type="button" className={btn.icon} aria-label="Remove reply" onClick={() => set("public_replies", f.public_replies.filter((_, i2) => i2 !== j))}><Trash2 /></button>}
                      </div>
                    ))}
                    {f.public_replies.length < 5 && <button type="button" className={cn(btn.ghost, btn.sm)} onClick={() => set("public_replies", [...f.public_replies, ""])}><Plus />Add another version</button>}
                    <p className="text-caption text-muted-foreground">One version is picked at random for each comment, so your replies don&apos;t all look the same</p>
                  </div>
                )}

                {k === "opener" && (
                  <div className="space-y-2">
                    <MessageField value={f.opener_text} onChange={(v) => set("opener_text", v)} />
                    <ButtonField value={f.opener_button_text} onChange={(v) => set("opener_button_text", v)} />
                    <p className="text-caption text-muted-foreground">Their tap starts the chat. After that you can check if they follow you and send more than one message</p>
                  </div>
                )}

                {k === "gate" && (
                  <div className="space-y-3">
                    <MessageField value={f.follow_gate_text} onChange={(v) => set("follow_gate_text", v)} />
                    <div className="flex flex-wrap items-center gap-2">
                      {f.showProfile && <ButtonField value={f.profile_button_text} onChange={(v) => set("profile_button_text", v)} hint={`Opens instagram.com/${handle}`} onRemove={() => set("showProfile", false)} />}
                      <ButtonField value={f.follow_button_text} onChange={(v) => set("follow_button_text", v)} />
                      {!f.showProfile && <button type="button" className={cn(btn.ghost, btn.sm)} onClick={() => set("showProfile", true)}><Plus />Profile button</button>}
                    </div>
                    <div>
                      <div className="mb-1.5 text-caption text-muted-foreground">If they tap it but still don&apos;t follow</div>
                      <MessageField value={f.not_following_text} onChange={(v) => set("not_following_text", v)} />
                    </div>
                  </div>
                )}

                {k === "ask" && (
                  <div className="space-y-2">
                    <MessageField value={f.ask_text} onChange={(v) => set("ask_text", v)} />
                    <p className="text-caption text-muted-foreground">Added under it for privacy: &quot;{D.consent_text}&quot; What they send is saved to Leads</p>
                  </div>
                )}

                {k === "reward" && (
                  <div className="space-y-3">
                    <MessageField value={f.dm_text} onChange={(v) => set("dm_text", v)} rows={3} placeholder="Here is the link you asked for {username}" max={1000} used={len} />
                    <div className="space-y-2">
                      <AnimatePresence initial={false}>
                        {f.buttons.map((b, j) => (
                          <motion.div key={j} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex flex-wrap items-center gap-2">
                            <ButtonField value={b.title} onChange={(v) => set("buttons", f.buttons.map((x, i2) => (i2 === j ? { ...x, title: v } : x)))} placeholder="Get the link" />
                            <div className="relative min-w-[200px] flex-1">
                              <Link2 aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
                              <input className={cn(field, "pl-8", b.url && !/^https?:\/\//.test(b.url.trim()) && "border-bad/50")} value={b.url} placeholder="https://" aria-label="Button link"
                                onChange={(e) => set("buttons", f.buttons.map((x, i2) => (i2 === j ? { ...x, url: e.target.value } : x)))} />
                            </div>
                            <button type="button" className={btn.icon} aria-label="Remove button" onClick={() => set("buttons", f.buttons.filter((_, i2) => i2 !== j))}><Trash2 /></button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      <div className="flex flex-wrap items-center gap-1">
                        {f.buttons.length < 3 && <button type="button" className={cn(btn.ghost, btn.sm)} onClick={() => set("buttons", [...f.buttons, { title: "", url: "" }])}><Plus />Add a link button</button>}
                        {f.buttons.length < 3 && <PayOrChat kind="whatsapp" onDone={(url) => set("buttons", [...f.buttons, { title: "Chat on WhatsApp", url }])} />}
                        <PayOrChat kind="upi" onDone={(url) => set("dm_text", `${f.dm_text.trim()}\n${url}`.trim())} />
                      </div>
                    </div>
                  </div>
                )}
              </Step>
            ))}
          </ol>

          {/* Phone */}
          <aside className="lg:sticky lg:top-8 lg:self-start">
            <Phone handle={handle}>
              <Conversation f={f} isComment={isComment} active={active} onPick={setActive} />
            </Phone>
            <form className="mt-4 rounded-2xl border border-line bg-card p-3" onSubmit={(e) => e.preventDefault()}>
              <label className="block text-caption text-muted-foreground" htmlFor="probe">Try it, nothing is sent</label>
              <input id="probe" className={cn(field, "mt-1.5")} value={probe} onChange={(e) => setProbe(e.target.value)} placeholder={isComment ? "Type a comment, like: link pls" : "Type a message"} />
              <AnimatePresence mode="wait">
                {tested != null && (
                  <motion.p key={String(tested)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}
                    className={cn("mt-2 flex items-center gap-1.5 text-ui", tested ? "text-good" : "text-muted-foreground")}>
                    {tested ? <><Check className="size-4" />Replies with the messages above</> : <>No reply. It needs {f.keywords.map((k) => `"${k}"`).join(" or ")}</>}
                  </motion.p>
                )}
              </AnimatePresence>
            </form>
          </aside>
        </div>
      </div>

      <AnimatePresence>
        {problem && dirty && (
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            className="pointer-events-none fixed inset-x-0 bottom-5 flex justify-center px-4">
            <span className="rounded-full bg-ink px-4 py-2 text-ui text-white shadow-lg">{problem}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

const STEP: Record<StepKey, { title: string; sub: string; icon: React.ElementType }> = {
  when: { title: "When", sub: "What starts this rule", icon: MessageCircle },
  public: { title: "Reply under the comment", sub: "Everyone sees this, so others know to comment too", icon: Reply },
  opener: { title: "First message", sub: "Lands in their inbox with a button to tap", icon: Send },
  gate: { title: "Followers only", sub: "Asks people who don't follow you to follow first", icon: UserPlus },
  ask: { title: "Ask for email or phone", sub: "Collect a lead before giving the reward", icon: Mail },
  reward: { title: "The message they get", sub: "Your link, code or answer", icon: Gift },
};

function Step({ n, k, active, on, toggle, onFocus, children }: { n: number; k: StepKey; active: boolean; on: boolean; toggle?: (v: boolean) => void; onFocus: () => void; children: React.ReactNode }) {
  const s = STEP[k];
  return (
    <li className="relative pb-6 pl-12 last:pb-0" onFocusCapture={onFocus} onPointerDownCapture={onFocus} id={`step-${k}`}>
      <span className={cn("absolute left-0 top-3.5 grid size-8 place-items-center rounded-full text-ui font-medium tnum transition-colors duration-200",
        on ? (active ? "bg-brand text-white shadow-[0_0_0_4px_var(--brand-soft)]" : "bg-card text-brand-ink shadow-[0_0_0_1px_var(--line)]") : "bg-page text-faint shadow-[0_0_0_1px_var(--line)]")}>{n}</span>
      <section className={cn("rounded-2xl border bg-card transition-[border-color,box-shadow] duration-200",
        active && on ? "border-brand/30 shadow-[0_8px_30px_-12px_rgb(27_54_209/.25)]" : "border-line")}>
        <header className="flex items-center gap-3 px-5 py-4">
          <s.icon className={cn("size-4 shrink-0", on ? "text-brand" : "text-faint")} strokeWidth={1.75} aria-hidden />
          <div className="min-w-0 flex-1">
            <h3 className={cn("text-body font-medium", on ? "text-ink" : "text-muted-foreground")}>{s.title}</h3>
            <p className="text-caption text-muted-foreground">{s.sub}</p>
          </div>
          {toggle && (
            <button type="button" role="switch" aria-checked={on} aria-label={`${s.title} ${on ? "on" : "off"}`} onClick={() => toggle(!on)}
              className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200", on ? "bg-brand" : "bg-line-strong")}>
              <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 36 }} className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow-sm", on ? "right-0.5" : "left-0.5")} />
            </button>
          )}
        </header>
        <AnimatePresence initial={false}>
          {on && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: EASE }} className="overflow-hidden">
              <div className="border-t border-line px-5 pb-5 pt-4">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </li>
  );
}

/** A message written as a chat bubble, with a button to put in their name. */
function MessageField({ value, onChange, rows = 2, placeholder, max, used }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; max?: number; used?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = () => {
    const el = ref.current; if (!el) return onChange(value + NAME);
    const a = el.selectionStart ?? value.length, b = el.selectionEnd ?? value.length;
    const pad = a > 0 && value[a - 1] !== " " ? " " : "";
    onChange(value.slice(0, a) + pad + NAME + value.slice(b));
    requestAnimationFrame(() => { el.focus(); const p = a + pad.length + NAME.length; el.setSelectionRange(p, p); });
  };
  const near = max && used != null && used > max * 0.8;
  return (
    <div className="group w-full flex-1 rounded-2xl rounded-br-md bg-brand-soft/60 shadow-[inset_0_0_0_1px_rgb(27_54_209/.12)] transition-shadow focus-within:shadow-[inset_0_0_0_1.5px_rgb(27_54_209/.45)]">
      <textarea ref={ref} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        className="field-sizing-content block min-h-[44px] w-full resize-none bg-transparent px-3.5 pb-1 pt-2.5 text-body leading-relaxed text-ink outline-none placeholder:text-faint" />
      <div className="flex items-center justify-between px-2 pb-1.5">
        <button type="button" onClick={insert} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-caption text-brand-ink/80 transition-colors hover:bg-white/70 hover:text-brand-ink">
          <Plus className="size-3" />Their name
        </button>
        {near && <span className={cn("text-caption tnum", used! > max! ? "text-bad" : "text-muted-foreground")}>{max! - used!} left</span>}
      </div>
    </div>
  );
}

/** A button title, shown as the button itself. Instagram cuts titles at 20 characters. */
function ButtonField({ value, onChange, placeholder, hint, onRemove }: { value: string; onChange: (v: string) => void; placeholder?: string; hint?: string; onRemove?: () => void }) {
  return (
    <span className="relative inline-flex items-center" title={hint}>
      <input value={value} maxLength={20} placeholder={placeholder || "Button"} onChange={(e) => onChange(e.target.value)} aria-label="Button name"
        style={{ width: `${Math.max(9, (value || placeholder || "").length + 3)}ch` }}
        className="h-9 rounded-xl border border-brand/25 bg-card px-3 text-center text-ui font-medium text-brand-ink outline-none transition-colors placeholder:font-normal placeholder:text-faint focus:border-brand/60" />
      {value.length >= 16 && <span className="absolute -top-2 right-2 rounded bg-card px-1 text-micro text-muted-foreground tnum">{20 - value.length}</span>}
      {onRemove && <button type="button" aria-label="Remove button" onClick={onRemove} className="ml-1 grid size-6 place-items-center rounded-md text-faint hover:bg-soft hover:text-ink"><X className="size-3.5" /></button>}
    </span>
  );
}

function PostPicker({ posts, loading, value, onChange }: { posts: { id: string; thumb: string | null; caption: string; date: string }[]; loading: boolean; value: string[]; onChange: (v: string[]) => void }) {
  const any = value.length === 0;
  const [open, setOpen] = useState(!any);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-ui text-ink-2">
        on
        <span className="inline-flex rounded-lg bg-soft p-0.5">
          {[["any", "any post"], ["some", "posts I pick"]].map(([k, l]) => {
            const sel = (k === "any") === (any && !open);
            return (
              <button key={k} type="button" onClick={() => { if (k === "any") { onChange([]); setOpen(false); } else setOpen(true); }}
                className={cn("relative rounded-md px-2.5 py-1 text-ui transition-colors", sel ? "text-ink" : "text-muted-foreground hover:text-ink")}>
                {sel && <motion.span layoutId="post-scope" className="absolute inset-0 rounded-md bg-card shadow-xs" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
                <span className="relative">{l}</span>
              </button>
            );
          })}
        </span>
        {!any && <span className="text-caption text-muted-foreground">{value.length} picked</span>}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid grid-cols-4 gap-2 pt-1 sm:grid-cols-6">
              {loading && Array.from({ length: 6 }, (_, i) => <span key={i} className="aspect-[4/5] rounded-lg bg-soft" />)}
              {posts.slice(0, 12).map((p) => {
                const sel = value.includes(p.id);
                return (
                  <button key={p.id} type="button" aria-pressed={sel} title={p.caption?.slice(0, 80)} onClick={() => onChange(sel ? value.filter((x) => x !== p.id) : [...value, p.id])}
                    className={cn("relative aspect-[4/5] overflow-hidden rounded-lg bg-soft transition-[transform,box-shadow] duration-150 active:scale-95",
                      sel ? "shadow-[0_0_0_2px_var(--brand)]" : "opacity-80 hover:opacity-100")}>
                    {p.thumb && <img src={img(p.thumb) || undefined} alt="" className="size-full object-cover" loading="lazy" />}
                    <AnimatePresence>{sel && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-brand text-white"><Check className="size-3" strokeWidth={3} /></motion.span>}</AnimatePresence>
                  </button>
                );
              })}
            </div>
            {!loading && !posts.length && <p className="text-caption text-muted-foreground">No posts yet. Leave it on any post</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** A phone: the one cobalt moment on this screen. */
function Phone({ handle, children }: { handle: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[360px] rounded-[36px] bg-ink p-2 shadow-[0_30px_60px_-30px_rgb(15_20_38/.55)]">
      <div className="cobalt-hero overflow-hidden rounded-[29px]">
        <div className="flex items-center gap-2.5 border-b border-white/15 px-4 pb-3 pt-4">
          <span className="grid size-7 place-items-center rounded-full bg-white/20 text-caption font-medium text-white">{handle.slice(0, 1).toUpperCase()}</span>
          <span className="text-ui font-medium text-white">{handle}</span>
        </div>
        <div className="h-[520px] overflow-y-auto px-3.5 py-4 [scrollbar-width:none]">{children}</div>
      </div>
    </div>
  );
}

function Conversation({ f, isComment, active, onPick }: { f: Draft; isComment: boolean; active: StepKey; onPick: (k: StepKey) => void }) {
  const kw = f.keywords[0] || (f.trigger === "story_mention" ? "" : "hi");
  const items: { key: string; step: StepKey; me: boolean; text: React.ReactNode; buttons?: string[]; note?: string }[] = [];
  const t = f.trigger;
  items.push({ key: "in", step: "when", me: false, text: t === "story_mention" ? "Mentioned you in their Story" : t === "story_reply" ? `Replied to your Story: ${kw}` : t === "dm" ? kw : <>Commented <b className="font-medium">{kw}</b> on your post</> });
  if (isComment && f.publicOn && f.public_replies.some(Boolean)) items.push({ key: "pub", step: "public", me: true, text: fill(f.public_replies.find(Boolean)!), note: "Public, under the comment" });
  if (isComment && f.opener) items.push({ key: "op", step: "opener", me: true, text: fill(f.opener_text), buttons: [f.opener_button_text || "Send it"] });
  if (f.follow_gate) items.push({ key: "gate", step: "gate", me: true, text: fill(f.follow_gate_text), buttons: [...(f.showProfile ? [f.profile_button_text] : []), f.follow_button_text] });
  if (f.ask_contact) {
    items.push({ key: "ask", step: "ask", me: true, text: <>{fill(f.ask_text)}<span className="mt-2 block text-caption text-white/65">{D.consent_text}</span></> });
    items.push({ key: "lead", step: "ask", me: false, text: "riya@email.com" });
  }
  items.push({ key: "dm", step: "reward", me: true, text: f.dm_text.trim() ? fill(f.dm_text) : <span className="text-white/60">Your message</span>, buttons: f.buttons.map((b) => b.title).filter(Boolean) });
  return (
    <ul className="space-y-2.5">
      <AnimatePresence initial={false}>
        {items.map((it) => (
          <motion.li key={it.key} layout initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.25, ease: EASE }}
            className={cn("flex flex-col", it.me ? "items-end" : "items-start")}>
            {it.key === "op" && <span className="mb-1.5 w-full text-center text-micro text-white/55">In their inbox</span>}
            <button type="button" onClick={() => { onPick(it.step); document.getElementById(`step-${it.step}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
              className={cn("max-w-[85%] whitespace-pre-wrap rounded-[20px] px-3.5 py-2.5 text-left text-ui leading-snug transition-[box-shadow] duration-200",
                it.me ? "rounded-br-md bg-brand bg-(image:--cobalt-btn) text-white" : "rounded-bl-md bg-white text-ink",
                active === it.step ? "shadow-[0_0_0_2px_rgb(255_255_255/.85)]" : "shadow-[0_0_0_1px_rgb(255_255_255/.12)]")}>
              {it.text}
              {!!it.buttons?.length && (
                <span className="mt-2 flex flex-col gap-1">{it.buttons.map((b, i) => <span key={i} className="rounded-lg bg-white/15 px-3 py-1.5 text-center text-caption font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/.25)]">{b || "Button"}</span>)}</span>
              )}
            </button>
            {it.note && <span className="mt-1 text-micro text-white/55">{it.note}</span>}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/** WhatsApp chat button, or a UPI pay link. Instagram buttons only open https links, so the UPI link goes into the message text. */
function PayOrChat({ kind, onDone }: { kind: "whatsapp" | "upi"; onDone: (url: string) => void }) {
  const wa = kind === "whatsapp";
  const [v, setV] = useState({ a: "", b: "", c: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true); setErr("");
    try {
      const r = await call<{ url: string }>("/api/automation/button-url", { method: "POST", body: wa ? { kind, phone: v.a, text: v.b } : { kind, vpa: v.a, name: v.b, amount: v.c || null } });
      onDone(r.url); setV({ a: "", b: "", c: "" }); toast(wa ? "WhatsApp button added" : "UPI link added to the message");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const input = (k: "a" | "b" | "c", label: string, placeholder: string, mode?: "tel" | "decimal") => (
    <label className="block text-caption text-muted-foreground">{label}<input className={cn(field, "mt-1 h-9 text-ui")} inputMode={mode} value={v[k]} placeholder={placeholder} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  );
  return (
    <Popover className="w-72 space-y-3" trigger={<button type="button" className={cn(btn.ghost, btn.sm)}><Plus />{wa ? "WhatsApp" : "UPI payment"}</button>}>
      {wa ? <>{input("a", "WhatsApp number", "98765 43210", "tel")}{input("b", "First message, optional", "Hi, I came from Instagram")}</> : <>{input("a", "UPI ID", "name@bank")}{input("b", "Name they see", "Your shop")}{input("c", "Amount in rupees, optional", "499", "decimal")}<p className="text-caption leading-snug text-muted-foreground">Added as text in the message. Some phones do not make UPI links tappable, so a payment page link works better as a button.</p></>}
      {err && <p role="alert" className="text-caption text-bad">{err}</p>}
      <button type="button" className={cn(btn.primary, btn.sm, "w-full")} disabled={!v.a.trim() || busy} onClick={add}>{busy ? "Adding" : wa ? "Add button" : "Add to message"}</button>
    </Popover>
  );
}
