"use client";
/* Comments tab: new comments the word lists stopped at. A person decides; auto-hide is a separate switch, off by default. */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ExternalLink, EyeOff, RotateCcw, ShieldCheck } from "lucide-react";
import { useAccount, useDemo } from "@/lib/v2";
import { SAMPLE_SHIELD, sampleFlags, useFlags, useShield, useShieldMutations, type CommentFlag, type FlagStatus, type ShieldSettings } from "@/lib/inbox";
import { btn, Card, ErrorNote, field } from "@/components/ui/kit";
import { Segment } from "@/components/ui/tabs";
import { confirmAsk } from "@/components/app/ask";
import { cn } from "@/lib/utils";

const WHY: Record<string, string> = { spam_scam: "Spam", gambling_crypto: "Gambling or crypto", external_link: "Link", promo_links: "Promotion", abuse_en: "Abuse", abuse_hi: "Abuse" };
const NONE: Record<FlagStatus, string> = { suggested: "Nothing to check. New comments that look like abuse or spam show up here.", hidden: "No hidden comments", kept: "No comments marked as fine" };

export function Switch({ on, onChange, label, sub, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div><p className="text-ui font-medium text-ink">{label}</p>{sub && <p className="mt-0.5 text-caption leading-snug text-muted-foreground">{sub}</p>}</div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={cn("relative h-6 w-10 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", on ? "bg-brand" : "bg-line-strong")}>
        <span className={cn("absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200", on && "translate-x-4")} />
      </button>
    </div>
  );
}

export function CommentShield() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = account?.ig_user_id;
  const [status, setStatus] = useState<FlagStatus>("suggested");
  const live = useFlags(ig, status, !demo);
  const shield = useShield(ig, !demo);
  const m = useShieldMutations(ig);
  const flags = demo ? (status === "suggested" ? sampleFlags() : []) : live.data?.flags;
  const counts: Partial<Record<FlagStatus, number>> = demo ? { suggested: 2 } : live.data?.counts || {};
  const s: ShieldSettings | undefined = demo ? SAMPLE_SHIELD : shield.data;
  const busy = m.decide.isPending ? m.decide.variables?.id : null;
  const act = (id: number, action: "hide" | "keep" | "undo") => m.decide.mutate({ id, action });

  const autoHide = async (v: boolean) => {
    if (!v || await confirmAsk({ title: "Hide clear abuse and spam on its own?", body: "Strong abuse and known scam phrases are hidden on Instagram as soon as they arrive, without asking. You can undo each one here. Complaints are never hidden.", confirm: "Turn on" })) m.save.mutate({ auto_hide: v });
  };

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <section className="card-surface min-w-0 overflow-hidden lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
          <h2 className="text-body font-semibold tracking-[-0.01em] text-ink">{{ suggested: "Suggested to hide", hidden: "Hidden on Instagram", kept: "Kept" }[status]}</h2>
          <Segment<FlagStatus> value={status} onChange={setStatus} items={(["suggested", "hidden", "kept"] as const).map((v) => ({ value: v, label: { suggested: "To check", hidden: "Hidden", kept: "Kept" }[v] + (counts[v] ? ` ${counts[v]}` : "") }))} />
        </div>
        {!demo && live.error ? <ErrorNote error={live.error} /> : !flags ? (
          <div className="space-y-3 p-5 pt-1">{[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg bg-soft" />)}</div>
        ) : !flags.length ? (
          <div className="flex items-center gap-2.5 px-5 pb-6 pt-1 text-ui text-muted-foreground"><ShieldCheck aria-hidden className="size-4 shrink-0" />{NONE[status]}</div>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            <AnimatePresence initial={false}>
              {flags.map((f) => (
                <motion.li key={f.id} exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <Row f={f} />
                  <div className="flex shrink-0 gap-2">
                    {f.status === "suggested" ? (
                      <>
                        <button type="button" className={cn(btn.secondary, btn.sm)} disabled={demo || busy === f.id} onClick={() => act(f.id, "keep")}>Keep</button>
                        <button type="button" className={cn(btn.dark, btn.sm)} disabled={demo || busy === f.id} onClick={() => act(f.id, "hide")}><EyeOff />Hide</button>
                      </>
                    ) : <button type="button" className={cn(btn.secondary, btn.sm)} disabled={busy === f.id} onClick={() => act(f.id, "undo")}><RotateCcw />Undo</button>}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      <Card title="Comment Shield" className="lg:col-span-4">
        {!s ? <div className="h-40 rounded-lg bg-soft" /> : (
          <div className="space-y-5">
            <Switch label="Check new comments" sub="Hindi, Hinglish and English word lists" on={s.enabled} disabled={demo || m.save.isPending} onChange={(v) => m.save.mutate({ enabled: v })} />
            <label className="block text-ui font-medium text-ink">How strict
              <select className={cn(field, "mt-2 text-ui font-normal")} value={s.strictness} disabled={demo || !s.enabled || m.save.isPending} onChange={(e) => m.save.mutate({ strictness: e.target.value as ShieldSettings["strictness"] })}>
                <option value="less">Less: gambling and Telegram links only</option><option value="usual">Usual: abuse and spam</option><option value="more">More: every link too</option>
              </select>
            </label>
            <Switch label="Hide clear abuse on its own" sub="Off: nothing is hidden until you press Hide" on={s.auto_hide} disabled={demo || !s.enabled || m.save.isPending} onChange={autoHide} />
            <p className="border-t border-line pt-4 text-caption leading-snug text-muted-foreground">Complaints like &quot;this is a fraud&quot; are left visible. Answering them helps more than hiding them.</p>
          </div>
        )}
      </Card>
    </div>
  );
}

function Row({ f }: { f: CommentFlag }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="break-words text-ui text-ink">{f.text}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground">
        <span className="text-ink-2">{f.username ? `@${f.username}` : "Someone"}</span>
        <span>{[...new Set(f.categories.map((c) => WHY[c] || "Flagged"))].join(", ")}</span>
        <span className="tnum">{new Date(f.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
        {f.auto && f.status === "hidden" && <span>Hidden automatically</span>}
        {f.permalink ? <a href={f.permalink} target="_blank" rel="noreferrer" className="inline-flex min-w-0 max-w-[220px] items-center gap-1 text-brand-ink hover:underline"><span className="truncate">{f.caption || "Open post"}</span><ExternalLink aria-hidden className="size-3 shrink-0" /></a> : f.caption && <span className="max-w-[220px] truncate">on {f.caption}</span>}
      </p>
    </div>
  );
}
