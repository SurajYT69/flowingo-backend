"use client";
/* Campaign detail: one private link per creator, and the Insights screenshots they sent. Numbers count only after someone confirms them here. */
import { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, Link2, Link2Off } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { Switch } from "@/components/app/comment-shield";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Segment } from "@/components/ui/tabs";
import { btn, field } from "@/components/ui/kit";
import { ago, cap, shortDate } from "@/lib/format";
import { METRICS, METRIC_WORD, copyLink, useCreatorLinkMutations, useCreatorLinks, type Metric, type Proof } from "@/lib/pages";
import type { Deliverable } from "@/lib/types";
import { cn } from "@/lib/utils";

const DOT = { live: "bg-live", expired: "bg-warn", off: "bg-line-strong" };

export function CreatorLinks({ id, deliverables }: { id: number; deliverables: Deliverable[] }) {
  const q = useCreatorLinks(id), m = useCreatorLinkMutations(id);
  const [make, setMake] = useState<string | null>(null);
  const [check, setCheck] = useState<Proof | null>(null);
  const names = [...new Set(deliverables.filter((d) => d.status !== "cancelled").map((d) => d.username))].sort();
  const pages = q.data?.pages || [], waiting = (q.data?.proofs || []).filter((p) => p.status === "new");
  const kindOf = (p: Proof) => cap(deliverables.find((d) => d.id === p.deliverable_id)?.kind || "post");
  if (!names.length) return null;
  return (
    <>
      {waiting.length > 0 && (
        <section className="card-surface p-5" aria-labelledby="proofs-h">
          <h3 id="proofs-h" className="text-lead font-semibold text-ink">Screenshots to check</h3>
          <p className="mt-0.5 text-ui text-muted-foreground">Numbers count in this campaign only after you confirm them</p>
          <ul className="mt-3 divide-y divide-line">
            {waiting.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5 last:pb-0">
                <span className="block h-12 w-9 shrink-0 overflow-hidden rounded-[4px] border border-line bg-soft">{p.image && <img src={p.image} alt="" loading="lazy" className="size-full object-cover object-top" />}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-ui font-medium text-ink">@{p.username}</span><span className="block text-caption text-muted-foreground">{kindOf(p)}, sent {ago(p.created_at)}</span></span>
                <button type="button" className={cn(btn.secondary, btn.sm)} onClick={() => setCheck(p)}>Check numbers</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card-surface p-5" aria-labelledby="links-h">
        <h3 id="links-h" className="text-lead font-semibold text-ink">Creator links</h3>
        <p className="mt-0.5 text-ui text-muted-foreground">A private page with the brief, where the creator adds post links and Insights screenshots. No login</p>
        {q.isError ? <p className="mt-4 text-ui text-bad">{(q.error as Error).message}</p> : (
          <ul className="mt-3 divide-y divide-line">
            {names.map((u) => {
              const p = pages.find((x) => x.username === u);
              return (
                <li key={u} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 last:pb-0">
                  <span className="min-w-0 flex-1"><span className="block truncate text-ui font-medium text-ink">@{u}</span>
                    <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                      {p ? <><span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[p.state])} />{p.state === "live" ? `Works until ${shortDate(p.expires_at.slice(0, 10))}, ${p.opens ? `opened ${p.opens === 1 ? "once" : `${p.opens} times`}, last ${ago(p.last_open_at)}` : "not opened yet"}` : p.state === "expired" ? "Expired" : "Turned off"}</> : q.isLoading ? "Loading" : "No link yet"}
                    </span></span>
                  {p?.url ? (
                    <span className="flex items-center gap-1">
                      <button type="button" className={cn(btn.secondary, btn.sm)} onClick={() => copyLink(p.url!)}><Copy />Copy link</button>
                      <a className={btn.icon} href={p.url} target="_blank" rel="noreferrer" aria-label={`Open the page of @${u}`}><ExternalLink /></a>
                      <button type="button" className={btn.icon} aria-label={`Turn off the link of @${u}`} onClick={async () => { if (await confirmAsk({ title: `Turn off the link of @${u}?`, body: "They can no longer open the brief or send anything. What they already sent stays.", confirm: "Turn off" })) m.revoke.mutate(p.id); }}><Link2Off /></button>
                    </span>
                  ) : <button type="button" className={cn(btn.secondary, btn.sm)} disabled={!q.data} onClick={() => setMake(u)}><Link2 />{p ? "New link" : "Create link"}</button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {make && <MakeDialog username={make} m={m} onClose={() => setMake(null)} />}
      {check && <ProofDialog p={check} kind={kindOf(check)} m={m} onClose={() => setCheck(null)} />}
    </>
  );
}

type M = ReturnType<typeof useCreatorLinkMutations>;

function MakeDialog({ username, m, onClose }: { username: string; m: M; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [fee, setFee] = useState(false);
  const [days, setDays] = useState<"30" | "60" | "90">("60");
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="gap-0 rounded-2xl p-6 shadow-lg sm:max-w-[480px]">
        <DialogTitle className="text-title font-semibold tracking-[-0.01em] text-ink">Link for @{username}</DialogTitle>
        <DialogDescription className="mt-1 text-ui text-muted-foreground">They see the campaign name, brand, brief, hashtags and their own posts. Budget, goal, notes and other creators stay hidden</DialogDescription>
        <form className="mt-5 space-y-5" onSubmit={(e) => { e.preventDefault(); m.make.mutate({ username, message, show_fee: fee, days: Number(days) }, { onSuccess: (r) => { if (r.url) copyLink(r.url); onClose(); } }); }}>
          <label className="block"><span className="mb-1.5 block text-caption text-muted-foreground">Message, optional</span><textarea rows={3} maxLength={2000} className={cn(field, "h-auto py-2")} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi, here is everything for the reel" /></label>
          <Switch label="Show their fee" sub="Anyone with the link can read it" on={fee} onChange={setFee} />
          <div><span className="mb-1.5 block text-caption text-muted-foreground">Link works for</span><Segment value={days} onChange={setDays} items={[{ value: "30", label: "30 days" }, { value: "60", label: "60 days" }, { value: "90", label: "90 days" }]} /></div>
          <div className="flex justify-end gap-2"><button type="button" className={btn.ghost} onClick={onClose}>Cancel</button><button className={btn.primary} disabled={m.make.isPending}><Link2 />{m.make.isPending ? "Making the link" : "Create and copy"}</button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProofDialog({ p, kind, m, onClose }: { p: Proof; kind: string; m: M; onClose: () => void }) {
  const [f, setF] = useState<Partial<Record<Metric, string>>>({});
  const read = m.read.data?.read || p.read;
  const asked = useRef(false);
  const fill = (r: Proof["read"]) => setF((c) => ({ ...Object.fromEntries(Object.entries(r?.numbers || {}).map(([k, v]) => [k, String(v)])), ...c }));
  useEffect(() => { // opening the screenshot is the request to read it; the answer is kept, so it is read only once
    if (asked.current) return;
    asked.current = true;
    m.read.mutate(p.id, { onSuccess: (r) => fill(r.read) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = m.confirm.isPending || m.reject.isPending;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-32px)] gap-0 overflow-y-auto rounded-2xl p-6 shadow-lg sm:max-w-[720px]">
        <DialogTitle className="text-title font-semibold tracking-[-0.01em] text-ink">{kind} by @{p.username}</DialogTitle>
        <DialogDescription className="mt-1 text-ui text-muted-foreground" role="status">{m.read.isPending ? "Reading the numbers, about 10 seconds" : m.read.isError ? "Type the numbers you see" : "Compare each number with the screenshot, then confirm"}</DialogDescription>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {p.image && <a href={p.image} target="_blank" rel="noreferrer" aria-label="Open the screenshot in full size" className="block max-h-[44dvh] overflow-y-auto rounded-xl border border-line bg-soft sm:max-h-[60dvh]"><img src={p.image} alt={`Insights screenshot from @${p.username}`} className="w-full" /></a>}
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.confirm.mutate({ id: p.id, numbers: f }, { onSuccess: onClose }); }}>
            {read && !read.is_insights && <p className="rounded-lg bg-warn/10 px-3 py-2 text-ui text-warn">This may not be an Insights screenshot. Check it before you confirm</p>}
            <div className="grid grid-cols-2 gap-3">
              {METRICS.map((k) => (
                <label key={k} className="block"><span className="mb-1.5 block text-caption text-muted-foreground">{METRIC_WORD[k]}{read?.rounded.includes(k) && ", rounded"}</span>
                  <input className={cn(field, "tnum")} inputMode="numeric" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
              ))}
            </div>
            <p className="text-caption text-muted-foreground">Leave out what the screenshot does not show. It is deleted 30 days after you confirm; the numbers stay</p>
            <div className="flex justify-between gap-2">
              <button type="button" className={cn(btn.ghost, "text-bad hover:text-bad")} disabled={busy} onClick={async () => { if (await confirmAsk({ title: "Reject this screenshot?", body: "The picture is deleted now. The creator can send another one.", confirm: "Reject" })) m.reject.mutate(p.id, { onSuccess: onClose }); }}>Reject</button>
              <button className={btn.primary} disabled={busy || m.read.isPending}>{m.confirm.isPending ? "Saving" : "Confirm numbers"}</button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
