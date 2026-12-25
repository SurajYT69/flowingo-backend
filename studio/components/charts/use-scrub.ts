"use client";
/* Which point of a chart is being read. Mouse: under the pointer. Finger: touch or slide sideways, and the value stays for a moment after lifting;
   up and down still scrolls the page (the chart needs `touch-pan-y`). Keyboard: arrow keys, on the element that gets `keys`. */
import { useEffect, useRef, useState } from "react";

const STAY = 3000;

export function useScrub(n: number, at: (e: React.PointerEvent<HTMLElement | SVGElement>) => number, onChange?: (i: number | null) => void) {
  const [i, setI] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (v: number | null) => { clearTimeout(timer.current); setI(v); onChange?.(v); };
  const now = i != null && i < n ? i : null; // the data may get shorter while a point is held
  return {
    i: now,
    set,
    pointer: {
      onPointerDown: (e: React.PointerEvent<HTMLElement | SVGElement>) => set(at(e)),
      onPointerMove: (e: React.PointerEvent<HTMLElement | SVGElement>) => set(at(e)),
      onPointerUp: (e: React.PointerEvent) => { if (e.pointerType !== "mouse") timer.current = setTimeout(() => set(null), STAY); },
      onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") set(null); },
      onPointerCancel: () => set(null),
    },
    keys: {
      tabIndex: 0,
      onKeyDown: (e: React.KeyboardEvent) => {
        const to = { ArrowRight: (now ?? -1) + 1, ArrowLeft: (now ?? n) - 1, Home: 0, End: n - 1 }[e.key];
        if (to == null) return;
        e.preventDefault();
        set(Math.max(0, Math.min(n - 1, to)));
      },
      onBlur: () => set(null),
    },
  };
}
