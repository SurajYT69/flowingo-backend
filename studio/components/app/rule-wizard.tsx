"use client";
/* The guide: a new auto-reply in 4 steps. What should it do, which post, the word and what they get, this is what they see.
   What is typed is kept when it closes by accident. Everything else stays in "All settings". */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { MessageAccessSheet, useMessageAccess } from "@/components/app/message-access";
import { MessageField } from "@/components/app/messages/fields";
import { SOFT_WARN } from "@/components/app/messages/hooks";
import { ReplyPreview } from "@/components/app/messages/preview";
import { fullUrl, isUrl } from "@/components/app/messages/url";
import { BOT, lettersLeft, quote, warningWords, whenWords, whereWords, type AutoReply } from "@/components/app/messages/words";
import { PostTarget, targetBody, targetProblem, type Target } from "@/components/app/post-target";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { SwitchTrack } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { keep, readKept, useRuleActions } from "@/lib/inbox";
import { useTemplates, type Rule, type Template } from "@/lib/v2";
import { cn } from "@/lib/utils";

type Step = "goal" | "post" | "what" | "check" | "done";
interface Draft { key: string; step: Step; target: Target; words: string; every: boolean; vars: Record<string, string>; msg: string | null; gate: boolean; pub: boolean }
const EMPTY: Draft = { key: "", step: "goal", target: { mode: "pick", ids: [] }, words: "", every: false, vars: {}, msg: null, gate: false, pub: true };
const GROUPS: [string, string][] = [["comment", "When someone comments"], ["dm", "When someone writes to you"], ["story_reply", "When someone replies to your story"], ["story_mention", "When someone mentions you in a story"]];
/** What each ready-made auto-reply is for, in words. New ones from the server show their own title. */
const GOAL: Record<string, [string, string]> = {
  comment_link: ["Send a link", "They comment a word and your link goes to their inbox"],
  price_list: ["Send your prices", "Answers every “price?” under your posts"],
  freebie_email: ["Give something free for a contact", "They leave an email or phone number, then they get it"],
  discount_code: ["Send a discount code", "Only for people who follow you"],
  giveaway: ["Collect entries for a giveaway", "They comment to enter, followers only"],
  dm_info: ["Answer questions about what you offer", "When a message says “info”, “details” or “price”"],
  collab_inquiry: ["Collect requests from brands", "Asks for their work email or phone number"],
  story_reply: ["Thank them and send a link", "For everyone who replies or reacts to your story"],
  story_mention: ["Thank them and send a link", "For everyone who tags you in their story"],
};
const NEED: Record<string, [string, string]> = {
  link: ["Link to send", "yoursite.com/page"], price_link: ["Link to your prices", "yoursite.com/prices"],
  code: ["Discount code", "SAVE10"], freebie: ["What do they get?", "Diet plan PDF"], brand: ["Name of your brand", "Your brand"],
};
const isLink = (n: string) => n.includes("link");
const slot = (ig?: string) => "guide_" + ig;
const readDraft = (ig?: string): Draft | null => { try { const d = JSON.parse(readKept(slot(ig)) || "null"); return d?.key ? { ...EMPTY, ...d } : null; } catch { return null; } };

