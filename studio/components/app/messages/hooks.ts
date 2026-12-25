"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Soft tints that stay clean on grey, on white and on a picked row. */
export const SOFT_WARN = "bg-[color-mix(in_srgb,var(--warn)_11%,var(--card))]", SOFT_BAD = "bg-[color-mix(in_srgb,var(--bad)_9%,var(--card))]";

export function useMedia(query: string) {
  return useSyncExternalStore((f) => { const m = matchMedia(query); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(query).matches, () => false);
}
/** Laptop width: the list and the one thing you picked stand side by side. */
export const useWide = () => useMedia("(min-width: 1024px)");

/** "Try again" asks for everything on this screen that did not load, not only the part the button stands in. */
export function useRetry() {
  const qc = useQueryClient();
  return () => qc.refetchQueries({ type: "active", predicate: (q) => q.state.status === "error" });
}

/** The current time, again every 20 seconds: "2 h 23 min left" has to keep counting. */
export function useNow() {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), 20_000); return () => clearInterval(t); }, []);
  return now;
}
