"use client";
/* Inbox: the people waiting for an answer, least time left on top. Instagram closes a chat 24 hours after their last message.
   Phones: a list, a chat opens over the whole screen. Laptops: list and chat side by side. */
import { useEffect, useState } from "react";
import { ListFilter, MessageCircle, Plus, Search, X } from "lucide-react";
import { Conversation, who } from "@/components/app/messages/chat";
import { Contacts, useContacts } from "@/components/app/messages/contacts";
import { SOFT_WARN, useMedia, useNow, useRetry, useWide } from "@/components/app/messages/hooks";
import { useAccountHealth } from "@/components/app/messages/sending-status";
import { MobileTool } from "@/components/shell/mobile-bar";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { call, img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cap, moment, timeLeft } from "@/lib/format";
import { sampleChats, sampleThreads, useChats, useThread, type Chat, type ChatFilter } from "@/lib/inbox";
import { useAccount, useDemo, type CollabTriageResult } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** The whole list of waiting people: the one with the least time left wrote first, so a short list would miss exactly that person. */
export const WAITING = 200;
const CHIPS: [ChatFilter, string][] = [["unanswered", "Waiting"], ["all", "All"], ["done", "Done"]];
const REST: [ChatFilter, string, string][] = [["followup", "They went quiet", "You answered, they did not write back"], ["leads", "Contacts", "Left a phone or email"], ["collabs", "Collabs", "Brands and creators who want to work with you"]];
const NONE: Record<ChatFilter, [string, string]> = {
  all: ["No open chats", "Chats you marked done are under Done"],
  unanswered: ["Nobody is waiting", "Everyone you can still reply to has an answer"],
  followup: ["Nobody went quiet", "People you answered more than 2 hours ago show up here, as long as you can still write to them"],
  leads: ["No contacts yet", "People who leave a phone or email show up here"],
  collabs: ["No collabs yet", "Messages about a collaboration, a sponsorship or a paid reel show up here"],
  done: ["Nothing marked done", "A chat you mark done comes back when the person writes again"],
};
const HOUR = 3600_000;
export const isFilter = (x: string | null): x is ChatFilter => !!x && x in NONE;

