"use client";
import { useCallback, useSyncExternalStore } from "react";

/** True while the window fits the query. For screens that are built differently, not only styled differently, on a laptop. */
export function useMedia(query: string) {
  const sub = useCallback((f: () => void) => { const m = matchMedia(query); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, [query]);
  return useSyncExternalStore(sub, () => matchMedia(query).matches, () => false);
}
