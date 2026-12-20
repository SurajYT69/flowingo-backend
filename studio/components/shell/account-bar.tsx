"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { Check, ChevronDown, FlaskConical, Plus } from "lucide-react";
import { setAccount, setDemo, useAccount, useDemo } from "@/lib/v2";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";

export function IgAvatar({ src, name, className }: { src?: string | null; name?: string; className?: string }) {
  const [bad, setBad] = useState(false);
  if (src && !bad) return <img src={img(src) || undefined} alt="" onError={() => setBad(true)} className={cn("size-6 rounded-full object-cover", className)} />;
  return <span className={cn("grid size-6 place-items-center rounded-full bg-[conic-gradient(from_200deg,#f58529,#dd2a7b,#8134af,#515bd4,#f58529)] text-[10px] font-semibold text-white", className)}>{(name || "?").slice(0, 1).toUpperCase()}</span>;
}

/** The Instagram account every screen reads, plus the demo switch. */
export function AccountBar({ children }: { children?: React.ReactNode }) {
  const { account, accounts } = useAccount();
  const demo = useDemo();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, []);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <button type="button" onClick={() => setDemo(!demo)} aria-pressed={demo}
        className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors", demo ? "border-amber-300 bg-amber-50 text-amber-800" : "border-line-strong bg-white text-muted-foreground hover:text-ink")}>
        <FlaskConical className="size-3.5" />{demo ? "Sample data on" : "Sample data"}
      </button>
      <div ref={ref} className="relative">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong bg-white pl-1.5 pr-3 text-[13px] font-medium shadow-xs transition-shadow hover:shadow-sm">
          <IgAvatar src={demo ? null : account?.picture} name={demo ? "chaiandcode" : account?.username} />
          {demo ? "@chaiandcode" : account ? "@" + account.username : "No account"}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}
              className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-line bg-white p-1.5 shadow-lg">
              <div className="px-2.5 pb-1 pt-1.5 text-[11.5px] text-muted-foreground">Connected accounts</div>
              {accounts.map((a) => (
                <button key={a.ig_user_id} type="button" onClick={() => { setAccount(a.ig_user_id); setDemo(false); setOpen(false); }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-surface-2">
                  <IgAvatar src={a.picture} name={a.username} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">@{a.username}</span><span className="block text-[11.5px] text-muted-foreground">{a.latest?.followers != null ? `${a.latest.followers.toLocaleString("en-IN")} followers` : a.status}</span></span>
                  {!demo && account?.ig_user_id === a.ig_user_id && <Check className="size-4 text-brand" />}
                </button>
              ))}
              <Link href="/settings/" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg border-t border-line px-2.5 py-2 text-[13px] text-ink-2 hover:bg-surface-2"><Plus className="size-4" />Connect another account</Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function SampleBadge() {
  return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] font-medium text-amber-800 ring-1 ring-amber-200">Sample data</span>;
}
