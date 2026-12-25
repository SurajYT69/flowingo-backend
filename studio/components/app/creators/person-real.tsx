"use client";
/* The creator's real numbers. Public numbers do not say who follows somebody or how many people a post reaches. Only the creator can share that:
   they open our link, connect their Instagram for reading only, and the answer lands here. Backend: modules/optin.py. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { confirmAsk } from "@/components/app/ask";
import { onDay, plural } from "@/components/app/creators/campaign-words";
import { Fact, RowButton } from "@/components/app/creators/person-rows";
import { shortName } from "@/components/app/creators/person-words";
import { CopyButton, WhatsAppButton } from "@/components/app/share";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, ErrorNote } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { compact, istDay, pct, timeLeft } from "@/lib/format";
import type { Creator, KV } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Kit {
  snapshot_at: string; audience_note: string | null;
  profile: { username?: string; followers_count?: number };
  audience: Partial<Record<"age" | "gender" | "city" | "country", KV[]>>;
  posts_summary: { count: number; median_reach: number | null; median_reel_views: number | null; median_er_on_reach: number | null };
  stories_summary: { live_count: number; median_reach: number | null };
}
interface Invite { id: number; expected_handle: string | null; username: string | null; status: "pending" | "connected" | "revoked" | "expired"; url: string | null; created_at: string; expires_at: string; revoked_at: string | null }
const P = "/api/influencers/opt-in", LIST = ["opt-in"] as const;
const day = (at: string) => onDay(istDay(at));

/** Where it stands with one creator: nothing yet, waiting for them, or shared. */
export function useRealNumbers(u: string) {
  const list = useQuery({ queryKey: LIST, queryFn: () => call<Invite[]>(P), staleTime: 30_000 });
  const mine = (list.data || []).filter((o) => [o.username, o.expected_handle].some((h) => h?.toLowerCase() === u));
  const shared = mine.find((o) => o.status === "connected"), last = mine[0];
  const waiting = !shared && last?.status === "pending" && timeLeft(last.expires_at) ? last : undefined;
  const kit = useQuery({ queryKey: [...LIST, shared?.id], queryFn: () => call<Invite & { media_kit: Kit | null }>(`${P}/${shared!.id}`), enabled: !!shared, staleTime: 60_000 });
  return { list, shared, waiting, last, kit };
}
export type RealNumbers = ReturnType<typeof useRealNumbers>;

/** The row in the list: ask, or how it stands. */
export function AskRow({ c, real, onOpen }: { c: Creator; real: RealNumbers; onOpen: () => void }) {
  const { list, shared, waiting, last } = real;
  if (shared) return null;
  if (list.isError && !list.data) return <li><ErrorNote bare what="what they shared" error={list.error} onRetry={() => list.refetch()} retrying={list.isFetching} /></li>;
  const old = last && !waiting ? (last.status === "revoked" ? `Sharing ended${last.revoked_at ? ` on ${day(last.revoked_at)}` : ""}. You can ask again` : `Your link ran out on ${day(last.expires_at)}. Send a new one`) : null;
  return <RowButton title={waiting ? `Waiting for ${shortName(c)}’s real numbers` : "Ask for their real numbers"} sub={waiting ? `Link made on ${day(waiting.created_at)}. It works until ${day(waiting.expires_at)}` : old || "Who follows them, by age and city, and how many people a post reaches"} onClick={onOpen} />;
}

export function AskDialog({ c, real, open, onClose }: { c: Creator; real: RealNumbers; open: boolean; onClose: () => void }) {
  return <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="gap-0 sm:max-w-[480px]"><Ask c={c} waiting={real.waiting} onClose={onClose} /></DialogContent></Dialog>;
}

