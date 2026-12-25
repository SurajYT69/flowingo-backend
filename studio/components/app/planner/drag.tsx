"use client";
/* Dragging a post to another day with the mouse. Fingers scroll, so on touch the post's menu does the same job.
   What is held and where it hovers lives outside React: with 100 posts on screen only the days that change are drawn again. */
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Thumb } from "@/components/ui/thumb";
import { dayName, istDay } from "@/lib/format";
import type { PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { nameOf } from "./words";

let held: PlanItem | null = null, over: string | null = null, today = "";
let ghost: HTMLElement | null = null, px = 0, py = 0;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const none = () => null;

export type DropState = "" | "open" | "over" | "closed";
/** How a day looks while a post is in the air. The past takes no posts. */
export const useDrop = (day: string): DropState => useSyncExternalStore(sub, () => (!held ? "" : day < today && day !== held.date ? "closed" : day === over && day !== held.date ? "over" : "open"), () => "");
export const useIsHeld = (id: number) => useSyncExternalStore(sub, () => held?.id === id, () => false);
/** The look of a day for each state, the same in the week and the month. */
export const DROP: Record<DropState, string> = { "": "", open: "", over: "bg-brand-soft shadow-[inset_0_0_0_2px_var(--brand)]", closed: "opacity-45" };

const place = () => { if (ghost) ghost.style.transform = `translate(${px + 270 > innerWidth ? px - 254 : px + 14}px, ${py + 10}px) rotate(1.5deg)`; };

/** Starts on the first real movement, so a click stays a click. `step` turns the page when the post is held over an arrow. */
export function grab(e: React.PointerEvent, x: PlanItem, drop: (x: PlanItem, day: string) => void, step: (n: number) => void) {
  if (e.button || e.pointerType === "touch" || x.status === "posted") return;
  const x0 = e.clientX, y0 = e.clientY;
  let turn: ReturnType<typeof setTimeout> | undefined, arrow: string | undefined, frame = 0;
  const look = () => {
    const el = document.elementFromPoint(px, py), day = el?.closest<HTMLElement>("[data-day]")?.dataset.day || null, next = day && day >= today ? day : null;
    if (next !== over) { over = next; tell(); }
    const a = el?.closest<HTMLElement>("[data-step]")?.dataset.step;
    if (a !== arrow) { arrow = a; clearTimeout(turn); if (a) { const go = () => { step(+a); turn = setTimeout(go, 1100); }; turn = setTimeout(go, 550); } }
  };
  const roll = () => { // near the top or bottom edge the page moves along
    const by = py < 70 ? -12 : py > innerHeight - 60 ? 12 : 0;
    if (by) { window.scrollBy(0, by); look(); }
    frame = requestAnimationFrame(roll);
  };
  const move = (ev: PointerEvent) => {
    px = ev.clientX; py = ev.clientY;
    if (!held) {
      if (Math.hypot(px - x0, py - y0) < 6) return;
      held = x; today = istDay(); document.documentElement.style.cursor = "grabbing"; document.body.style.userSelect = "none"; tell(); frame = requestAnimationFrame(roll);
    }
    place(); look();
  };
  const end = (to: string | null) => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop); window.removeEventListener("blur", stop); window.removeEventListener("keydown", key, true);
    clearTimeout(turn); cancelAnimationFrame(frame);
    if (!held) return;
    held = over = null; document.documentElement.style.cursor = document.body.style.userSelect = ""; tell();
    // The browser still sends the click of this press. It must not open the post.
    const eat = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", eat, true), 0);
    if (to && to !== x.date) drop(x, to);
  };
  const up = () => end(over), stop = () => end(null), key = (k: KeyboardEvent) => { if (k.key === "Escape" && held) { k.stopPropagation(); end(null); } };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", stop); window.addEventListener("blur", stop); window.addEventListener("keydown", key, true);
}

/** The post under the pointer, with the day it would land on. */
export function DragGhost() {
  const x = useSyncExternalStore(sub, () => held, none), day = useSyncExternalStore(sub, () => over, none);
  if (!x) return null;
  return createPortal(
    <div aria-hidden ref={(el) => { ghost = el; place(); }} className="pointer-events-none fixed left-0 top-0 z-[70] flex w-60 items-center gap-3 rounded-2xl bg-card p-2.5 shadow-lg">
      <Thumb src={x.picture} kind={x.format} className="w-10" />
      <span className="min-w-0 flex-1"><span className="block truncate text-ui font-medium text-ink">{nameOf(x)}</span><span className={cn("block truncate text-caption", day && day !== x.date ? "font-medium text-brand" : "text-muted-foreground")}>{day && day !== x.date ? "Move to " + dayName(day) : "Drop it on a day"}</span></span>
    </div>, document.body);
}
