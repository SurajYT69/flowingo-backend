"use client";
/* Comments: new ones the word lists stopped at. A person decides, one by one. Nothing is hidden by itself unless somebody turned that on. */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, ExternalLink, RotateCcw, Settings2, ShieldCheck } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { SOFT_WARN, useRetry } from "@/components/app/messages/hooks";
import { MobileTool } from "@/components/shell/mobile-bar";
import { Badge } from "@/components/ui/badge";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { SwitchTrack } from "@/components/ui/switch";
import { Segment } from "@/components/ui/tabs";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { moment } from "@/lib/format";
import { SAMPLE_SHIELD, sampleFlags, useFlags, usePostPictures, useShield, useShieldMutations, type CommentFlag, type FlagStatus, type ShieldSettings } from "@/lib/inbox";
import { useAccount, useCanEdit, useCanManage, useDemo, type ModerationResult } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** The strongest reason first: one is enough to decide. */
const WHY: [string, string][] = [["abuse_en", "Looks like abuse"], ["abuse_hi", "Looks like abuse"], ["gambling_crypto", "Looks like gambling"], ["spam_scam", "Looks like spam"], ["promo_links", "Looks like advertising"], ["external_link", "Has a link"]];
const whyOf = (cats: string[]) => WHY.find(([k]) => cats.includes(k))?.[1] || "Looks unusual";

/** A whole row that is the switch: name, one line of what it does, state. */
export function Switch({ on, onChange, label, sub, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-14 w-full items-center justify-between gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
      <span className="min-w-0"><span className="block text-lead font-medium text-ink">{label}</span>{sub && <span className="block text-ui text-muted-foreground">{sub}</span>}</span>
      <SwitchTrack on={on} />
    </button>
  );
}

