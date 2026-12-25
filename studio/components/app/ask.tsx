"use client";
// One place for "are you sure?" and "type a note" questions, so any screen can ask without wiring its own dialog:
//   if (await confirmAsk({ title: "Delete rule?", confirm: "Delete" })) ...
//   const note = await textAsk({ title: "What should change?", label: "Note" });
import { useState, useSyncExternalStore } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

type Q =
  | { kind: "confirm"; title: string; body?: string; confirm: string; danger?: boolean; done: (v: boolean) => void }
  | { kind: "text"; title: string; body?: string; label: string; placeholder?: string; confirm: string; done: (v: string | null) => void };

let cur: Q | null = null;
const subs = new Set<() => void>();
const set = (q: Q | null) => { cur = q; subs.forEach((f) => f()); };

export const confirmAsk = (o: { title: string; body?: string; confirm?: string; danger?: boolean }) =>
  new Promise<boolean>((done) => set({ kind: "confirm", confirm: "Delete", danger: true, ...o, done }));
export const textAsk = (o: { title: string; body?: string; label: string; placeholder?: string; confirm?: string }) =>
  new Promise<string | null>((done) => set({ kind: "text", confirm: "Send", ...o, done }));

export function Asker() {
  const q = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => cur, () => null);
  const [v, setV] = useState("");
  const close = (ok: boolean) => {
    if (!q) return;
    if (q.kind === "confirm") q.done(ok); else q.done(ok && v.trim() ? v.trim() : null);
    setV(""); set(null);
  };
  return (
    <Dialog open={!!q} onOpenChange={(o) => !o && close(false)}>
      {q && (
        <DialogContent className="gap-0 shadow-lg sm:max-w-[440px]" showCloseButton={false}>
          <DialogTitle className="text-title font-semibold text-ink">{q.title}</DialogTitle>
          {q.body && <DialogDescription className="mt-1.5 text-body text-muted-foreground">{q.body}</DialogDescription>}
          <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (q.kind === "text" && !v.trim()) return; close(true); }}>
            {q.kind === "text" && (
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{q.label}</span>
                <textarea autoFocus rows={3} className={cn(field, "h-auto py-3 md:h-auto")} value={v} onChange={(e) => setV(e.target.value)} placeholder={q.placeholder} /></label>
            )}
            <div className="mt-5 flex justify-end gap-2.5 max-sm:[&>*]:flex-1">
              <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => close(false)}>Cancel</button>
              <button type="submit" autoFocus={q.kind === "confirm"} className={cn(btn.primary, q.kind === "confirm" && q.danger && "bg-bad bg-none shadow-sm hover:bg-bad/90")}>{q.confirm}</button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}
