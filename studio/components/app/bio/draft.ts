"use client";
/* The page while someone is changing it. Nothing is online until they press Save, and nothing typed is lost: unsaved changes are kept in this browser until they are saved or discarded. */
import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { BioData, BioFields, BioLink, LinkKind } from "@/lib/pages";

/** `urls`: posts that open their own link instead of the post on Instagram. */
export interface Draft { page: BioFields; links: (BioLink & { key: string })[]; urls: Record<string, string> }

export const KINDS: Record<LinkKind, { word: string; about: string; title: string }> = {
  link: { word: "Open a web page", about: "Your shop, menu, form or video", title: "" },
  whatsapp: { word: "Chat on WhatsApp", about: "Opens a chat with your number", title: "Chat on WhatsApp" },
  upi: { word: "Pay by UPI", about: "Opens the payment app on their phone", title: "Pay by UPI" },
};
export const MAX_BUTTONS = 15;

/** "+91 98000 00000" for Indian mobile numbers, "+" and the digits for the rest. */
export function phoneWord(phone?: string) {
  const n = (phone || "").replace(/\D/g, ""), ten = n.length === 12 && n.startsWith("91") ? n.slice(2) : n.length === 10 ? n : "";
  return ten ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : n && "+" + n;
}
export const draftOf = (d: BioData): Draft => ({ page: d.page, links: d.links.map((l) => ({ ...l, ...(l.phone ? { phone: phoneWord(l.phone) } : {}), key: String(l.id) })), urls: Object.fromEntries(d.posts.filter((p) => p.url).map((p) => [p.media_id, p.url!])) });
const print = (f: Draft) => JSON.stringify([f.page, f.links, f.urls]);
/** Enough to notice that the saved page is another one than before, without keeping its photo a second time. */
const mark = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h; };

export const goodAddress = (slug: string) => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(slug);
/** What a button still needs before it can go online, in words. */
export function missing(l: BioLink): string | null {
  if (!l.title.trim()) return "Needs a name";
  if (l.kind === "link" && !/^\S+\.[^\s.]{2,}/.test((l.url || "").trim())) return "Needs a web address";
  if (l.kind === "whatsapp" && (l.phone || "").replace(/\D/g, "").length < 10) return "Needs a WhatsApp number";
  if (l.kind === "upi" && !/^[\w.-]{2,}@[a-z][a-z0-9.]+$/i.test((l.vpa || "").trim())) return "Needs a UPI ID, like shop@okaxis";
  return null;
}
/** A new button as it came: nobody typed anything yet. */
export const untouched = (l: BioLink) => l.id == null && l.title === KINDS[l.kind].title && ![l.url, l.phone, l.text, l.vpa, l.name, l.amount].some((x) => x?.trim());
/** Where a button goes, short. */
export function target(l: BioLink) {
  if (l.kind === "link") return (l.url || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  if (l.kind === "upi") return (l.vpa || "") + (l.amount ? `, ₹${l.amount.replace(/\.00$/, "")}` : "");
  return phoneWord(l.phone);
}

let serial = 0;
export function useDraft(d: BioData, ig: string | undefined) {
  const store = ig && "fg_c_bio_" + ig;
  const [base, setBase] = useState(() => draftOf(d));
  const [kept] = useState<{ f: Draft; from: number } | null>(() => {
    try { const k = store && JSON.parse(localStorage.getItem(store) || "null"); return k?.f?.page && Array.isArray(k.f.links) && k.f.urls ? k : null; } catch { return null; }
  });
  const [f, setF] = useState<Draft>(() => kept?.f || base);
  const now = print(f), before = print(base), dirty = now !== before;
  /** Someone saved the page after these changes were started. */
  const [behind, setBehind] = useState(!!kept && kept.from !== mark(before));
  const latest = print(draftOf(d)), [seen, setSeen] = useState(latest);
  if (latest !== seen) { // the server answered with another version: take it over, unless that would throw away what was typed
    setSeen(latest);
    if (!dirty) { setBase(draftOf(d)); setF(draftOf(d)); } else if (latest !== before) setBehind(true);
  }
  useEffect(() => {
    if (!store) return;
    try { if (dirty) localStorage.setItem(store, JSON.stringify({ f, from: mark(before) })); else localStorage.removeItem(store); } catch { /* storage may be full or blocked */ }
  }, [store, dirty, f, before]);

  const links = (fn: (l: Draft["links"]) => Draft["links"]) => setF((c) => ({ ...c, links: fn(c.links) }));
  return {
    f, base, dirty, behind: dirty && behind,
    page: (k: Partial<BioFields>) => setF((c) => ({ ...c, page: { ...c.page, ...k } })),
    link: (key: string, k: Partial<BioLink>) => links((x) => x.map((l) => (l.key === key ? { ...l, ...k } : l))),
    order: (keys: string[]) => links((x) => keys.map((k) => x.find((l) => l.key === k)!)),
    move: (key: string, by: number) => links((x) => { const i = x.findIndex((l) => l.key === key), y = [...x]; if (y[i + by]) [y[i], y[i + by]] = [y[i + by], y[i]]; return y; }),
    add: (kind: LinkKind) => { const key = `n${Date.now()}${++serial}`; links((x) => [...x, { key, kind, title: KINDS[kind].title }]); return key; },
    drop: (key: string, quiet = false) => {
      const i = f.links.findIndex((l) => l.key === key), gone = f.links[i];
      links((x) => x.filter((l) => l.key !== key));
      if (!quiet) toast(`“${gone.title || "Button"}” removed`, { undo: () => links((x) => [...x.slice(0, i), gone, ...x.slice(i)]) });
    },
    post: (id: string, url: string) => setF((c) => { const urls = { ...c.urls }; if (url) urls[id] = url; else delete urls[id]; return { ...c, urls }; }),
    discard: () => { const was = f; setF(base); toast("Your changes are gone", { undo: () => setF(was) }); },
    saved: (r: BioData) => { const next = draftOf(r); setBase(next); setF(next); setBehind(false); },
  };
}
export type Editor = ReturnType<typeof useDraft>;
