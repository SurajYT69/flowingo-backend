"use client";
/* The way to a first working auto-reply, in 4 steps. One step is open at a time and every tick comes from real data.
   Without an account it is the whole page. Later it stands on top of Home until everything is done or the customer hides it. */
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, Check, MessageCircle } from "lucide-react";
import { ConnectButton } from "@/components/app/connect";
import { MessageAccessSteps, OpenInstagram, useMessageAccess } from "@/components/app/message-access";
import { CheckBoth, connectReason, textButton } from "@/components/app/home/connect-help";
import { useWide } from "@/components/app/home/use-wide";
import { MobileBack } from "@/components/shell/mobile-bar";
import { Badge } from "@/components/ui/badge";
import { btn } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";
import { setDemo, useCanEdit, useRules, type IgAccount, type PlanList } from "@/lib/v2";
import { cn } from "@/lib/utils";

type Step = "connect" | "access" | "rule" | "plan";
const autoReply = <span className="whitespace-nowrap">auto-reply</span>;
const STEPS: { key: Step; title: React.ReactNode }[] = [
  { key: "connect", title: "Connect your Instagram" },
  { key: "access", title: "Let Flowingo answer messages" },
  { key: "rule", title: <>Make your first {autoReply}</> },
  { key: "plan", title: "Plan your first post" },
];
const Title = <span>Get your first {autoReply} running</span>;
const RULE = "/automations/?tab=rules&new=1", PLAN = "/planner/?new=1";

/* What this browser remembers about the list, per account: skip = message access later, hide = the customer put the list away, done = never ask again. */
type Memo = "" | "skip" | "hide" | "done";
const KEY = "fg_setup:", memos: Record<string, Memo> = {}, subs = new Set<() => void>();
const read = (ig: string): Memo => { try { return memos[ig] ?? ((localStorage.getItem(KEY + ig) || "") as Memo); } catch { return ""; } };
const keep = (ig: string, v: Memo) => { memos[ig] = v; try { localStorage.setItem(KEY + ig, v); } catch { /* storage may be blocked */ } subs.forEach((f) => f()); };

export function useSetup(account: IgAccount | undefined, plan: { data?: PlanList; isLoading: boolean }) {
  const ig = account?.ig_user_id || "", canEdit = useCanEdit();
  const memo = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => read(ig), () => "" as Memo);
  const over = !canEdit || memo === "hide" || memo === "done";
  const access = useMessageAccess(over ? undefined : ig || undefined), rules = useRules();
  const done: Record<Step, boolean> = { connect: !!account, access: access.state === "ok", rule: !!rules.data?.some((r) => r.ig_user_id === ig), plan: !!plan.data?.items.length };
  const known = !!access.state && !!rules.data && !!plan.data;
  // Message access that broke later is not a first step any more: it stands on the list of things to do.
  const finished = known && done.rule && done.plan && access.state !== "unknown";
  useEffect(() => { if (ig && !over && finished) keep(ig, "done"); }, [ig, over, finished]);
  return {
    done, over, skipped: memo === "skip",
    /** Steps are left and the customer still wants to see them. When an answer failed we cannot say what is left, so the list stays away. */
    show: !!account && !over && known && !finished,
    checking: !!account && !over && (access.loading || rules.isLoading || plan.isLoading),
    skip: () => keep(ig, "skip"),
    hide: () => { keep(ig, "hide"); toast("The first steps are hidden", { undo: () => keep(ig, memo) }); },
  };
}
export type Setup = ReturnType<typeof useSetup>;

const Num = ({ n, done, on }: { n: number; done: boolean; on: boolean }) => (
  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-caption font-medium tnum", done ? "bg-good/12 text-good" : on ? "bg-brand text-white" : "bg-soft text-ink-2")}>
    {done ? <Check className="size-4" strokeWidth={2.5} aria-label="Done" /> : n}
  </span>
);