export function InboxTab({ open, onOpen, start, onNew, onFix }: { open: string | null; onOpen: (id: string | null) => void; start: ChatFilter; onNew?: () => void; onFix: () => void }) {
  const demo = useDemo(), { account } = useAccount(), ig = demo ? undefined : account?.ig_user_id;
  const now = useNow(), wide = useWide(), phone = useMedia("(max-width: 767px)"), { access } = useAccountHealth(), retry = useRetry();
  const [filter, setFilter] = useState<ChatFilter>(start);
  const [text, setText] = useState(""), [q, setQ] = useState("");
  const [finding, setFinding] = useState(false), [more, setMore] = useState(false), [sort, setSort] = useState(false);
  const [byHand, setByHand] = useState(false); // a chat the person opened, not the one that stands there by itself
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t); }, [text]);

  // A search looks everywhere, also in Done: people remember a name, not a filter.
  const f: ChatFilter = q && filter !== "leads" ? "all" : filter, everywhere = !!q && filter !== "leads";
  const live = useChats(ig, f, everywhere ? q : "", f === "unanswered" || f === "leads" || more ? WAITING : 50, !demo);
  const old = useChats(ig, "done", q, 50, !demo && everywhere);
  const data = demo ? sampleChats(f, everywhere ? q : "") : live.data;
  const loading = !data || (!demo && live.isPlaceholderData && !q);
  const rows = data && [...data.chats, ...(everywhere && !demo ? old.data?.chats || [] : [])];
  if (f === "unanswered") rows?.sort((a, b) => +new Date(a.window_ends_at) - +new Date(b.window_ends_at));

  // Laptops always show a chat: the first one until you pick. It stays when your answer takes it off the list.
  const [held, setHeld] = useState<{ f: string; id: string | null }>({ f: "", id: null });
  const first = !loading && rows?.[0]?.user_id;
  if (wide && first && (held.f !== f + q || !held.id)) setHeld({ f: f + q, id: first });
  const curId = open || (wide && held.f === f + q ? held.id : null);
  const id = curId ? { ig_user_id: demo ? "sample" : account?.ig_user_id || "", user_id: curId } : null;
  const live2 = useThread(id, !demo && !!id);
  const th = demo ? sampleThreads().find((t) => t.person.user_id === curId) : live2.data;
  const chat = th?.person || rows?.find((c) => c.user_id === curId);

  useEffect(() => { if (!open || !phone) return; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, [open, phone]);

  const counts = data?.counts, contacts = useContacts(filter === "leads" ? rows || [] : [], filter === "leads");
  const count = (k: ChatFilter) => (k !== "leads" ? counts?.[k] : filter === "leads" && !loading && !contacts.loading ? contacts.rows.length : undefined);
  const go = (k: ChatFilter) => { setFilter(k); setMore(false); setText(""); setQ(""); setFinding(false); if (wide) onOpen(null); };
  const pick = (c: string) => { setByHand(true); onOpen(c); };
  const extra = REST.find(([k]) => k === filter);

  if (!demo && live.error && !live.data) return <ErrorNote what="your messages" error={live.error} retrying={live.isFetching} onRetry={retry} />;
  if (counts && !counts.all && !counts.done && !q && !open && filter !== "leads") {
    return (
      <div className="text-center">
        <Empty title="No messages yet" icon={MessageCircle} action={onNew && <button type="button" className={btn.primary} onClick={onNew}><Plus />New auto-reply</button>}>
          When someone writes to you on Instagram, it shows up here. Older chats stay in the Instagram app
        </Empty>
        <div className="mt-2 flex flex-wrap justify-center gap-x-2">
          {access && access !== "ok" && <button type="button" className={cn(btn.ghost, "text-brand-ink")} onClick={onFix}>Nothing arrives? Check message access</button>}
          <button type="button" className={cn(btn.ghost, "text-brand-ink")} onClick={() => go("leads")}>See your contacts</button>
        </div>
      </div>
    );
  }

  const box = (cls: string, focus?: boolean) => (
    <div className={cn("relative", cls)}>
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
      <input type="search" autoFocus={focus} aria-label="Search a name or a message" placeholder="Search a name or a message" value={text} onChange={(e) => setText(e.target.value)} className={cn(field, "pl-11 [&::-webkit-search-cancel-button]:hidden", (text || focus) && "pr-12")} />
      {(text || focus) && <button type="button" aria-label={focus ? "Close search" : "Clear search"} onClick={() => { setText(""); setQ(""); setFinding(false); }} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"><X className="size-5" /></button>}
    </div>
  );
  const chip = (k: ChatFilter, label: string) => {
    const on = filter === k && !everywhere, n = count(k);
    return (
      <button key={k} type="button" aria-pressed={on} onClick={() => go(k)} className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-body outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-[375px]:px-3", on ? "border-ink bg-ink text-white" : "border-line-strong bg-card text-ink-2 hover:bg-soft")}>
        {label}{!!n && k !== "done" && <span className={cn("tnum", on ? "text-white/75" : "text-muted-foreground")}>{n}</span>}
      </button>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:-mb-10 lg:h-[max(560px,calc(100dvh-179px))] lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)]">
      {!finding && <MobileTool><button type="button" className={btn.icon} aria-label="Search" onClick={() => setFinding(true)}><Search className="text-ink" /></button></MobileTool>}
      <section aria-label="Chats" className={cn("flex min-h-0 min-w-0 flex-col lg:card-surface lg:rounded-2xl lg:px-4 lg:pt-3.5", open && "md:max-lg:hidden")}>
        {finding && box("mb-3 md:hidden", true)}
        {box("mb-3 max-md:hidden")}
        {!demo && live.error && <ErrorNote bare what="new messages" error={live.error} retrying={live.isFetching} onRetry={() => live.refetch()} />}
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Which chats" className="no-scrollbar -my-1 flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 pr-4 mask-[linear-gradient(to_right,black_calc(100%-20px),transparent)]">
            {extra && chip(extra[0], extra[1])}{CHIPS.map(([k, l]) => chip(k, l))}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="More kinds of chats" className={cn("grid size-11 shrink-0 place-items-center rounded-full border border-line-strong bg-card text-ink-2 outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring", extra && "border-ink text-ink")}><ListFilter className="size-5" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-84">
              {REST.map(([k, l, sub]) => (
                <DropdownMenuItem key={k} onClick={() => go(k)} className="min-h-15">
                  <span className="min-w-0 flex-1"><span className="block font-medium text-ink">{l}</span><span className="block text-ui text-muted-foreground">{sub}</span></span>
                  {!!count(k) && <span className="text-ui font-medium text-ink-2 tnum">{count(k)}</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {everywhere && rows && <p role="status" className="mt-3 text-ui text-muted-foreground">{rows.length ? `${rows.length} found` : ""}</p>}

        <div className="mt-1.5 min-h-0 flex-1 lg:-mx-2 lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pb-3">
          {loading ? <div role="status" aria-label="Loading">{[0, 1, 2, 3].map((i) => <div key={i} className="flex gap-3 border-b border-line py-4 lg:border-0 lg:px-3"><span className="size-12 shrink-0 rounded-full bg-soft lg:size-11" /><span className="flex-1 space-y-2 pt-1"><span className="block h-4 w-1/2 rounded bg-soft" /><span className="block h-4 w-5/6 rounded bg-soft" /></span></div>)}</div>
            : filter === "leads" ? <Contacts contacts={contacts} current={curId} onOpen={pick} find={q} />
            : !rows?.length ? (
              <div className="py-10 text-center">
                <p className="text-lead font-medium text-ink">{q ? "Nobody found" : NONE[filter][0]}</p>
                <p className="mx-auto mt-1 max-w-[34ch] text-ui text-muted-foreground">{q ? "Try a name, a tag or words from the last message" : NONE[filter][1]}</p>
                {filter === "unanswered" && !q && !!counts?.all && <button type="button" className={cn(btn.secondary, "mt-4")} onClick={() => go("all")}>See all {counts.all} chats</button>}
              </div>
            ) : (
              <ul className="divide-y divide-line border-b border-line lg:divide-y-0 lg:border-0">
                {rows.map((c) => <Row key={c.user_id} c={c} on={c.user_id === curId} now={now} clock={f === "unanswered" || f === "followup"} onOpen={() => pick(c.user_id)} />)}
              </ul>
            )}
          {!loading && filter !== "leads" && data?.more && (more || f === "unanswered"
            ? <p className="py-4 text-center text-ui text-muted-foreground">These are the newest {WAITING}. Search a name to find someone else</p>
            : <button type="button" className={cn(btn.ghost, "my-2 w-full")} onClick={() => setMore(true)}>Show more</button>)}
          {!loading && f === "unanswered" && !!rows?.length && <p className="pt-3.5 text-ui text-muted-foreground lg:px-3">Instagram lets you reply for 24 hours after someone writes. The person with the least time is on top</p>}
          {!loading && filter === "collabs" && !q && !demo && <button type="button" className={cn(btn.ghost, "mt-2 w-full")} onClick={() => setSort(true)}>See how a message is sorted</button>}
        </div>
      </section>

      <section aria-label="Chat" role={open && phone ? "dialog" : undefined} aria-modal={(!!open && phone) || undefined} className={cn("cobalt-hero @container min-w-0 flex-col overflow-hidden max-md:fixed max-md:inset-0 max-md:z-50 md:rounded-2xl md:max-lg:h-[calc(100dvh-203px)] md:max-lg:min-h-[480px] lg:flex lg:min-h-0", open ? "flex" : "hidden")}>
        {id ? (
          <Conversation key={id.user_id} chat={chat} th={th} demo={demo} now={now} error={live2.error} onRetry={() => live2.refetch()} wide={wide} focusBox={wide && byHand} onFix={onFix}
            onBack={() => onOpen(null)} onDone={() => { setHeld({ f: "", id: null }); onOpen(null); }} />
        ) : (
          <div className="m-auto p-8 text-center"><MessageCircle aria-hidden className="mx-auto size-7 text-white/85" strokeWidth={1.5} /><p className="mt-3 text-lead font-medium text-white">{loading ? "Loading your chats" : "Pick a chat to read it"}</p></div>
        )}
      </section>
      {sort && <SortTest onClose={() => setSort(false)} />}
    </div>
  );
}

function Row({ c, on, now, clock, onOpen }: { c: Chat; on: boolean; now: number; clock: boolean; onOpen: () => void }) {
  const ms = +new Date(c.window_ends_at) - now, theirs = c.last_from === "them";
  // The time left matters for everyone who waits, and for people who went quiet. Elsewhere the time of the last message does.
  const left = !c.done_at && ms > 0 && (theirs || clock) ? timeLeft(c.window_ends_at) : null;
  const tags = [c.collab && "Collab", ...c.tags.map(cap)].filter(Boolean).join(", ");
  return (
    <li className={cn("relative flex items-start gap-3 py-4 lg:rounded-xl lg:px-3 lg:py-3.5", on ? "lg:bg-brand-soft" : "lg:hover:bg-soft/60")}>
      <Avatar src={img(c.picture)} name={who(c)} size={48} className={cn("text-caption text-brand-ink ring-0 lg:size-11!", on ? "bg-brand-soft lg:bg-card" : "bg-brand-soft")} />
      <div className="min-w-0 flex-1">
        <div className="flex min-h-7 items-center justify-between gap-2">
          <button type="button" aria-current={on || undefined} onClick={onOpen} className={cn("min-w-0 truncate text-left text-lead tracking-[-0.012em] text-ink outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:shadow-[0_0_0_2px_var(--ring)]", c.unread ? "font-semibold" : "font-medium")}>{who(c)}{c.unread && <span className="sr-only">, not read yet</span>}</button>
          {left ? <Badge tone={ms < 3 * HOUR ? "warn" : "neutral"} className={cn("rounded-md tnum", ms < 3 * HOUR && SOFT_WARN)}>{left}</Badge> : clock && ms <= 0 ? <Badge className="rounded-md">Time is over</Badge> : <span className="shrink-0 text-caption text-muted-foreground tnum">{moment(c.last_at)}</span>}
        </div>
        <p className="mt-0.5 line-clamp-2 break-words text-ui text-ink-2">{!theirs && c.last_from && <span className="text-muted-foreground">You: </span>}{c.last_text}</p>
        {tags && <p className="truncate text-caption text-brand-ink">{tags}</p>}
      </div>
    </li>
  );
}

const BUCKET: Record<string, string> = { most_relevant: "Goes on top: everything you need is in it", less_relevant: "Not a collab", waiting: "A collab, but something is missing" };
/** Messages from brands are sorted by their words. Paste one and see how. */
function SortTest({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [res, setRes] = useState<CollabTriageResult | null>(null);
  const check = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { setRes(await call<CollabTriageResult>("/api/automation/collabs/triage", { method: "POST", body: { text } })); } catch (x) { toast(plainError(x)); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-0">
        <DialogTitle>See how a message is sorted</DialogTitle>
        <DialogDescription className="mt-1 text-body">Flowingo looks for a budget, what they want and when. Nothing is sent</DialogDescription>
        <form className="mt-4 space-y-3" onSubmit={check}>
          <label className="block text-ui font-medium text-ink-2">Message from a brand<textarea rows={3} className={cn(field, "mt-1.5 h-auto py-3 font-normal md:h-auto")} value={text} onChange={(e) => { setText(e.target.value); setRes(null); }} placeholder="Paid reel, ₹15,000, next week" /></label>
          <button type="submit" className={cn(btn.primary, "w-full")} disabled={!text.trim() || busy}>{busy ? "Checking" : "Check"}</button>
        </form>
        <div aria-live="polite">{res && <div className="mt-4 rounded-xl bg-soft p-3.5 text-body text-ink"><p className="font-medium">{BUCKET[res.bucket] || res.bucket}{res.budget_text && `, budget ${res.budget_text}`}</p>{res.follow_up_questions?.length > 0 && <><p className="mt-1.5 text-ui text-ink-2">Flowingo offers these questions in the chat:</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-ui text-ink-2">{res.follow_up_questions.map((x) => <li key={x}>{x}</li>)}</ul></>}</div>}</div>
      </DialogContent>
    </Dialog>
  );
}
