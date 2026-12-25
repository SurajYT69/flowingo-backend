"use client";
/* Send for approval: pick the posts, then WhatsApp or Copy link. The client sees only these posts, without a login.
   The link is made while the customer is still looking, so the WhatsApp button is a plain link that no phone blocks.
   Only the tap itself says "these posts wait for an OK now". */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, CircleCheck, Send } from "lucide-react";
import { CopyButton, WhatsAppLink } from "@/components/app/share";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { plainError } from "@/lib/errors";
import { clock, dayName } from "@/lib/format";
import { useHasClients, usePlanItem, type IgAccount, type PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { OPEN, planApi, useOpenPosts, useRefreshPlan } from "./data";
import { nameOf, SOFT, standOf, whenOf } from "./words";

const DAYS = [3, 7, 14, 30], MOST = 100; // posts in one link, the server's limit

/** `sample`: the posts of the sample account. They can be looked at and ticked, but nothing is sent. `accounts`: one link is for one account, so with all accounts on screen it is picked here. */
export function SendSheet({ open, id, account: first, accounts, sample, onClose, onNew }: { open: boolean; id?: number; account?: IgAccount; accounts?: IgAccount[]; sample?: PlanItem[]; onClose: () => void; onNew: () => void }) {
  const [pick, setPick] = useState(""), account = accounts?.find((a) => a.ig_user_id === pick) || first;
  const ig = sample ? undefined : account?.ig_user_id, q = useOpenPosts(ig, open && !sample), one = usePlanItem(sample ? undefined : id); // the post it was opened from may lie outside the months we read
  const clients = useHasClients(), head = useRef<HTMLDivElement>(null);
  const mine = one.data && OPEN.includes(one.data.status) ? one.data : undefined, listed = !id || !!q.data?.some((x) => x.id === id);
  const all = sample || (q.data && (listed || one.data || one.isError ? (listed || !mine ? q.data : [mine, ...q.data]) : undefined)); // it is ticked once, at the start, so it has to be here by then
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent initialFocus={head} className="flex flex-col gap-0 overflow-hidden p-0 pb-0 sm:max-w-[520px] sm:p-0">
        <div ref={head} tabIndex={-1} className="px-4 pb-2 pt-5 outline-none sm:px-6">
          <DialogTitle>Send for approval</DialogTitle>
          <DialogDescription className="mt-0.5 text-ui">{clients ? "Your client sees" : "They see"} only these posts, with no login</DialogDescription>
          {accounts && accounts.length > 1 && (
            <label className="mt-3 block"><span className="sr-only">Account</span>
              <select className={field} value={account?.ig_user_id} onChange={(e) => setPick(e.target.value)}>{accounts.map((a) => <option key={a.ig_user_id} value={a.ig_user_id}>{a.username}</option>)}</select>
            </label>
          )}
        </div>
        {all ? <Choice key={ig} all={all} id={id} ig={ig} sample={!!sample} clients={clients} from={sample ? "Chai & Code" : account?.name || (account ? "@" + account.username : "")} onClose={onClose} onNew={onNew} />
          : q.isError ? <div className="px-4 pb-6 sm:px-6"><ErrorNote bare what="your posts" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /></div>
          : <div role="status" aria-label="Loading" className="space-y-2 px-4 pb-6 sm:px-6">{[0, 1, 2].map((i) => <div key={i} className="h-17 rounded-xl bg-soft" />)}</div>}
      </DialogContent>
    </Dialog>
  );
}

