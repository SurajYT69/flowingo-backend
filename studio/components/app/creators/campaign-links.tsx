"use client";
/* Links and hashtags of a campaign, folded away: the creators' pages, website links that count visits, and how live posts are recognised. */
import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { pageWords } from "@/components/app/creator-links";
import { CopyButton } from "@/components/app/share";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { creatorPage, useCreatorLinkMutations, useCreatorLinks } from "@/lib/pages";
import type { CampaignReport } from "@/lib/types";
import { cn } from "@/lib/utils";

export function LinksCard({ c, creators, canEdit, onSettings, className }: { c: CampaignReport["campaign"]; creators: { username: string; name: string }[]; canEdit: boolean; onSettings: () => void; className?: string }) {
  const id = useId(), [open, setOpen] = useState(false);
  const q = useCreatorLinks(c.id), m = useCreatorLinkMutations(c.id);
  const [url, setUrl] = useState("");
  const make = useMutation({ mutationFn: () => Promise.all(creators.map(async (x) => ({ ...x, link: (await api.utm(url.trim(), c.name, x.username)).url }))), onError: (e) => toast(plainError(e)) });
  const known = [c.brand && "@" + c.brand, ...c.hashtags.split(/\s+/)].filter(Boolean) as string[];
  return (
    <section className={cn("card-surface rounded-2xl", className)}>
      <h2><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring md:p-5">
        <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">Links and hashtags</span><span className="block truncate text-ui font-normal text-muted-foreground">{["Creator pages", "website links", ...known.slice(-1)].join(", ")}</span></span>
        <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-ink transition-transform", open && "rotate-180")} />
      </button></h2>
      {open && (
        <div id={id} className="divide-y divide-line px-4 pb-4 md:px-5 md:pb-5 [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
          <div>
            <h3 className="text-body font-medium text-ink">Creator pages</h3>
            <p className="mt-0.5 text-ui text-muted-foreground">Each creator’s own page with the brief. They add post links and screenshots there, without a login</p>
            {q.isError && !q.data ? <ErrorNote bare what="the creator pages" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /> : creators.length > 0 && (
              <ul className="mt-2 divide-y divide-line">
                {creators.map((x) => {
                  const p = q.data?.pages.find((y) => y.username === x.username);
                  return <li key={x.username} className="flex min-h-16 items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="block truncate text-body font-medium text-ink">{x.name}</span><span className="block text-ui text-muted-foreground">{!q.data ? "Loading" : p ? pageWords(p) : "No link yet"}</span></span>
                    {(canEdit || p?.url) && q.data && <CopyButton label="Copy" text={p?.url || (() => creatorPage(c.id, x.username).finally(m.fresh))} />}</li>;
                })}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-body font-medium text-ink">Website links that count visits</h3>
            <p className="mt-0.5 text-ui text-muted-foreground">One link per creator, so Google Analytics shows who brought people to your site</p>
            <form className="mt-3 space-y-2.5" onSubmit={(e) => { e.preventDefault(); if (url.trim()) make.mutate(); }}>
              <input className={field} inputMode="url" autoCapitalize="none" value={url} onChange={(e) => { setUrl(e.target.value); make.reset(); }} placeholder="yourbrand.in/winter" aria-label="Page of your website" required />
              <button className={cn(btn.secondary, "w-full")} disabled={make.isPending || !creators.length}>{!creators.length ? "Add a creator first" : make.isPending ? "Making the links" : "Make the links"}</button>
            </form>
            {make.data && <ul className="mt-2 divide-y divide-line">{make.data.map((x) => <li key={x.username} className="flex min-h-16 items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="block truncate text-body font-medium text-ink">{x.name}</span><span className="block truncate text-ui text-muted-foreground">{x.link}</span></span><CopyButton label="Copy" text={x.link} /></li>)}</ul>}
          </div>
          <div>
            <h3 className="text-body font-medium text-ink">How we find live posts</h3>
            <p className="mt-0.5 text-ui text-muted-foreground">{known.length ? `Posts with ${known.join(" or ")} count by themselves. Stories are not visible to us, so mark those as posted` : "We cannot find live posts yet. Add the brand’s @name or a hashtag"}</p>
            {canEdit && <button type="button" className={cn(btn.ghost, "-ml-3 mt-1 text-brand hover:text-brand")} onClick={onSettings}>{known.length ? "Change" : "Add one"}</button>}
          </div>
        </div>
      )}
    </section>
  );
}
