"use client";
/* Save one creator or several: which lists they are in, and where things stand. The same sheet on Find, on their own page and for a selection. */
import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { plural } from "@/components/app/creators/campaign-words";
import { nameOf } from "@/components/app/creators/person-words";
import { useSaved, useSavedMutations } from "@/components/app/creators/saved-data";
import { STAGES, stageWord } from "@/components/app/stage-menu";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { qk, useAllCreators } from "@/lib/queries";
import { cn } from "@/lib/utils";

const LAST = "fg_last_list", SHOWN = 5;

export function SaveCreator({ open, onClose, usernames }: { open: boolean; onClose: () => void; usernames: string[] }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="gap-0 sm:max-w-[460px]"><SaveForm usernames={usernames} onClose={onClose} /></DialogContent>
    </Dialog>
  );
}

function SaveForm({ usernames, onClose }: { usernames: string[]; onClose: () => void }) {
  const qc = useQueryClient(), id = useId(), saved = useSaved(), { forget } = useSavedMutations(), known = useAllCreators().data?.results;
  const [last] = useState(() => Number(localStorage.getItem(LAST)) || null);
  const [ticks, setTicks] = useState<Record<number, boolean>>({});
  const [fresh, setFresh] = useState<string | null>(null); // the name of a new list; null = nobody asked for one
  const [picked, setPicked] = useState<string | null>(null);
  const [tried, setTried] = useState(false), [removing, setRemoving] = useState(false), [all, setAll] = useState(false);

  const n = usernames.length, one = n === 1;
  const who = one ? nameOf(known?.find((c) => c.username === usernames[0]) || { username: usernames[0] }) : plural(n, "creator");
  const at = (u: string) => saved.people.find((p) => p.username === u);
  const already = usernames.some(at), me = one ? at(usernames[0]) : undefined;
  const inside = (l: number) => usernames.filter((u) => at(u)?.lists.includes(l));
  // Somebody new: the list used last is the likely one. It steps back as soon as another list is chosen.
  const guess = !already && fresh === null && !Object.keys(ticks).length ? last : null;
  const on = (l: number) => ticks[l] ?? (inside(l).length === n || l === guess);
  const add = saved.lists.filter((l) => on(l.id) && inside(l.id).length < n), drop = saved.lists.filter((l) => !on(l.id) && inside(l.id).length === n);

  // Lists that matter now stand first: where they already are, then the likely one, then the newest.
  const order = [...saved.lists].sort((a, b) => inside(b.id).length - inside(a.id).length || Number(b.id === last) - Number(a.id === last) || b.id - a.id);

  // No stage of their own yet means "Saved", like everywhere else.
  const stageOf = (u: string) => at(u)?.stage || "shortlisted";
  const stages = [...new Set(usernames.map(stageOf))], now = stages.length > 1 ? "" : stages[0], stage = picked ?? now;
  const name = fresh?.trim() || "", listed = !!name || saved.lists.some((l) => on(l.id));
  // Without a list and without a stage nobody would be saved: then the stage does it.
  const move = usernames.filter((u) => (stage && stageOf(u) !== stage) || (!listed && !at(u)?.entry));
  const changed = !!(name || add.length || drop.length || move.length);

  const done = () => Promise.all([qk.lists, qk.pipeline, ["creators"], ["creator"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const save = useMutation({
    mutationFn: async () => {
      const put: { id: number; name: string; users: string[]; made?: boolean }[] = [];
      if (name) {
        const l = await api.createList(name);
        setFresh(null); setTicks((t) => ({ ...t, [l.id]: true })); // if the next step fails, trying again must not make a second list
        await api.addToList(l.id, usernames);
        put.push({ id: l.id, name, users: usernames, made: true });
      }
      for (const l of add) { const users = usernames.filter((u) => !inside(l.id).includes(u)); await api.addToList(l.id, users); put.push({ ...l, users }); }
      for (const l of drop) for (const u of usernames) await api.removeFromList(l.id, u);
      for (const u of move) await api.setStage(u, stage || "shortlisted");
      return {
        put, first: move.filter((u) => !at(u)?.entry),
        text: put.length ? `Saved to ${put.length === 1 ? put[0].name : plural(put.length, "list")}` : drop.length ? `Removed from ${drop.length === 1 ? drop[0].name : plural(drop.length, "list")}` : already ? `${who}: ${stageWord(stage)}` : "Saved",
        back: !drop.length && !(already && move.length), // only what was added can be taken back without losing notes
      };
    },
    onSuccess: ({ put, first, text, back }) => {
      if (put.length) localStorage.setItem(LAST, String(put[put.length - 1].id));
      const undo = async () => {
        try { for (const l of put) if (l.made) await api.deleteList(l.id); else for (const u of l.users) await api.removeFromList(l.id, u); for (const u of first) await api.removeFromPipeline(u); }
        catch (e) { toast(plainError(e)); }
        done();
      };
      toast(text, back ? { undo } : {});
      onClose();
    },
    onError: (e) => toast(plainError(e)),
    onSettled: done,
  });

  if (removing && me) return (
    <>
      <DialogTitle className="text-ink">Take {who} out of Saved?</DialogTitle>
      <DialogDescription className="mt-1.5 text-body">{[me.lists.length > 0 && `They leave ${plural(me.lists.length, "list")}.`, me.entry && "Where it stands, the price and your notes are deleted.", "You still find them under Find"].filter(Boolean).join(" ")}</DialogDescription>
      <div className="mt-6 flex gap-2.5 [&>*]:flex-1">
        <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => setRemoving(false)}>Cancel</button>
        <button type="button" className={cn(btn.primary, "bg-bad bg-none shadow-sm hover:bg-bad/90")} disabled={forget.isPending} onClick={() => forget.mutate(me, { onSuccess: onClose })}>{forget.isPending ? "Taking out" : "Take out"}</button>
      </div>
    </>
  );
  const asked = fresh !== null && saved.lists.length > 0, nameless = asked && !name; // the very first list may stay empty: saving works without one
  return (
    <form onSubmit={(e) => { e.preventDefault(); setTried(true); if (nameless) return document.getElementById(id + "new")?.focus(); if (changed) save.mutate(); else onClose(); }}>
      <DialogTitle className="text-ink">{already && one ? `${who} is saved` : `Save ${who}`}</DialogTitle>
      <DialogDescription className="mt-1 text-ui">{!already ? "Pick a list, or save without one" : one ? "Change the list, or where it stands" : "Some of them are saved already"}</DialogDescription>
      {saved.error ? <ErrorNote bare what={saved.missing} error={saved.error} onRetry={saved.retry} retrying={saved.fetching} className="mt-3" /> : saved.loading ? (
        <div role="status" aria-label="Loading" className="mt-4 space-y-2"><div className="h-15 rounded-xl bg-soft" /><div className="h-15 rounded-xl bg-soft" /></div>
      ) : (
        <>
          <fieldset className="mt-4">
            <legend className="sr-only">Lists</legend>
            <div className="space-y-2">
              {(all ? order : order.slice(0, SHOWN)).map((l) => {
                const some = inside(l.id).length;
                return (
                  <label key={l.id} className="flex min-h-15 cursor-pointer items-center gap-3 rounded-xl border border-line-strong bg-card px-3.5 py-2 transition-colors has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-2 has-focus-visible:ring-ring">
                    <input type="checkbox" className="peer sr-only" checked={on(l.id)} onChange={(e) => setTicks((t) => ({ ...t, [l.id]: e.target.checked }))} />
                    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-md border border-line-strong bg-card text-transparent peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white"><Check className="size-4.5" /></span>
                    <span className="min-w-0"><span className="block truncate text-lead font-medium text-ink">{l.name}</span>
                      <span className="block truncate text-ui text-muted-foreground">{some === n ? (one ? "Already in this list" : "All are in this list") : some ? `${some} of ${n} are in this list` : [l.client, l.count ? plural(l.count, "creator") : "Empty"].filter(Boolean).join(", ")}</span></span>
                  </label>
                );
              })}
              {!all && order.length > SHOWN && <button type="button" className={btn.ghost} onClick={() => setAll(true)}>Show {order.length - SHOWN} more</button>}
              {fresh === null && saved.lists.length > 0
                ? <button type="button" className={cn(btn.ghost, "text-brand-ink")} onClick={() => setFresh("")}><Plus aria-hidden />New list</button>
                : (
                  <label className="block pt-1"><span className="mb-1.5 block text-ui font-medium text-ink-2">{saved.lists.length ? "Name of the new list" : "Name your first list"}</span>
                    <input id={id + "new"} autoFocus={asked} className={field} value={fresh || ""} onChange={(e) => setFresh(e.target.value)} maxLength={120} placeholder="Winter blend" aria-invalid={tried && nameless} aria-describedby={tried && nameless ? id + "err" : undefined} />
                    {tried && nameless && <span id={id + "err"} role="alert" className="mt-1.5 block text-ui text-bad">Give the list a name</span>}</label>
                )}
            </div>
          </fieldset>
          <label className="mt-5 block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Where it stands</span>
            <select className={field} value={stage} onChange={(e) => setPicked(e.target.value)}>
              {!now && <option value="">Leave as it is</option>}
              {STAGES.map((s) => <option key={s.key} value={s.key}>{s.word}</option>)}
            </select></label>
          <div className="mt-6 flex gap-2.5">
            {me && <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => setRemoving(true)}>Take out</button>}
            <button type="submit" className={cn(btn.primary, "flex-1")} disabled={save.isPending}>{save.isPending ? "Saving" : changed || asked || !already ? "Save" : "Done"}</button>
          </div>
        </>
      )}
    </form>
  );
}
