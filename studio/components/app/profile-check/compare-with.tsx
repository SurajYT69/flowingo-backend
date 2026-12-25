"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { igNames, type AuditDetail } from "@/lib/clients";
import { cn } from "@/lib/utils";

/** Whose numbers stand beside this account from the next check on. For another account this also saves it as a client. */
export function CompareWith({ open, onClose, u, own, client, busy, onSave }: { open: boolean; onClose: () => void; u: string; own: boolean; client: AuditDetail["client"]; busy: boolean; onSave: (names: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <div>
          <DialogTitle>{own || client ? "Accounts to compare with" : `Save ${u} as a client`}</DialogTitle>
          <DialogDescription className="mt-1 text-body">{own || client ? "Every" : "Your lists then show it as a client, and every"} new check puts up to four accounts beside {own ? "yours" : "it"}</DialogDescription>
        </div>
        <Names start={(client?.competitors || []).join(" ")} may={!own && !client} busy={busy} onSave={onSave} />
      </DialogContent>
    </Dialog>
  );
}
function Names({ start, may, busy, onSave }: { start: string; may: boolean; busy: boolean; onSave: (names: string) => void }) {
  const [text, setText] = useState(start), names = igNames(text);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!busy) onSave(names.join(" ")); }}>
      <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{may ? "Accounts to compare with" : "Instagram names"}</span><input autoFocus className={field} placeholder="@name @name" value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby="names-help" /></label>
      <p id="names-help" className="mt-2 text-ui text-muted-foreground">{names.length > 4 ? "Only the first four are compared" : `Put a space between them${may ? ". You can also leave this empty" : ""}`}</p>
      <button type="submit" className={cn(btn.primary, "mt-5 w-full")} disabled={busy || (!names.length && !may && !start)}>{busy ? "Saving" : "Save"}</button>
    </form>
  );
}