/** What an open step says and its one button. */
function Body({ step, account, setup, error, quiet, wide }: { step: Step; account?: IgAccount; setup: Setup; error?: string; quiet?: boolean; wide: boolean }) {
  const main = cn(quiet ? cn(btn.secondary, btn.tall) : btn.primary, "max-md:w-full"), p = "text-ui text-muted-foreground md:text-body md:text-ink-2";
  if (step === "connect") {
    return (
      <>
        {error
          ? <p role="alert" className="rounded-xl bg-warn/6 px-3.5 py-3 text-ui text-warn md:text-body">{connectReason(error)} Check this, then try again</p>
          : <p className={p}>Instagram business accounts are managed through Facebook, so you log in there. Flowingo never posts without you</p>}
        <div className="mb-1.5 mt-4 md:mb-3"><CheckBoth from="home" after={!!error} /></div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><ConnectButton from="home" className="max-md:w-full">{error ? "Try again" : "Connect Instagram"}</ConnectButton>{wide && <SampleButton />}</div>
      </>
    );
  }
  if (step === "access") {
    const later = <button type="button" className={cn(textButton, "max-md:w-full max-md:justify-center")} onClick={setup.skip}>Skip for now</button>;
    if (!wide) {
      return (
        <>
          <p className={p}>Instagram keeps this off until you turn it on. It takes a minute in the Instagram app</p>
          <button type="button" className={cn(main, "mt-4")} onClick={() => window.history.pushState(null, "", "/?step=access")}>Show me how</button>
          {!setup.skipped && later}
        </>
      );
    }
    return (
      <>
        <p className={p}>Instagram keeps this off until you turn it on</p>
        <MessageAccessSteps wide ig={account?.ig_user_id} username={account?.username} className="mt-4">
          <div className="flex flex-wrap items-center gap-4"><OpenInstagram quiet={quiet} />{!setup.skipped && later}</div>
        </MessageAccessSteps>
      </>
    );
  }
  return step === "rule" ? (
    <>
      <p className={p}>Someone comments a word like “link” and gets your message by itself. A guide asks you 4 short questions</p>
      <Link href={RULE} className={cn(main, "mt-4")}><MessageCircle aria-hidden />New auto-reply</Link>
    </>
  ) : (
    <>
      <p className={p}>Say what it is about and pick a day. You post it on Instagram yourself, Flowingo keeps the plan</p>
      <Link href={PLAN} className={cn(main, "mt-4")}><CalendarPlus aria-hidden />Plan a post</Link>
    </>
  );
}

const SampleButton = ({ className }: { className?: string }) => <button type="button" className={cn(textButton, className)} onClick={() => { setDemo(true); window.scrollTo(0, 0); }}>Look around with sample data</button>;

