"use client";
/* What else is known about a creator, who they name in their captions, and three small jobs: change the topic, link a YouTube channel, make a website link that counts visits. */
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { plural } from "@/components/app/creators/campaign-words";
import { useLeft } from "@/components/app/creators/find-new";
import { lookupProblem, pageOf, placesOf, shortName } from "@/components/app/creators/person-words";
import { CopyButton, WhatsAppLink } from "@/components/app/share";
import { chip } from "@/components/discover/filter-chip";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { ago, cap, compact, daysAgo, pct, shortDate } from "@/lib/format";
import { qk, useAllCreators, useCampaigns, useLookup, useNiches } from "@/lib/queries";
import type { Creator } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What the trade calls an account of this size, with what the word means. The same steps as on the server (config.json, tiers). */
const SIZE: [number, string][] = [[1e6, "Mega, over 1M followers"], [1e5, "Mid, 100K to 1M followers"], [1e4, "Micro, 10K to 100K followers"], [1e3, "Nano, 1K to 10K followers"], [0, "Tiny, under 1K followers"]];
const out = "text-ink underline decoration-line-strong underline-offset-4 outline-none hover:decoration-ink focus-visible:ring-2 focus-visible:ring-ring rounded-sm";

export function About({ c, onTopic, onYouTube }: { c: Creator; onTopic?: () => void; onYouTube?: () => void }) {
  const m = c.metrics, places = placesOf(m).join(", "), last = m.last_post_days_ago != null ? daysAgo(m.last_post_days_ago) : m.last_post && ago(m.last_post);
  const change = (words: string, go?: () => void) => go && <button type="button" onClick={go} className="hit rounded-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{words}</button>;
  const rows: [string, React.ReactNode][] = [
    ["Topic", <span key="t" className="flex flex-wrap gap-x-3"><span>{[...m.niches.map(cap), m.sub_niche].filter(Boolean).join(", ") || "Not known"}</span>{change("Change", onTopic)}</span>],
    ["Size", SIZE.find(([from]) => m.followers >= from)?.[1]],
    ["Style", m.content_style ? cap(m.content_style) : null],
    ["Language", m.content_language || (m.languages || []).map(cap).join(", ")],
    ["Place", places],
    ["Posts", [m.total_posts != null && `${compact(m.total_posts)} in total`, m.posts_per_week != null && `${m.posts_per_week} a week`, last && `the last one ${last}`].filter(Boolean).join(", ")],
    ["Paid posts", m.sponsored_share != null ? `${pct(m.sponsored_share, 0)} of their latest posts` : null],
    ["Safe for brands", m.brand_safe == null ? null : m.brand_safe ? "Yes" : "Look at their posts first"],
    ["Email", m.contact_email && <a className={cn(out, "hit break-all")} href={`mailto:${m.contact_email}`}>{m.contact_email}</a>],
    ["Phone", m.contact_phone && <a className={cn(out, "hit")} href={`tel:${m.contact_phone}`}>{m.contact_phone}</a>],
    ["Website", c.website && <a className={cn(out, "hit break-all")} href={c.website} target="_blank" rel="noreferrer">{c.website.replace(/^https?:\/\/(www\.)?/, "")}</a>],
    ["YouTube", c.youtube
      ? <><a className={cn(out, "hit")} href={`https://youtube.com/${c.youtube.handle || "channel/" + c.youtube.id}`} target="_blank" rel="noreferrer">{c.youtube.title}</a><span className="block text-muted-foreground tnum">{compact(c.youtube.subscribers)} subscribers, {compact(c.youtube.median_views)} usual views in the last 15 videos</span></>
      : c.youtube_enabled ? <span className="flex flex-wrap gap-x-3">Not linked{change("Link a channel", onYouTube)}</span> : "Not switched on for your team yet"],
  ];
  return (
    <dl className="space-y-3 text-body">
      {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid grid-cols-[112px_minmax(0,1fr)] gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-ink">{v}</dd></div>)}
    </dl>
  );
}

/** Accounts they name in their captions. A brand here is a hint who they have worked with. */
export function Named({ c, canEdit }: { c: Creator; canEdit: boolean }) {
  const mine = new Set((useAllCreators().data?.results || []).map((r) => r.username)), { words } = useLeft();
  const look = useLookup(), [failed, setFailed] = useState<Record<string, string>>({});
  const busy = look.isPending ? look.variables?.handles[0] : null;
  const get = (h: string) => look.mutate({ handles: [h] }, {
    onSuccess: ([r]) => { if (r?.ok) toast(`We have the numbers of @${h}`); else setFailed((s) => ({ ...s, [h]: lookupProblem(r?.message || "") })); },
  });
  return (
    <>
      <ul className="divide-y divide-line">
        {(c.metrics.collabs || []).map((x) => (
          <li key={x.handle} className="flex min-h-16 items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <a href={`https://instagram.com/${x.handle}`} target="_blank" rel="noreferrer" className="hit block truncate rounded-sm text-body font-medium text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">@{x.handle}</a>
              <p className="text-ui text-muted-foreground">{failed[x.handle] || `${plural(x.posts, "post")}${x.sponsored ? `, ${x.sponsored} paid` : ""}, last on ${shortDate(x.last)}`}</p>
            </div>
            {mine.has(x.handle) ? <Link href={pageOf(x.handle)} className={btn.secondary}>Open</Link>
              : canEdit && !failed[x.handle] && <button type="button" className={btn.secondary} disabled={look.isPending} onClick={() => get(x.handle)}>{busy === x.handle ? "Asking" : "Get numbers"}</button>}
          </li>
        ))}
      </ul>
      {canEdit && <p className="mt-2 text-ui text-muted-foreground">Read from their last 25 captions, so a name can be wrong. Each one counts as 1 new creator{words && `. ${words}`}</p>}
    </>
  );
}

/* ---------- small jobs, each in its own dialog ---------- */
type DialogProps = { c: Creator; open: boolean; onClose: () => void };
const Frame = ({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) => <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="gap-0 sm:max-w-[520px]">{children}</DialogContent></Dialog>;
export const TopicDialog = ({ open, ...p }: DialogProps) => <Frame open={open} onClose={p.onClose}><Topic {...p} /></Frame>;
export const YouTubeDialog = ({ open, ...p }: DialogProps) => <Frame open={open} onClose={p.onClose}><YouTube {...p} /></Frame>;
export const VisitLinkDialog = ({ open, ...p }: DialogProps) => <Frame open={open} onClose={p.onClose}><VisitLink {...p} /></Frame>;

function Topic({ c, onClose }: { c: Creator; onClose: () => void }) {
  const all = useNiches(), qc = useQueryClient(), own = c.metrics.niche_source === "manual";
  const [pick, setPick] = useState(c.metrics.niches);
  const save = useMutation({
    mutationFn: (n: string[]) => api.setNiche(c.username, n),
    onSuccess: (_r, n) => { qc.invalidateQueries({ queryKey: ["creator"] }); qc.invalidateQueries({ queryKey: ["creators"] }); toast(n.length ? "Topic saved. Their usual price follows it" : "Flowingo chooses the topic again"); onClose(); },
    onError: (e) => toast(plainError(e)),
  });
  return (
    <>
      <DialogTitle className="text-ink">What do they post about?</DialogTitle>
      <DialogDescription className="mt-1 text-ui">{own ? "You chose this." : "Flowingo read this from their bio and captions."} Up to 3, the first one counts for the price</DialogDescription>
      {all.isError ? <ErrorNote bare what="the topics" error={all.error} onRetry={() => all.refetch()} retrying={all.isFetching} className="mt-3" /> : (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Topics">
          {(all.data || []).map((n) => { const on = pick.includes(n); return <button key={n} type="button" aria-pressed={on} disabled={!on && pick.length >= 3} className={cn(chip(on), "disabled:opacity-45")} onClick={() => setPick(on ? pick.filter((x) => x !== n) : [...pick, n])}>{cap(n)}</button>; })}
        </div>
      )}
      <div className="mt-6 flex gap-2.5">
        {own && <button type="button" className={cn(btn.secondary, btn.tall)} disabled={save.isPending} onClick={() => save.mutate([])}>Let Flowingo choose</button>}
        <button type="button" className={cn(btn.primary, "flex-1")} disabled={!pick.length || save.isPending} onClick={() => save.mutate(pick)}>{save.isPending ? "Saving" : "Save"}</button>
      </div>
    </>
  );
}

function YouTube({ c, onClose }: { c: Creator; onClose: () => void }) {
  const qc = useQueryClient(), [h, setH] = useState(c.youtube?.handle || c.youtube_hint || "");
  const link = useMutation({ mutationFn: () => api.linkYouTube(c.username, h.trim()), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.creator(c.username) }); toast("YouTube channel linked"); onClose(); }, onError: (e) => toast(plainError(e)) });
  return (
    <>
      <DialogTitle className="text-ink">YouTube channel</DialogTitle>
      <DialogDescription className="mt-1 text-ui">You see their subscribers and usual views beside the Instagram numbers</DialogDescription>
      <form onSubmit={(e) => { e.preventDefault(); if (h.trim()) link.mutate(); }}>
        <label className="mt-4 block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Name of the channel</span><input autoFocus className={field} value={h} onChange={(e) => setH(e.target.value)} placeholder="@channelname" autoCapitalize="none" spellCheck={false} /></label>
        <button className={cn(btn.primary, "mt-5 w-full")} disabled={!h.trim() || link.isPending}>{link.isPending ? "Asking YouTube" : "Link the channel"}</button>
      </form>
    </>
  );
}

