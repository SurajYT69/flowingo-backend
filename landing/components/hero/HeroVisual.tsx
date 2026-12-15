"use client";

import dynamic from "next/dynamic";
import clsx from "clsx";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const HeroCanvas = dynamic(() => import("./HeroCanvas").then((m) => m.HeroCanvas), { ssr: false });

const FADE = "opacity 400ms var(--ease-out)";

/** Any error inside (WebGL, Draco, chunk load) unmounts the canvas; the poster stays. */
class GLBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** DESIGN.md §7: poster on reduced motion and low-end devices. */
function canRun3D() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency ?? 0) > 4 && (n.deviceMemory === undefined || n.deviceMemory > 4);
}

/** After window load, then when the browser is idle, so the hero headline (LCP) goes first. */
function afterLoadIdle(cb: () => void) {
  let idle = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    if (typeof requestIdleCallback === "function") idle = requestIdleCallback(cb, { timeout: 2000 });
    else timer = setTimeout(cb, 200);
  };
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
  return () => {
    window.removeEventListener("load", run);
    if (idle && typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
    clearTimeout(timer);
  };
}

export function HeroVisual({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mount, setMount] = useState(false);
  const [inView, setInView] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [follow, setFollow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !canRun3D()) return;
    setFollow(matchMedia("(hover: hover) and (pointer: fine)").matches);
    let cancelIdle: (() => void) | undefined;
    // stays connected: also pauses rendering when the hero scrolls away
    const io = new IntersectionObserver(([e]) => {
      setInView(e.isIntersecting);
      if (e.isIntersecting && !cancelIdle) cancelIdle = afterLoadIdle(() => setMount(true));
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelIdle?.();
    };
  }, []);

  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => {
    setFailed(true);
    setReady(false);
  }, []);

  const show3D = ready && !failed;

  return (
    <div ref={ref} aria-hidden="true" className={clsx("relative aspect-square w-full", className)}>
      <picture>
        <source srcSet="/3d/hero-poster.avif" type="image/avif" />
        <img
          src="/3d/hero-poster.webp"
          width={1600}
          height={1600}
          alt=""
          fetchPriority="low"
          decoding="async"
          draggable={false}
          className="absolute inset-0 size-full object-contain select-none"
          style={{ opacity: show3D ? 0 : 1, transition: FADE }}
        />
      </picture>
      {mount && !failed && (
        <div className="absolute inset-0" style={{ opacity: show3D ? 1 : 0, transition: FADE }}>
          <GLBoundary onError={onError}>
            <HeroCanvas active={inView} follow={follow} onReady={onReady} onError={onError} />
          </GLBoundary>
        </div>
      )}
    </div>
  );
}