export function CommentShield() {
  const demo = useDemo(), canEdit = useCanEdit(), { account } = useAccount(), ig = account?.ig_user_id;
  const [settings, setSettings] = useState(false), [past, setPast] = useState(false), retry = useRetry();
  const live = useFlags(ig, "suggested", !demo), shield = useShield(ig, !demo), m = useShieldMutations(ig);
  const flags = demo ? sampleFlags() : live.data?.flags, counts = demo ? {} : live.data?.counts || {};
  const s = demo ? SAMPLE_SHIELD : shield.data;
  const pictures = usePostPictures(demo ? undefined : ig, !!flags?.some((f) => f.caption));
  const decided = (counts.hidden || 0) + (counts.kept || 0);
  const act = (f: CommentFlag, action: "hide" | "keep") => m.decide.mutate({ id: f.id, action }, { onSuccess: (r) => {
    if (r.note) toast(r.note.replace(/\.$/, "")); else toast(action === "hide" ? "Hidden on Instagram" : "It stays visible", { undo: () => m.decide.mutate({ id: f.id, action: "undo" }) });
  } });
  const busy = m.decide.isPending ? m.decide.variables?.id : null;

  return (
    <>
      <MobileTool><button type="button" className={btn.icon} aria-label="Comment filter settings" onClick={() => setSettings(true)}><Settings2 className="text-ink" /></button></MobileTool>
      <div className={cn("mb-4 flex items-center justify-between gap-4", !flags?.length && "max-md:hidden")}>
        <p className="max-w-[60ch] text-ui text-muted-foreground">
          {!flags?.length ? "" : s && !s.enabled ? "These looked like spam or abuse. The filter is off now, so new comments are not checked" : s?.auto_hide ? "These look like spam or abuse. The clearest ones are hidden by themselves, the rest waits for you" : `These look like spam or abuse. Nothing is hidden until ${canEdit ? "you tap Hide" : "your team decides"}`}
        </p>
        <button type="button" className={cn(btn.secondary, "max-md:hidden")} onClick={() => setSettings(true)}><Settings2 />Comment filter</button>
      </div>

      {!demo && live.isError && !live.data ? <ErrorNote what="the comments to check" error={live.error} retrying={live.isFetching} onRetry={retry} /> : !flags ? (
        <div role="status" aria-label="Loading" className="grid gap-3 lg:grid-cols-2 lg:gap-5">{[0, 1].map((i) => <div key={i} className="h-35 rounded-2xl bg-soft" />)}</div>
      ) : (
        <>
          {!demo && live.isError && <ErrorNote bare what="new comments" error={live.error} retrying={live.isFetching} onRetry={() => live.refetch()} />}
          {!flags.length ? (
            <Empty title={s && !s.enabled ? "The filter is off" : "Nothing to check"} icon={ShieldCheck} action={s && !s.enabled && canEdit ? <button type="button" className={btn.primary} onClick={() => setSettings(true)}>Turn on the filter</button> : undefined}>
              {s && !s.enabled ? "Flowingo can look at new comments in Hindi, Hinglish and English and show you the ones that look like spam or abuse" : "New comments that look like spam or abuse show up here. Complaints like “this is a fraud” stay visible, so you can answer them"}
            </Empty>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2 lg:gap-5">
              <AnimatePresence initial={false}>
                {flags.map((f) => {
                  const post = pictures.byCaption(f.caption);
                  return (
                    <motion.li key={f.id} layout="position" exit={{ opacity: 0, transition: { duration: 0.16 } }} className="flex min-w-0 flex-col rounded-2xl bg-card p-4 shadow-xs ring-1 ring-line xl:p-5">
                      <Comment f={f} src={post?.thumb} kind={post?.kind} />
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3.5">
                        <Badge tone="warn" className={cn("rounded-md", SOFT_WARN)}>{whyOf(f.categories)}</Badge>
                        {canEdit && <span className="ml-auto flex gap-2"><button type="button" className={cn(btn.secondary, "max-[375px]:px-3")} disabled={demo || busy === f.id} onClick={() => act(f, "keep")}>Leave it</button><button type="button" className={cn(btn.primary, btn.sm, "max-[375px]:px-3")} disabled={demo || busy === f.id} onClick={() => act(f, "hide")}>Hide</button></span>}
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
          {flags.length > 0 && <p className="mt-4 text-ui text-muted-foreground">Complaints like “this is a fraud” stay visible. Answering them helps more than hiding them</p>}
          {decided > 0 && (
            <button type="button" onClick={() => setPast(true)} className="mt-3 flex min-h-16 w-full items-center gap-3.5 border-t border-line py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">What you decided</span><span className="block text-ui text-muted-foreground">{[counts.hidden && `${counts.hidden} hidden`, counts.kept && `${counts.kept} left visible`].filter(Boolean).join(", ")}</span></span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-ink" />
            </button>
          )}
        </>
      )}
      <Sheet open={settings} onClose={() => setSettings(false)} title="Comment filter" sub="Looks at new comments on your posts">{settings && <Settings s={s} loading={shield.isLoading} error={shield.error} retry={() => shield.refetch()} demo={demo} ig={ig} />}</Sheet>
      <Sheet open={past} onClose={() => setPast(false)} title="What you decided" sub="Take back any of them">{past && <Decided ig={ig} canEdit={canEdit} first={counts.hidden ? "hidden" : "kept"} />}</Sheet>
    </>
  );
}

function Comment({ f, src, kind, note }: { f: CommentFlag; src?: string | null; kind?: string; note?: string }) {
  return (
    <div className="flex items-start gap-3">
      <Thumb src={src} kind={kind} className="w-11" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-6 break-words text-body text-ink">{f.text}</p>
        <p className="mt-1 text-ui text-muted-foreground"><span className="break-all">{f.username ? "@" + f.username : "Someone"}</span>, <span className="tnum">{moment(f.created_at)}</span>{note && `, ${note}`}</p>
        {f.permalink ? <a href={f.permalink} target="_blank" rel="noreferrer" className="hit relative inline-flex max-w-full items-center gap-1.5 text-ui text-brand-ink underline-offset-4 hover:underline"><span className="truncate">{(!src && f.caption) || "Open the post"}</span><ExternalLink aria-hidden className="size-4 shrink-0" /></a> : !src && f.caption && <p className="truncate text-ui text-muted-foreground">On “{f.caption}”</p>}
      </div>
    </div>
  );
}

/** Hidden and left ones, each with the way back. */
function Decided({ ig, canEdit, first }: { ig?: string; canEdit: boolean; first: FlagStatus }) {
  const [status, setStatus] = useState<FlagStatus>(first);
  const live = useFlags(ig, status), m = useShieldMutations(ig), busy = m.decide.isPending ? m.decide.variables?.id : null;
  return (
    <div>
      <Segment<FlagStatus> value={status} onChange={setStatus} items={[{ value: "hidden", label: "Hidden" }, { value: "kept", label: "Left visible" }]} />
      {live.isError && !live.data ? <ErrorNote bare className="mt-3" what="these comments" error={live.error} retrying={live.isFetching} onRetry={() => live.refetch()} />
        : !live.data ? <div role="status" aria-label="Loading" className="mt-4 space-y-3">{[0, 1].map((i) => <div key={i} className="h-20 rounded-xl bg-soft" />)}</div>
        : !live.data.flags.length ? <p className="py-8 text-center text-body text-muted-foreground">{status === "hidden" ? "No hidden comments" : "No comments left visible"}</p>
        : <ul className="mt-2 divide-y divide-line">{live.data.flags.map((f) => (
            <li key={f.id} className="py-4"><Comment f={f} note={f.auto && f.status === "hidden" ? "hidden by itself" : undefined} />{canEdit && <button type="button" className={cn(btn.secondary, "ml-14 mt-3")} disabled={busy === f.id} onClick={() => m.decide.mutate({ id: f.id, action: "undo" }, { onSuccess: (r) => { if (r.status === "gone") toast("This comment is already deleted on Instagram"); } })}><RotateCcw />{status === "hidden" ? "Show it again" : "Check it again"}</button>}</li>
          ))}</ul>}
    </div>
  );
}

const STRENGTH: { k: ShieldSettings["strictness"]; label: string; sub: string }[] = [
  { k: "less", label: "Light", sub: "Only insults and clear spam" },
  { k: "usual", label: "Normal", sub: "Also gambling, advertising and Telegram links" },
  { k: "more", label: "Strong", sub: "Also every comment with a link" },
];

function Settings({ s, loading, error, retry, demo, ig }: { s?: ShieldSettings; loading: boolean; error: unknown; retry: () => void; demo: boolean; ig?: string }) {
  const m = useShieldMutations(ig), canManage = useCanManage();
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [res, setRes] = useState<ModerationResult | null>(null);
  if (!s) return error ? <ErrorNote bare what="the filter settings" error={error} onRetry={retry} retrying={loading} /> : <div role="status" aria-label="Loading" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-soft" />)}</div>;
  const off = demo || !canManage || m.save.isPending;
  const autoHide = async (v: boolean) => {
    if (!v || await confirmAsk({ title: "Hide clear spam and abuse by itself?", body: "Strong insults and known scam phrases are hidden on Instagram as soon as they arrive, without asking. You can take back each one here. Complaints are never hidden", confirm: "Turn on", danger: false })) m.save.mutate({ auto_hide: v });
  };
  const check = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { setRes(await call<ModerationResult>("/api/moderation/check", { method: "POST", body: { text, strictness: s.strictness } })); } catch (x) { toast(plainError(x)); } finally { setBusy(false); }
  };
  const hit = res?.action === "hide" || res?.flag;
  return (
    <div className="space-y-7">
      {!canManage && !demo && <p className="rounded-xl bg-soft p-3.5 text-ui text-ink-2">Only the owner, or someone who can manage your team, can change these settings</p>}
      <div className="divide-y divide-line [&>*]:rounded-none [&>*]:py-3">
        <Switch label="Check new comments" sub="Hindi, Hinglish and English" on={s.enabled} disabled={off} onChange={(v) => m.save.mutate({ enabled: v })} />
        <Switch label="Hide clear spam and abuse by itself" sub={s.auto_hide ? "On. Everything else still waits for you" : "Off. Nothing is hidden until you tap Hide"} on={s.auto_hide} disabled={off || !s.enabled} onChange={autoHide} />
      </div>
      <fieldset disabled={off || !s.enabled} className="disabled:opacity-60">
        <legend className="text-lead font-semibold tracking-[-0.012em] text-ink">How strong</legend>
        <div className="mt-2.5 space-y-2">
          {STRENGTH.map((x) => (
            <label key={x.k} className={cn("flex min-h-16 cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", s.strictness === x.k ? "border-brand/50 bg-brand-soft" : "border-line-strong bg-card hover:bg-soft")}>
              <input type="radio" name="strength" className="size-5 shrink-0 accent-(--brand)" checked={s.strictness === x.k} onChange={() => { m.save.mutate({ strictness: x.k }); setRes(null); }} />
              <span><span className="block text-body font-medium text-ink">{x.label}</span><span className="block text-ui text-muted-foreground">{x.sub}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <form onSubmit={check} className="border-t border-line pt-6">
        <label className="block text-lead font-semibold tracking-[-0.012em] text-ink">Try it on a text
          <span className="mt-0.5 block text-ui font-normal text-muted-foreground">Uses the strength above. Nothing is hidden or sent</span>
          <span className="mt-2.5 flex gap-2.5"><input className={cn(field, "font-normal")} value={text} onChange={(e) => { setText(e.target.value); setRes(null); }} placeholder="Paste a comment" /><button type="submit" className={cn(btn.secondary, btn.tall)} disabled={!text.trim() || busy}>{busy ? "Checking" : "Check"}</button></span>
        </label>
        <p aria-live="polite" className={cn("mt-3 text-body font-medium", hit ? "text-warn" : "text-good")}>{res && (hit ? `You would see it here. ${whyOf(res.categories)}` : res.categories.includes("complaint") ? "It stays visible. It reads like a complaint, so answer it" : "It stays visible")}</p>
      </form>
    </div>
  );
}
