"use client";
/* The creator's own page of a campaign (a private link, no login) and the screenshots they send there. Numbers count only after someone here has checked them. */
import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Link2Off, SlidersHorizontal } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { CopyButton } from "@/components/app/share";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Segment } from "@/components/ui/tabs";
import { ago, shortDate } from "@/lib/format";
import { creatorPage, METRICS, METRIC_WORD, useCreatorLinkMutations, type CreatorLink, type Metric, type Proof } from "@/lib/pages";
import { cn } from "@/lib/utils";

/* The server counts every opening of the page, also our own "Look at it". This browser remembers those, so they are not taken for the creator's. */
const LOOKS = "fg_looks", NEAR = 10 * 60_000;
const looks = (): Record<string, { at: number; before: string | null }> => { try { return JSON.parse(localStorage.getItem(LOOKS) || "{}"); } catch { return {}; } };
function remember(p: CreatorLink) {
  const all = { ...looks(), [p.id]: { at: Date.now(), before: openedByThem(p) } };
  try { localStorage.setItem(LOOKS, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-50)))); } catch { /* not allowed here: then it counts like any other opening */ }
}
/** When the creator last opened their page, as far as anybody can tell. */
export function openedByThem(p: CreatorLink): string | null {
  const own = looks()[p.id];
  return own && p.last_open_at && Math.abs(new Date(p.last_open_at).getTime() - own.at) < NEAR ? own.before : p.last_open_at;
}

/** "Works until 18 Jan, opened 3 times, last yesterday" */
export const pageWords = (p: CreatorLink | undefined) =>
  !p ? "No link yet. It is made when you send it" : p.state === "off" ? "The link is turned off" : p.state === "expired" ? "The link is too old"
    : `Works until ${shortDate(p.expires_at.slice(0, 10))}, ${p.opens ? `opened ${p.opens === 1 ? "once" : `${p.opens} times`}, last ${openedByThem(p) === p.last_open_at ? ago(p.last_open_at) : "by you"}` : "not opened yet"}`;

