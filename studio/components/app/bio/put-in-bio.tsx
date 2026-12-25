"use client";
/* The step that makes the page work: its link has to stand in the Instagram profile. Instagram lets nobody else do that, so we show the way. */
import { CopyButton } from "@/components/app/share";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export function PutInBio({ open, onClose, url, username, demo, fresh }: { open: boolean; onClose: () => void; url: string; username: string; demo: boolean; fresh: boolean }) {
  const steps = [
    <><span className="block text-body text-ink">Copy your link</span><span className="mt-0.5 block select-all break-all text-ui text-muted-foreground">{url.replace(/^https?:\/\//, "")}</span>{demo ? <button type="button" className={cn(btn.secondary, "mt-2")} onClick={() => toast("This is the sample page. Make your own to get a link")}>Copy link</button> : <CopyButton text={url} className="mt-2" />}</>,
    <>In Instagram, go to your profile and tap <b className="font-medium text-ink">Edit profile</b></>,
    <>Tap <b className="font-medium text-ink">Links</b>, then <b className="font-medium text-ink">Add external link</b></>,
    <>Paste the link and save</>,
  ];
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="gap-0 sm:max-w-[480px]">
        <DialogTitle className="pr-12 text-title font-semibold tracking-[-0.015em] text-ink">{fresh ? "Your page is online. Now put it in your bio" : "Put it in your Instagram bio"}</DialogTitle>
        <DialogDescription className="mt-1 text-body text-muted-foreground">People find the page through the link in your profile. It takes a minute</DialogDescription>
        <ol className="mt-5 space-y-4">
          {steps.map((s, i) => <li key={i} className="flex gap-3.5"><span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-caption font-medium text-brand-ink tnum">{i + 1}</span><div className="min-w-0 flex-1 pt-0.5 text-body text-ink-2">{s}</div></li>)}
        </ol>
        {!demo && <a href={`https://www.instagram.com/${username}/`} target="_blank" rel="noreferrer" className={cn(btn.primary, "mt-6 w-full")}>Open Instagram</a>}
      </DialogContent>
    </Dialog>
  );
}