export function RuleWizard({ ig, onClose, onMore }: { ig?: string; onClose: (made?: number) => void; onMore: (r: Rule) => void }) {
  const tpl = useTemplates(), { create } = useRuleActions();
  const [d, setD] = useState<Draft>(() => readDraft(ig) || EMPTY);
  const [kept, setKept] = useState(() => !!readDraft(ig)); // the note "We kept what you started"
  const [all, setAll] = useState(false), [words, setWords] = useState(false);
  const [made, setMade] = useState<AutoReply | null>(null), [asOff, setAsOff] = useState(false);
  const [how, setHow] = useState(false), [seen, setSeen] = useState(false);
  const { state: access } = useMessageAccess(ig, d.step === "check" || d.step === "done");
  const body = useRef<HTMLDivElement>(null), since = useRef(0);
  const set = (p: Partial<Draft>) => { setKept(false); setD((c) => ({ ...c, ...p })); };

  const t = tpl.data?.find((x) => x.key === d.key), rule = t?.rule;
  const isComment = rule?.trigger === "comment", hasWords = isComment || rule?.trigger === "dm";
  const steps: Step[] = !t ? ["goal", "post", "what", "check"] : ["goal", ...(isComment ? ["post" as const] : []), ...(hasWords || t.needs.length ? ["what" as const] : []), "check"];
  const step = t || d.step === "goal" ? d.step : "goal", at = steps.indexOf(step);
  const kws = d.words.split(/[,\n]+/).map((w) => w.trim()).filter(Boolean);
  const clean = Object.fromEntries(Object.entries(d.vars).map(([k, v]) => [k, isLink(k) && v.trim() ? fullUrl(v) : v.trim()]));
  const put = (s: string) => Object.entries(clean).reduce((a, [k, v]) => (v ? a.replaceAll(`{${k}}`, v) : a), s);
  const text = d.msg ?? put(rule?.dm_text || "");
  const left = lettersLeft(text, !!rule?.buttons?.length, rule?.ask_contact ? put((rule as Partial<AutoReply>).thanks_text || BOT.thanks_text) : null);
  const missing = t?.needs.find((n) => !clean[n] || (isLink(n) && !isUrl(clean[n])));
  const problem = step === "post" ? targetProblem(d.target)
    : step === "what" ? (hasWords && !d.every && !kws.length ? "Type a word" : missing ? (clean[missing] ? "Check the link" : null) : null)
    : step === "check" ? (!text.trim() ? "Write the message" : left < 0 ? "The message is too long for Instagram" : null) : null;
  const ready = !problem && !(step === "what" && missing);

  useEffect(() => { if (d.key && !made) keep(slot(ig), JSON.stringify(d)); }, [d, ig, made]);
  // A new step starts at the top: in the first empty box when there is something to type, else on the title.
  useEffect(() => {
    since.current = performance.now();
    const b = body.current;
    b?.scrollTo({ top: 0 });
    (step === "what" && [...(b?.querySelectorAll<HTMLInputElement>("input:not([disabled])") || [])].find((x) => !x.value) || b?.querySelector<HTMLElement>("[data-title]"))?.focus({ preventScroll: true });
  }, [step]);

  const close = () => { if (d.key && !made) toast("What you typed is kept"); onClose(made?.id); };
  const pick = (x: Template) => {
    const same = x.key === d.key, tr = x.rule?.trigger, first: Step = tr === "comment" ? "post" : tr === "dm" || x.needs.length ? "what" : "check";
    set(same ? { step: first } : { ...EMPTY, key: x.key, step: first, words: (x.rule?.keywords || []).join(", "), gate: !!x.rule?.follow_gate });
  };
  const save = (enabled: boolean) => { setAsOff(!enabled); create.mutate({
    key: d.key, ig, vars: clean, enabled, dm_text: text.trim(), follow_gate: d.gate,
    ...(hasWords ? { keywords: d.every ? [] : kws } : {}), ...(isComment ? { ...targetBody(d.target), ...(d.pub ? {} : { public_replies: [] }) } : {}),
  }, { onSuccess: (r) => { keep(slot(ig), ""); setMade(r); setD((c) => ({ ...c, step: "done" })); } }); };
  // A double tap on Next must not turn it on: the last step wants a moment first.
  const next = (when: number) => { if (!ready || create.isPending) return; if (step !== "check") set({ step: steps[at + 1] }); else if (when - since.current > 600) save(true); };

  const sample = rule && t ? ({
    ...rule, id: 0, name: t.title, enabled: true, created_at: "", ig_user_id: ig || "", keywords: d.every ? [] : hasWords ? kws : rule.keywords || [], dm_text: text, follow_gate: d.gate,
    ask_text: rule.ask_text ? put(rule.ask_text) : null, buttons: rule.buttons || [], public_replies: d.pub ? rule.public_replies || [] : [], ...targetBody(d.target), next_post_since: d.target.mode === "next" ? "next" : null,
  } as AutoReply) : null;
  if (sample && "thanks_text" in sample && sample.thanks_text) sample.thanks_text = put(sample.thanks_text);
  const blocked = access === "blocked", stop = blocked && !seen;

  const TITLE: Record<Step, [string, string]> = {
    goal: ["What should it do?", "You can change everything later"],
    post: ["Which post is it for?", "You can pick more than one"],
    what: [hasWords && t?.needs.length ? "Choose the word and what they get" : hasWords ? "Which word starts it?" : "What do they get?", isComment ? "Put the word in your caption, so people know" : t?.needs.length ? "It goes to their inbox" : "Messages with this word get an answer"],
    check: ["This is what they see", sample ? `${whenWords(sample)}${isComment ? ", " + whereWords(sample).toLowerCase() : ""}` : ""],
    done: made?.enabled ? ["It is on", access === "blocked" ? "Nothing goes out until message access is on" : "Try it once before you tell people about it"] : ["Saved, and still off", "Turn it on in the list when you are ready"],
  };
  const row = "flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-soft focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
  const toggle = (label: string, on: boolean, fn: (v: boolean) => void) => <button type="button" role="switch" aria-checked={on} onClick={() => fn(!on)} className={row}><span className="min-w-0 flex-1 text-body text-ink">{label}</span><SwitchTrack on={on} /></button>;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent showCloseButton={false} initialFocus={() => body.current?.querySelector<HTMLElement>("[data-title]")} className={cn("flex flex-col gap-0 overflow-hidden bg-page p-0 pb-0 max-sm:top-0 max-sm:max-h-none max-sm:rounded-none sm:max-h-[min(860px,calc(100dvh-32px))] sm:p-0", step === "check" ? "sm:max-w-[600px] lg:max-w-[900px]" : "sm:max-w-[600px]")}>
        <header className="flex h-15 shrink-0 items-center gap-1 pl-4 pr-2 pt-[env(safe-area-inset-top)] sm:pl-6">
          {at > 0 && <button type="button" className={cn(btn.icon, "-ml-2.5 text-ink")} aria-label="One step back" onClick={() => set({ step: steps[at - 1] })}><ArrowLeft className="size-5.5!" /></button>}
          <span className="flex-1 text-ui text-muted-foreground tnum">{step === "done" ? "New auto-reply" : `Step ${at + 1} of ${steps.length}`}</span>
          <button type="button" className={cn(btn.icon, "text-ink")} aria-label="Close" onClick={close}><X className="size-5.5!" /></button>
        </header>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (step !== "goal" && step !== "done" && !(step === "check" && stop)) next(e.timeStamp); }}>
          <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6">
            <DialogTitle data-title tabIndex={-1} className="pr-0 text-head tracking-[-0.03em] text-ink outline-none">{TITLE[step][0]}</DialogTitle>
            <p className="mt-1 text-ui text-muted-foreground">{TITLE[step][1]}</p>
            {kept && <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-brand-soft py-1.5 pl-4 pr-1.5 text-ui text-ink-2"><span>We kept what you started</span><button type="button" className={cn(btn.ghost, "text-brand-ink")} onClick={() => { keep(slot(ig), ""); setKept(false); setD(EMPTY); }}>Start again</button></div>}

            {step === "goal" && (
              <div className="mt-5 space-y-6">
                {tpl.isLoading && <div role="status" aria-label="Loading" className="h-80 rounded-2xl bg-soft" />}
                {tpl.isError && !tpl.data && <ErrorNote what="the ready-made auto-replies" error={tpl.error} retrying={tpl.isFetching} onRetry={() => tpl.refetch()} />}
                {GROUPS.filter(([k]) => all || k === "comment").map(([k, label]) => {
                  const xs = (tpl.data || []).filter((x) => x.rule?.trigger === k);
                  return xs.length ? (
                    <section key={k}>
                      <h3 className="mb-2 text-ui font-medium text-ink-2">{label}</h3>
                      <ul className="divide-y divide-line rounded-2xl bg-card shadow-xs ring-1 ring-line [&>li:first-child>button]:rounded-t-2xl [&>li:last-child>button]:rounded-b-2xl">
                        {xs.map((x) => <li key={x.key}><button type="button" onClick={() => pick(x)} className={cn(row, "first:rounded-none last:rounded-none")}><span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{GOAL[x.key]?.[0] || x.title}</span><span className="block text-ui text-muted-foreground">{GOAL[x.key]?.[1] || x.about}</span></span>{x.key === d.key ? <Check aria-label="Picked" className="size-5 shrink-0 text-brand" /> : <ChevronRight aria-hidden className="size-5 shrink-0 text-ink" />}</button></li>)}
                      </ul>
                    </section>
                  ) : null;
                })}
                {!all && !!tpl.data && <button type="button" className={cn(btn.secondary, "w-full")} onClick={() => setAll(true)}>For messages and stories</button>}
              </div>
            )}

            {step === "post" && <div className="mt-5"><PostTarget ig={ig} value={d.target} onChange={(target) => set({ target })} bare /></div>}

            {step === "what" && (
              <div className="mt-5 space-y-5">
                {hasWords && (
                  <div>
                    <label className={cn("block text-ui font-medium text-ink-2", d.every && "opacity-50")}>{isComment ? "Word they comment" : "Word they write"}
                      <input className={cn(field, "mt-1.5 font-normal")} disabled={d.every} value={d.words} onChange={(e) => set({ words: e.target.value })} placeholder="link" autoCapitalize="none" />
                    </label>
                    <p className="mt-1.5 text-ui text-muted-foreground">Put a comma between words. Any one of them is enough, big or small letters</p>
                    {isComment && <button type="button" role="switch" aria-checked={d.every} onClick={() => set({ every: !d.every })} className="mt-2 flex min-h-14 w-full items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="min-w-0 flex-1"><span className="block text-body text-ink">Answer every comment</span><span className="block text-ui text-muted-foreground">Whatever they write, they get the message</span></span><SwitchTrack on={d.every} /></button>}
                  </div>
                )}
                {t?.needs.map((n) => (
                  <label key={n} className="block text-ui font-medium text-ink-2">{NEED[n]?.[0] || n}
                    <input className={cn(field, "mt-1.5 font-normal")} inputMode={isLink(n) ? "url" : undefined} autoCapitalize={isLink(n) ? "none" : undefined} value={d.vars[n] || ""} placeholder={NEED[n]?.[1]} onChange={(e) => set({ vars: { ...d.vars, [n]: e.target.value }, msg: null })} />
                  </label>
                ))}
              </div>
            )}

            {step === "check" && sample && (
              <>
                {blocked && (
                  <div className={cn("mt-3 rounded-2xl px-4 py-3.5", SOFT_WARN)}>
                    <p className="text-lead font-medium text-warn">{seen ? "It is still off in Instagram" : "One thing first"}</p>
                    <p className="text-ui text-ink-2">{seen ? "This note goes away by itself when it is on. You can start already, but nobody gets an answer until then" : "Instagram is not letting us send yet. Turn on message access and this starts working"}</p>
                    {seen && <button type="button" className={cn(btn.ghost, "-ml-3 mt-1 text-brand-ink")} onClick={() => setHow(true)}>Show me how again</button>}
                  </div>
                )}
                <div className="mt-3.5 grid items-start gap-3 lg:grid-cols-2 lg:gap-5">
                  <div className="min-w-0"><div className="cobalt-hero rounded-2xl p-5"><ReplyPreview rule={sample} ask /></div>
                    {(t?.needs || []).filter(isLink).map((n) => clean[n] && <p key={n} className="mt-2 text-ui text-muted-foreground [overflow-wrap:anywhere]">The button opens <span className="text-ink">{clean[n]}</span></p>)}</div>
                  <div className="divide-y divide-line rounded-2xl bg-card shadow-xs ring-1 ring-line">
                    {toggle("Only for followers", d.gate, (gate) => set({ gate }))}
                    {isComment && toggle("Also reply under the comment", d.pub, (pub) => set({ pub }))}
                    <div>
                      <button type="button" aria-expanded={words} onClick={() => setWords(!words)} className={row}><span className="min-w-0 flex-1 text-body text-ink">Change the words</span><ChevronDown aria-hidden className={cn("size-5 shrink-0 text-ink transition-transform", words && "rotate-180")} /></button>
                      {words && <div ref={(el) => { el?.scrollIntoView({ block: "nearest" }); }} className="px-4 pb-4"><MessageField label="The message they get" value={text} onChange={(msg) => set({ msg })} rows={3} left={left} /></div>}
                    </div>
                  </div>
                </div>
              </>
            )}

            {step === "done" && made && (
              <div className="mt-6 space-y-5">
                {(made.enabled || access !== "ok") && (
                  <ol className="space-y-5">
                    {([access !== "ok" ? ["Let Flowingo send messages", "Instagram keeps this off until you turn it on. It takes a minute", true] : null,
                      made.enabled && made.next_post_since ? ["Publish your next post", "It starts there within a few minutes"] : null,
                      made.enabled ? ["Try it from another account", made.trigger === "comment" ? `Comment ${made.keywords[0] ? quote(made.keywords[0]) : "anything"} on the post. Your own account gets no answer`
                        : made.trigger === "dm" ? `Send ${made.keywords[0] ? quote(made.keywords[0]) : "a message"} to your account` : made.trigger === "story_reply" ? "Reply to your story" : "Mention your account in a story"] : null,
                    ] as ([string, string, boolean?] | null)[]).filter((x) => !!x).map(([a, b, show], i, xs) => (
                      <li key={a} className="flex gap-3.5">
                        {xs.length > 1 && <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-ui font-medium text-brand-ink tnum">{i + 1}</span>}
                        <span className="min-w-0 pt-0.5"><span className="block text-lead font-medium text-ink">{a}</span><span className="block text-ui text-muted-foreground">{b}</span>{show && <button type="button" className={cn(btn.secondary, "mt-2.5")} onClick={() => setHow(true)}>Show me how</button>}</span>
                      </li>
                    ))}
                  </ol>
                )}
                {!!made.warnings?.length && <p className={cn("rounded-xl px-4 py-3 text-ui text-ink-2", SOFT_WARN)}>{warningWords(made.warnings[0])}</p>}
              </div>
            )}
          </div>

          {step !== "goal" && (
            <footer className="shrink-0 border-t border-line bg-card px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-4">
              {problem && step !== "post" && <p role="status" className="mb-2.5 text-ui text-ink-2">{problem}</p>}
              <div className="flex gap-2.5">
                {step === "done" && made ? (
                  <><button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => { onClose(made.id); onMore(made); }}>All settings</button><button type="button" className={cn(btn.primary, "flex-1")} onClick={close}>Done</button></>
                ) : step === "check" ? (
                  <>
                    <button type="button" className={cn(btn.secondary, btn.tall)} disabled={create.isPending || !ready} onClick={() => save(false)}>{create.isPending && asOff ? "Saving" : "Save as off"}</button>
                    {stop ? <button key="how" type="button" className={cn(btn.primary, "flex-1")} onClick={() => setHow(true)}>Show me how</button>
                      : <button key="on" type="submit" className={cn(btn.primary, "flex-1")} disabled={create.isPending || !ready}>{create.isPending && !asOff ? "Saving" : "Turn it on"}</button>}
                  </>
                ) : <button key="next" type="submit" className={cn(btn.primary, "flex-1")} disabled={!ready}>{step === "post" && problem ? "Pick a post first" : "Next"}</button>}
              </div>
            </footer>
          )}
        </form>
        <MessageAccessSheet open={how} onClose={() => { setHow(false); setSeen(true); }} ig={ig} />
      </DialogContent>
    </Dialog>
  );
}
