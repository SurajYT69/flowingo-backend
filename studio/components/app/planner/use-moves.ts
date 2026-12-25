"use client";
/* Moving a post to another day and copying one. Both work on the post's own account, whichever account is chosen on top. */
import { useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { plainError } from "@/lib/errors";
import { dayName, istDay } from "@/lib/format";
import type { PlanItem, PlanStatus } from "@/lib/v2";
import { bodyOf, planApi, titleOf, usePlacePost, useRefreshPlan, type Words } from "./data";
import { plusDays } from "./words";

/** The server asks for a new OK when the words or the picture change, not when the day does (planner.py, CONTENT). */
export const OK_NOTE: Partial<Record<PlanStatus, string>> = { approved: "It stays approved", in_review: "It still waits for an OK" };

export function useMoveDay() {
  const qc = useQueryClient(), place = usePlacePost(), refresh = useRefreshPlan(), saving = useRef(new Set<number>());
  return useCallback(async function go(x: PlanItem, date: string, back = false): Promise<void> {
    if (x.date === date || x.status === "posted") return;
    if (saving.current.has(x.id)) { toast("The last move of this post is still being saved"); return; }
    saving.current.add(x.id);
    await qc.cancelQueries({ queryKey: ["plan"] }); // an older answer on its way would put the post back
    place({ ...x, date });
    try {
      const now = { ...x, ...(await planApi.update(x.id, { date })) };
      refresh(now);
      const ok = now.status !== x.status && now.status === "in_review" ? "It needs an OK again" : OK_NOTE[now.status];
      toast(`${back ? "Moved back to" : "Moved to"} ${dayName(date)}${ok ? ". " + ok : ""}`, back ? {} : { undo: () => { go(now, x.date, true); } });
    } catch (e) { place(x); refresh(); toast(`Not moved, it is still on ${dayName(x.date)}. ${plainError(e)}`); }
    finally { saving.current.delete(x.id); }
  }, [qc, place, refresh]);
}

const dataUrl = async (src: string) => {
  const r = await fetch(src);
  if (!r.ok) throw new Error();
  const blob = await r.blob();
  return new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = no; f.readAsDataURL(blob); });
};

/** A draft with the same words and picture. The occasion stays behind (it belongs to a day), and so does the auto-reply (it belongs to one post). */
export function useCopyPost() {
  const refresh = useRefreshPlan(), busy = useRef(false);
  return useCallback(async (x: PlanItem, w: Words): Promise<PlanItem | null> => {
    if (busy.current) return null;
    busy.current = true;
    try {
      const next = plusDays(istDay(), 1), words = { ...w, title: titleOf(w), date: x.date > next ? x.date : next, occasion: "", rules: [] };
      let made = await planApi.create({ ...bodyOf(words, Object.keys(words) as (keyof Words)[]), status: "draft", ...(x.ig_user_id ? { ig: x.ig_user_id } : {}) }), lost = false;
      if (x.picture) try { made = { ...made, ...(await planApi.setPicture(made.id, await dataUrl(x.picture))) }; } catch { lost = true; }
      refresh(made);
      toast(["Copied as a draft", lost && "The picture could not be copied", w.rules.length > 0 && "Its auto-reply was not copied"].filter(Boolean).join(". "));
      return made;
    } catch (e) { toast("Not copied. " + plainError(e)); return null; }
    finally { busy.current = false; }
  }, [refresh]);
}
