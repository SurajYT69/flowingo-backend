"use client";
/* Add accounts to compare with. Several names at once are fine. A name that fails stays in the box with the reason beside it. */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { igNames } from "@/lib/clients";
import { cn } from "@/lib/utils";
import { useFollow } from "./follow";
import { addError } from "./words";

export function AddAccount({ open, onClose, ig, used, limit }: { open: boolean; onClose: () => void; ig?: string; used: number; limit: number }) {
  const { add } = useFollow(ig);
  const [text, setText] = useState(""), [failed, setFailed] = useState<{ username: string; error: string }[]>([]);
  const names = igNames(text), full = used >= limit, busy = add.isPending;
  const close = () => { if (busy) return; setFailed([]); onClose(); };
  const submit = () => {
    setFailed([]);
    add.mutate(names.join(" "), {
      onSuccess: (r) => {
        const bad = r.errors.map((x) => x.username), ok = names.filter((n) => !bad.includes(n));
        if (ok.length) toast(`You now follow ${ok.length > 3 ? `${ok.length} more accounts` : ok.join(" and ")}`);
        setFailed(r.errors); setText(bad.join(" "));
        if (!bad.length) onClose();
      },
    });
  };
  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent className="sm:max-w-[480px]">
        <div>
          <DialogTitle>Add an account</DialogTitle>
          <DialogDescription className="mt-1 text-body">An account like yours that you want to compare with. It has to be a business or creator account</DialogDescription>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (names.length && !full && !busy) submit(); }}>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Instagram name</span>
            <input autoFocus className={field} placeholder="@name" value={text} onChange={(e) => setText(e.target.value)} disabled={busy || full} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby="add-help" /></label>
          <p id="add-help" role="status" className="mt-2 text-ui text-muted-foreground tnum">
            {busy ? `Reading ${names.length === 1 ? "their page" : "their pages"}, about 5 seconds each` : full ? `You follow ${used} of ${limit} accounts. Stop following one to add another` : `Several names? Put a space between them. You follow ${used} of ${limit}`}
          </p>
          {failed.length > 0 && <ul role="alert" className="mt-3 space-y-1 rounded-xl bg-warn/10 px-4 py-3 text-ui text-ink-2">{failed.map((x) => <li key={x.username}><span className="font-medium text-ink">{x.username}</span>: {addError(x.error)}</li>)}</ul>}
          <button type="submit" className={cn(btn.primary, "mt-5 w-full")} disabled={busy || full || !names.length}>{busy && <Loader2 className="animate-spin" />}{busy ? "Adding" : names.length > 1 ? `Add ${names.length} accounts` : "Add"}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
