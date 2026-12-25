"use client";
/* Words that were typed and not saved yet. They wait in this browser ("fg_c_": gone when somebody signs out) and stand there again when the same window opens. */
import { btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { moment } from "@/lib/format";

const KEY = "fg_c_words_";
export function kept<T>(slot: string): (T & { at: string }) | null {
  try { return JSON.parse(localStorage.getItem(KEY + slot) || "null"); } catch { return null; }
}
/** `null`: there is nothing left to keep. */
export function keep(slot: string, what: object | null) {
  try {
    if (what) localStorage.setItem(KEY + slot, JSON.stringify({ at: new Date().toISOString(), ...what }));
    else localStorage.removeItem(KEY + slot);
  } catch { /* storage is full or blocked: the words still stand in the open window */ }
}
export const sayKept = () => toast("Not saved yet. Your words are kept for next time");

export function UnsavedNote({ at, onDiscard }: { at: string; onDiscard: () => void }) {
  return (
    <div role="status" className="flex items-center gap-2 rounded-xl bg-soft py-1 pl-4 pr-1 text-ui text-ink-2">
      <span className="min-w-0 flex-1 py-2">Not saved yet. These are your words from {moment(at)}</span>
      <button type="button" className={btn.ghost} onClick={onDiscard}>Discard</button>
    </div>
  );
}
