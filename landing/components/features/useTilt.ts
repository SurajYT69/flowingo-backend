"use client";

import { useEffect, useRef } from "react";
import type { HTMLVanillaTiltElement } from "vanilla-tilt";

/** Vanilla-Tilt on feature cards only (DESIGN.md §6): fine pointers, no reduced motion. */
export function useTilt<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ok = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    if (!ok.matches) return;
    let alive = true;
    import("vanilla-tilt").then(({ default: VanillaTilt }) => {
      if (alive) VanillaTilt.init(el, { max: 6, glare: false, speed: 400, scale: 1, gyroscope: false });
    });
    return () => {
      alive = false;
      (el as Partial<HTMLVanillaTiltElement>).vanillaTilt?.destroy();
    };
  }, []);
  return ref;
}