function Ask({ c, waiting, onClose }: { c: Creator; waiting?: Invite; onClose: () => void }) {
  const qc = useQueryClient(), name = shortName(c), [made, setMade] = useState<Invite | null>(null), now = made || waiting;
  /** One link for each creator: the same one again as long as it works. */
  const link = async () => {
    if (now?.url) return now.url;
    const r = await call<Invite>(P + "/invites", { method: "POST", body: { expected_handle: c.username } });
    setMade(r); qc.invalidateQueries({ queryKey: LIST });
    return r.url || "";
  };
  const words = async () => `Hi${name.startsWith("@") ? "" : " " + name}, could you share your real Instagram numbers with us? Open this link and connect your account. We only read numbers. We cannot post or read your messages, and you can stop it any time: ${await link()}`;
  const off = useMutation({
    mutationFn: (id: number) => call(`${P}/${id}/revoke`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: LIST }); toast("The link is turned off"); onClose(); },
    onError: (e) => toast(plainError(e)),
  });
  return (
    <>
      <DialogTitle className="text-ink">{waiting ? `Waiting for ${name}’s real numbers` : `Ask ${name} for their real numbers`}</DialogTitle>
      <DialogDescription className="mt-1.5 text-body">{waiting ? `You made this link on ${day(waiting.created_at)}. It works until ${day(waiting.expires_at)}. When they share, their numbers show up on this page` : "They open a link and connect their Instagram, for reading only. You then see:"}</DialogDescription>
      {!waiting && <ul className="mt-3 list-disc space-y-1 pl-5 text-body text-ink-2 marker:text-muted-foreground"><li>who follows them, by age, gender and city</li><li>how many people their posts, reels and stories reach</li></ul>}
      <div className="mt-6 flex flex-col gap-2.5">
        <WhatsAppButton make={words} className="w-full">{waiting ? "Send it again on WhatsApp" : "Send on WhatsApp"}</WhatsAppButton>
        <CopyButton text={link} className={cn(btn.tall, "w-full")} />
        {waiting && <button type="button" className={btn.ghost} disabled={off.isPending} onClick={() => off.mutate(waiting.id)}>Turn the link off</button>}
      </div>
      <p className="mt-3 text-ui text-muted-foreground">{made?.expires_at ? `The link works until ${day(made.expires_at)}` : "They can stop sharing at any time. Flowingo never posts and never reads their messages"}</p>
    </>
  );
}

