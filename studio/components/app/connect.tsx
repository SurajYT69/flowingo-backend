"use client";
/* Connecting Instagram. One button, used everywhere, that opens the Facebook login directly (no stop in Settings).
   Only when an account is there already, one short step comes first: which business account to pick. The shell shows it (ConnectAdvice in home/connect-help). */
import { Camera, Plug } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { btn, Empty } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { setDemo, useAccounts, useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

export type From = "home" | "settings";
let asked: From | null = null;
const subs = new Set<() => void>();
/** Open the step before the Facebook login, or close it with null. */
export const askConnect = (from: From | null) => { asked = from; subs.forEach((f) => f()); };
export const useAsked = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => asked, () => null);

/** `from` decides where the customer lands after the Facebook login: the setup list on Home, or Settings. `now` = the advice was on screen already. */
export function useConnect(from: From = "home", now = false) {
  const [busy, setBusy] = useState(false), first = !useAccounts().data?.length;
  // Going back from Facebook shows this page exactly as it was left. Without this the button would say "Opening Facebook" for ever.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);
  const open = async () => {
    setBusy(true);
    try { const r = await call<{ url: string }>("/api/connect/instagram/start?from=" + from); location.href = r.url; }
    catch (e) { toast(plainError(e)); setBusy(false); }
  };
  return { start: first || now ? open : () => askConnect(from), busy };
}

export function ConnectButton({ from, now, children = "Connect Instagram", kind = "primary", className }: { from?: From; now?: boolean; children?: React.ReactNode; kind?: "primary" | "secondary"; className?: string }) {
  const { start, busy } = useConnect(from, now);
  return <button type="button" className={cn(btn[kind], className)} disabled={busy} onClick={start}><Plug />{busy ? "Opening Facebook" : children}</button>;
}

/** A page that needs an Instagram account and has none: what it will show, and the one button. Never zeros, never endless grey bars. */
export function NotConnected({ title, children, icon = Camera }: { title: string; children?: React.ReactNode; icon?: React.ElementType }) {
  const may = useCanEdit(); // the server lets everybody connect an account except people who may only look
  return (
    <Empty title={title} icon={icon} action={<>
      {may && <ConnectButton />}
      <button type="button" className={btn.secondary} onClick={() => { setDemo(true); window.scrollTo(0, 0); }}>Look around with sample data</button>
    </>}>{may ? children : <>{typeof children === "string" ? children.replace(/\.$/, "") : children}. Ask the owner of your team to connect the account.</>}</Empty>
  );
}
