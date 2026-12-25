"use client";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useSyncExternalStore } from "react";

interface Toast { id: number; text: string; undo?: () => void }
let msg: Toast | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
const set = (m: Toast | null) => { msg = m; subs.forEach((f) => f()); };

/**
 * A short message. It stands at the top, on phones under the row with Back and the account, so it never covers the button you need next. It stays long enough to read:
 * 5 seconds, more for long texts, 8 when there is something to undo.
 */
export function toast(text: string, opts: { undo?: () => void } = {}) {
  set({ id: Date.now(), text, undo: opts.undo });
  clearTimeout(timer);
  timer = setTimeout(() => set(null), opts.undo ? 8000 : Math.max(5000, 1500 + text.length * 70));
}
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));
const close = () => { clearTimeout(timer); set(null); };

export function Toaster() {
  const m = useSyncExternalStore(sub, () => msg, () => null);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 top-[calc(66px+env(safe-area-inset-top))] z-[60] md:top-3 flex justify-center">
      <AnimatePresence>
        {m && (
          <motion.div key={m.id} initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
            className="pointer-events-auto flex max-w-[560px] items-center gap-1 rounded-2xl bg-ink py-1 pl-4 pr-1 text-body text-white shadow-lg">
            <span className="py-2 pr-2">{m.text}</span>
            {m.undo && <button type="button" onClick={() => { m.undo?.(); close(); }} className="h-11 shrink-0 rounded-xl px-3 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/70">Undo</button>}
            <button type="button" aria-label="Close" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-xl text-white/70 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/70"><X className="size-4.5" /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