/** What they shared, with its date. */
export function SharedNumbers({ c, real, canEdit, onAsk, className }: { c: Creator; real: RealNumbers; canEdit: boolean; onAsk: () => void; className?: string }) {
  const qc = useQueryClient(), { shared, kit: q } = real, k = q.data?.media_kit, name = shortName(c);
  const again = useMutation({
    mutationFn: () => call(`${P}/${shared!.id}/refresh`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: LIST }); toast("These are their numbers from today"); },
  });
  // Instagram ends the access by itself when a password changes or the creator takes it back. Then only a new link helps.
  const ended = again.isError && /token|expired|permission|session|not connected|revoked/i.test(again.error.message);
  const end = useMutation({
    mutationFn: () => call(`${P}/${shared!.id}/revoke`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: LIST }); toast("Their numbers are removed"); },
    onError: (e) => toast(plainError(e)),
  });
  if (!shared) return null;
  const all = k?.profile.followers_count, other = shared.username && shared.username.toLowerCase() !== c.username ? shared.username : null;
  const share = (rows: KV[] | undefined, of?: number) => { const sum = of || (rows || []).reduce((n, r) => n + r.value, 0); return (rows || []).map((r) => ({ key: r.key, share: sum ? r.value / sum : 0 })); };
  const women = share(k?.audience.gender).find((r) => r.key === "F")?.share, men = share(k?.audience.gender).find((r) => r.key === "M")?.share;
  const india = share(k?.audience.country, all).find((r) => r.key === "IN")?.share;
  const age = share(k?.audience.age).slice(0, 4), city = share(k?.audience.city, all).slice(0, 4);
  return (
    <section aria-labelledby="real" className={cn("card-surface rounded-2xl px-4 py-4 md:px-5", className)}>
      <h2 id="real" className="text-title font-semibold tracking-[-0.015em] text-ink">{name.startsWith("@") ? "Their" : `${name}’s`} real numbers</h2>
      <p className="text-ui text-muted-foreground">{k ? `Shared from inside their Instagram, as of ${day(k.snapshot_at)}` : "Shared from inside their Instagram"}</p>
      {other && <p className="mt-2 rounded-xl bg-warn/10 px-3.5 py-2.5 text-ui text-warn">They connected @{other}, not @{c.username}. These numbers belong to @{other}</p>}
      {q.isError && !k ? <ErrorNote bare what="these numbers" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} className="mt-2" />
        : !k ? (q.isPending ? <div role="status" aria-label="Loading" className="mt-4 space-y-3"><div className="h-12 rounded-xl bg-soft" /><div className="h-24 rounded-xl bg-soft" /></div> : <p className="mt-3 text-body text-ink-2">Nothing has arrived yet. Get fresh numbers to ask Instagram once more</p>) : (
        <>
          <dl className="mt-2 divide-y divide-line">
            <Fact label="People a post reaches" note={`usual, from ${plural(k.posts_summary.count, "post")}`} value={compact(k.posts_summary.median_reach)} />
            <Fact label="Usual views on a reel" note={k.posts_summary.median_reel_views == null ? "no reel in these posts" : undefined} value={compact(k.posts_summary.median_reel_views)} />
            <Fact label="Engagement on reach" note="out of 100 people who saw it, how many reacted" value={pct(k.posts_summary.median_er_on_reach, 1)} />
            <Fact label="People a story reaches" note={k.stories_summary.live_count ? `from ${plural(k.stories_summary.live_count, "story", "stories")} on that day` : "no story was live on that day"} value={compact(k.stories_summary.median_reach)} />
          </dl>
          <h3 className="mt-3 text-lead font-medium text-ink">Who follows them</h3>
          {k.audience_note && !age.length ? <p className="mt-1 text-ui text-muted-foreground">Instagram tells this only for accounts with 100 followers or more</p> : (
            <div className="mt-2 grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {age.length > 0 && <Shares title="Age" rows={age.map((r) => ({ ...r, key: r.key.replace("-", " to ") }))} />}
              {city.length > 0 && <Shares title="City" rows={city.map((r) => ({ ...r, key: r.key.split(",")[0] }))} />}
            </div>
          )}
          {(women != null || india != null) && <p className="mt-4 text-body text-ink-2">{[women != null && `${pct(women, 0)} women`, men != null && `${pct(men, 0)} men`, india != null && `${pct(india, 0)} live in India`].filter(Boolean).join(", ")}</p>}
        </>
      )}
      {again.isError && <p role="alert" className="mt-4 text-ui text-warn">{ended ? `Instagram no longer lets us read them. ${k ? "The numbers above stay. " : ""}Send ${name} a new link` : plainError(again.error)}</p>}
      {canEdit && !q.isError && <div className="mt-4 flex flex-wrap gap-2.5">
        {ended ? <button type="button" className={btn.secondary} onClick={onAsk}>Send a new link</button>
          : <button type="button" className={btn.secondary} disabled={again.isPending} onClick={() => again.mutate()}>{again.isPending ? "Asking Instagram" : "Get fresh numbers"}</button>}
        <button type="button" className={btn.ghost} disabled={end.isPending} onClick={async () => { if (await confirmAsk({ title: "Remove their real numbers?", body: "What they shared is deleted and Flowingo can no longer read it. To see it again, they have to connect once more", confirm: "Remove" })) end.mutate(); }}>Remove</button>
      </div>}
    </section>
  );
}

function Shares({ title, rows }: { title: string; rows: { key: string; share: number }[] }) {
  const top = Math.max(...rows.map((r) => r.share), 0.01);
  return (
    <div>
      <h4 className="text-ui text-muted-foreground">{title}</h4>
      <ul className="mt-1.5 space-y-2.5">
        {rows.map((r) => <li key={r.key}><span className="flex items-baseline justify-between gap-3 text-ui"><span className="truncate text-ink">{r.key}</span><span className="font-medium text-ink tnum">{pct(r.share, 0)}</span></span>
          <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-ink/35" style={{ width: `${(r.share / top) * 100}%` }} /></span></li>)}
      </ul>
    </div>
  );
}