/** Visits from this link show up in the customer's own website statistics under the creator's name. */
function VisitLink({ c }: { c: Creator }) {
  const camps = useCampaigns().data || [];
  const [url, setUrl] = useState(""), [camp, setCamp] = useState("");
  const make = useMutation({ mutationFn: () => api.utm(url.trim(), camp || "creators", c.username), onError: (e) => toast(plainError(e)) });
  const made = make.data?.url;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (url.trim()) make.mutate(); }}>
      <DialogTitle className="text-ink">Website link that counts visits</DialogTitle>
      <DialogDescription className="mt-1 text-ui">Give it to {shortName(c)}. Your website statistics then show who came from them</DialogDescription>
      <label className="mt-4 block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Your page</span><input autoFocus className={field} inputMode="url" value={url} onChange={(e) => { setUrl(e.target.value); make.reset(); }} placeholder="yoursite.com/winter" autoCapitalize="none" spellCheck={false} /></label>
      <label className="mt-4 block"><span className="mb-1.5 block text-ui font-medium text-ink-2">For which campaign?</span>
        <select className={field} value={camp} onChange={(e) => { setCamp(e.target.value); make.reset(); }}><option value="">None</option>{camps.map((x) => <option key={x.id} value={x.name}>{x.name}</option>)}</select></label>
      {made ? (
        <>
          <p className="mt-5 break-all rounded-xl bg-soft px-4 py-3 text-ui text-ink">{made}</p>
          <div className="mt-4 flex gap-2.5"><CopyButton text={made} className={btn.tall} /><WhatsAppLink text={made} className="flex-1" /></div>
        </>
      ) : <button className={cn(btn.primary, "mt-5 w-full")} disabled={!url.trim() || make.isPending}>{make.isPending ? "Making the link" : "Make the link"}</button>}
    </form>
  );
}
