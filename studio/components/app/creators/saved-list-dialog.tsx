"use client";
/* A new list. */
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { useSavedMutations } from "./saved-data";

export function NewList({ onClose, onMade }: { onClose: () => void; onMade: (id: number) => void }) {
  const [name, setName] = useState(""), [client, setClient] = useState("");
  const { newList } = useSavedMutations(), busy = newList.isPending;
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) newList.mutate({ name: name.trim(), client: client.trim() }, { onSuccess: (r) => { onClose(); onMade(r.id); } });
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="gap-0 sm:max-w-[440px]">
        <DialogTitle>New list</DialogTitle>
        <form className="mt-5 space-y-4" onSubmit={save}>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Name of the list</span>
            <input autoFocus required maxLength={120} className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Winter blend" /></label>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Client, if it is for one</span>
            <input maxLength={120} className={field} value={client} onChange={(e) => setClient(e.target.value)} /><span className="mt-1.5 block text-ui text-muted-foreground">Their name stands on the PDF</span></label>
          <div className="flex justify-end gap-2.5 pt-1 max-sm:[&>*]:flex-1">
            <button type="button" className={cn(btn.secondary, btn.tall)} onClick={onClose}>Cancel</button>
            <button className={btn.primary} disabled={busy}>{busy ? "Saving" : "Make the list"}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
