"use client";
/* Small pieces that the report and the link page share: a row that opens in place, a row with a switch, text that survives an accident, and "is there room for two columns?". */
import { useState, useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";
import { SwitchTrack } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** What a row is about, and what it is set to now. */
export const RowWords = ({ title, sub }: { title: React.ReactNode; sub?: React.ReactNode }) => (
  <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{title}</span>{sub && <span className="block text-ui text-muted-foreground">{sub}</span>}</span>
);
export const rowCls = "flex min-h-17 w-full cursor-pointer items-center gap-3 py-3 text-left outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring";

/** A row that opens in place. */
export function Fold({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="group/fold">
      <summary className={cn(rowCls, "list-none [&::-webkit-details-marker]:hidden")}><RowWords title={title} sub={sub} /><ChevronDown className="size-5 shrink-0 text-ink-2 transition-transform group-open/fold:rotate-180" aria-hidden /></summary>
      <div className="pb-5 pt-1">{children}</div>
    </details>
  );
}

/** The whole row is the switch. */
export function SwitchRow({ title, sub, on, onChange, disabled }: { title: string; sub?: React.ReactNode; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className={cn(rowCls, "disabled:cursor-default disabled:opacity-60")}><RowWords title={title} sub={sub} /><SwitchTrack on={on} /></button>;
}

/** A label above a box, with room for a hint or a counter on the right. */
export const Field = ({ label, hint, note, children }: { label: string; hint?: React.ReactNode; note?: React.ReactNode; children: React.ReactNode }) => (
  <label className="block min-w-0"><span className="mb-1.5 flex items-baseline justify-between gap-2 text-ui font-medium text-ink-2"><span>{label}</span>{hint && <span className="text-caption font-normal text-muted-foreground tnum">{hint}</span>}</span>{children}{note && <span className="mt-1.5 block text-caption text-muted-foreground">{note}</span>}</label>
);

/** Text that is still there after the page was closed by accident. The key starts with fg_c_, so signing out clears it. */
export function useKept(key: string) {
  const k = "fg_c_" + key;
  const [v, set] = useState(() => { try { return localStorage.getItem(k) || ""; } catch { return ""; } });
  const save = (t: string) => { set(t); try { if (t) localStorage.setItem(k, t); else localStorage.removeItem(k); } catch { /* storage may be blocked */ } };
  return [v, save] as const;
}

/** True from this width up. The app only draws in the browser, so the first answer is already right. */
export function useWide(px = 768) {
  const q = `(min-width: ${px}px)`;
  return useSyncExternalStore((f) => { const m = matchMedia(q); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(q).matches, () => false);
}
