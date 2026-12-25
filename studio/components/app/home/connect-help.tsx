"use client";
/* Help around the Facebook login: what has to be true before it, how to find out, and what went wrong after it. */
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUpRight, CircleCheck } from "lucide-react";
import { askConnect, ConnectButton, useAsked, type From } from "@/components/app/connect";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { plainError } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** A quiet action in brand colour: a word you can tap, 44 px high. */
export const textButton = "inline-flex h-11 items-center gap-1.5 rounded-md font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/** What the Facebook login said when it sent the customer back: ?connected=name,name or ?error=text. */
export function connectReturn() {
  const p = new URLSearchParams(location.search);
  return { names: p.get("connected")?.split(",").filter(Boolean) || [], error: p.get("error") || undefined };
}

/** Why the Facebook login did not work, in one sentence. The server passes on what Facebook said, which can hold codes. */
export function connectReason(text: string) {
  if (/cancel|denied/i.test(text)) return "You left the Facebook login before it was finished.";
  if (/expired/i.test(text)) return "The Facebook login was open for too long.";
  if (/no instagram account/i.test(text)) return "No Instagram account was picked on the Facebook screen.";
  if (/did not accept/i.test(text)) return "Facebook did not accept the login.";
  if (/could not read/i.test(text)) return "Facebook did not let us read the account you picked.";
  return plainError(new Error(text));
}

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section><h3 className="text-lead font-semibold tracking-[-0.012em] text-ink">{title}</h3><div className="mt-1.5 space-y-2 text-body text-ink-2">{children}</div></section>
);

/** `owner` = the question is which business account to pick, so that part stands first. */
function HowToCheck({ open, onClose, from, owner }: { open: boolean; onClose: () => void; from?: From; owner?: boolean }) {
  const pick = (
    <Part title="Which business account do I pick?">
      <p>Facebook may ask you to choose a business account. It also calls it a business portfolio. Pick the one that owns this Instagram account.</p>
      <p>To find it, go to business.facebook.com. Open Settings, then Accounts, then Instagram accounts. Tap the Instagram account, and “Owned by” shows the name.</p>
      <p>With another one, Flowingo can see the posts but not the numbers.</p>
    </Part>
  );
  return (
    <Sheet open={open} onClose={onClose} title={owner ? "How to check" : "How to check both"} sub="In the Instagram app and on Facebook" footer={<>
      <a href="https://business.facebook.com/settings" target="_blank" rel="noreferrer" className={cn(btn.secondary, btn.tall, "flex-1")}>Open Facebook<ArrowUpRight aria-hidden /></a>
      <ConnectButton from={from} now className="flex-1" />
    </>}>
      {/* Only text: it takes the focus itself, so that the arrow keys can scroll it. */}
      <div tabIndex={0} className="space-y-7 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {owner && pick}
        <Part title="Is it a Business or Creator account?">
          <p>Open your profile in the Instagram app. If it says “Professional dashboard” under your bio, it is one.</p>
          <p>If not, open Settings, then “Account type and tools”, then “Switch to professional account”. It is free and your posts stay.</p>
        </Part>
        <Part title="Which Facebook login manages it?">
          <p>Go to business.facebook.com and log in with the Facebook account you think is right. Open Settings, then Accounts, then Instagram accounts.</p>
          <p>Your Instagram is on that list? Then this is the login to use here. If it is missing, try the Facebook account of the person who runs your page or your ads.</p>
        </Part>
        {!owner && pick}
        <p className="text-ui text-muted-foreground">Instagram and Facebook move these settings from time to time. If a name is missing, use the search on their settings page.</p>
      </div>
    </Sheet>
  );
}

/** What has to be true before the Facebook login works, and how to find out. `after` = it was tried and did not work. */
export function CheckBoth({ from, after }: { from?: From; after?: boolean }) {
  const [open, setOpen] = useState(false);
  const list = ["It is a Business or Creator account", "You know the Facebook login that manages it", ...(after ? ["You tick your Instagram account on the last Facebook screen"] : [])];
  return (
    <div>
      <ul className="space-y-3 text-ui text-ink md:text-body">
        {list.map((t) => <li key={t} className="flex items-start gap-3"><CircleCheck className="mt-px size-5 shrink-0 md:mt-0.5" strokeWidth={1.75} aria-hidden />{t}</li>)}
      </ul>
      <button type="button" className={cn(textButton, "ml-8 mt-1 text-ui md:text-body")} onClick={() => setOpen(true)}>How to check both</button>
      <HowToCheck open={open} onClose={() => setOpen(false)} from={from} />
    </div>
  );
}

/** The one step before the Facebook login of a second or later account. A wrong pick there connects an account without numbers, and nothing says so. */
export function ConnectAdvice() {
  const from = useAsked(), [how, setHow] = useState(false), path = usePathname();
  useEffect(() => () => { askConnect(null); setHow(false); }, [path]); // the browser's Back leaves the page: the step goes with it
  return (
    <>
      <Dialog open={!!from && !how} onOpenChange={(v) => { if (!v) askConnect(null); }}>
        <DialogContent className="gap-0">
          <DialogTitle className="pr-12 text-title font-semibold tracking-[-0.015em] text-ink">Pick the right business account</DialogTitle>
          <DialogDescription className="mt-1.5 text-body text-muted-foreground">Facebook may ask you for a business account, also called a business portfolio. Pick the one that owns the Instagram account. With another one, Flowingo can see the posts but not the numbers.</DialogDescription>
          <div className="mt-5 flex flex-col gap-2.5">
            <ConnectButton from={from || undefined} now className="w-full" />
            <button type="button" className={cn(btn.secondary, btn.tall, "w-full")} onClick={() => setHow(true)}>How to check</button>
          </div>
        </DialogContent>
      </Dialog>
      <HowToCheck owner open={!!from && how} onClose={() => setHow(false)} from={from || undefined} />
    </>
  );
}

/** Back from Facebook without an account: why, what to check, and the button again. */
export function ConnectProblem({ text, from }: { text: string; from: From }) {
  return (
    <section role="alert" className="rounded-2xl bg-warn/10 p-4 md:p-5">
      <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">No account was connected</h2>
      <p className="mb-4 mt-1 text-body text-ink-2">{connectReason(text)} Check this, then try again</p>
      <CheckBoth from={from} after />
      <ConnectButton from={from} now className="mt-3 max-md:w-full">Try again</ConnectButton>
    </section>
  );
}