function StepList({ setup, account, error, quiet }: { setup: Setup; account?: IgAccount; error?: string; quiet?: boolean }) {
  const wide = useWide(), [picked, pick] = useState<Step | null>(null);
  const left = STEPS.map((s) => s.key).filter((k) => !setup.done[k]);
  const open = picked && left.includes(picked) ? picked : left.find((k) => !(k === "access" && setup.skipped)) || left[0], at = STEPS.findIndex((s) => s.key === open);
  if (at < 0) return null;
  const title = <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">{STEPS[at].title}</h2>;
  const body = <Body step={open} account={account} setup={setup} error={error} quiet={quiet} wide={wide} />;
  const row = (s: (typeof STEPS)[number], i: number) => {
    const on = s.key === open, done = setup.done[s.key], cls = cn("flex w-full items-center gap-3 py-3 text-left text-body", account || wide ? "min-h-16" : "min-h-14");
    const words = <><Num n={i + 1} done={done} on={on} /><span className={on ? "font-medium text-ink" : "text-muted-foreground"}>{s.title}</span></>;
    // Before an account is connected the other steps lead nowhere, and a finished step has nothing left to open.
    return <li key={s.key}>{done || !account || on ? <span aria-current={on ? "step" : undefined} className={cls}>{words}</span> : <button type="button" onClick={() => pick(s.key)} className={cn(cls, "rounded-lg outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring")}>{words}</button>}</li>;
  };
  const card = "card-surface rounded-2xl";
  if (wide) {
    return (
      <div className="grid grid-cols-[232px_minmax(0,1fr)] gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-6">
        <ol className={cn(card, "self-start divide-y divide-line px-4 py-1", !account && "lg:self-stretch")}>{STEPS.map(row)}</ol>
        <section className={cn(card, "p-5 lg:px-8 lg:py-7")}>{title}<div className="mt-2">{body}</div></section>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {at > 0 && <ol className={cn(card, "divide-y divide-line px-4")}>{STEPS.slice(0, at).map(row)}</ol>}
      <section className={cn(card, "p-4")}><div className="mb-2.5 flex items-center gap-3"><Num n={at + 1} done={false} on />{title}</div>{body}</section>
      {at < STEPS.length - 1 && <ol start={at + 2} className={cn(card, "divide-y divide-line px-4")}>{STEPS.slice(at + 1).map((s, i) => row(s, at + 1 + i))}</ol>}
    </div>
  );
}

function Progress({ done }: { done: Record<Step, boolean> }) {
  const n = STEPS.filter((s) => done[s.key]).length, at = STEPS.findIndex((s) => !done[s.key]);
  return (
    <div role="img" aria-label={`${n} of ${STEPS.length} steps done`} className="flex gap-1.5">
      {STEPS.map((s, i) => <span key={s.key} className="h-2 flex-1 overflow-hidden rounded-full bg-ink/8"><span className={cn("block h-full rounded-full bg-brand", done[s.key] ? "w-full" : i === at ? "w-[45%]" : "w-0")} /></span>)}
    </div>
  );
}

const never = () => () => {};
/** There is no account to show in the phone's top row yet, so our name stands there. */
function FirstTop() {
  const el = useSyncExternalStore(never, () => document.getElementById("fg-mobile-top"), () => null);
  return el && createPortal(<><img src="/brand/flowingo-symbol-small.svg" alt="Flowingo" width={28} height={28} className="size-7" /><span className="text-ui text-muted-foreground">Set up</span></>, el);
}

/** First visit: this list is the whole page. */
export function FirstRun({ setup, error }: { setup: Setup; error?: string }) {
  return (
    <div className="mx-auto max-w-[960px]">
      <FirstTop />
      <PageHeader title={Title} sub="4 short steps, about 5 minutes" className="mb-4! md:mb-5!" />
      <div className="mb-4 md:hidden"><Progress done={setup.done} /></div>
      <StepList setup={setup} error={error} />
      <div className="mt-1.5 text-center md:hidden"><SampleButton /></div>
    </div>
  );
}

/** An account is connected and steps are left: the same list on top of Home. `quiet` = something more urgent has the blue card. */
export function SetupChecklist({ setup, account, quiet }: { setup: Setup; account: IgAccount; quiet?: boolean }) {
  const n = STEPS.filter((s) => setup.done[s.key]).length;
  return (
    <section aria-label="First steps">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0"><h2 className="text-title font-semibold tracking-[-0.015em] text-ink">{Title}</h2><p className="text-ui text-muted-foreground tnum">{n} of {STEPS.length} steps done</p></div>
        <button type="button" className={cn(btn.ghost, "-mr-2")} aria-label="Hide these steps" onClick={setup.hide}>Hide</button>
      </div>
      <div className="mb-3 md:hidden"><Progress done={setup.done} /></div>
      <StepList setup={setup} account={account} quiet={quiet} />
    </section>
  );
}

/** Step 2 fills a phone screen: the path in Instagram, and our own look if it is on. The customer lands here straight from the Facebook login, unless it was on already. */
export function AccessStep({ setup, account }: { setup: Setup; account: IgAccount }) {
  const ok = useMessageAccess(account.ig_user_id, true).state === "ok";
  const next = !setup.done.rule ? { href: RULE, label: "Next: make an auto-reply" } : !setup.done.plan ? { href: PLAN, label: "Next: plan a post" } : { href: "/", label: "Go to Home" };
  return (
    <div>
      <MobileBack href="/" label="Step 2 of 4"><Badge tone="good" className="rounded-md">Instagram connected</Badge></MobileBack>
      <PageHeader title="Let Flowingo answer messages" sub="Instagram keeps this off until you turn it on" className="mb-4!" />
      <MessageAccessSteps ig={account.ig_user_id} username={account.username}>
        {ok ? <Link href={next.href} className={cn(btn.primary, "w-full")}>{next.label}</Link> : <div>
          <OpenInstagram className="w-full" />
          <Link href="/" onClick={setup.skip} className={cn(textButton, "mt-1 w-full justify-center")}>Skip for now</Link>
        </div>}
      </MessageAccessSteps>
    </div>
  );
}

export const SetupSkeleton = () => <div role="status" aria-label="Checking your setup" className="h-72 rounded-2xl bg-soft md:h-56" />;
