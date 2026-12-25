"use client";
import { useSyncExternalStore } from "react";

const Q = "(min-width: 768px)";
const sub = (f: () => void) => { const m = matchMedia(Q); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
/** Tablet and up. For the few places where a phone needs another structure, not only another size. */
export const useWide = () => useSyncExternalStore(sub, () => matchMedia(Q).matches, () => false);