function Choice({ all, id, ig, from, sample, clients, onClose, onNew }: { all: PlanItem[]; id?: number; ig?: string; from: string; sample: boolean; clients: boolean; onClose: () => void; onNew: () => void }) {
  const refresh = useRefreshPlan();
  // This post first, then those that already wait. Drafts stand below and are never ticked for you: nothing unfinished goes out by accident.
  const [order] = useState(() => { const rank = (x: PlanItem) => (x.id === id ? 0 : x.status === "in_review" ? 1 : x.status === "changes" ? 2 : 3); return [...all].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date)).map((x) => x.id); });
  const [on, setOn] = useState(() => new Set(all.filter((x) => x.id === id || x.status === "in_review").map((x) => x.id)));
  const [days, setDays] = useState(7), [sent, setSent] = useState<"" | "busy" | "ok" | "failed">(""), [why, setWhy] = useState("");
  const posts = order.map((n) => all.find((x) => x.id === n)).filter((x): x is PlanItem => !!x), ids = posts.filter((x) => on.has(x.id)).map((x) => x.id);

  // Wait until the choice has been still for a moment before asking for a link.
  const want = ids.length && ids.length <= MOST ? `${ids.join()}|${days}` : "", [still, setStill] = useState(want);
  useEffect(() => { const t = setTimeout(() => setStill(want), 450); return () => clearTimeout(t); }, [want]);
  const link = useQuery({ queryKey: ["approval-link", ig, still], enabled: !sample && !!still && still === want, staleTime: 600_000, queryFn: () => planApi.link({ item_ids: ids, days, ig }) });
  const url = still === want ? link.data?.url : undefined;
  const full = ids.length > MOST, n = full ? 0 : ids.length, words = `Hi, ${n} ${n === 1 ? "post" : "posts"}${from ? " from " + from : ""} ${n === 1 ? "needs" : "need"} your OK. Open this link: `;

  const mark = async () => {
    setSent("busy");
    try { await planApi.link({ item_ids: ids, days, ig, send: true }); setSent("ok"); refresh(); }
    catch (e) { setWhy(plainError(e)); setSent(posts.some((x) => on.has(x.id) && x.status !== "in_review") ? "failed" : "ok"); } // nothing left to change: they wait already
  };
  const toggle = (x: number) => { setSent(""); setOn((s) => { const c = new Set(s); if (c.has(x)) c.delete(x); else c.add(x); return c; }); };

  const many = posts.length > 6;
  if (!posts.length) return <div className="px-4 pb-6 pt-2 sm:px-6"><p className="text-body text-muted-foreground">You have no drafts to send. Plan a post first</p><button type="button" className={cn(btn.primary, "mt-4 w-full")} onClick={onNew}>New post</button></div>;
  return (
    <>
      {many && <div className="flex min-h-11 items-center justify-between gap-3 px-4 text-ui text-muted-foreground sm:px-6"><p className="tnum">{ids.length} of {posts.length} ticked</p>{ids.length > 0 && <button type="button" className={cn(btn.ghost, "-mr-3 text-brand")} onClick={() => { setSent(""); setOn(new Set()); }}>Untick all</button>}</div>}
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain border-y border-line px-4 sm:px-6">
        {posts.map((x) => {
          const draft = x.status !== "in_review" && x.id !== id;
          return (
            <li key={x.id}>
              <label className="flex min-h-18 cursor-pointer items-center gap-3.5 py-2.5">
                <Checkbox checked={on.has(x.id)} onCheckedChange={() => toggle(x.id)} aria-label={`${nameOf(x)}, ${whenOf(x)}`} />
                <Thumb src={x.picture} kind={x.format} className="w-10" />
                <span className="min-w-0 flex-1"><span className="block truncate text-lead font-medium text-ink">{nameOf(x)}</span><span className="block truncate text-ui text-muted-foreground">{draft ? `${x.status === "changes" ? "Change asked" : standOf({ ...x, late: false }).word}, ${dayName(x.date)}` : [whenOf({ ...x, time_ist: null }), clock(x.time_ist)].filter(Boolean).join(", ")}</span></span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3.5 sm:px-6 sm:pb-4">
        {sent === "ok" ? (
          <p role="status" className={cn("flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-ui text-good", SOFT.good)}><CircleCheck aria-hidden className="mt-px size-5 shrink-0" /><span><span className="font-medium">{n === 1 ? "This post now waits" : `These ${n} posts now wait`} for an OK.</span> <span className="text-ink-2">You see the answer on Home</span></span></p>
        ) : sent === "failed" ? (
          <div role="alert" className={cn("rounded-xl px-3.5 py-3 text-ui text-ink", SOFT.warn)}><p>The link is ready, but {clients ? "your client" : "nobody"} can{clients ? "not" : ""} answer yet. {why}</p><button type="button" className={cn(btn.secondary, "mt-2.5")} onClick={mark}>Try again</button></div>
        ) : link.isError && still === want ? (
          <div role="alert" className={cn("rounded-xl px-3.5 py-3 text-ui text-ink", SOFT.warn)}><p>We could not make the link. {plainError(link.error)}</p><button type="button" className={cn(btn.secondary, "mt-2.5")} disabled={link.isFetching} onClick={() => link.refetch()}>{link.isFetching ? "Trying" : "Try again"}</button></div>
        ) : (
          <p className="rounded-xl bg-soft px-3.5 py-3 text-ui text-ink">{n ? <>{words}<span className="text-brand [overflow-wrap:anywhere]">{sample ? "flowingo.example/review" : url ? url.replace(/^https?:\/\//, "").replace(/\/?\?.*$/, "/…") : "one moment"}</span></> : full ? `One link can hold ${MOST} posts. Untick some` : "Tick at least one post"}</p>
        )}
        <div className="mt-3.5 space-y-2.5">
          {url && n ? <WhatsAppLink text={words + url} onClick={mark} className="w-full" /> : <button type="button" disabled className={cn(btn.primary, "w-full")}><Send aria-hidden />Send on WhatsApp</button>}
          <CopyButton text={url || ""} disabled={!url || !n} onCopied={mark} className={cn(btn.tall, "w-full")} />
        </div>
        <div className="mt-1 flex justify-center">
          {sample ? <p className="py-3 text-ui text-muted-foreground">This is sample data, so nothing is sent</p> : sent === "ok" ? <button type="button" className={btn.ghost} onClick={onClose}>Done</button> : (
            <DropdownMenu>
              <DropdownMenuTrigger className={cn(btn.ghost, "gap-1 text-ui font-normal text-muted-foreground")}>Link works for {days} days<ChevronDown aria-hidden /></DropdownMenuTrigger>
              <DropdownMenuContent align="center" side="top" className="w-52"><DropdownMenuRadioGroup value={days} onValueChange={(v) => setDays(Number(v))}>{DAYS.map((d) => <DropdownMenuRadioItem closeOnClick key={d} value={d}>{d} days</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </>
  );
}
