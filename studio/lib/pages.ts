"use client";
// Brand voice, creator campaign links and link-in-bio: types, hooks and sample data.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "./api";
import { plainError } from "./errors";
import { qk } from "./queries";
import { toast } from "@/components/ui/toast";

const post = <T,>(path: string, body: unknown = {}, method = "POST") => call<T>(path, { method, body });
const onError = (x: Error) => toast(plainError(x));

/** Shrink a picture in the browser first, so a large file never has to travel. `cover` crops to a square. */
export async function pictureData(f: File, w: number, h: number, cover = false): Promise<string> {
  const im = await createImageBitmap(f), c = document.createElement("canvas"), g = c.getContext("2d")!;
  if (cover) {
    const s = Math.min(im.width, im.height);
    c.width = c.height = Math.min(w, s);
    g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, c.width, c.height);
  } else {
    const k = Math.min(1, w / im.width, h / im.height);
    c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
    g.drawImage(im, 0, 0, c.width, c.height);
  }
  return c.toDataURL("image/jpeg", 0.86);
}
export const copyLink = (url: string) => navigator.clipboard.writeText(url).then(() => toast("Link copied"), () => toast("Copy was blocked. Open the link and copy it from the address bar"));

/* ---------- brand voice ---------- */
export const LANGS = ["English", "Hinglish", "Hindi"] as const;
export interface Voice { about: string; audience: string; tone: string; products: string; avoid: string[]; language: string; emojis: boolean }
export interface VoiceInfo { account: string; saved: boolean; voice: Voice; updated_at: string | null; updated_by: string | null }
export const useBrandVoice = (ig?: string, on = true) => useQuery({ queryKey: ["brand-voice", ig], queryFn: () => call<VoiceInfo>(`/api/brand/voice?ig=${ig}`), enabled: on && !!ig, staleTime: 300_000 });
export function useVoiceMutations(ig?: string) {
  const qc = useQueryClient();
  return {
    save: useMutation({ mutationFn: (v: Partial<Voice>) => post("/api/brand/voice", { ig, ...v }, "PUT"), onSuccess: () => { qc.invalidateQueries({ queryKey: ["brand-voice", ig] }); toast("Saved. New texts will sound like this"); }, onError }),
    suggest: useMutation({ mutationFn: () => post<{ voice: Voice; posts_read: number }>("/api/brand/voice/suggest", { ig }), onError }),
  };
}

/* ---------- creator campaign links ---------- */
export const METRICS = ["views", "reach", "likes", "comments", "shares", "saves", "follows", "profile_visits"] as const;
export type Metric = (typeof METRICS)[number];
export const METRIC_WORD: Record<Metric, string> = { views: "Views", reach: "People reached", likes: "Likes", comments: "Comments", shares: "Shares", saves: "Saves", follows: "Follows", profile_visits: "Profile visits" };
export interface CreatorLink { id: number; username: string; state: "live" | "expired" | "off"; message: string; show_fee: boolean; opens: number; expires_at: string; last_open_at: string | null; url: string | null }
export interface ProofRead { is_insights: boolean; numbers: Partial<Record<Metric, number>>; rounded: Metric[] }
export interface Proof { id: number; deliverable_id: number; username: string; status: "new" | "confirmed" | "rejected"; read: ProofRead | null; image: string | null; created_at: string }
const I = "/api/influencers";
/** The link of a creator's own page. Making a new link ends the old one, so the one that works is used as long as there is one. */
export async function creatorPage(id: number, username: string): Promise<string> {
  const { pages } = await call<{ pages: CreatorLink[] }>(`${I}/campaigns/${id}/pages`);
  const url = pages.find((p) => p.username === username && p.url)?.url || (await post<CreatorLink>(`${I}/campaigns/${id}/pages`, { username, message: "", show_fee: false, days: 60 })).url;
  if (!url) throw new Error("The link could not be made. Try again");
  return url;
}
export const useCreatorLinks = (id: number) => useQuery({ queryKey: ["creator-links", id], queryFn: () => call<{ pages: CreatorLink[]; proofs: Proof[] }>(`${I}/campaigns/${id}/pages`), staleTime: 30_000 });
export function useCreatorLinkMutations(id: number) {
  const qc = useQueryClient(), onError = (x: Error) => toast(plainError(x));
  const links = () => qc.invalidateQueries({ queryKey: ["creator-links", id] });
  const all = () => { links(); qc.invalidateQueries({ queryKey: qk.campaign(id) }); qc.invalidateQueries({ queryKey: qk.campaigns }); qc.invalidateQueries({ queryKey: ["attention"] }); };
  return {
    fresh: links,
    make: useMutation({ mutationFn: (b: { username: string; message: string; show_fee: boolean; days: number }) => post<CreatorLink>(`${I}/campaigns/${id}/pages`, b), onSuccess: links, onError }),
    revoke: useMutation({ mutationFn: (p: number) => post(`${I}/pages/${p}/revoke`), onSuccess: () => { links(); toast("Link turned off"); }, onError }),
    read: useMutation({ mutationFn: (p: number) => post<{ read: ProofRead }>(`${I}/proofs/${p}/read`), onError }),
    confirm: useMutation({ mutationFn: (b: { id: number; numbers: Partial<Record<Metric, string>> }) => post(`${I}/proofs/${b.id}/confirm`, { numbers: b.numbers }), onSuccess: () => { all(); toast("Numbers added to the campaign"); }, onError }),
    reject: useMutation({ mutationFn: (p: number) => post(`${I}/proofs/${p}/reject`), onSuccess: () => { all(); toast("Screenshot deleted"); }, onError }),
  };
}

