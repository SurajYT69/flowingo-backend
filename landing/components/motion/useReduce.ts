"use client";

import { useSyncExternalStore } from "react";

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const mq = matchMedia(REDUCE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * Hydration-safe reduced-motion flag. Motion's useReducedMotion() is null on the server but
 * true on the client's first render, so branching render output on it causes hydration errors.
 * The server snapshot here is false; the real value applies right after hydration.
 */
export function useReduce() {
  return useSyncExternalStore(subscribe, () => matchMedia(REDUCE).matches, () => false);
}
