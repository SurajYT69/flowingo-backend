"use client";
/* Brand voice of one account: what AI drafts (ideas, captions, outreach) follow. Bot DMs do not use it. */
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorNote, btn, field } from "@/components/ui/kit";
import { Switch } from "@/components/app/comment-shield";
import { toast } from "@/components/ui/toast";
import { LANGS, demoVoice, useBrandVoice, useVoiceMutations, type Voice } from "@/lib/pages";
import { cn } from "@/lib/utils";

const TEXT = [["about", "What the brand does", 600, "Small-batch masala chai from Surat"], ["audience", "Who it talks to", 300, "Students and people who work from home"], ["tone", "How it sounds", 300, "Warm, short lines, one question at the start"]] as const;

export function BrandVoiceDialog({ ig, demo, onClose }: { ig?: string; demo: boolean; onClose: () => void }) {
  const q = useBrandVoice(ig, !demo);
  const d = demo ? demoVoice : q.data;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-32px)] gap-0 overflow-y-auto rounded-2xl p-6 shadow-lg sm:max-w-[560px]">
        <DialogTitle className="text-title font-semibold tracking-[-0.01em] text-ink">Brand voice{d && <span className="text-muted-foreground"> @{d.account}</span>}</DialogTitle>
        <DialogDescription className="mt-1 text-ui text-muted-foreground">AI ideas, captions and outreach follow this. Automatic DMs stay in plain English</DialogDescription>
        {q.isError && !d ? <div className="mt-5"><ErrorNote error={q.error} /></div> : d ? <Form key={d.account} start={d.voice} ig={ig} demo={demo} onClose={onClose} /> : <Skeleton className="mt-5 h-[420px] rounded-xl" />}
      </DialogContent>
    </Dialog>
  );
}

function Form({ start, ig, demo, onClose }: { start: Voice; ig?: string; demo: boolean; onClose: () => void }) {
  const [f, setF] = useState({ ...start, avoid: start.avoid.join(", ") });
  const m = useVoiceMutations(ig);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const suggest = () => m.suggest.mutate(undefined, { onSuccess: (r) => {
    // A suggestion fills only what is empty: words someone wrote are never replaced.
    setF((c) => ({ ...c, about: c.about || r.voice.about, audience: c.audience || r.voice.audience, tone: c.tone || r.voice.tone, products: c.products || r.voice.products, ...(start.about || start.tone ? {} : { language: r.voice.language, emojis: r.voice.emojis }) }));
    toast(`Empty fields filled from ${r.posts_read} posts. Check them, then save`);
  } });
  return (
    <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); m.save.mutate({ ...f, avoid: f.avoid.split(/[,\n]/).map((w) => w.trim()).filter(Boolean) }, { onSuccess: onClose }); }}>
      <button type="button" className={cn(btn.secondary, "w-full")} disabled={demo || m.suggest.isPending} onClick={suggest}><Sparkles className="text-brand" />{m.suggest.isPending ? "Reading your captions" : "Suggest from my posts"}</button>
      {TEXT.map(([k, l, n, ph]) => <label key={k} className="block"><span className="mb-1.5 block text-caption text-muted-foreground">{l}</span><textarea rows={2} maxLength={n} className={cn(field, "h-auto resize-y py-2")} value={f[k]} onChange={set(k)} placeholder={ph} /></label>)}
      <label className="block"><span className="mb-1.5 block text-caption text-muted-foreground">Products and facts AI may mention</span><textarea rows={3} maxLength={1500} className={cn(field, "h-auto resize-y py-2")} value={f.products} onChange={set("products")} placeholder="Masala chai 250 g, ships in 2 days" /></label>
      <label className="block"><span className="mb-1.5 block text-caption text-muted-foreground">Words to avoid, with commas</span><input className={field} value={f.avoid} onChange={set("avoid")} placeholder="cheap, best ever" /></label>
      <label className="block"><span className="mb-1.5 block text-caption text-muted-foreground">Language</span><select className={field} value={f.language} onChange={set("language")}>{LANGS.map((l) => <option key={l} value={l}>{l === "Hinglish" ? "Hinglish (Roman letters)" : l}</option>)}</select></label>
      <Switch label="Emojis in captions" sub="At most 3 per caption" on={f.emojis} onChange={(emojis) => setF({ ...f, emojis })} />
      <div className="flex justify-end gap-2 pt-1"><button type="button" className={btn.ghost} onClick={onClose}>Cancel</button><button className={btn.primary} disabled={demo || m.save.isPending}>{m.save.isPending ? "Saving" : "Save"}</button></div>
    </form>
  );
}
