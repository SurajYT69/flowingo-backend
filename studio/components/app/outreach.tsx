"use client";
/* Draft outreach for one creator: email, DM and creative brief. Text only: you copy it, Flowingo sends nothing. */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Copy, PenLine } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useCampaigns } from "@/lib/queries";
import type { Brief, Creator } from "@/lib/types";
import { LANGS } from "@/lib/pages";
import { cn } from "@/lib/utils";

type Part = "email" | "dm" | "brief";
const list = (h: string, xs: string[]) => (xs.length ? `${h}\n${xs.map((x) => "- " + x).join("\n")}` : "");
const textOf = (b: Brief, p: Part) => p === "email" ? `Subject: ${b.subject}\n\n${b.email}` : p === "dm" ? b.dm
  : [list("Brief", b.brief_points), list("Do", b.dos), list("Do not", b.donts)].filter(Boolean).join("\n\n");

export function Outreach({ c }: { c: Creator }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ campaign: "", goal: "", offer: "", sender: "", language: "" });
  const [part, setPart] = useState<Part>("email");
  const camps = useCampaigns().data || [];
  const write = useMutation({
    mutationFn: () => api.brief(c.username, { campaign_id: Number(f.campaign) || undefined, goal: f.goal, offer: f.offer, sender: f.sender, language: f.language }),
    onError: (e) => toast(e.message),
  });
  const b = write.data;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const text = b ? textOf(b, part) : "";
  return (
    <>
      <button type="button" className={btn.secondary} onClick={() => setOpen(true)}><PenLine aria-hidden />Write outreach</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-32px)] gap-0 overflow-y-auto rounded-2xl p-6 shadow-lg sm:max-w-[620px]">
          <DialogTitle className="text-title font-semibold tracking-[-0.01em] text-ink">Outreach to @{c.username}</DialogTitle>
          <DialogDescription className="mt-1 text-ui text-muted-foreground">A draft for you to copy. Flowingo sends nothing</DialogDescription>
          {!b ? (
            <form className="mt-5 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); write.mutate(); }}>
              <Label text="Campaign"><select value={f.campaign} onChange={set("campaign")} className={field}><option value="">None</option>{camps.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Label>
              <Label text="Language"><select value={f.language} onChange={set("language")} className={field}><option value="">From the brand voice</option>{LANGS.map((l) => <option key={l}>{l}</option>)}</select></Label>
              <Label text="What you want" wide><input value={f.goal} onChange={set("goal")} maxLength={500} placeholder="One reel for the winter skincare launch" className={field} /></Label>
              <Label text="What you offer"><input value={f.offer} onChange={set("offer")} maxLength={500} placeholder="Paid, product included" className={field} /></Label>
              <Label text="Your name or agency"><input value={f.sender} onChange={set("sender")} maxLength={120} className={field} /></Label>
              <p className="text-caption text-muted-foreground sm:col-span-2">Anything you leave out appears as a placeholder like [fee], never as an invented number.</p>
              <div className="flex justify-end sm:col-span-2"><button className={btn.primary} disabled={write.isPending}>{write.isPending ? "Writing…" : "Write draft"}</button></div>
            </form>
          ) : (
            <div className="mt-5">
              <Segmented label="Draft part" value={part} onChange={setPart} options={[{ value: "email", label: "Email" }, { value: "dm", label: "DM" }, { value: "brief", label: "Brief" }]} />
              <div className="mt-3 max-h-[46dvh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-soft/50 p-4 text-body leading-6 text-ink">{text}</div>
              {!!b.avoid_hits?.length && <p className="mt-2 text-caption text-warn" role="status">The draft uses words this brand avoids: {b.avoid_hits.join(", ")}</p>}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" className={btn.ghost} onClick={() => write.reset()}>Change details</button>
                <button type="button" className={btn.primary} onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied"), () => toast("Copy was blocked. Select the text instead"))}><Copy aria-hidden />Copy</button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Label({ text, wide, children }: { text: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={cn("block", wide && "sm:col-span-2")}><span className="mb-1.5 block text-caption text-muted-foreground">{text}</span>{children}</label>;
}
