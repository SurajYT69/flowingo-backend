"use client";
/* One saved person: where it stands, how to reach them, the price, notes and the lists they are in. */
import Link from "next/link";
import { useId, useState } from "react";
import { ArrowUpRight, Check, Mail, MessageCircle, Plus, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { whatsapp } from "@/components/app/share";
import { StageMenu } from "@/components/app/stage-menu";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { compact, costRange } from "@/lib/format";
import type { ShortList } from "@/lib/types";
import { useAccount, useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useSavedMutations, type SavedPerson } from "./saved-data";

const formOf = (p: SavedPerson | null) => ({ rate: p?.entry?.rate ? String(p.entry.rate) : "", phone: p?.entry?.phone || "", email: p?.entry?.email || "", notes: p?.entry?.notes || "" });

/** `missing` stands in the place of the stage, the price and the notes when those did not load: an empty form would wipe out what is stored. */
export function PersonSheet({ p, open, onClose, lists, onCampaign, missing }: { p: SavedPerson; open: boolean; onClose: () => void; lists: ShortList[]; onCampaign: (u: string) => void; missing: React.ReactNode }) {
  const id = useId(), m = useSavedMutations(), canEdit = useCanEdit(), { account } = useAccount();
  const start = formOf(p);
  const [typing, setTyping] = useState<Partial<typeof start>>({}), f = { ...start, ...typing };
  const now = open ? p.username : "";
  const [was, setWas] = useState(now);
  if (now !== was) { setWas(now); if (now) setTyping({}); }
  const typed = (Object.keys(start) as (keyof typeof start)[]).some((k) => f[k].trim() !== start[k].trim());
  const set = (k: keyof typeof start) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTyping({ ...typing, [k]: e.target.value });
  const close = async () => { if (!typed || await confirmAsk({ title: "Close without saving?", body: `What you typed about ${p.name} is not saved yet.`, confirm: "Close" })) onClose(); };
  const mail = p.entry?.email || p.row?.contact_email, phone = p.entry?.phone || p.row?.contact_phone;
  const hello = `Hi @${p.username}, ${account ? `this is @${account.username}. ` : ""}We like your posts and would love to work with you. What do you charge for one reel?`;
  const known = p.stage !== undefined, only = !p.entry || !(p.entry.notes || p.entry.email || p.entry.phone || p.entry.rate);

  return (
    <Sheet open={open} onClose={close} title={p.name} sub={["@" + p.username, p.about].filter(Boolean).join(", ")}
      footer={typed ? <button type="submit" form={id} className={cn(btn.primary, "flex-1")} disabled={m.details.isPending}>{m.details.isPending ? "Saving" : "Save"}</button> : <>
        <Link href={`/creator/?u=${encodeURIComponent(p.username)}`} className={cn(btn.secondary, btn.tall, !canEdit && "flex-1")}>See numbers</Link>
        {canEdit && <button type="button" className={cn(btn.primary, "flex-1")} onClick={() => onCampaign(p.username)}>Add to campaign</button>}
      </>}>
      <div className="space-y-6">
        {known ? <div className="flex min-h-11 items-center justify-between gap-3"><h3 className="text-body font-medium text-ink">Where it stands</h3><StageMenu username={p.username} stage={p.stage || "shortlisted"} name={p.name} /></div> : missing}
        <dl className="grid grid-cols-[1fr_1fr_1.5fr] gap-3 rounded-xl border border-line p-4">
          {[["Followers", compact(p.row?.followers)], ["Usual views", compact(p.row?.views_median)], ["Price for a reel", costRange(p.row?.cost)]].map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="whitespace-nowrap text-ui font-medium text-ink tnum">{v}</dd></div>)}
        </dl>
        <div className="flex flex-wrap gap-2">
          {phone && <a className={btn.secondary} href={whatsapp(hello, phone)} target="_blank" rel="noreferrer"><MessageCircle aria-hidden />WhatsApp</a>}
          {mail && <a className={btn.secondary} href={`mailto:${mail}?subject=${encodeURIComponent("Working together")}&body=${encodeURIComponent(hello)}`}><Mail aria-hidden />Email</a>}
          <a className={btn.secondary} href={`https://www.instagram.com/${p.username}/`} target="_blank" rel="noreferrer">Instagram<ArrowUpRight aria-hidden /></a>
        </div>
        {canEdit && known ? (
          <form id={id} className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.details.mutate({ username: p.username, email: f.email.trim(), phone: f.phone.trim(), rate: Number(f.rate) || 0, notes: f.notes.trim() }, { onSuccess: () => { toast("Your changes are saved"); onClose(); } }); }}>
            <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Their price in ₹</span><input type="number" min="0" inputMode="numeric" className={field} value={f.rate} onChange={set("rate")} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Phone, for WhatsApp</span><input type="tel" maxLength={40} className={field} value={f.phone} onChange={set("phone")} /></label>
              <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Email</span><input type="email" maxLength={200} className={field} value={f.email} onChange={set("email")} placeholder={p.row?.contact_email || undefined} /></label>
            </div>
            <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Notes</span><textarea rows={3} maxLength={3000} className={cn(field, "h-auto py-3 md:h-auto")} value={f.notes} onChange={set("notes")} placeholder="Wants 2 reels" /><span className="mt-1.5 block text-ui text-muted-foreground">Only your team sees this</span></label>
          </form>
        ) : !only && (
          <dl className="space-y-3">{[["Price", p.entry?.rate ? `₹${p.entry.rate.toLocaleString("en-IN")}` : ""], ["Phone", p.entry?.phone], ["Email", p.entry?.email], ["Notes", p.entry?.notes]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-ui text-muted-foreground">{k}</dt><dd className="whitespace-pre-line text-body text-ink [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
        )}
        {lists.length > 0 && (
          <div>
            <h3 className="mb-2 text-body font-medium text-ink">Lists</h3>
            <div className="flex flex-wrap gap-2">
              {lists.filter((l) => canEdit || p.lists.includes(l.id)).map((l) => {
                const on = p.lists.includes(l.id), busy = m.inList.isPending && m.inList.variables.list === l.id;
                return canEdit
                  ? <button key={l.id} type="button" aria-pressed={on} disabled={busy} onClick={() => m.inList.mutate({ list: l.id, username: p.username, on: !on })} className={cn("inline-flex h-11 max-w-full items-center gap-1.5 rounded-full border px-4 text-body outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 [&_svg]:size-4.5", on ? "border-ink bg-ink text-white" : "border-line-strong bg-card text-ink-2 hover:bg-soft")}>{on ? <Check aria-hidden /> : <Plus aria-hidden />}<span className="truncate">{l.name}</span></button>
                  : <span key={l.id} className="inline-flex h-9 items-center rounded-full bg-soft px-3.5 text-ui text-ink-2">{l.name}</span>;
              })}
            </div>
          </div>
        )}
        {canEdit && known && <button type="button" className={cn(btn.ghost, "-ml-3 text-bad hover:text-bad")} disabled={m.forget.isPending}
          onClick={async () => { if (await confirmAsk({ title: `Take ${p.name} out of Saved?`, body: `${p.entry && !only ? "The price, contact details and notes you wrote are deleted. " : ""}${p.lists.length ? `They also leave ${p.lists.length === 1 ? "their list" : `${p.lists.length} lists`}. ` : ""}You still find them under Find.`, confirm: "Take out" })) { onClose(); m.forget.mutate(p); } }}><Trash2 aria-hidden />Take out of Saved</button>}
      </div>
    </Sheet>
  );
}