/** What the creator sees on their own link. */
export interface CreatorBrief {
  username: string; message: string; expires_at: string;
  campaign: { name: string; brand: string; brief: string; hashtags: string; starts: string | null; ends: string | null };
  deliverables: { id: number; kind: string; due: string | null; status: "planned" | "posted"; url: string | null; can_change: boolean; fee?: number | null; screenshots: { waiting: number; confirmed: number; rejected: number } }[];
}

/* ---------- link in bio ---------- */
/** White or near-black words on a button of this colour: the same rule as the public page (ink_on in modules/bio.py). */
export function inkOn(hex: string) {
  const lin = (i: number) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const l = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.056 ? "#FFFFFF" : "#0F1426";
}
export type LinkKind = "link" | "whatsapp" | "upi";
export interface BioLink { id?: number; key?: string; kind: LinkKind; title: string; url?: string; phone?: string; text?: string; vpa?: string; name?: string; amount?: string }
export interface BioPost { media_id: string; caption: string; url: string | null; permalink: string; thumb: string | null }
export interface BioFields { slug: string; title: string; bio: string; color: string; dark: boolean; published: boolean; show_posts: boolean; form_on: boolean; form_title: string; photo: string | null }
export interface BioStats { days: number; views: number; clicks: number; contacts: number; links: Record<string, number>; posts: Record<string, number> }
export interface BioData { exists: boolean; page: BioFields; links: BioLink[]; posts: BioPost[]; url: string | null; stats: BioStats | null }
export interface Lead { id: number; email: string | null; phone: string | null; captured_at: string }
export const useBio = (ig: string | undefined, days: number, on = true) =>
  useQuery({ queryKey: ["bio", ig, days], queryFn: () => call<BioData>(`/api/bio?ig=${ig}&days=${days}`), enabled: on && !!ig, staleTime: 60_000, placeholderData: (p, q) => (q?.queryKey[1] === ig ? p : undefined) });
export const useBioLeads = (ig: string | undefined, on = true) => useQuery({ queryKey: ["bio-leads", ig], queryFn: () => call<Lead[]>(`/api/automation/leads?source=bio&ig=${ig}`), enabled: on && !!ig, staleTime: 30_000 });
export function useBioMutations(ig?: string) {
  const qc = useQueryClient();
  return {
    save: useMutation({ mutationFn: (b: object) => post<BioData>("/api/bio", { ig, ...b }, "PUT"), onSuccess: () => qc.invalidateQueries({ queryKey: ["bio", ig] }), onError }),
    dropLead: useMutation({ mutationFn: (id: number) => call(`/api/automation/leads/${id}`, { method: "DELETE" }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["bio-leads", ig] }); toast("Contact deleted"); }, onError }),
  };
}

/* ---------- sample data (@chaiandcode, like every other sample screen) ---------- */
export const demoVoice: VoiceInfo = { account: "chaiandcode", saved: true, updated_at: null, updated_by: null,
  voice: { about: "Small-batch masala chai from Surat", audience: "Students and people who work from home", tone: "Warm and a little cheeky. Short lines, one question at the start", products: "Masala chai 250 g, Ginger chai 250 g, Gift box of 4", avoid: ["cheap", "sasta", "best ever"], language: "Hinglish", emojis: false } };
export const demoBio: BioData = {
  exists: true, url: "https://example.com/b/chaiandcode", posts: [],
  page: { slug: "chaiandcode", title: "Chai & Code", bio: "Small-batch masala chai from Surat\nOrders ship in 2 days", color: "#1B36D1", dark: false, published: true, show_posts: true, form_on: true, form_title: "Hear about new blends", photo: null },
  links: [{ id: 1, kind: "link", title: "Order the winter blend", url: "https://chaiandcode.example/winter" }, { id: 2, kind: "whatsapp", title: "Ask us on WhatsApp", phone: "919800000000", text: "Hi, I have a question about" }, { id: 3, kind: "upi", title: "Pay by UPI", vpa: "chaiandcode@okaxis", name: "Chai & Code", amount: "" }],
  stats: { days: 30, views: 1_840, clicks: 612, contacts: 27, links: { "1": 388, "2": 151, "3": 73 }, posts: {} },
};
export const demoLeads: Lead[] = [["ananya@example.com", null], [null, "9800000001"], ["dev@example.com", null]].map(([email, phone], i) => ({ id: i + 1, email, phone, captured_at: new Date(Date.now() - (i + 1) * 9 * 36e5).toISOString() }));
