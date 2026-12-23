"use client";
// Inbox, Comment Shield and Instagram menu: types, hooks and the sample conversations.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { call } from "./api";
import { toast } from "@/components/ui/toast";

export type ChatFilter = "all" | "unanswered" | "followup" | "leads" | "collabs" | "done";
export interface Chat {
  ig_user_id: string; user_id: string; username: string | null; name: string | null; picture: string | null; followers: number | null; follows: boolean | null;
  tags: string[]; notes: string; collab: boolean | null; done_at: string | null; last_text: string | null; last_from: "them" | "us" | null; last_at: string;
  last_inbound_at: string; window_ends_at: string; window_open: boolean; unread: boolean; lead: boolean;
}
export interface ChatMessage { id: number; direction: "in" | "out"; source: "person" | "rule" | "manual" | "app"; rule: string | null; kind: string; text: string | null; buttons: string[]; at: string }
export interface ChatThread { person: Chat; messages: ChatMessage[]; cannot_reply: string | null; leads: { email: string | null; phone: string | null; captured_at: string }[]; collab_missing: string[]; keep_days: number }
export interface ChatList { chats: Chat[]; more: boolean; counts: Record<ChatFilter, number>; keep_days: number }
export type FlagStatus = "suggested" | "hidden" | "kept";
export interface CommentFlag { id: number; comment_id: string; username: string | null; text: string | null; categories: string[]; status: FlagStatus; auto: boolean; created_at: string; permalink: string | null; caption: string }
export interface ShieldSettings { enabled: boolean; auto_hide: boolean; strictness: "less" | "usual" | "more" }
export interface Starter { question: string; rule_id: number | null }
export interface MenuItem { title: string; url: string | null; rule_id: number | null }
export interface InstagramMenu { ice_breakers: Starter[]; menu: MenuItem[] }

const e = encodeURIComponent;
const path = (c: { ig_user_id: string; user_id: string }) => `/api/inbox/chats/${c.ig_user_id}/${c.user_id}`;

export const useChats = (ig: string | undefined, filter: ChatFilter, q: string, limit: number, on = true) =>
  useQuery({ queryKey: ["chats", ig, filter, q, limit], queryFn: () => call<ChatList>(`/api/inbox/chats?ig=${ig}&filter=${filter}&q=${e(q)}&limit=${limit}`), enabled: on && !!ig, refetchInterval: 20_000, placeholderData: (p) => p });
export const useThread = (c: Chat | null, on = true) =>
  useQuery({ queryKey: ["thread", c?.ig_user_id, c?.user_id], queryFn: () => call<ChatThread>(path(c!)), enabled: on && !!c, refetchInterval: 8_000 });

export function useInboxMutations() {
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["chats"] }); qc.invalidateQueries({ queryKey: ["thread"] }); qc.invalidateQueries({ queryKey: ["attention"] }); };
  return {
    update: useMutation({ mutationFn: ({ chat, ...b }: { chat: Chat; tags?: string[]; notes?: string; done?: boolean; collab?: boolean }) => call(path(chat), { method: "PUT", body: b }), onSuccess: refresh, onError: (x) => toast(x.message) }),
    reply: useMutation({ mutationFn: ({ chat, text, key }: { chat: Chat; text: string; key: string }) => call(path(chat) + "/reply", { method: "POST", body: { text, key } }), onSettled: refresh }),
  };
}

export const useFlags = (ig: string | undefined, status: FlagStatus, on = true) =>
  useQuery({ queryKey: ["flags", ig, status], queryFn: () => call<{ flags: CommentFlag[]; counts: Partial<Record<FlagStatus, number>> }>(`/api/moderation/flags?ig=${ig}&status=${status}`), enabled: on && !!ig, refetchInterval: 60_000 });
export const useShield = (ig: string | undefined, on = true) =>
  useQuery({ queryKey: ["shield", ig], queryFn: () => call<ShieldSettings>(`/api/moderation/settings?ig=${ig}`), enabled: on && !!ig });
export function useShieldMutations(ig?: string) {
  const qc = useQueryClient();
  return {
    decide: useMutation({
      mutationFn: ({ id, action }: { id: number; action: "hide" | "keep" | "undo" }) => call<{ status: string; note?: string }>(`/api/moderation/flags/${id}`, { method: "POST", body: { action } }),
      onSuccess: (r) => { if (r.note) toast(r.note); }, onError: (x) => toast(x.message),
      onSettled: () => { qc.invalidateQueries({ queryKey: ["flags"] }); qc.invalidateQueries({ queryKey: ["attention"] }); },
    }),
    save: useMutation({ mutationFn: (b: Partial<ShieldSettings>) => call<ShieldSettings>("/api/moderation/settings", { method: "PUT", body: { ...b, ig } }), onSuccess: (r) => qc.setQueryData(["shield", ig], r), onError: (x) => toast(x.message) }),
  };
}

export const useInstagramMenu = (ig: string | undefined, on = true) =>
  useQuery({ queryKey: ["ig-menu", ig], queryFn: () => call<InstagramMenu>(`/api/automation/profile-menu?ig=${ig}`), enabled: on && !!ig, retry: false, staleTime: 60_000, refetchOnWindowFocus: false });
export function useSaveMenu(ig?: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: Partial<InstagramMenu>) => call("/api/automation/profile-menu", { method: "POST", body: { ...b, ig } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["ig-menu", ig] }); toast("Saved on Instagram"); }, onError: (x) => toast(x.message) });
}

