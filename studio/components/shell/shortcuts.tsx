"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

let shortcutsOpen = false;
const subs = new Set<() => void>();
export const setShortcutsOpen = (v: boolean) => { shortcutsOpen = v; subs.forEach((f) => f()); };
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f));

const COLLAPSE_KEY = "fg_sidebar_collapsed";
const csubs = new Set<() => void>();
function readCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try { return localStorage.getItem(COLLAPSE_KEY) === "1"; } catch { return false; }
}
export function setSidebarCollapsed(v: boolean) {
  try { localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0"); } catch { /* ignore storage errors */ }
  csubs.forEach((f) => f());
}
export function toggleSidebar() { setSidebarCollapsed(!readCollapsed()); }
export function useSidebarCollapsed() {
  return useSyncExternalStore((f) => { csubs.add(f); return () => csubs.delete(f); }, readCollapsed, () => false);
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (t.isContentEditable) return true;
  return !!t.closest("[contenteditable='true']");
}

const GROUPS = [
  {
    title: "General",
    items: [
      { keys: ["Ctrl", "K"], desc: "Search" },
      { keys: ["?"], desc: "Show keyboard shortcuts" },
      { keys: ["["], desc: "Fold or open the menu" },
      { keys: ["N"], desc: "New post, auto-reply or campaign on that page" },
    ],
  },
  {
    title: "Go to",
    items: [
      { keys: ["G", "H"], desc: "Home" },
      { keys: ["G", "R"], desc: "Results" },
      { keys: ["G", "P"], desc: "Planner" },
      { keys: ["G", "M"], desc: "Messages" },
      { keys: ["G", "C"], desc: "Creators" },
    ],
  },
];

export function ShortcutsDialog() {
  const open = useSyncExternalStore(sub, () => shortcutsOpen, () => false);
  const router = useRouter();

  useEffect(() => {
    let gPending = false;
    let gTimer: ReturnType<typeof setTimeout> | null = null;
    const clearG = () => { gPending = false; if (gTimer) { clearTimeout(gTimer); gTimer = null; } };

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e)) { clearG(); return; }

      if (gPending) {
        clearG();
        const k = e.key.toLowerCase();
        const routes: Record<string, string> = {
          h: "/",
          a: "/analytics/", // the old key keeps working
          r: "/analytics/",
          p: "/planner/",
          m: "/automations/",
          c: "/discover/",
        };
        if (routes[k]) {
          e.preventDefault();
          router.push(routes[k]);
          return;
        }
      }

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(!shortcutsOpen);
      } else if (e.key === "[") {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key.toLowerCase() === "g") {
        gPending = true;
        gTimer = setTimeout(clearG, 1000);
      } else if (e.key.toLowerCase() === "n") {
        window.dispatchEvent(new CustomEvent("fg:new"));
      }
    };

    window.addEventListener("keydown", onKey);
    return () => { clearG(); window.removeEventListener("keydown", onKey); };
  }, [router]);

  return (
    <Dialog open={open} onOpenChange={setShortcutsOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-ink">Keyboard shortcuts</DialogTitle>
          <DialogDescription>They do nothing while you type in a box</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-1">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-2 text-caption font-medium text-muted-foreground">{g.title}</div>
              <ul className="divide-y divide-line rounded-xl border border-line bg-card">
                {g.items.map((it) => (
                  <li key={it.desc} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-body text-ink">
                    <span>{it.desc}</span>
                    <span className="flex items-center gap-1">
                      {it.keys.map((k, i) => (
                        <span key={k + i} className="inline-flex items-center gap-1">
                          {i > 0 && k !== "K" && <span className="text-micro text-muted-foreground">then</span>}
                          <kbd className="rounded border border-line-strong bg-soft px-1.5 py-0.5 font-mono text-micro text-ink-2">{k}</kbd>
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
