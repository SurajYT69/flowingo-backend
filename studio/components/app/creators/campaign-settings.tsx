"use client";
/* Name first, the rest later: the dialog for a new campaign, and the sheet with everything about one. */
import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { qk } from "@/lib/queries";
import type { CampaignReport } from "@/lib/types";
import { useAccount, useCanManage } from "@/lib/v2";
import { cn } from "@/lib/utils";

export function NewCampaign({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const qc = useQueryClient(), router = useRouter(), { account } = useAccount();
  const make = useMutation({
    // The account on screen is the brand, so posts that tag it are found without anyone setting it up.
    mutationFn: () => api.createCampaign({ name: name.trim(), brand: account?.username || "" }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: qk.campaigns }); onClose(); router.push(`/campaigns/?id=${r.id}`); },
    onError: (e) => toast(plainError(e)),
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="gap-0 sm:max-w-[440px]">
        <DialogTitle>New campaign</DialogTitle>
        <DialogDescription className="mt-1 text-ui">Dates, budget and the brief can come later</DialogDescription>
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) make.mutate(); }}>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Name</span>
            <input autoFocus required maxLength={120} className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Winter blend launch" /></label>
          <div className="mt-5 flex justify-end gap-2.5 max-sm:[&>*]:flex-1">
            <button type="button" className={cn(btn.secondary, btn.tall)} onClick={onClose}>Cancel</button>
            <button className={btn.primary} disabled={make.isPending}>{make.isPending ? "Making it" : "Make the campaign"}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const formOf = (c: CampaignReport["campaign"]) => ({ brief: c.brief || "", hashtags: c.hashtags || "", brand: c.brand || "", starts: c.starts?.slice(0, 10) || "", ends: c.ends?.slice(0, 10) || "", budget: c.budget?.toString() || "", name: c.name, client: c.client || "", goal: c.goal || "" });
type Form = ReturnType<typeof formOf>;

export function CampaignSettings({ c, open, onClose, onSaved }: { c: CampaignReport["campaign"]; open: boolean; onClose: () => void; onSaved: () => void }) {
  const id = useId(), qc = useQueryClient(), router = useRouter(), canManage = useCanManage();
  const start = formOf(c);
  const [typing, setTyping] = useState<Partial<Form>>({}), [was, setWas] = useState(open), f = { ...start, ...typing };
  if (open !== was) { setWas(open); if (open) setTyping({}); }
  const typed = (Object.keys(start) as (keyof Form)[]).some((k) => f[k].trim() !== start[k].trim());
  const wrongDates = !!f.starts && !!f.ends && f.ends < f.starts;
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTyping({ ...typing, [k]: e.target.value });
  const save = useMutation({
    mutationFn: () => api.editCampaign(c.id, { ...f, name: f.name.trim(), brand: f.brand.trim().replace(/^@/, ""), starts: f.starts || null, ends: f.ends || null, budget: f.budget === "" ? null : Number(f.budget) }),
    onSuccess: () => { onSaved(); onClose(); toast("Saved"); }, onError: (e) => toast(plainError(e)),
  });
  const drop = useMutation({ mutationFn: () => api.deleteCampaign(c.id), onSuccess: () => { qc.invalidateQueries({ queryKey: qk.campaigns }); router.push("/campaigns/"); toast("Campaign deleted"); }, onError: (e) => toast(plainError(e)) });
  const close = async () => { if (!typed || await confirmAsk({ title: "Close without saving?", body: "What you changed is not saved yet.", confirm: "Close" })) onClose(); };
  const box = (k: keyof Form, label: string, hint?: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{label}</span><input className={field} value={f[k]} onChange={set(k)} {...props} />{hint && <span className="mt-1.5 block text-ui text-muted-foreground">{hint}</span>}</label>
  );
  return (
    <Sheet open={open} onClose={close} title="Campaign settings" footer={<button type="submit" form={id} className={cn(btn.primary, "flex-1")} disabled={!typed || save.isPending}>{save.isPending ? "Saving" : "Save"}</button>}>
      <form id={id} className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!wrongDates) save.mutate(); }}>
        <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Brief for the creators</span>
          <textarea rows={5} maxLength={5000} className={cn(field, "h-auto py-3 md:h-auto")} value={f.brief} onChange={set("brief")} placeholder="The first sip at home, on a cold morning" /><span className="mt-1.5 block text-ui text-muted-foreground">They read it on their page</span></label>
        {box("hashtags", "Hashtags", undefined, { placeholder: "#winterblend", autoCapitalize: "none" })}
        {box("brand", "The brand’s @name", "A new post counts by itself when it tags this account or uses a hashtag from above", { placeholder: "@yourbrand", autoCapitalize: "none" })}
        <div>
          <div className="grid grid-cols-2 gap-3">{box("starts", "Starts", undefined, { type: "date" })}{box("ends", "Ends", undefined, { type: "date", "aria-invalid": wrongDates })}</div>
          {wrongDates && <p role="alert" className="mt-1.5 text-ui text-bad">It ends before it starts</p>}
        </div>
        {box("budget", "Budget in ₹", undefined, { type: "number", min: 0, inputMode: "numeric" })}
        {box("name", "Name", undefined, { required: true, maxLength: 120 })}
        {box("client", "Client, if it is for one", "Their name stands on the results PDF", { maxLength: 120 })}
        {box("goal", "What you want from it", "Budget and goal stay with your team", { maxLength: 500, placeholder: "Orders for the winter blend" })}
      </form>
      {canManage && <button type="button" className={cn(btn.ghost, "-ml-3 mt-6 text-bad hover:text-bad")} disabled={drop.isPending}
        onClick={async () => { if (await confirmAsk({ title: `Delete “${c.name}”?`, body: "Its posts, numbers and creator pages go too, and links you sent stop working. The creators stay saved.", confirm: "Delete" })) drop.mutate(); }}><Trash2 aria-hidden />Delete this campaign</button>}
    </Sheet>
  );
}
