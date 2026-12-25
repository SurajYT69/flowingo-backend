"use client";
import type { CountKey } from "./nav";
import { demoAttention } from "@/lib/demo";
import { useAccount, useAttention, useDemo } from "@/lib/v2";

/** Two numbers in the menu, and both mean one thing: Home = things to do, Messages = people waiting for an answer in the selected account. */
export function useCounts(): Partial<Record<CountKey, number>> {
  const demo = useDemo();
  const { account } = useAccount();
  const att = useAttention(!demo);
  const r = demo ? demoAttention : att.data;
  const items = r?.items || [];
  const waiting = r?.waiting ? r.waiting[(!demo && account?.ig_user_id) || ""] : items.filter((i) => i.kind === "chats_waiting").reduce((n, i) => n + (i.count || 1), 0);
  return { home: items.length || undefined, messages: waiting || undefined };
}
