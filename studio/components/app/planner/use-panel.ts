"use client";
/* What is open on top of the planner lives in the address: the phone's back button closes it, a refresh keeps it, and Home can link straight to it. */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { setAccount, useAccounts } from "@/lib/v2";
import { isDay, TYPES } from "./words";

export interface Preset { date?: string; time_ist?: string; format?: string; occasion?: string }
export type Panel = { kind: "new"; preset: Preset } | { kind: "post"; id: number } | { kind: "send"; id?: number } | { kind: "ideas" } | { kind: "voice" };

function read(p: URLSearchParams): Panel | null {
  const id = (k: string) => Number(p.get(k)) || undefined, open = id("open"), date = p.get("date"), time = p.get("time"), format = p.get("format");
  if (open) return { kind: "post", id: open };
  if (p.get("send")) return { kind: "send", id: id("post") };
  if (p.get("ideas")) return { kind: "ideas" };
  if (p.get("voice")) return { kind: "voice" };
  if (!p.get("new")) return null;
  return { kind: "new", preset: { date: isDay(date) ? date : undefined, time_ist: /^([01]\d|2[0-3]):[0-5]\d$/.test(time || "") ? time! : undefined, format: TYPES.find((t) => t === format), occasion: p.get("occasion") || undefined } };
}
const query = (p: Panel): Record<string, string> => p.kind === "post" ? { open: String(p.id) } : p.kind === "send" ? { send: "1", ...(p.id ? { post: String(p.id) } : {}) } : p.kind === "new"
  ? Object.fromEntries(Object.entries({ new: "1", date: p.preset.date, time: p.preset.time_ist, format: p.preset.format, occasion: p.preset.occasion }).filter((e): e is [string, string] => !!e[1])) : { [p.kind]: "1" };
const address = (p?: Record<string, string>) => "/planner/" + (p ? "?" + new URLSearchParams(p) : "");

export function usePanel() {
  const sp = useSearchParams(), text = sp.toString(), ig = sp.get("ig");
  const accounts = useAccounts().data;
  const ours = useRef(false); // we added a step to the history, so closing goes back
  // A link from Home may belong to another account: switch first, then open. (The frame does this too, but only after this page has read the address.)
  useEffect(() => {
    if (!ig || !accounts) return;
    if (accounts.some((a) => a.ig_user_id === ig)) setAccount(ig);
    const rest = new URLSearchParams(text); rest.delete("ig");
    history.replaceState(null, "", address(rest.size ? Object.fromEntries(rest) : undefined));
  }, [ig, accounts, text]);
  const panel = ig ? null : read(sp);
  useEffect(() => { if (!panel) ours.current = false; }, [panel]);

  // The last panel stays drawn while it slides away. A new number per opening gives every form a fresh start.
  const [last, setLast] = useState<{ text: string; n: number; panel: Panel | null }>({ text: "", n: 0, panel: null });
  const now = panel ? text : "";
  if (now !== last.text) setLast({ text: now, n: last.n + (panel ? 1 : 0), panel: panel || last.panel });

  return {
    open: !!panel, panel: last.panel, n: last.n,
    show: (p: Panel) => { history.pushState(null, "", address(query(p))); ours.current = true; },
    /** From one panel straight into another: one step back still closes both. */
    swap: (p: Panel) => history.replaceState(null, "", address(query(p))),
    close: () => { if (ours.current) { ours.current = false; history.back(); } else history.replaceState(null, "", address()); },
  };
}
