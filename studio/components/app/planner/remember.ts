"use client";
/* Choices of this device: the view somebody works in, and whether all accounts show. Not account data, so signing out keeps them. */
import { useState } from "react";

export function useRemembered<T extends string>(slot: string, options: readonly T[], first: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem("fg_plan_" + slot) as T; return options.includes(s) ? s : first; } catch { return first; } });
  return [v, (next: T) => { setV(next); try { localStorage.setItem("fg_plan_" + slot, next); } catch { /* storage is blocked: it holds until the page closes */ } }] as const;
}
