"use client";
import { AnimatePresence, motion } from "motion/react";
import { useSyncExternalStore } from "react";

let msg: { id: number; text: string } | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string) {
  msg = { id: Date.now(), text };
  subs.forEach((f) => f());
  clearTimeout(timer);
  timer = setTimeout(() => { msg = null; subs.forEach((f) => f()); }, 2400);
}
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));

export function Toaster() {
  const m = useSyncExternalStore(sub, () => msg, () => null);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
      <AnimatePresence>
        {m && (
          <motion.div key={m.id} initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4 }}
            className="rounded-full bg-ink px-4 py-2 text-[13px] text-white shadow-lg">{m.text}</motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
