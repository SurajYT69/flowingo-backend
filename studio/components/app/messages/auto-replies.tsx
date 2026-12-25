"use client";
/* Auto-replies. Each one reads as a sentence, says what it sends and how much it sent, and has its switch.
   Phones and tablets: a list, one tap opens one auto-reply. Laptops: list and auto-reply side by side. */
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarClock, ChevronRight, CircleDashed, Ellipsis, FlaskConical, History, Images, MessageCircle, PanelBottom, Pencil, Plus, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { ConnectButton } from "@/components/app/connect";
import { OlderComments, TryOut } from "@/components/app/messages/actions";
import { SOFT_BAD, SOFT_WARN, useMedia, useRetry, useWide } from "@/components/app/messages/hooks";
import { ReplyPreview } from "@/components/app/messages/preview";
import { failedToday, useAccountHealth } from "@/components/app/messages/sending-status";
import { quote, sendsWords, whenWords, whereWords } from "@/components/app/messages/words";
import { HowFar } from "@/components/app/rule-funnel";
import { RuleEditor } from "@/components/app/rule-editor";
import { MobileBack } from "@/components/shell/mobile-bar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { Switch } from "@/components/ui/switch";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { demoLog, demoRules, demoRulesStats } from "@/lib/demo";
import { compact, istDay, moment } from "@/lib/format";
import { usePostPictures, useRuleActions } from "@/lib/inbox";
import { useAccount, useCanEdit, useDemo, useDmLog, useRules, useRulesStats, type LogRow, type RewindPreview, type Rule, type RuleStats } from "@/lib/v2";
import { cn } from "@/lib/utils";

const LIST = "/automations/?tab=rules";
const messagesOf = (s?: RuleStats) => (s ? (s.messages ?? s.dms + s.private_replies) : 0);

/* ---------- the list as it was last loaded, for the day it does not load ---------- */
const KEY = "fg_c_autoreplies";
interface Last { at: number; rules: Rule[] }
const readLast = (): Last | null => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };

export function AutoReplies({ picked, onPick, onNew, onFix, onMenu, onStatus }: { picked: number | null; onPick: (id: number | null) => void; onNew?: () => void; onFix: () => void; onMenu: () => void; onStatus: () => void }) {
  const demo = useDemo(), canEdit = useCanEdit(), wide = useWide();
  const { account } = useAccount(), ig = demo ? undefined : account?.ig_user_id;
  const rules = useRules(), stats = useRulesStats(ig, "all"), actions = useRuleActions(), retry = useRetry();
  const [edit, setEdit] = useState<Rule | null>(null);
  const list = demo ? demoRules : rules.data?.filter((r) => r.ig_user_id === account?.ig_user_id);
  const pictures = usePostPictures(ig, !!list?.some((r) => r.media_ids?.length));
  const by = new Map((demo ? demoRulesStats : stats.data || []).map((s) => [s.rule_id, s]));
  // Per auto-reply: what did not go out in the last 24 hours. The all-time number stands under More numbers.
  const log = useDmLog(), [since] = useState(() => Date.now() - 864e5), failedOf = new Map<number, number>();
  for (const x of demo ? [] : log.data || []) if (x.status === "failed" && x.automation_id && +new Date(x.at) > since) failedOf.set(x.automation_id, (failedOf.get(x.automation_id) || 0) + 1);
  const { data, dataUpdatedAt } = rules;
  useEffect(() => { if (data) try { localStorage.setItem(KEY, JSON.stringify({ at: dataUpdatedAt, rules: data })); } catch { /* full or blocked */ } }, [data, dataUpdatedAt]);

  if (!list) {
    if (!rules.isError) return <div role="status" aria-label="Loading" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"><div className="space-y-2.5">{[0, 1, 2].map((i) => <div key={i} className="h-29 rounded-2xl bg-soft" />)}</div><div className="h-88 rounded-2xl bg-soft max-lg:hidden" /></div>;
    return <Failed error={rules.error} retrying={rules.isFetching} onRetry={retry} ig={account?.ig_user_id} />;
  }
  if (!list.length) {
    return (
      <div className="space-y-3">
        {!demo && <Trouble onFix={onFix} onStatus={onStatus} />}
        <Empty title="Let Flowingo answer for you" icon={MessageCircle} action={onNew && <button type="button" className={btn.primary} onClick={onNew}><Plus />New auto-reply</button>}>
          Someone comments a word under your post, and your link goes to their inbox. Day and night, also when you are busy
        </Empty>
        <MenuRow onMenu={onMenu} />
      </div>
    );
  }

  const cur = list.find((r) => r.id === picked) || (wide ? list.find((r) => r.enabled) || list[0] : null);
  const toggle = (r: Rule, enabled: boolean) => actions.toggle.mutate({ id: r.id, enabled }, { onSuccess: () => { if (!enabled) toast("It is off now", { undo: () => actions.toggle.mutate({ id: r.id, enabled: true }) }); } });
  const remove = async (r: Rule) => {
    if (await confirmAsk({ title: "Delete this auto-reply?", body: `${whenWords(r)}. ${r.enabled ? "It is on now, so people who write after this get no answer. To stop it for a while, switch it off instead" : "Messages it already sent stay in the sending status"}`, confirm: "Delete" }))
      actions.remove.mutate(r.id, { onSuccess: () => onPick(null) });
  };
  const onSwitch = (r: Rule, className?: string) => canEdit
    ? <Switch on={r.enabled} disabled={demo} label={`Auto-reply: ${whenWords(r)}`} onChange={(v) => toggle(r, v)} className={className} />
    : <Badge tone={r.enabled ? "good" : "neutral"} className="mt-0.5">{r.enabled ? "On" : "Off"}</Badge>;

  return (
    <>
      {!!cur && !wide && <span className="sr-only" role="status">One auto-reply is open</span>}
      <div className={cn("space-y-3 lg:space-y-4", cur && !wide && "hidden")}>
        {!demo && rules.isError && <ErrorNote bare what="your auto-replies again" error={rules.error} retrying={rules.isFetching} onRetry={retry} />}
        <Trouble onFix={onFix} onStatus={onStatus} />
      </div>
      <div className={cn("mt-3 grid gap-5 lg:mt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]")}>
        <section aria-label="Your auto-replies" className={cn("min-w-0 lg:rounded-2xl lg:bg-card lg:px-2 lg:py-1 lg:shadow-xs lg:ring-1 lg:ring-line", cur && !wide && "hidden")}>
          <ul className="space-y-2.5 lg:space-y-0.5">
            {list.map((r) => {
              const on = wide && cur?.id === r.id, s = by.get(r.id), n = messagesOf(s), post = pictures.byId(r.media_ids), failed = failedOf.get(r.id);
              // Where it answers when it is not everywhere, and its own name when nothing else tells two apart.
              const same = (x: Rule) => whenWords(x) + sendsWords(x) + whereWords(x), twin = list.some((x) => x.id !== r.id && same(x) === same(r));
              const where = [r.media_ids?.length || r.next_post_since ? whereWords(r) : "", twin ? quote(r.name) : ""].filter(Boolean).join(", ");
              return (
                <li key={r.id} className={cn("relative flex items-start gap-3 rounded-2xl bg-card p-4 shadow-xs ring-1 ring-line transition-colors lg:rounded-xl lg:px-3 lg:shadow-none lg:ring-0", on ? "lg:bg-brand-soft" : "hover:bg-soft/60 lg:bg-transparent")}>
                  <Sign rule={r} src={post?.thumb} kind={post?.kind} />
                  <div className="min-w-0 flex-1">
                    <button type="button" aria-current={on || undefined} onClick={() => onPick(r.id)} className={cn("text-left text-lead font-medium tracking-[-0.012em] outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:shadow-[0_0_0_2px_var(--ring)] lg:after:rounded-xl", r.enabled ? "text-ink" : "text-ink-2")}>{whenWords(r)}</button>
                    <p className="line-clamp-2 text-ui text-muted-foreground">{where && `${where}. `}{sendsWords(r)}</p>
                    <p className="mt-1 text-ui text-ink tnum">
                      {r.next_post_since ? "Waits for your next post"
                        : !demo && stats.isLoading ? <span className="inline-block h-4 w-28 rounded bg-soft align-middle" />
                        : !demo && stats.isError ? <span className="text-muted-foreground">How many it sent did not load</span>
                        : n ? <>{compact(n)} sent{!!s?.leads && <span className="text-muted-foreground">, {compact(s.leads)} {s.leads === 1 ? "contact" : "contacts"}</span>}</> : <span className="text-muted-foreground">Nothing sent yet</span>}
                      {!!failed && <span className="text-bad">, {compact(failed)} did not go out</span>}
                    </p>
                  </div>
                  {onSwitch(r, "relative -my-1.5")}
                </li>
              );
            })}
          </ul>
          <div className="lg:mx-3 lg:border-t lg:border-line"><MenuRow onMenu={onMenu} /></div>
        </section>
        {cur && <One key={cur.id} rule={cur} stats={by.get(cur.id)} wide={wide} demo={demo} canEdit={canEdit} sw={onSwitch(cur)} onBack={() => onPick(null)} onEdit={() => setEdit(cur)} onDelete={() => remove(cur)} onFix={onFix} />}
      </div>
      {edit && <RuleEditor key={edit.id} rule={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

/** The picture of the post it answers on. Without one post, a quiet sign of where it listens. */
function Sign({ rule: r, src, kind }: { rule: Rule; src?: string | null; kind?: string }) {
  if (src) return <Thumb src={src} kind={kind} className="w-12" />;
  const Icon = r.trigger === "dm" ? MessageCircle : r.trigger !== "comment" ? CircleDashed : r.next_post_since ? CalendarClock : Images;
  return <span aria-hidden className="grid aspect-[4/5] w-12 shrink-0 place-items-center rounded-lg bg-soft text-muted-foreground ring-1 ring-line"><Icon className="size-5.5" strokeWidth={1.75} /></span>;
}

function MenuRow({ onMenu }: { onMenu: () => void }) {
  return (
    <button type="button" onClick={onMenu} className="flex min-h-16 w-full items-center gap-3.5 rounded-xl px-1 py-3 text-left outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring lg:px-0 lg:hover:bg-transparent">
      <PanelBottom aria-hidden className="size-5.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <span className="min-w-0 flex-1"><span className="block text-lead font-medium tracking-[-0.012em] text-ink">Chat menu and starter questions</span><span className="block text-ui text-muted-foreground">What people see when they open a chat<span className="max-lg:hidden"> with you</span></span></span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink" />
    </button>
  );
}

/** One note, the most urgent one: signed out, paused, or blocked by the switch in the Instagram app. */
function Trouble({ onFix, onStatus }: { onFix: () => void; onStatus: () => void }) {
  const { h, access } = useAccountHealth();
  if (!h) return null;
  const box = cn("flex items-center gap-3 rounded-2xl p-4 lg:px-5", SOFT_BAD), title = "text-lead font-medium tracking-[-0.012em] text-bad", sub = "text-ui text-ink-2";
  if (h.status !== "active" || h.checks?.token_active === false) {
    return <div role="alert" className={cn(box, "flex-wrap")}><div className="min-w-0 flex-1 basis-60"><p className={title}>Instagram has signed Flowingo out</p><p className={sub}>No reply goes out until you connect the account again</p></div><ConnectButton from="settings" kind="secondary">Connect again</ConnectButton></div>;
  }
  if (h.paused_until) {
    return <button type="button" onClick={onStatus} className={cn(box, "w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring")}><span className="min-w-0 flex-1"><span className={cn("block", title)}>Instagram has paused your replies</span><span className={cn("block", sub)}>Until {moment(h.paused_until)}. They start again by themselves</span></span><ChevronRight aria-hidden className="size-5.5 shrink-0 text-ink" /></button>;
  }
  if (access !== "blocked") return null;
  const n = failedToday(h), calm = !n && !h.rules; // nobody was refused and nothing is on: a first step, not an alarm
  const box2 = cn(box, calm && SOFT_WARN), title2 = cn(title, calm && "text-warn"), what = n ? "Instagram is blocking your replies" : "Message access is off";
  return (
    <>
      <button type="button" onClick={onFix} className={cn(box2, "w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden")}>
        <span className="min-w-0 flex-1"><span className={cn("block", title2)}>{what}</span><span className={cn("block", sub)}>{n ? `${compact(n)} did not go out in 24 hours. See the fix` : "No auto-reply goes out until you turn it on"}</span></span>
        <ChevronRight aria-hidden className="size-5.5 shrink-0 text-ink" />
      </button>
      <div role="alert" className={cn(box2, "max-lg:hidden")}>
        <div className="min-w-0 flex-1"><p className={title2}>{what}</p><p className={sub}>{n ? `${compact(n)} ${n === 1 ? "reply" : "replies"} did not go out in the last 24 hours. Turn on message access in Instagram, it takes a minute` : "No auto-reply goes out until you turn it on in Instagram. It takes a minute"}</p></div>
        <button type="button" className={btn.secondary} onClick={onFix}>Show me how</button>
      </div>
    </>
  );
}

/** Loading failed: say so, and show the last list with its time, faded, so nobody thinks everything is gone. */
function Failed({ error, retrying, onRetry, ig }: { error: unknown; retrying: boolean; onRetry: () => void; ig?: string }) {
  const [last] = useState(readLast);
  const list = last?.rules.filter((r) => r.ig_user_id === ig) || [];
  return (
    <div>
      <ErrorNote what="your auto-replies" error={error} retrying={retrying} onRetry={onRetry} />
      {!!last && list.length > 0 && (
        <>
          <p className="mb-2 mt-5 text-ui text-muted-foreground">Last loaded {istDay(last.at) === istDay() && "at "}{moment(new Date(last.at).toISOString())}</p>
          <ul className="card-surface divide-y divide-line px-4 opacity-60">
            {list.map((r) => <li key={r.id} className="flex items-center gap-3 py-3.5"><Sign rule={r} /><div className="min-w-0"><p className="text-lead font-medium text-ink">{whenWords(r)}</p><p className="text-ui text-muted-foreground">Was {r.enabled ? "on" : "off"}</p></div></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

function One({ rule: r, stats, wide, demo, canEdit, sw, onBack, onEdit, onDelete, onFix }: { rule: Rule; stats?: RuleStats; wide: boolean; demo: boolean; canEdit: boolean; sw: React.ReactNode; onBack: () => void; onEdit: () => void; onDelete: () => void; onFix: () => void }) {
  const { older } = useRuleActions(), { access } = useAccountHealth();
  const [tryOut, setTryOut] = useState(false), [found, setFound] = useState<RewindPreview | null>(null);
  const can = canEdit && !demo, Title = useMedia("(max-width: 767px)") ? "h1" : "h2"; // on phones this is the page's own title
  const where = [whereWords(r), r.follow_gate && "only for followers"].filter(Boolean).join(", ");
  const dots = (cls: string) => can && (
    <DropdownMenu>
      <DropdownMenuTrigger className={cls} aria-label="More for this auto-reply"><Ellipsis /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {r.trigger === "comment" && !r.next_post_since && <DropdownMenuItem disabled={older.isPending} onClick={() => older.mutate({ id: r.id, dry_run: true }, { onSuccess: setFound })}><History />Reply to older comments</DropdownMenuItem>}
        <DropdownMenuItem onClick={() => setTryOut(true)}><FlaskConical />Try it out</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}><Trash2 />Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  useEffect(() => { if (!wide) scrollTo({ top: 0 }); }, [wide]);
  return (
    <section aria-label={whenWords(r)} className="min-w-0 space-y-4 lg:sticky lg:top-3 lg:-m-3 lg:max-h-[calc(100dvh-24px)] lg:self-start lg:overflow-y-auto lg:p-3">
      {!wide && (
        <>
          {/* The arrow goes back like the phone's own back button does, so the two never disagree. */}
          <div className="contents" onClickCapture={(e) => { if ((e.target as Element).closest("a")) { e.preventDefault(); onBack(); } }}><MobileBack href={LIST} label="Auto-reply">{dots(btn.icon)}</MobileBack></div>
          <div className="flex items-center justify-between max-md:hidden"><button type="button" className={cn(btn.ghost, "-ml-3")} onClick={onBack}><ArrowLeft />All auto-replies</button>{dots(cn(btn.secondary, "w-11 px-0"))}</div>
          <div className="flex items-start justify-between gap-4 max-md:-mt-1">
            <div className="min-w-0"><Title className="text-head font-semibold tracking-[-0.03em] text-wrap text-ink">{whenWords(r)}</Title><p className="mt-1 text-ui text-muted-foreground">{where}</p></div>
            {sw}
          </div>
        </>
      )}
      <div className="cobalt-hero rounded-2xl p-5 lg:px-6">
        {wide && (
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="min-w-0"><h2 className="text-title font-semibold text-white">{whenWords(r)}</h2><p className="text-ui text-white/85">{where}</p></div>
            {can && <div className="flex shrink-0 gap-2"><button type="button" className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-4 text-body font-medium text-brand-ink outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/70" onClick={onEdit}><Pencil aria-hidden className="size-4.5" />Edit</button>{dots("grid size-11 place-items-center rounded-lg bg-white/14 text-white outline-none transition-colors hover:bg-white/22 focus-visible:ring-2 focus-visible:ring-white/70 [&_svg]:size-5")}</div>}
          </div>
        )}
        <ReplyPreview rule={r} />
      </div>
      <div className="lg:card-surface lg:p-5">
        <HowFar id={r.id} demo={demo} />
        {!wide && can && <button type="button" className={cn(btn.secondary, btn.tall, "mt-3 w-full")} onClick={onEdit}><Pencil />Edit</button>}
        <Numbers rule={r} stats={stats} demo={demo} />
      </div>
      {tryOut && <TryOut rule={r} onClose={() => setTryOut(false)} />}
      {found && <OlderComments found={found} blocked={access === "blocked"} onFix={() => { setFound(null); onFix(); }} onClose={() => setFound(null)} />}
    </section>
  );
}

/** Messages per day of the last 14 days, from the log. Only when the log reaches back that far, so a short log never looks like quiet days. */
function perDay(rows: LogRow[], id: number, now: number) {
  if (rows.length >= 200 && Math.min(...rows.map((r) => +new Date(r.at))) > now - 14 * 864e5) return null;
  const today = new Date(now).setHours(0, 0, 0, 0), days = Array<number>(14).fill(0);
  for (const r of rows) {
    const d = Math.round((today - new Date(r.at).setHours(0, 0, 0, 0)) / 864e5);
    if (r.automation_id === id && r.status === "sent" && r.kind !== "public_reply" && d >= 0 && d < 14) days[13 - d]++;
  }
  return days.some(Boolean) ? days : null;
}

function Numbers({ rule, stats: s, demo }: { rule: Rule; stats?: RuleStats; demo: boolean }) {
  const log = useDmLog(), [now] = useState(() => Date.now());
  const days = perDay(demo ? demoLog() : log.data || [], rule.id, now), max = Math.max(1, ...(days || []));
  if (!s) return null;
  const rows: [string, number][] = [...(rule.trigger === "comment" ? [["Replies under the comment", s.public_replies], ["First messages", s.private_replies], ["Messages after that", s.dms]] as [string, number][] : [["Messages", s.dms] as [string, number]]), ["Did not go out", s.failed]];
  return (
    <details className="group mt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-ui font-medium text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">More numbers<ChevronRight aria-hidden className="size-4.5 transition-transform group-open:rotate-90" /></summary>
      <dl className="divide-y divide-line border-t border-line">{rows.map(([l, v]) => <div key={l} className="flex items-center justify-between gap-3 py-2.5 text-ui"><dt className="text-ink-2">{l}</dt><dd className={cn("font-medium tnum", l === "Did not go out" && v ? "text-bad" : "text-ink")}>{compact(v)}</dd></div>)}</dl>
      {days && <div className="border-t border-line pt-3"><p className="text-ui text-ink-2">Sent per day, last 14 days</p><div role="img" aria-label={`Sent per day, oldest first: ${days.join(", ")}`} className="mt-2 flex h-14 items-end gap-1">{days.map((v, i) => <span key={i} className={cn("flex-1 rounded-t-sm", v ? "bg-brand" : "bg-line-strong")} style={{ height: v ? `${Math.max(10, (v / max) * 100)}%` : 2 }} />)}</div></div>}
    </details>
  );
}
