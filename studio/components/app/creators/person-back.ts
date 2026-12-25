import { useSyncExternalStore, type MouseEvent } from "react";

/** Browsers know the page before this one. TypeScript does not have it yet, and older phones do not either: then the way back leads to Find. */
type Nav = EventTarget & { entries: () => { url: string | null }[]; currentEntry: { index: number } | null };
const nav = () => (window as unknown as { navigation?: Nav }).navigation;

// While a page is drawn for the first time, the browser still counts the old page as the current one. So read again when that changes.
const follow = (f: () => void) => { const n = nav(); n?.addEventListener("currententrychange", f); return () => n?.removeEventListener("currententrychange", f); };
const before = () => { const n = nav(); return n?.entries()[(n.currentEntry?.index ?? 0) - 1]?.url || ""; };

/** The way back from a creator: to the campaign, the list, the search or the other creator they were opened from, with its filters and at the same place. */
export function useBack(): { href: string; label: string; onClick?: (e: MouseEvent) => void } {
  const url = useSyncExternalStore(follow, before, () => ""), u = url ? new URL(url) : null, at = (p: string) => !!u?.pathname.startsWith(p);
  const label = at("/discover/") ? "Creators" : at("/lists/") || at("/pipeline/") ? "Saved" : at("/campaigns/") ? (u!.searchParams.has("id") ? "Campaign" : "Campaigns")
    : at("/creator/") && u!.search !== location.search ? "@" + u!.searchParams.get("u") : null;
  if (!u || !label) return { href: "/discover/", label: "Creators" };
  return { href: u.pathname + u.search, label, onClick: (e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); history.back(); } } };
}
