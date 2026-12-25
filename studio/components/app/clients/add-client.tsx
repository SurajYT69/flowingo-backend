"use client";
/* A new client: connect their Instagram, or look at the public profile first when there is no access yet. */
import Link from "next/link";
import { ConnectButton } from "@/components/app/connect";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

export function AddClient({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="gap-0">
        <DialogTitle className="pr-12 text-title font-semibold tracking-[-0.015em] text-ink">Add a client</DialogTitle>
        <DialogDescription className="mt-1.5 text-body text-muted-foreground">Connect their Instagram to send reports, plan posts and answer messages. Sign in with the Facebook login that manages their account.</DialogDescription>
        <div className="mt-5 flex flex-col gap-2.5">
          <ConnectButton from="settings" className="w-full">Connect their Instagram</ConnectButton>
          <Link href="/audits/?new=1" className={cn(btn.secondary, btn.tall, "w-full")}>Only check their profile</Link>
        </div>
        <p className="mt-3 text-ui text-muted-foreground">A profile check needs no access, only the @name</p>
      </DialogContent>
    </Dialog>
  );
}
