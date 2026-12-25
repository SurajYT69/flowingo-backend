"use client";
import type { Kind } from "@/lib/types";
import { KINDS } from "./campaign-words";

/** Reel, carousel, photo or story: four buttons, nothing to open. */
export function KindPicker({ value, onChange, name }: { value: Kind; onChange: (k: Kind) => void; name: string }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {KINDS.map((k) => (
        <label key={k.value} className="grid h-12 cursor-pointer place-items-center rounded-lg border border-line-strong bg-card text-ui font-medium text-ink-2 transition-colors has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand-ink has-focus-visible:ring-2 has-focus-visible:ring-ring">
          <input type="radio" name={name} className="sr-only" checked={value === k.value} onChange={() => onChange(k.value)} />{k.label}
        </label>
      ))}
    </div>
  );
}