/* ---------- sample data ---------- */
const H = 3600_000;
const iso = (h: number) => new Date(Date.now() - h * H).toISOString();
type Line = [hoursAgo: number, from: "them" | "manual" | "rule" | "app", text: string, buttons?: string[]];
interface Seed { id: string; name: string; username: string; followers: number; follows: boolean; tags?: string[]; notes?: string; collab?: boolean; lead?: string; missing?: string[]; done?: boolean; lines: Line[] }
const SEED: Seed[] = [
  { id: "s1", name: "Riya Sharma", username: "riya.cooks", followers: 1240, follows: true, tags: ["wholesale"], notes: "Asked about 20 gift boxes for a wedding in January.", lead: "riya@example.com", lines: [
    [3.2, "them", "masala"], [3.19, "rule", "Hey @riya.cooks! Tap the button below and I will send it right away.", ["Send it"]], [3.1, "them", "Send it"], [3.09, "rule", "Here is the masala chai recipe and guide.", ["Open the guide"]],
    [0.6, "them", "Loved it! Do you also do gift boxes? I need 20 for a wedding"], [0.4, "manual", "Yes, we do. When is the wedding, and which city should we deliver to?"], [0.2, "them", "18 January, Jaipur. Can you send prices?"]] },
  { id: "s2", name: "Glowkart", username: "glowkart.in", followers: 84_200, follows: false, collab: true, missing: ["Could you share the budget you have in mind?", "What is the timeline for this?"], lines: [
    [5, "them", "Hi! We would love a paid reel for our winter skincare range. Are you open to a collaboration?"]] },
  { id: "s3", name: "Neel K", username: "neel.k", followers: 412, follows: true, lines: [[21.6, "them", "Is the winter menu available in Pune?"]] },
  { id: "s4", name: "Tanvi B", username: "tanvi.b", followers: 960, follows: true, tags: ["order"], lines: [[9, "them", "menu"], [8.99, "rule", "Here is our winter menu.", ["View menu"]], [8, "them", "Do you deliver on Sundays?"], [7.5, "app", "Yes, 10 am to 4 pm on Sundays"]] },
  { id: "s5", name: "Asha M", username: "asha.m", followers: 233, follows: false, lines: [[52, "them", "Thank you, the recipe worked"]] },
];
export function sampleThreads(): ChatThread[] {
  return SEED.map((s) => {
    const last = s.lines[s.lines.length - 1], lastIn = [...s.lines].reverse().find((l) => l[1] === "them")!;
    const open = lastIn[0] < 24;
    const person: Chat = {
      ig_user_id: "sample", user_id: s.id, username: s.username, name: s.name, picture: null, followers: s.followers, follows: s.follows, tags: s.tags || [], notes: s.notes || "", collab: s.collab ?? null,
      done_at: null, last_text: last[2], last_from: last[1] === "them" ? "them" : "us", last_at: iso(last[0]), last_inbound_at: iso(lastIn[0]), window_ends_at: iso(lastIn[0] - 24), window_open: open, unread: last[1] === "them" && open && s.id !== "s1", lead: !!s.lead,
    };
    return {
      person, keep_days: 90, collab_missing: s.missing || [], leads: s.lead ? [{ email: s.lead, phone: null, captured_at: iso(3) }] : [],
      cannot_reply: open ? null : "Instagram only allows replies within 24 hours of their last message. You can reply again when they write.",
      messages: s.lines.map(([h, from, text, buttons], i) => ({ id: i, direction: from === "them" ? "in" : "out", source: from === "them" ? "person" : from, rule: from === "rule" ? "Recipe guide" : null, kind: "text", text, buttons: buttons || [], at: iso(h) })),
    };
  });
}
const FITS: Record<ChatFilter, (c: Chat) => boolean> = {
  all: () => true, unanswered: (c) => c.last_from === "them" && c.window_open, leads: (c) => c.lead, collabs: (c) => !!c.collab, done: () => false,
  followup: (c) => c.last_from === "us" && c.window_open && Date.now() - +new Date(c.last_at) > 2 * H,
};
export function sampleChats(filter: ChatFilter, q: string): ChatList {
  const all = sampleThreads().map((t) => t.person).sort((a, b) => b.last_at.localeCompare(a.last_at));
  const s = q.trim().toLowerCase();
  return {
    chats: all.filter((c) => FITS[filter](c) && (!s || [c.name, c.username, c.last_text, ...c.tags].some((x) => x?.toLowerCase().includes(s)))), more: false, keep_days: 90,
    counts: Object.fromEntries((Object.keys(FITS) as ChatFilter[]).map((k) => [k, all.filter(FITS[k]).length])) as ChatList["counts"],
  };
}
export const sampleFlags = (): CommentFlag[] => [
  { id: 1, comment_id: "1", username: "quick.cash.daily", text: "Earn daily from home, join my telegram t.me/fastcash", categories: ["external_link", "spam_scam"], status: "suggested", auto: false, created_at: iso(1.5), permalink: null, caption: "Masala chai, the slow way" },
  { id: 2, comment_id: "2", username: "user88213", text: "you are such an idiot", categories: ["abuse_en"], status: "suggested", auto: false, created_at: iso(6), permalink: null, caption: "Winter menu is here" },
];
export const SAMPLE_SHIELD: ShieldSettings = { enabled: true, auto_hide: false, strictness: "usual" };
export const SAMPLE_MENU: InstagramMenu = {
  ice_breakers: [{ question: "Can I see the menu?", rule_id: 102 }, { question: "Do you deliver to my city?", rule_id: null }],
  menu: [{ title: "Order online", url: "https://example.com/order", rule_id: null }, { title: "Recipe guide", url: null, rule_id: 101 }],
};
