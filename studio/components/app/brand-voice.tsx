"use client";
/* How my brand talks: what the AI follows when it writes ideas, captions and messages to creators. One per account. Automatic replies to people do not use it. */
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { keep, kept, sayKept, UnsavedNote } from "@/components/app/planner/unsaved";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { SwitchTrack } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { LANGS, demoVoice, useBrandVoice, useVoiceMutations, type Voice } from "@/lib/pages";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

const TEXT = [
  ["about", "What do you do?", 600, "Small-batch masala chai from Surat"],
  ["audience", "Who do you talk to?", 300, "Students and people who work from home"],
  ["tone", "How do you sound?", 300, "Warm, short lines, one question at the start"],
  ["products", "Products and facts it may mention", 1500, "Masala chai 250 g, ships in 2 days"],
] as const;
const label = "mb-1.5 block text-ui font-medium text-ink-2";

export function BrandVoiceDialog({ ig, demo, onClose }: { ig?: string; demo: boolean; onClose: () => void }) {
  const q = useBrandVoice(ig, !demo), edit = useCanEdit() && !demo;
  const d = demo ? demoVoice : q.data;
  const [start, setStart] = useState(d?.voice);
  if (d && !start) setStart(d.voice);
  const slot = "voice-" + ig, [back, setBack] = useState(() => (edit ? kept<{ f: Partial<Voice>; never: string | null }>(slot) : null));
  const [f, setF] = useState<Partial<Voice>>(back?.f || {}), [never, setNever] = useState(back?.never ?? null); // only what was changed here
  const m = useVoiceMutations(ig);
  const v = start && { ...start, ...f }, usual = start?.avoid.join(", ") ?? "", avoid = never ?? usual;
  const typed = !!start && (avoid !== usual || (Object.keys(f) as (keyof Voice)[]).some((k) => f[k] !== start[k]));
  useEffect(() => { if (edit && start) keep(slot, typed ? { f, never } : null); }, [edit, start, slot, typed, f, never]);
  const close = () => { if (typed) sayKept(); onClose(); };
  const discard = () => { setF({}); setNever(null); setBack(null); toast("Your words are discarded", { undo: () => { keep(slot, { f, never }); setF(f); setNever(never); } }); };
  const suggest = () => m.suggest.mutate(undefined, { onSuccess: (r) => {
    // Only empty boxes are filled: words somebody wrote are never replaced.
    const now = v!, fresh = !start!.about && !start!.tone;
    setF((c) => ({ ...c, ...Object.fromEntries(TEXT.map(([k]) => [k, now[k] || r.voice[k]])), ...(fresh ? { language: r.voice.language, emojis: r.voice.emojis } : {}) }));
    toast(`Filled in from ${r.posts_read} of your posts. Read it, then save`);
  } });
  const save = (e: React.FormEvent) => { e.preventDefault(); m.save.mutate({ ...v!, avoid: avoid.split(/[,\n]/).map((w) => w.trim()).filter(Boolean) }, { onSuccess: () => { keep(slot, null); onClose(); } }); };
  return (
    <Sheet open onClose={close} title="How my brand talks" sub={d?.account ? `The AI writes like this for @${d.account}` : "The AI writes like this"}
      footer={v && (demo ? <p className="flex min-h-13 items-center text-ui text-muted-foreground md:min-h-12">This is sample data, so nothing is saved</p> : edit && <button form="voice" className={cn(btn.primary, "flex-1")} disabled={m.save.isPending}>{m.save.isPending ? "Saving" : "Save"}</button>)}>
      {!ig && !demo ? <p className="text-body text-muted-foreground">Connect your Instagram first. Then tell us here how your brand talks</p>
        : q.isError && !d ? <ErrorNote bare what="how your brand talks" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />
        : !v ? <div role="status" aria-label="Loading" className="space-y-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-xl bg-soft" />)}</div> : (
        <form id="voice" onSubmit={save}>
          <fieldset disabled={!edit} className="space-y-5">
            {back && typed && <UnsavedNote at={back.at} onDiscard={discard} />}
            {edit && <button type="button" className={cn(btn.secondary, "w-full")} disabled={m.suggest.isPending} onClick={suggest}><Sparkles className="text-brand" />{m.suggest.isPending ? "Reading your captions" : "Fill it in from my posts"}</button>}
            {TEXT.map(([k, l, n, hint]) => <label key={k} className="block"><span className={label}>{l}</span><textarea rows={2} maxLength={n} className={cn(field, "h-auto resize-none py-3 [field-sizing:content] md:h-auto md:resize-y")} value={v[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={hint} /></label>)}
            <label className="block"><span className={label}>Words you never use, with commas</span><input className={field} value={avoid} onChange={(e) => setNever(e.target.value)} placeholder="cheap, best ever" /></label>
            <label className="block"><span className={label}>Language</span><select className={field} value={v.language} onChange={(e) => setF({ ...f, language: e.target.value })}>{LANGS.map((l) => <option key={l} value={l}>{l === "Hinglish" ? "Hinglish, in English letters" : l}</option>)}</select></label>
            <button type="button" role="switch" aria-checked={v.emojis} onClick={() => setF({ ...f, emojis: !v.emojis })} className="flex min-h-15 w-full items-center gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">Emojis in captions</span><span className="block text-ui text-muted-foreground">At most 3 in one caption</span></span><SwitchTrack on={v.emojis} />
            </button>
            <p className="text-ui text-muted-foreground">Automatic replies to people stay in plain English</p>
          </fieldset>
        </form>
      )}
    </Sheet>
  );
}
