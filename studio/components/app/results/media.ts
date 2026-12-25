"use client";
import { useSyncExternalStore } from "react";

export function useMedia(query: string) {
  return useSyncExternalStore((f) => { const m = matchMedia(query); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(query).matches, () => false);
}
/** Tablets and laptops. */
export const useWide = () => useMedia("(min-width: 768px)");
