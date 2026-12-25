"use client";
/* "Help me write it": three short answers become a bio of at most 150 letters. The words are the customer's own, nothing is made up. */
import { useState } from "react";
import { CopyButton } from "@/components/app/share";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import type { AuditResult } from "@/lib/clients";
import { cn } from "@/lib/utils";

const MAX = 150;
export function BioHelper({ open, onClose, r, own }: { open: boolean; onClose: () => void; r: AuditResult; own: boolean }) {
  return <Dialog open={open} onOpenChange={(v) => !v && onClose()}><DialogContent className="sm:max-w-[520px]"><Form r={r} own={own} /></DialogContent></Dialog>;
}

function Form({ r, own }: { r: AuditResult; own: boolean }) {
  const [what, setWhat] = useState(r.profile.biography || ""), [where, setWhere] = useState(""), [how, setHow] = useState("");
  const you = own ? "you" : "they", words = (r.profile.keywords_from_captions || []).slice(0, 5);
  const bio = [what, where, how].map((x) => x.trim()).filter(Boolean).join("\n"), n = [...bio].length;
  const box = (label: string, el: React.ReactNode, hint?: string) => <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{label}</span>{el}{hint && <span className="mt-1.5 block text-ui text-muted-foreground">{hint}</span>}</label>;
  return (
    <>
      <div>
        <DialogTitle>{own ? "Write your bio" : "Write their bio"}</DialogTitle>
        <DialogDescription className="mt-1 text-body">Answer in a few words. The bio builds itself below</DialogDescription>
      </div>
      {box(`What do ${you} sell, and for whom?`, <textarea autoFocus rows={2} className={cn(field, "h-auto py-3 md:h-auto")} value={what} onChange={(e) => setWhat(e.target.value)} />, words.length ? `Words from ${own ? "your" : "their"} posts: ${words.join(", ")}` : undefined)}
      {box(`Where are ${you}, or where do ${you} deliver?`, <input className={field} placeholder="Surat, we ship all over India" value={where} onChange={(e) => setWhere(e.target.value)} />)}
      {box("How do people order?", <input className={field} placeholder="Order on WhatsApp" value={how} onChange={(e) => setHow(e.target.value)} />)}
      <div className="rounded-xl bg-soft p-4">
        <div className="flex items-baseline justify-between gap-3 text-ui"><span className="font-medium text-ink-2">{own ? "Your new bio" : "The new bio"}</span><span className={cn("tnum", n > MAX ? "font-medium text-bad" : "text-muted-foreground")} role="status">{n > MAX ? `${n - MAX} letters too many` : `${n} of ${MAX} letters`}</span></div>
        <p className="mt-1.5 whitespace-pre-line break-words text-body text-ink">{bio || <span className="text-muted-foreground">Nothing yet</span>}</p>
      </div>
      <div>
        <CopyButton text={bio} label="Copy this bio" disabled={!n || n > MAX} className={cn(btn.primary, "w-full border-0")} />
        <p className="mt-2.5 text-center text-ui text-muted-foreground">{own ? "Then open Instagram, tap Edit profile, then Bio, and paste it" : "Send it to them, or paste it in Instagram under Edit profile, Bio"}</p>
      </div>
    </>
  );
}
