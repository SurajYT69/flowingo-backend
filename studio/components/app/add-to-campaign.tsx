"use client";
/* Put one or more creators into a campaign, or into a new one made in the same step. Then their own page is ready to send.
   Nobody types an @name that Flowingo already knows. */
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { KindPicker } from "@/components/app/creators/campaign-kind";
import { briefText, exact, inline, kindWord, liveShort, postLink } from "@/components/app/creators/campaign-words";
import { CopyButton, WhatsAppButton } from "@/components/app/share";
import { Avatar } from "@/components/ui/avatar";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api, img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { inr, lakh } from "@/lib/format";
import { creatorPage } from "@/lib/pages";
import { qk, useAllCreators, useCampaigns } from "@/lib/queries";
import type { Kind } from "@/lib/types";
import { useAccount } from "@/lib/v2";
import { cn } from "@/lib/utils";

const BLANK = { camp: null as number | "new" | null, name: "", kind: "reel" as Kind, due: "", fee: null as string | null, url: "", notes: "" };
const SHOWN = 4;

/** `campaign`: opened from inside a campaign, so there is nothing to choose. */
export function AddToCampaign({ open, onClose, usernames, campaign }: { open: boolean; onClose: () => void; usernames: string[]; campaign?: { id: number; name: string } }) {
  const qc = useQueryClient(), id = useId();
  const { account } = useAccount();
  const camps = useCampaigns(open && !campaign);
  const known = useAllCreators(open).data?.results || [];
  const one = usernames.length === 1 ? usernames[0] : null;
  const c = useQuery({ queryKey: qk.creator(one || ""), queryFn: () => api.creator(one!), enabled: open && !!one, staleTime: 60_000, retry: false }).data;
  const price = c?.rate_card?.per_deliverable_inr, agreed = c?.pipeline?.stage === "confirmed" && c.pipeline.rate ? c.pipeline.rate : null;
  const [f, setF] = useState(BLANK), [all, setAll] = useState(false), [more, setMore] = useState(false), [tried, setTried] = useState(false);
  const [done, setDone] = useState<{ id: number; name: string; brief: boolean } | null>(null);
  const [was, setWas] = useState(open);
  if (open !== was) { setWas(open); if (open) { setF(BLANK); setAll(false); setMore(false); setTried(false); setDone(null); } } // each opening starts empty; closing keeps the words while the sheet slides away
  const list = [...(camps.data || [])].sort((a, b) => b.id - a.id);
  const pick = campaign?.id ?? f.camp ?? list[0]?.id ?? "new"; // the newest campaign is the likely one
  const nameOf = (u: string) => known.find((c) => c.username === u)?.name || "@" + u;
  const fee = f.fee ?? (agreed ? String(agreed) : ""); // a price they agreed on is not typed twice
  const who = one ? nameOf(one) : `${usernames.length} creators`;
  const set = (k: "name" | "due" | "fee" | "url" | "notes") => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const add = useMutation({
    mutationFn: async () => {
      const url = one && f.kind !== "story" ? postLink(f.url) : "";
      let to = pick, name = campaign?.name || list.find((c) => c.id === pick)?.name || "";
      if (to === "new") {
        name = f.name.trim();
        // The account on screen is the brand: posts that tag it are then found without anyone setting it up.
        to = (await api.createCampaign({ name, brand: account?.username || "" })).id;
        const made = to;
        setF((x) => ({ ...x, camp: made })); // if the next step fails, trying again must not make a second campaign
        await qc.invalidateQueries({ queryKey: qk.campaigns });
      }
      await api.addDeliverables(to, usernames.map((username) => ({ username, kind: f.kind, due: f.due || null, fee: fee ? Number(fee) : null, ...(url ? { url } : {}), ...(f.notes.trim() ? { notes: f.notes.trim() } : {}) })));
      if (url) await api.matchCampaign(to).catch(() => null); // it is saved; its numbers also come with the next check
      const brief = await qc.fetchQuery({ queryKey: qk.campaign(to), queryFn: () => api.campaign(to as number), staleTime: 0 }).then((r) => !!r.campaign.brief, () => true);
      return { id: to, name, brief };
    },
    onSuccess: (r) => { setDone(r); for (const queryKey of [qk.campaigns, ["creator"], ["creator-links", r.id]]) qc.invalidateQueries({ queryKey }); },
    onError: (e) => toast(plainError(e)),
  });
  const noName = pick === "new" && !f.name.trim();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (noName) document.getElementById(id + "name")?.focus(); else add.mutate();
  };

  const typed = [f.name, f.due, f.fee, f.url, f.notes].some((x) => x?.trim());
  const close = async () => { if (!typed || await confirmAsk({ title: "Close without adding?", body: "What you typed here is not saved.", confirm: "Close" })) onClose(); };

  if (done) return <Done open={open} onClose={onClose} to={done} people={usernames.map((u) => ({ u, name: nameOf(u), picture: known.find((c) => c.username === u)?.picture, phone: one && c?.pipeline?.phone }))} kind={f.kind} due={f.due} inside={!!campaign} />;
  return (
    <Sheet open={open} onClose={close} title={campaign ? `Add ${who}` : `Add ${who} to a campaign`} sub={campaign?.name}
      footer={<button type="submit" form={id} className={cn(btn.primary, "flex-1")} disabled={add.isPending}>{add.isPending ? "Adding" : campaign ? "Add" : "Add to campaign"}</button>}>
      <form id={id} onSubmit={submit} className="space-y-6">
        {!campaign && (
          <fieldset>
            <legend className="mb-2 text-body font-medium text-ink">Which campaign?</legend>
            {camps.isError && !camps.data && <ErrorNote bare what="your campaigns" error={camps.error} retrying={camps.isFetching} onRetry={() => camps.refetch()} className="mb-2" />}
            {camps.isPending ? <div role="status" aria-label="Loading" className="space-y-2"><div className="h-15 rounded-xl bg-soft" /><div className="h-15 rounded-xl bg-soft" /></div> : (
              <div className="space-y-2">
                {(all ? list : list.slice(0, SHOWN)).map((c) => <Choice key={c.id} name={id} on={pick === c.id} onPick={() => setF({ ...f, camp: c.id })} title={c.name} sub={c.client ? `${c.client}, ${inline(liveShort(c.posted, c.deliverables))}` : liveShort(c.posted, c.deliverables)} />)}
                {!all && list.length > SHOWN && <button type="button" className={btn.ghost} onClick={() => setAll(true)}>Show {list.length - SHOWN} older</button>}
                {list.length > 0 && <Choice name={id} on={pick === "new"} onPick={() => setF({ ...f, camp: "new" })} title="A new campaign" />}
                {pick === "new" && (
                  <label className="block pt-1"><span className="mb-1.5 block text-ui font-medium text-ink-2">Name of the new campaign</span>
                    <input id={id + "name"} autoFocus className={field} value={f.name} onChange={set("name")} maxLength={120} placeholder="Winter blend launch" aria-invalid={tried && noName} aria-describedby={tried && noName ? id + "err" : undefined} />
                    {tried && noName && <span id={id + "err"} role="alert" className="mt-1.5 block text-ui text-bad">Give the campaign a name</span>}</label>
                )}
              </div>
            )}
          </fieldset>
        )}
        <fieldset>
          <legend className="mb-2 text-body font-medium text-ink">What will they post?</legend>
          <KindPicker name={id + "kind"} value={f.kind} onChange={(kind) => setF({ ...f, kind })} />
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">When should it be live?</span><input type="date" className={field} value={f.due} onChange={set("due")} /></label>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{one ? "Fee in ₹" : "Fee for each in ₹"}</span><input type="number" min="0" inputMode="numeric" className={field} value={fee} onChange={set("fee")} />
            {(agreed || price?.[f.kind]) && <span className="mt-1.5 block text-ui text-muted-foreground tnum">{[agreed && `You agreed on ${exact(agreed)}`, price?.[f.kind] && `${agreed ? "usual" : "Usual"} price ${inr(price[f.kind].low)} to ${lakh(price[f.kind].high)}`].filter(Boolean).join(", ")}</span>}</label>
        </div>
        <div>
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={cn(btn.ghost, "-ml-3")}>More details<ChevronDown className={cn("transition-transform", more && "rotate-180")} aria-hidden /></button>
          {more && (
            <div className="mt-3 space-y-4">
              {one && f.kind !== "story" && <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Link of the post, if it is already live</span><input className={field} inputMode="url" value={f.url} onChange={set("url")} placeholder="instagram.com/reel/" /></label>}
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Note for your team</span><textarea rows={3} maxLength={1000} className={cn(field, "h-auto py-3 md:h-auto")} value={f.notes} onChange={set("notes")} /><span className="mt-1.5 block text-ui text-muted-foreground">Creators never see this</span></label>
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}

function Choice({ name, on, onPick, title, sub }: { name: string; on: boolean; onPick: () => void; title: string; sub?: string }) {
  return (
    <label className="flex min-h-15 cursor-pointer items-center gap-3 rounded-xl border border-line-strong bg-card px-3.5 py-2 transition-colors has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-2 has-focus-visible:ring-ring">
      <input type="radio" name={name + "camp"} checked={on} onChange={onPick} className="size-5 shrink-0 accent-[var(--brand)]" />
      <span className="min-w-0"><span className="block truncate text-lead font-medium text-ink">{title}</span>{sub && <span className="block truncate text-ui text-muted-foreground">{sub}</span>}</span>
    </label>
  );
}

/** They are in. The next step is always the same: send them their page. */
function Done({ open, onClose, to, people, kind, due, inside }: { open: boolean; onClose: () => void; to: { id: number; name: string; brief: boolean }; people: { u: string; name: string; picture?: string | null; phone?: string | null }[]; kind: Kind; due: string; inside: boolean }) {
  const qc = useQueryClient(), router = useRouter();
  const [brief, setBrief] = useState(""), [saving, setSaving] = useState(false), kept = useRef("");
  /** Saves the brief, whatever the customer does next: send a link, open the campaign, close, or go back. True when there was something to save. */
  const keep = async () => {
    const text = brief.trim();
    if (!text || text === kept.current) return false;
    await api.editCampaign(to.id, { brief: text });
    kept.current = text;
    qc.invalidateQueries({ queryKey: qk.campaign(to.id) });
    return true;
  };
  const leave = async (go?: () => void) => {
    if (saving) return;
    setSaving(true);
    const ok = await keep().then((saved) => { if (saved) toast("The brief is saved"); return true; }, async (e) => {
      if (!await confirmAsk({ title: "The brief is not saved", body: `${plainError(e)} If you close now, what you typed is lost.`, confirm: "Close" })) return false;
      kept.current = brief.trim();
      return true;
    });
    setSaving(false);
    if (ok) { onClose(); go?.(); }
  };
  const atTheEnd = useRef(keep);
  useEffect(() => { atTheEnd.current = keep; });
  useEffect(() => { const end = () => { atTheEnd.current().catch(() => {}); }; return end; }, []); // the Back button of a phone closes the page without asking the sheet
  const link = async (u: string) => {
    await keep();
    const url = await creatorPage(to.id, u);
    qc.invalidateQueries({ queryKey: ["creator-links", to.id] });
    return url;
  };
  const words = async (u: string) => briefText({ campaign: to.name, kind, due }, await link(u));
  const one = people.length === 1 ? people[0] : null;
  const see = <button type="button" disabled={saving} onClick={() => leave(inside ? undefined : () => router.push(`/campaigns/?id=${to.id}`))} className={cn(btn.secondary, btn.tall, one ? "w-full" : "flex-1")}>{saving ? "Saving" : inside ? "Done" : "Open the campaign"}</button>;
  return (
    <Sheet open={open} onClose={() => leave()} title={one ? `${one.name} is added` : `${people.length} creators are added`} sub={to.name}
      footer={one ? <><CopyButton text={() => link(one.u)} className={cn(btn.tall, "max-[379px]:px-3")} /><WhatsAppButton make={() => words(one.u)} phone={one.phone} className="flex-1 max-[379px]:px-3" /></> : see}>
      <div className="space-y-6">
        <p className="text-body text-ink-2">Now send {one ? "them their" : "each of them their"} own page. They read the brief there and add {kind === "story" ? "a screenshot of the numbers" : "the link of their post"}, without a login</p>
        {!to.brief && (
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">What should they show or say?</span>
            <textarea rows={4} maxLength={5000} className={cn(field, "h-auto py-3 md:h-auto")} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="The first sip at home, on a cold morning" />
            <span className="mt-1.5 block text-ui text-muted-foreground">This is the brief on their page. You can change it later</span></label>
        )}
        {one && <p className="text-ui text-muted-foreground">WhatsApp opens with a short message about the {kindWord(kind).toLowerCase()} and the link. You {one.phone ? "" : "choose the chat and "}press send</p>}
        {one ? see : (
          <ul className="divide-y divide-line">
            {people.map((p) => (
              <li key={p.u} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                <Avatar src={img(p.picture)} name={p.name} size={44} />
                <span className="min-w-0 flex-1 truncate text-lead font-medium text-ink">{p.name}</span>
                <span className="flex items-center gap-2"><CopyButton text={() => link(p.u)} label="Copy" className="max-sm:w-11 max-sm:px-0 max-sm:[&_span]:sr-only" /><WhatsAppButton make={() => words(p.u)} className={btn.sm}>Send</WhatsAppButton></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
