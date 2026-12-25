"use client";
/* One post of a campaign: is it live, the creator's page, the date and fee, the numbers. Opens from the row of a creator. */
import Link from "next/link";
import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight, ExternalLink, Trash2, Undo2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { CreatorPageBox } from "@/components/app/creator-links";
import { StageMenu } from "@/components/app/stage-menu";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { compact, istDay } from "@/lib/format";
import { METRICS, METRIC_WORD, type CreatorLink } from "@/lib/pages";
import type { Deliverable, Kind, PipelineItem } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { KindPicker } from "./campaign-kind";
import { kindWord, onDay, postLine, postLink, rupees } from "./campaign-words";

const AD: Record<string, { text: string; tone?: string }> = {
  properly_disclosed: { text: "Yes" }, denied_sponsorship: { text: "It says not sponsored", tone: "text-bad" },
  likely_hidden: { text: "Not found", tone: "text-warn" }, unclear: { text: "Not found", tone: "text-warn" },
};
export const adWords = (d: Deliverable) => AD[d.disclosure || ""] || { text: "Not read yet" };

/** Marks a post as live. A story has no link we can read, so the word of the customer is enough. */
export function useMarkPosted(id: number, onSaved: () => void) {
  return useMutation({
    mutationFn: async ({ d, link = "" }: { d: Deliverable; link?: string; name: string }) => {
      const url = postLink(link);
      await api.editDeliverable(d.id, { status: "posted", ...(url ? { url } : {}) });
      if (url) await api.matchCampaign(id).catch(() => null); // it is saved; its numbers also come with the next check
    },
    onSuccess: (_r, { d, name }) => { onSaved(); toast(`${name}: ${kindWord(d.kind).toLowerCase()} is live`, { undo: () => api.editDeliverable(d.id, { status: "planned" }).then(onSaved, (e) => toast(plainError(e))) }); },
    onError: (e) => toast(plainError(e)),
  });
}

