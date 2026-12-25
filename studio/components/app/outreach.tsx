"use client";
/* A first message to a creator: email, Instagram message and brief. Text only. The person copies it and sends it, Flowingo sends nothing. */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { shortName } from "@/components/app/creators/person-words";
import { CopyButton } from "@/components/app/share";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Segment } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { LANGS } from "@/lib/pages";
import { useCampaigns } from "@/lib/queries";
import type { Brief, Creator } from "@/lib/types";
import { cn } from "@/lib/utils";

type Part = "dm" | "email" | "brief";
const list = (h: string, xs: string[]) => (xs.length ? `${h}\n${xs.map((x) => "- " + x).join("\n")}` : "");
const textOf = (b: Brief, p: Part) => p === "email" ? `Subject: ${b.subject}\n\n${b.email}` : p === "dm" ? b.dm
  : [list("Brief", b.brief_points), list("Do", b.dos), list("Do not", b.donts)].filter(Boolean).join("\n\n");

/** Stays mounted on the creator's page, so a draft is still there after closing the panel. */
export function Outreach({ c, open, onClose }: { c: Creator; open: boolean; onClose: () => void }) {
  const [f, setF] = useState({ campaign: "", goal: "", offer: "", sender: "", language: "" }), [part, setPart] = useState<Part>("dm");
  const camps = useCampaigns(open).data || [];
  const write = useMutation({
    mutationFn: () => api.brief(c.username, { campaign_id: Number(f.campaign) || undefined, goal: f.goal, offer: f.offer, sender: f.sender, language: f.language }),
    onError: (e) => toast(plainError(e)),
  });
  const b = write.data, text = b ? textOf(b, part) : "", mail = c.pipeline?.email || c.metrics.contact_email;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Sheet open={open} onClose={onClose} title={`Write to ${shortName(c)}`} sub="A draft for you to copy. Flowingo sends nothing"
      footer={b ? <>
        <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => write.reset()}>Change details</button>
        {part === "email" && mail ? <a className={cn(btn.primary, "flex-1")} href={`mailto:${mail}?subject=${encodeURIComponent(b.subject)}&body=${encodeURIComponent(b.email)}`}><Mail aria-hidden />Open in my email</a>
          : <CopyButton text={text} label="Copy" className={cn(btn.primary, "flex-1 border-0")} />}
      </> : <button type="submit" form="outreach" className={cn(btn.primary, "flex-1")} disabled={write.isPending}>{write.isPending ? "Writing" : "Write a draft"}</button>}>
      {!b ? (
        <form id="outreach" className="space-y-4" onSubmit={(e) => { e.preventDefault(); write.mutate(); }}>
          <Label text="What do you want from them?"><input autoFocus value={f.goal} onChange={set("goal")} maxLength={500} placeholder="One reel for our winter blend" className={field} /></Label>
          <Label text="What do you offer?"><input value={f.offer} onChange={set("offer")} maxLength={500} placeholder="Paid, and the product for free" className={field} /></Label>
          <Label text="Your name or brand"><input value={f.sender} onChange={set("sender")} maxLength={120} className={field} /></Label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Label text="For which campaign?"><select value={f.campaign} onChange={set("campaign")} className={field}><option value="">None</option>{camps.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Label>
            <Label text="Language"><select value={f.language} onChange={set("language")} className={field}><option value="">How my brand talks</option>{LANGS.map((l) => <option key={l}>{l}</option>)}</select></Label>
          </div>
          <p className="text-ui text-muted-foreground">What you leave out shows as [fee] or [date]. Numbers are never invented</p>
        </form>
      ) : (
        <>
          <Segment value={part} onChange={setPart} items={[{ value: "dm", label: "Message" }, { value: "email", label: "Email" }, { value: "brief", label: "Brief" }]} />
          <div className="mt-4 whitespace-pre-wrap rounded-xl border border-line bg-soft/60 p-4 text-body text-ink">{text}</div>
          {!!b.avoid_hits?.length && <p className="mt-2.5 text-ui text-warn" role="status">It uses words your brand avoids: {b.avoid_hits.join(", ")}</p>}
          {part === "email" && mail && <CopyButton text={text} label="Copy instead" className="mt-3" />}
          {part === "dm" && <a href={`https://www.instagram.com/${c.username}/`} target="_blank" rel="noreferrer" className={cn(btn.secondary, "mt-3")}>Open their Instagram</a>}
        </>
      )}
    </Sheet>
  );
}

const Label = ({ text, children }: { text: string; children: React.ReactNode }) => <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{text}</span>{children}</label>;
