"use client";
/* New rule, one question at a time: what for -> which post -> which word -> what they get -> check -> done. Everything else stays in the full editor. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, X } from "lucide-react";
import { MessageField } from "@/components/app/rule-editor";
import { PostTarget, targetBody, targetProblem, targetWords, type Target } from "@/components/app/post-target";
import { btn, field } from "@/components/ui/kit";
import { useRuleMutations, useTemplates, type Rule, type Template } from "@/lib/v2";
import { cn } from "@/lib/utils";

type Step = "goal" | "post" | "word" | "give" | "check" | "done";
type Made = Rule & { warnings?: string[] };
const GROUPS: [string, string][] = [["comment", "When someone comments"], ["dm", "When someone sends a DM"], ["story_reply", "When someone replies to your Story"], ["story_mention", "When someone mentions you in their Story"]];
const NEED: Record<string, [string, string]> = {
  link: ["Link to send", "yoursite.com/page"], price_link: ["Link to your price list", "yoursite.com/prices"],
  code: ["Discount code", "SAVE10"], freebie: ["What is the freebie called?", "Diet plan PDF"], brand: ["Brand name", "Your brand"],
};
const isLink = (n: string) => n.includes("link");
const url = (s: string) => (/^https?:\/\//i.test(s.trim()) ? s.trim() : `https://${s.trim()}`);
const okUrl = (s: string) => /^https?:\/\/[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(url(s));
const bytes = (s: string) => new TextEncoder().encode(s).length;

export function RuleWizard({ ig, askAccess, preview, onClose, onMore }: {
  ig?: string; askAccess: boolean; preview: (r: Rule) => React.ReactNode; onClose: () => void; onMore: (r: Rule) => void;
}) {
  const tpl = useTemplates();
  const { fromTemplate: create } = useRuleMutations();
  const [t, setT] = useState<Template | null>(null);
  const [step, setStep] = useState<Step>("goal");
  const [target, setTarget] = useState<Target>({ mode: "pick", ids: [] });
  const [words, setWords] = useState("");
  const [all, setAll] = useState(false);
  const [every, setEvery] = useState(false);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const [pub, setPub] = useState(true);
  const [made, setMade] = useState<Made | null>(null);
  const head = useRef<HTMLHeadingElement>(null);

  const rule = t?.rule;
  const isComment = rule?.trigger === "comment";
  const hasWords = isComment || rule?.trigger === "dm";
  const steps: Step[] = ["goal", ...(isComment ? ["post" as const] : []), ...(hasWords ? ["word" as const] : []), ...(t?.needs.length ? ["give" as const] : []), "check"];
  const at = steps.indexOf(step);
  const kws = words.split(/[,\n]+/).map((w) => w.trim()).filter(Boolean);
  const clean = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, isLink(k) && v.trim() ? url(v) : v.trim()]));
  const put = (s: string) => Object.entries(clean).reduce((a, [k, v]) => a.replaceAll(`{${k}}`, v), s);
  const text = msg ?? put(rule?.dm_text || "");

  const problem: string | null =
    step === "post" ? targetProblem(target)
    : step === "word" ? (!every && !kws.length ? "Type a word" : null)
    : step === "give" ? ((n) => (n ? (clean[n] ? "Check the link" : "Fill this in to go on") : null))(t?.needs.find((n) => !clean[n] || (isLink(n) && !okUrl(clean[n]))))
    : step === "check" ? (!text.trim() ? "Write the message" : bytes(text) > 1000 ? "The message is too long for Instagram" : null) : null;

  const dirty = !!t && step !== "done";
  const [leaving, setLeaving] = useState(false);
  const close = () => (dirty && !leaving ? setLeaving(true) : onClose());
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, []);
  const since = useRef(0);
  useEffect(() => { since.current = performance.now(); head.current?.focus(); }, [step]);

  const pick = (x: Template) => {
    if (x.key !== t?.key) { setWords((x.rule?.keywords || []).join(", ")); setEvery(false); setVars({}); setMsg(null); setGate(!!x.rule?.follow_gate); setPub(true); }
    setT(x);
    setStep(x.rule?.trigger === "comment" ? "post" : x.rule?.trigger === "dm" ? "word" : x.needs.length ? "give" : "check");
  };
  const save = (enabled: boolean) => t && create.mutate({
    key: t.key, ig, vars: clean, enabled, dm_text: text.trim(), follow_gate: gate,
    ...(hasWords ? { keywords: every ? [] : kws } : {}), ...(isComment ? { ...targetBody(target), ...(pub ? {} : { public_replies: [] }) } : {}),
  }, { onSuccess: (r) => { setMade(r as Made); setStep("done"); } });
  const next = (at0: number) => { if (problem) return; if (step === "check") { if (at0 - since.current > 600) save(true); /* a double tap on Next must not turn it on */ } else setStep(steps[at + 1]); };

  const TITLE: Record<Step, [string, string]> = {
    goal: ["What should it do?", "Pick one. You can change everything later"],
    post: ["Which post is it for?", "You can pick more than one"],
    word: [isComment ? "What should they comment?" : "What should they write?", "Put this word in your caption so people know"],
    give: ["What do they get?", "It goes to their inbox"],
    check: ["This is what they see", "Change anything that does not sound like you"],
    done: made?.enabled ? ["Your rule is on", "Test it once before you tell people about it"] : ["Your rule is saved", "It is off. Turn it on when you are ready"],
  };
  const sample = rule && t ? ({
    ...rule, id: 0, name: t.title, enabled: true, created_at: "", ig_user_id: ig || "", keywords: every ? [] : kws, dm_text: text, follow_gate: gate,
    ask_text: rule.ask_text ? put(rule.ask_text) : null, buttons: rule.buttons || [], public_replies: pub ? rule.public_replies || [] : [],
  } as Rule) : null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-ink/25 backdrop-blur-[2px] sm:place-items-center sm:p-4" onClick={close}>
      <div role="dialog" aria-modal aria-label="New rule" onClick={(e) => e.stopPropagation()}
        className={cn("flex max-h-[calc(100dvh-24px)] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-card shadow-2xl sm:rounded-2xl", step === "check" ? "sm:max-w-3xl" : "sm:max-w-xl")}>
        <header className="flex h-14 shrink-0 items-center gap-2 px-4 sm:px-6">
          {at > 0 && step !== "done" ? <button type="button" className={cn(btn.icon, "-ml-2")} aria-label="Back" onClick={() => setStep(steps[at - 1])}><ArrowLeft /></button> : null}
          <span className="flex-1 text-caption text-muted-foreground tnum">{step === "done" ? "New rule" : t && step !== "goal" ? `Step ${at + 1} of ${steps.length}` : "Step 1"}</span>
          <button type="button" className={cn(btn.icon, "-mr-2")} aria-label="Close" onClick={close}><X /></button>
        </header>
        <div aria-hidden className="h-0.5 shrink-0 bg-soft"><div className="h-full origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${step === "done" ? 1 : t ? (at + 1) / steps.length : 0.2})` }} /></div>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (step !== "goal" && step !== "done") next(e.timeStamp); }}>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <h2 ref={head} tabIndex={-1} className="text-h3 font-semibold tracking-[-0.01em] text-ink outline-none">{TITLE[step][0]}</h2>
            <p className="mt-1 text-ui text-muted-foreground">{TITLE[step][1]}</p>

            {step === "goal" && !ig && <p className="mt-6 text-ui text-ink-2">Connect an Instagram account first. <Link href="/settings/" className="font-medium text-brand-ink underline underline-offset-2">Open Settings</Link></p>}
            {step === "goal" && ig && (
              <div className="mt-6 space-y-6">
                {tpl.isLoading && <div className="h-64 rounded-xl bg-soft" />}
                {tpl.isError && <p className="text-ui text-bad">{(tpl.error as Error).message}</p>}
                {GROUPS.filter(([k]) => all || k === "comment").map(([k, label]) => {
                  const xs = (tpl.data || []).filter((x) => x.rule?.trigger === k);
                  return xs.length ? (
                    <section key={k}>
                      <h3 className="mb-1 text-caption font-medium text-muted-foreground">{label}</h3>
                      <ul className="divide-y divide-line">
                        {xs.map((x) => (
                          <li key={x.key}>
                            <button type="button" onClick={() => pick(x)} className="-mx-3 flex w-[calc(100%+24px)] items-center gap-3 rounded-lg px-3 py-2.5 text-left outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring">
                              <span className="min-w-0 flex-1"><span className="block text-ui font-medium text-ink">{x.title}</span><span className="block text-caption text-muted-foreground">{x.about}</span></span>
                              {x.key === t?.key && <Check className="size-4 text-brand" aria-label="Picked" />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null;
                })}
                {!all && !!tpl.data && <button type="button" className={cn(btn.secondary, "w-full")} onClick={() => setAll(true)}>Show rules for DMs and Stories</button>}
              </div>
            )}

            {step === "post" && <div className="mt-6"><PostTarget ig={ig} value={target} onChange={setTarget} bare /></div>}

            {step === "word" && (
              <div className="mt-6 space-y-4">
                <label className={cn("block text-ui text-ink-2", every && "opacity-50")}>Word
                  <input className={cn(field, "mt-1.5")} disabled={every} value={words} onChange={(e) => setWords(e.target.value)} placeholder="link" />
                  <span className="mt-1.5 block text-caption text-muted-foreground">Put a comma between words. Any one of them is enough, and capitals don&apos;t matter</span>
                </label>
                {isComment && <Toggle on={every} set={setEvery} label="Answer every comment" sub="Whatever they write, they get the message" />}
              </div>
            )}

            {step === "give" && (
              <div className="mt-6 space-y-4">
                {t?.needs.map((n) => (
                  <label key={n} className="block text-ui text-ink-2">{NEED[n]?.[0] || n}
                    <input className={cn(field, "mt-1.5")} inputMode={isLink(n) ? "url" : undefined} value={vars[n] || ""} placeholder={NEED[n]?.[1]} onChange={(e) => { setVars({ ...vars, [n]: e.target.value }); setMsg(null); }} />
                  </label>
                ))}
              </div>
            )}

            {step === "check" && sample && (
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                <div className="space-y-5">
                  <dl className="space-y-1.5 text-ui">
                    {isComment && <Row k="Post" v={target.mode === "next" ? "The next one you publish" : target.mode === "any" ? "Any post" : targetWords({ media_ids: target.ids })} />}
                    {hasWords && <Row k="Word" v={every ? "Every comment" : kws.join(", ")} />}
                    {t?.needs.map((n) => <Row key={n} k={isLink(n) ? "Link" : n === "code" ? "Code" : n === "brand" ? "Brand" : "Freebie"} v={clean[n]} />)}
                  </dl>
                  <div><div className="mb-1.5 text-ui text-ink-2">Message</div><MessageField value={text} onChange={setMsg} rows={3} /></div>
                  <Toggle on={gate} set={setGate} label="Only for followers" sub="Others are asked to follow you first" />
                  {isComment && <Toggle on={pub} set={setPub} label="Also reply under the comment" sub="So others see that it works" />}
                </div>
                <div className="cobalt-hero self-start rounded-2xl p-4">{preview(sample)}</div>
              </div>
            )}

            {step === "done" && made && (
              <div className="mt-6 space-y-5">
                {made.enabled && (
                  <ol className="space-y-4">
                    {[...(askAccess ? [["Let Flowingo send messages", "In the Instagram app: Settings, Messages, Connected tools, then turn on Allow access to messages"]] : []),
                      made.next_post_since ? ["Publish your next post", "The rule attaches to it within a few minutes"] : null,
                      ["Try it from another account", made.trigger === "comment" ? `Comment ${made.keywords[0] ? `"${made.keywords[0]}"` : "anything"} on the post. Your own account does not get a reply`
                        : made.trigger === "dm" ? `Send "${made.keywords[0]}" as a DM` : made.trigger === "story_reply" ? "Reply to your Story" : "Mention your account in a Story"],
                    ].filter((x): x is string[] => !!x).map(([a, b], i) => (
                      <li key={a} className="flex gap-3">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-caption font-medium text-brand-ink tnum">{i + 1}</span>
                        <span><span className="block text-ui font-medium text-ink">{a}</span><span className="block text-ui text-muted-foreground">{b}</span></span>
                      </li>
                    ))}
                  </ol>
                )}
                {!!made.warnings?.length && <p className="rounded-lg bg-soft px-3 py-2.5 text-ui text-ink-2">{made.warnings[0]}</p>}
              </div>
            )}
          </div>

          {step !== "goal" && (
            <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-6">
              {leaving && step !== "done" ? (
                <><span className="mr-auto text-ui text-ink-2">Leave without saving?</span><button type="button" className={btn.ghost} onClick={onClose}>Leave</button><button key="stay" type="button" className={btn.primary} onClick={(e) => { e.preventDefault(); setLeaving(false); }}>Keep going</button></>
              ) : step === "done" && made ? (
                <><button type="button" className={cn(btn.ghost, "mr-auto")} onClick={() => { onClose(); onMore(made); }}>More settings</button><button type="button" className={btn.primary} onClick={onClose}>Done</button></>
              ) : (
                <>
                  <span role="status" className="mr-auto text-caption text-muted-foreground">{problem}</span>
                  {step === "check" && <button type="button" className={btn.ghost} disabled={create.isPending || !!problem} onClick={() => save(false)}>Save as off</button>}
                  <button key="next" type="submit" className={btn.primary} disabled={create.isPending || !!problem}>{step !== "check" ? "Next" : create.isPending ? "Saving" : "Turn it on"}</button>
                </>
              )}
            </footer>
          )}
          {step === "goal" && leaving && (
            <footer className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-3 sm:px-6"><span className="mr-auto text-ui text-ink-2">Leave without saving?</span><button type="button" className={btn.ghost} onClick={onClose}>Leave</button><button key="stay" type="button" className={btn.primary} onClick={(e) => { e.preventDefault(); setLeaving(false); }}>Keep going</button></footer>
          )}
        </form>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v?: string }) {
  return <div className="flex gap-3"><dt className="w-14 shrink-0 text-muted-foreground">{k}</dt><dd className="min-w-0 flex-1 break-words text-ink">{v}</dd></div>;
}

function Toggle({ on, set, label, sub }: { on: boolean; set: (v: boolean) => void; label: string; sub: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex w-full items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="min-w-0 flex-1"><span className="block text-ui text-ink">{label}</span><span className="block text-caption text-muted-foreground">{sub}</span></span>
      <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-brand" : "bg-line-strong")}><span className={cn("absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform", on && "translate-x-4")} /></span>
    </button>
  );
}