/** `stages`: the labels of everybody, or what to show instead while they are not here. A guessed label could overwrite the real one. */
export function PostSheet({ d, name, campaign, open, onClose, onSaved, page, stages, next }: {
  d: Deliverable; name: string; campaign: { id: number; name: string }; open: boolean; onClose: () => void; onSaved: () => void; page: CreatorLink | undefined; stages: PipelineItem[] | { missing: React.ReactNode }; next: React.ReactNode;
}) {
  const id = useId(), canEdit = useCanEdit(), mark = useMarkPosted(campaign.id, onSaved);
  const start = { kind: d.kind as string, due: d.due?.slice(0, 10) || "", fee: d.fee?.toString() || "", url: d.url || "", notes: d.notes || "" };
  const [typing, setTyping] = useState<Partial<typeof start>>({}), [live, setLive] = useState("");
  const f = { ...start, ...typing }; // only what was typed: the rest follows the saved data, also after "Mark as posted"
  const now = open ? d.id : 0, [was, setWas] = useState(now);
  if (now !== was) { setWas(now); if (now) { setTyping({}); setLive(""); } }
  const typed = (Object.keys(start) as (keyof typeof start)[]).some((k) => f[k].trim() !== start[k].trim());
  const set = (k: keyof typeof start) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTyping({ ...typing, [k]: e.target.value });
  const change = useMutation({ mutationFn: async (b: Parameters<typeof api.editDeliverable>[1]) => { postLink(b.url || ""); return api.editDeliverable(d.id, b); }, onSuccess: onSaved, onError: (e) => toast(plainError(e)) });
  const drop = useMutation({ mutationFn: () => api.deleteDeliverable(d.id), onSuccess: () => { onSaved(); onClose(); toast(`${name} is out of this campaign`); }, onError: (e) => toast(plainError(e)) });
  const save = () => {
    const url = f.url.trim(), moved = url !== start.url;
    change.mutate({ kind: f.kind as Kind, due: f.due || null, fee: f.fee === "" ? null : Number(f.fee), notes: f.notes.trim(), ...(moved ? { url } : {}), ...(moved && url ? { status: "posted" as const } : {}) }, { onSuccess: () => { toast("Saved"); onClose(); } });
  };
  const close = async () => { if (!typed || await confirmAsk({ title: "Close without saving?", body: "What you changed is not saved yet.", confirm: "Close" })) onClose(); };
  const line = postLine(d), story = d.kind === "story", posted = d.status === "posted", unread = d.views == null && d.likes == null && !d.insights;

  return (
    <Sheet open={open} onClose={close} title={name} sub={campaign.name}
      footer={typed ? <button type="submit" form={id} className={cn(btn.primary, "flex-1")} disabled={change.isPending}>{change.isPending ? "Saving" : "Save"}</button> : next}>
      <div className="divide-y divide-line [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
        <div>
          <div className="flex items-center gap-3.5">
            <Thumb src={d.thumb} kind={d.kind} className="w-14" />
            <div className="min-w-0"><p className={cn("text-lead font-medium", line.late ? "text-bad" : "text-ink")}>{line.text}</p>
              <p className="text-ui text-muted-foreground tnum">{[d.posted_at && posted && `Since ${onDay(istDay(d.posted_at))}`, d.fee != null && `fee ${rupees(d.fee)}`].filter(Boolean).join(", ").replace(/^f/, "F") || "No fee yet"}</p>
              {d.url && <a href={d.url} target="_blank" rel="noreferrer" className="hit mt-0.5 inline-flex items-center gap-1.5 text-ui font-medium text-brand outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">See the post<ExternalLink className="size-4" aria-hidden /></a>}</div>
          </div>
          {canEdit && d.status === "planned" && (
            <form className="mt-4 rounded-xl bg-soft p-4" onSubmit={(e) => { e.preventDefault(); mark.mutate({ d, link: live, name }); }}>
              <h3 className="text-body font-medium text-ink">Is it live already?</h3>
              {story ? <p className="mt-0.5 text-ui text-muted-foreground">Stories are not visible to us, so tell us here</p>
                : <label className="mt-2 block"><span className="mb-1.5 block text-ui text-muted-foreground">With the link we can read its views and likes</span><input className={field} inputMode="url" autoCapitalize="none" value={live} onChange={(e) => setLive(e.target.value)} placeholder="Link of the post" aria-label="Link of the post" /></label>}
              <button className={cn(btn.secondary, "mt-3")} disabled={mark.isPending}>{mark.isPending ? "Saving" : "Mark as posted"}</button>
            </form>
          )}
          {canEdit && d.status === "cancelled" && <button type="button" className={cn(btn.secondary, "mt-4")} disabled={change.isPending} onClick={() => change.mutate({ status: "planned" })}><Undo2 aria-hidden />Plan it again</button>}
        </div>

        {posted && (
          <div>
            <h3 className="text-body font-medium text-ink">Numbers</h3>
            {unread ? null : <dl className="mt-1 divide-y divide-line text-body">
              {([["Views", compact(d.views)], ["Likes", compact(d.likes)], ["Comments", compact(d.comments)]] as const).map(([k, v]) => <div key={k} className="flex min-h-11 items-center justify-between gap-3"><dt className="text-ink-2">{k}</dt><dd className="font-medium text-ink tnum">{v}</dd></div>)}
              {!story && <div className="flex min-h-11 items-center justify-between gap-3"><dt className="text-ink-2">#ad in the caption</dt><dd className={cn("font-medium", adWords(d).tone || "text-ink")}>{adWords(d).text}</dd></div>}
              {d.insights && METRICS.filter((k) => d.insights![k] != null && !["views", "likes", "comments"].includes(k)).map((k) => <div key={k} className="flex min-h-11 items-center justify-between gap-3"><dt className="text-ink-2">{METRIC_WORD[k]}</dt><dd className="font-medium text-ink tnum">{d.insights![k].toLocaleString("en-IN")}</dd></div>)}
            </dl>}
            <p className="mt-1 text-ui text-muted-foreground">{unread && !story ? "Not read yet. We look every 6 hours, and only among the creator’s newest 25 posts" : d.insights ? "The rest comes from the screenshot you checked" : story ? "Story numbers come from a screenshot the creator sends" : d.views == null && d.kind !== "reel" ? "Instagram shows no views for this type of post. A screenshot from the creator fills them in" : "Read from Instagram. A screenshot from the creator adds people reached and saves"}</p>
          </div>
        )}

        {canEdit && d.status !== "cancelled" && <CreatorPageBox key={d.username + (page?.id || "")} id={campaign.id} username={d.username} name={name} page={page} />}
        <div>
          {Array.isArray(stages) ? <div className="flex min-h-11 items-center justify-between gap-3"><h3 className="text-body font-medium text-ink">Where it stands with them</h3><StageMenu username={d.username} stage={stages.find((p) => p.username === d.username)?.stage || null} name={name} /></div> : stages.missing}
          <Link href={`/creator/?u=${encodeURIComponent(d.username)}`} className="-mb-2 flex min-h-11 items-center justify-between gap-3 rounded-lg text-body text-ink outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring">See their profile and numbers<ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link>
        </div>

        {canEdit ? (
          <form id={id} className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <fieldset><legend className="mb-1.5 text-ui font-medium text-ink-2">Type of post</legend><KindPicker name={id + "kind"} value={f.kind as Kind} onChange={(kind) => setTyping({ ...typing, kind })} /></fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">When should it be live?</span><input type="date" className={field} value={f.due} onChange={set("due")} /></label>
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Fee in ₹</span><input type="number" min="0" inputMode="numeric" className={field} value={f.fee} onChange={set("fee")} /></label>
              {posted && !story && <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Link of the post</span><input className={field} inputMode="url" autoCapitalize="none" value={f.url} onChange={set("url")} placeholder="instagram.com/reel/" /></label>}
            </div>
            <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Note for your team</span><textarea rows={3} maxLength={1000} className={cn(field, "h-auto py-3 md:h-auto")} value={f.notes} onChange={set("notes")} /></label>
          </form>
        ) : d.notes && <div><h3 className="text-body font-medium text-ink">Note</h3><p className="mt-1 whitespace-pre-line text-body text-ink-2">{d.notes}</p></div>}

        {canEdit && (
          <div className="flex flex-wrap gap-x-2">
            {d.status === "planned" && <button type="button" className={cn(btn.ghost, "-ml-3")} disabled={change.isPending} onClick={() => change.mutate({ status: "cancelled" }, { onSuccess: () => { toast(`${name}: post cancelled`, { undo: () => change.mutate({ status: "planned" }) }); onClose(); } })}>Cancel this post</button>}
            {posted && <button type="button" className={cn(btn.ghost, "-ml-3")} disabled={change.isPending} onClick={async () => { if (await confirmAsk({ title: "Not live after all?", body: "Its link and numbers are removed, and we look for the post again.", confirm: "Set it back", danger: false })) change.mutate({ status: "planned" }); }}>It is not live</button>}
            <button type="button" className={cn(btn.ghost, "text-bad hover:text-bad")} disabled={drop.isPending} onClick={async () => { if (await confirmAsk({ title: `Remove this post of ${name}?`, body: "Its fee and numbers no longer count in this campaign. The creator stays saved.", confirm: "Remove" })) drop.mutate(); }}><Trash2 aria-hidden />Remove from the campaign</button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
