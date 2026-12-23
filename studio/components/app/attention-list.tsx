"use client";
/* AttentionList: what needs the owner, from GET /api/attention. Shared by Home and the top-bar bell.
   Triage rows (2026-12-22, owner wants icons): a line icon per kind on a neutral tile, severity as the corner dot
   (red = broken, amber = needs a look), short label + mono count, quiet detail, then one action.
   The whole row is the link; only a broken row gets a filled button, the rest a quiet "Open" that wakes on hover. */
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BellDot, CalendarX2, MessageCircle, ShieldAlert, CheckCircle2, CirclePause, Clock3, Image as ImageIcon, MessageSquareX, PlugZap, UserSearch, type LucideIcon } from "lucide-react";
import type { AttentionItem } from "@/lib/types";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export function SeverityShape({ severity, className }: { severity: AttentionItem["severity"]; className?: string }) {
  return severity === "bad"
    ? <span aria-label="Broken" role="img" className={cn("inline-block size-2 shrink-0 rounded-[2px] bg-down", className)} />
    : <svg aria-label="Needs a look" role="img" viewBox="0 0 10 9" className={cn("size-2.5 shrink-0 fill-warn", className)}><path d="M5 0.5 9.6 8.5H0.4Z" /></svg>;
}

/** One line icon per kind of problem (lucide, 1.5 stroke, ink-2 on a neutral tile). Severity is the corner dot, not the tile colour. */
const ICON: Record<string, LucideIcon> = {
  dm_failed: MessageSquareX, account_paused: CirclePause, account_problem: PlugZap,
  plan_stuck: Clock3, plan_missed: CalendarX2, alerts_unseen: BellDot, lookups_high: UserSearch, chats_waiting: MessageCircle, comments_flagged: ShieldAlert, proofs_waiting: ImageIcon,
};

function KindIcon({ it, dense }: { it: AttentionItem; dense?: boolean }) {
  const I = ICON[it.kind] || (it.severity === "bad" ? PlugZap : Clock3);
  return (
    <span className={cn("relative grid shrink-0 place-items-center rounded-lg border border-line bg-soft/70 text-ink-2", dense ? "size-8" : "size-9")}>
      <I className="size-4" strokeWidth={1.5} aria-hidden />
      <span aria-label={it.severity === "bad" ? "Broken" : "Needs a look"} role="img"
        className={cn("absolute -right-0.5 -top-0.5 size-2.5 rounded-full ring-2 ring-card", it.severity === "bad" ? "bg-down" : "bg-warn")} />
    </span>
  );
}

/** Split an old one-sentence item when the backend sent no label/value (older servers). */
function parts(it: AttentionItem) {
  if (it.label) return { label: it.label, value: it.value ?? "", detail: it.detail ?? "" };
  const m = it.title.match(/^(\d+)\s+(.*)$/);
  return m ? { label: m[2], value: m[1], detail: "" } : { label: it.title, value: "", detail: "" };
}

export function AttentionList({ items, loading, className, dense }: { items: AttentionItem[]; loading?: boolean; className?: string; dense?: boolean }) {
  if (loading) {
    return (
      <ul className={cn("divide-y divide-line", className)}>
        {[0, 1, 2].map((i) => <li key={i} className="flex items-center gap-3 py-3"><span className="size-9 rounded-lg bg-soft" /><span className="h-4 flex-1 rounded bg-soft" /></li>)}
      </ul>
    );
  }
  if (!items.length) {
    return (
      <div className={cn("flex items-center gap-2.5 py-5 text-ui text-ink-2", className)}>
        <CheckCircle2 className="size-4 shrink-0 text-good" />All clear
      </div>
    );
  }
  return (
    <ul className={cn("divide-y divide-line", className)}>
      {/* A fixed problem slides out and the rows close the gap; a new one fades in. Nothing moves on first paint. */}
      <AnimatePresence initial={false}>
        {items.map((it) => {
          const { label, value, detail } = parts(it);
          const bad = it.severity === "bad";
          return (
            <motion.li key={it.id} layout="position"
              initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
              <Link href={it.action.href}
                className={cn("group flex items-center gap-3 rounded-lg outline-none transition-colors hover:bg-soft/70 focus-visible:ring-2 focus-visible:ring-ring",
                  dense ? "-mx-2 px-2 py-2.5" : "-mx-3 px-3 py-3")}>
                <KindIcon it={it} dense={dense} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-ui font-medium text-ink">{label}</span>
                    {value && <span className={cn("shrink-0 font-mono text-caption font-medium tnum", bad ? "text-down" : "text-ink-2")}>{value}</span>}
                  </span>
                  {(detail || it.progress != null) && (
                    <span className="mt-0.5 flex items-center gap-2.5 text-caption text-muted-foreground">
                      {it.progress != null && !dense && (
                        <span aria-hidden className="h-[3px] w-20 shrink-0 overflow-hidden rounded-full bg-soft">
                          <span className="block h-full rounded-full bg-warn" style={{ width: `${Math.min(100, it.progress * 100)}%` }} />
                        </span>
                      )}
                      <span className="truncate">{detail}</span>
                    </span>
                  )}
                </span>
                {bad
                  ? <span className={cn(btn.primary, btn.sm, "shrink-0")}>{it.action.label}</span>
                  : <span className="flex shrink-0 items-center gap-1 text-caption font-medium text-muted-foreground transition-colors group-hover:text-ink">
                      <span className={cn(!dense && "hidden sm:inline")}>{it.action.label}</span>
                      <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </span>}
              </Link>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
