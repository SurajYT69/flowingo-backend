"use client";

import { useEffect, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Locomotive Scroll v5 (Lenis inside) driven by GSAP's ticker, so smooth scroll,
 * ScrollTrigger and every GSAP tween share one rAF (web3d-integration-patterns).
 * Off on touch devices and with reduced motion: native scroll there (DESIGN.md §6).
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduce || !fine) return;

    let destroyed = false;
    let scroll: { destroy: () => void } | null = null;

    import("locomotive-scroll").then(({ default: LocomotiveScroll }) => {
      if (destroyed) return;
      const instance = new LocomotiveScroll({
        lenisOptions: { lerp: 0.1, smoothWheel: true },
        scrollCallback: () => ScrollTrigger.update(),
        initCustomTicker: (render) => {
          if (!destroyed) gsap.ticker.add(render); // start() is queued in a rAF; skip if already unmounted
        },
        destroyCustomTicker: (render) => gsap.ticker.remove(render),
      });
      gsap.ticker.lagSmoothing(0);
      scroll = instance;
      ScrollTrigger.refresh();
    });

    return () => {
      destroyed = true;
      scroll?.destroy();
      gsap.ticker.lagSmoothing(500, 33);
    };
  }, []);

  return <>{children}</>;
}