/** One creator's page: is it open, copy it, look at it, change it, turn it off. */
export function CreatorPageBox({ id, username, name, page }: { id: number; username: string; name: string; page: CreatorLink | undefined }) {
  const m = useCreatorLinkMutations(id), form = useId();
  const [change, setChange] = useState(false);
  const [message, setMessage] = useState(page?.message || ""), [fee, setFee] = useState(!!page?.show_fee), [days, setDays] = useState<"30" | "60" | "90">("60");
  return (
    <div>
      <h3 className="text-body font-medium text-ink">Their page</h3>
      <p className="mt-0.5 text-ui text-muted-foreground">{pageWords(page)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={page?.url || (() => creatorPage(id, username).finally(m.fresh))} />
        {page?.url && <a className={btn.secondary} href={page.url} target="_blank" rel="noreferrer" onClick={() => remember(page)}><ExternalLink aria-hidden />Look at it</a>}
        <button type="button" className={btn.secondary} aria-expanded={change} aria-controls={form} onClick={() => setChange(!change)}><SlidersHorizontal aria-hidden />{page?.url ? "Change it" : "Add a message"}</button>
      </div>
      {change && (
        <form id={form} className="mt-3 space-y-4 rounded-xl border border-line p-4" onSubmit={(e) => { e.preventDefault(); m.make.mutate({ username, message, show_fee: fee, days: Number(days) }, { onSuccess: () => setChange(false) }); }}>
          <p className="text-ui text-muted-foreground">They see the brief, the hashtags and their own posts. Never the budget, the goal, your notes or other creators</p>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">A few words from you</span><textarea rows={3} maxLength={2000} className={cn(field, "h-auto py-3 md:h-auto")} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi, here is everything for the reel" /></label>
          <div className="flex items-center justify-between gap-3"><span><span className="block text-body text-ink">Show their fee</span><span className="block text-ui text-muted-foreground">Anyone with the link can read it</span></span><Switch label="Show their fee" on={fee} onChange={setFee} /></div>
          <div><span className="mb-1.5 block text-ui font-medium text-ink-2">The link works for</span><Segment value={days} onChange={setDays} items={[{ value: "30", label: "30 days" }, { value: "60", label: "60 days" }, { value: "90", label: "90 days" }]} /></div>
          <button className={cn(btn.primary, btn.sm)} disabled={m.make.isPending}>{m.make.isPending ? "Making the link" : "Make a new link"}</button>
          {page?.url && <p className="text-ui text-muted-foreground">The link they have now stops working, so send them the new one</p>}
          {page?.url && <button type="button" className={cn(btn.ghost, "-ml-3 text-bad hover:text-bad")} disabled={m.revoke.isPending} onClick={async () => { if (await confirmAsk({ title: `Turn off the page of ${name}?`, body: "They can no longer open the brief or send anything. What they already sent stays.", confirm: "Turn off" })) m.revoke.mutate(page.id); }}><Link2Off aria-hidden />Turn the link off</button>}
        </form>
      )}
    </div>
  );
}

/** A screenshot next to the numbers we read from it. A person compares and confirms. */
export function ProofSheet({ id, p, name, kind, open, onClose }: { id: number; p: Proof; name: string; kind: string; open: boolean; onClose: () => void }) {
  const m = useCreatorLinkMutations(id), form = useId();
  const [f, setF] = useState<Partial<Record<Metric, string>>>({});
  const read = m.read.data?.read || p.read, asked = useRef(false);
  useEffect(() => { // opening the screenshot is the request to read it; the server keeps the answer, so it is read only once
    if (!open || asked.current) return;
    asked.current = true;
    m.read.mutate(p.id, { onSuccess: (r) => setF((c) => ({ ...Object.fromEntries(Object.entries(r.read?.numbers || {}).map(([k, v]) => [k, String(v)])), ...c })) });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = m.confirm.isPending || m.reject.isPending;
  return (
    <Sheet open={open} onClose={onClose} wide title={`${kind} of ${name}`} sub={<span role="status">{m.read.isPending ? "Reading the numbers, about 10 seconds" : m.read.isError ? "Type the numbers you see" : "Compare each number with the screenshot"}</span>}
      footer={<>
        <button type="button" className={cn(btn.secondary, btn.tall)} disabled={busy} onClick={async () => { if (await confirmAsk({ title: "This screenshot cannot be used?", body: "The picture is deleted now. The creator can send another one.", confirm: "Delete it" })) m.reject.mutate(p.id, { onSuccess: onClose }); }}>Not usable</button>
        <button type="submit" form={form} className={cn(btn.primary, "flex-1 max-[379px]:px-3")} disabled={busy || m.read.isPending}>{m.confirm.isPending ? "Saving" : "The numbers are right"}</button>
      </>}>
      <div className="grid gap-5 sm:grid-cols-2">
        {p.image && <a href={p.image} target="_blank" rel="noreferrer" aria-label="Open the screenshot in full size" className="block max-h-[42dvh] overflow-y-auto rounded-xl border border-line bg-soft outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-h-[68dvh]"><img src={p.image} alt={`Screenshot from ${name}`} className="w-full" /></a>}
        <form id={form} className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.confirm.mutate({ id: p.id, numbers: f }, { onSuccess: onClose }); }}>
          {read && !read.is_insights && <p className="rounded-xl bg-warn/10 px-3.5 py-3 text-ui text-warn">This does not look like a screenshot of Insights. Look twice before you confirm</p>}
          <div className="grid grid-cols-2 items-end gap-3">
            {METRICS.map((k) => (
              <label key={k} className="block"><span className="mb-1.5 block text-ui text-ink-2">{METRIC_WORD[k]}{read?.rounded.includes(k) && ", rounded"}</span>
                <input className={cn(field, "tnum")} inputMode="numeric" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
            ))}
          </div>
          <p className="text-ui text-muted-foreground">Leave out what the screenshot does not show. The picture is deleted after 30 days, the numbers stay</p>
        </form>
      </div>
    </Sheet>
  );
}
