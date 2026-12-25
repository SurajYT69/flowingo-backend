"use client";
/* One chat on the cobalt surface: who it is, what was said, how much of Instagram's 24 hours is left, and the answer box.
   Phones: over the whole screen. Laptops: beside the list. */
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, AtSign, Check, Lock, NotebookPen, RotateCcw, SendHorizontal, X } from "lucide-react";
import { ConnectButton } from "@/components/app/connect";
import { Bubble } from "@/components/app/messages/preview";
import { notSent, quote } from "@/components/app/messages/words";
import { Avatar } from "@/components/ui/avatar";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { SwitchTrack } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { ApiError, img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { compact, dayName, istDay } from "@/lib/format";
import { keep, useInboxMutations, useKept, useReply, type Chat, type ChatMessage, type ChatThread } from "@/lib/inbox";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

const MIN = 60_000, HOUR = 60 * MIN;
export const who = (c: Pick<Chat, "name" | "username">) => c.name || (c.username ? `@${c.username}` : "Instagram user");
const bytes = (s: string) => new TextEncoder().encode(s).length;
const time = (at: string) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const left = (ms: number) => (ms >= HOUR ? `${Math.floor(ms / HOUR)} h ${Math.floor((ms % HOUR) / MIN)} min` : `${Math.max(1, Math.ceil(ms / MIN))} min`);
const about = (c: Chat) => [c.follows == null ? "" : c.follows ? "Follows you" : "Not a follower", c.followers == null ? "" : `${compact(c.followers)} ${c.followers === 1 ? "follower" : "followers"}`].filter(Boolean);
const glass = "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-white/14 px-4 text-body font-medium text-white outline-none transition-colors hover:bg-white/22 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-50 [&_svg]:size-4.5";
const white = "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-4 text-body font-medium text-brand-ink outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-50 [&_svg]:size-4.5";

export function Conversation({ chat, th, demo, now, error, onRetry, wide, focusBox, onBack, onFix, onDone }: {
  chat?: Chat; th?: ChatThread; demo: boolean; now: number; error: unknown; onRetry: () => void; wide: boolean; focusBox: boolean; onBack: () => void; onFix: () => void; onDone: () => void;
}) {
  const m = useInboxMutations(), canEdit = useCanEdit();
  const [notes, setNotes] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!wide) head.current?.focus({ preventScroll: true }); }, [wide]);
  const done = (c: Chat, v: boolean) => m.update.mutate({ chat: c, done: v }, { onSuccess: () => { toast(v ? "Marked done" : "Back in the inbox", { undo: () => m.update.mutate({ chat: c, done: !v }) }); if (v) onDone(); } });
  const noted = !!chat && (chat.tags.length > 0 || !!chat.notes || !!chat.collab);
  return (
    <>
      <header className="flex items-center gap-2 border-b border-white/16 px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top))] @lg:gap-3 md:pt-3 lg:px-5 lg:py-4">
        <button type="button" aria-label="Back to the inbox" onClick={onBack} className="-ml-2.5 -mr-1 grid size-11 shrink-0 place-items-center rounded-lg text-white outline-none hover:bg-white/14 focus-visible:ring-2 focus-visible:ring-white/70 lg:hidden"><ArrowLeft className="size-5.5" /></button>
        {chat && <Avatar src={img(chat.picture)} name={who(chat)} size={wide ? 44 : 40} className="bg-white/18 text-caption text-white ring-0" />}
        <div className="min-w-0 flex-1">
          <h2 ref={head} tabIndex={-1} className="truncate text-lead font-medium tracking-[-0.012em] text-white outline-none">{chat ? who(chat) : "Chat"}</h2>
          {chat && about(chat).length > 0 && <p className="truncate text-caption text-white/85">{about(chat)[0]}{about(chat)[1] && <span className="@max-xl:hidden">, {about(chat)[1]}</span>}</p>}
        </div>
        {chat && th && (
          <>
            <button type="button" aria-label={noted ? "Notes and tags, something is written" : "Notes and tags"} onClick={() => setNotes(true)} className={cn(glass, "relative @max-lg:w-11 @max-lg:px-0")}>
              <NotebookPen aria-hidden className="size-5! @lg:hidden" /><span className="@max-lg:hidden">Notes and tags</span>
              {noted && <span aria-hidden className="size-2 rounded-full bg-white @max-lg:absolute @max-lg:right-1.5 @max-lg:top-1.5" />}
            </button>
            {canEdit && <button type="button" disabled={demo || m.update.isPending} aria-label={chat.done_at ? "Reopen" : "Mark done"} onClick={() => done(chat, !chat.done_at)} className={cn(white, "h-11 @max-lg:px-3")}>{chat.done_at ? <RotateCcw aria-hidden /> : <Check aria-hidden />}{chat.done_at ? "Reopen" : <><span className="@lg:hidden">Done</span><span className="@max-lg:hidden">Mark done</span></>}</button>}
          </>
        )}
      </header>
      <Messages th={th} error={error} onRetry={onRetry} onBack={onBack} />
      {chat && <Answer key={chat.user_id} chat={chat} th={th} demo={demo} now={now} canEdit={canEdit} focusBox={focusBox} onFix={onFix} />}
      {chat && th && <Notes open={notes} onClose={() => setNotes(false)} th={th} readOnly={demo || !canEdit} />}
    </>
  );
}

function Messages({ th, error, onRetry, onBack }: { th?: ChatThread; error: unknown; onRetry: () => void; onBack: () => void }) {
  const gone = error instanceof ApiError && error.status === 404;
  const box = useRef<HTMLDivElement>(null), near = useRef(true);
  const msgs = th?.messages || [], lastId = msgs[msgs.length - 1]?.id;
  // Follow the newest message, unless the person reading has scrolled up.
  useEffect(() => { if (box.current && near.current) box.current.scrollTop = box.current.scrollHeight; }, [lastId]);
  return (
    <div ref={box} onScroll={(e) => { const b = e.currentTarget; near.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} tabIndex={0} role="group" aria-label="Messages" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/50 lg:p-5">
      {!!error && !th && <div role="alert" className="mx-auto max-w-sm py-8 text-center"><p className="text-lead font-medium text-white">{gone ? "This chat is not here any more" : "We could not load this chat"}</p><p className="mt-1 text-ui text-white/85">{gone ? "The person asked to delete it, or it is older than we keep chats" : plainError(error)}</p><button type="button" onClick={gone ? onBack : onRetry} className={cn(white, "mt-4 h-11")}>{gone ? "Back to the inbox" : "Try again"}</button></div>}
      {!th && !error && <div role="status" aria-label="Loading" className="space-y-3">{["w-1/2", "ml-auto w-2/3", "w-2/5"].map((w) => <div key={w} className={cn("h-11 rounded-2xl bg-white/12", w)} />)}</div>}
      <ol className="space-y-1.5">{msgs.map((x, i) => <Line key={x.id} m={x} prev={msgs[i - 1]} next={msgs[i + 1]} />)}</ol>
      {th && !msgs.length && <p className="py-8 text-center text-ui text-white/85">These messages are no longer kept</p>}
    </div>
  );
}

const FROM = { rule: "auto-reply", manual: "from Flowingo", app: "from the Instagram app", person: "" };
function Line({ m, prev, next }: { m: ChatMessage; prev?: ChatMessage; next?: ChatMessage }) {
  const out = m.direction === "out", newDay = !prev || istDay(prev.at) !== istDay(m.at);
  // Time and sender once per run of messages, not under every bubble.
  const last = !next || next.direction !== m.direction || next.source !== m.source || +new Date(next.at) - +new Date(m.at) > 10 * MIN;
  const note = m.kind === "story_reply" ? "Replied to your story" : m.kind === "postback" ? "Tapped a button" : "";
  const plain = !["text", "postback", "story_reply", "template"].includes(m.kind);
  return (
    <li>
      {newDay && <p className="py-2 text-center text-caption text-white/85">{dayName(istDay(m.at), true)}</p>}
      {note && <p className={cn("mb-1 px-1 text-caption text-white/85", out && "text-right")}>{note}</p>}
      <Bubble out={out} buttons={m.buttons}>{plain ? <span className={out ? "" : "text-ink-2"}>{m.text}{["image", "video", "audio"].includes(m.kind) && ". Open Instagram to see it"}</span> : m.text}</Bubble>
      {last && <p className={cn("mb-2 mt-1 px-1 text-caption text-white/85 tnum", out && "text-right")}>{time(m.at)}{out && `, ${FROM[m.source]}`}{out && m.source === "rule" && m.rule && ` ${quote(m.rule)}`}</p>}
    </li>
  );
}

function Answer({ chat, th, demo, now, canEdit, focusBox, onFix }: { chat: Chat; th?: ChatThread; demo: boolean; now: number; canEdit: boolean; focusBox: boolean; onFix: () => void }) {
  const { reply } = useInboxMutations();
  const draft = useReply(chat.user_id), text = draft.text;
  const input = useRef<HTMLTextAreaElement>(null), ready = !!th;
  useEffect(() => { if (focusBox && ready) input.current?.focus(); }, [focusBox, ready]); // the box is locked until the chat has loaded
  const [fail, setFail] = useState<ReturnType<typeof notSent> | null>(null);
  const long = bytes(text) > 1000, ms = Math.min(+new Date(chat.window_ends_at) - now, 24 * HOUR); // never more than Instagram's 24 hours, also when this phone's clock is wrong
  const stop = !canEdit ? { text: "You can read this chat, but not answer it" } : th?.cannot_reply ? notSent(th.cannot_reply) : th && ms <= 0 ? notSent("24 hours") : null;
  const send = () => {
    if (!text.trim() || long || reply.isPending || demo) return;
    setFail(null);
    reply.mutate({ chat, text: text.trim(), key: draft.key }, { onSuccess: () => { draft.set(""); input.current?.focus(); }, onError: (e) => setFail(notSent(e)) });
  };
  const fix = (f?: "access" | "connect") => f === "access" ? <button type="button" onClick={onFix} className={cn(white, "mt-3 h-11")}>Show me how</button> : f === "connect" ? <ConnectButton from="settings" kind="secondary" className="mt-3 border-0">Connect again</ConnectButton> : null;
  return (
    <footer className="border-t border-white/16 px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5 lg:px-5 lg:pb-5 lg:pt-4">
      {stop ? (
        <div className="flex items-start gap-2.5 text-body text-white"><Lock aria-hidden className="mt-0.5 size-5 shrink-0 text-white/85" /><div>{stop.text}{"fix" in stop && <div>{fix(stop.fix)}</div>}</div></div>
      ) : (
        <>
          {/* How much of Instagram's 24 hours is left to answer. */}
          <div className="mb-3 flex items-center gap-3 text-caption font-medium text-white">
            <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-white/22"><span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(1, Math.min(100, (ms / (24 * HOUR)) * 100))}%` }} /></span>
            <span className="shrink-0 tnum">{left(ms)} left to reply</span>
          </div>
          {fail && <div role="alert" className="mb-3 rounded-xl bg-white/14 p-3.5 text-ui text-white"><p className="text-body font-medium">Not sent. Your words are still here</p><p className="mt-0.5">{fail.text}</p>{fix(fail.fix)}</div>}
          {!!th?.collab_missing.length && !text && !fail && (
            <div className="mb-2.5 flex flex-wrap gap-2">
              {th.collab_missing.map((x) => <button key={x} type="button" disabled={demo} onClick={() => { draft.set(x); input.current?.focus(); }} className="min-h-11 rounded-xl bg-white/14 px-3.5 py-2 text-left text-ui text-white outline-none transition-colors hover:bg-white/22 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-60">{x}</button>)}
            </div>
          )}
          <div className="flex items-end gap-2.5">
            <textarea ref={input} rows={1} value={text} disabled={demo || !th} aria-label={`Reply to ${who(chat)}`} placeholder={demo ? "Turn off sample data to reply" : "Write a reply"}
              onChange={(e) => { draft.set(e.target.value); setFail(null); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }}
              className="field-sizing-content max-h-40 min-h-13 flex-1 resize-none rounded-lg bg-white px-3.5 py-3.5 text-ink outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-white/70 disabled:bg-white/85" />
            <button type="button" onClick={send} disabled={demo || !text.trim() || long || reply.isPending} className={cn(white, "h-13 px-5")}><SendHorizontal aria-hidden />{reply.isPending ? "Sending" : "Send"}</button>
          </div>
          {long && <p role="alert" className="mt-2 text-ui text-white">Too long for one Instagram message. Shorten it or send it in two parts</p>}
        </>
      )}
    </footer>
  );
}

/** What the team knows about a person. A note that is not saved yet stays in this browser, like an answer that is not sent. */
function Notes({ open, onClose, th, readOnly }: { open: boolean; onClose: () => void; th: ChatThread; readOnly: boolean }) {
  const p = th.person, m = useInboxMutations(), noteId = useId(), tagId = useId();
  const [tag, setTag] = useState("");
  const k = "note_" + p.user_id, typed = useKept(k), notes = typed ? typed.slice(1) : p.notes; // one mark in front, so an emptied note counts as typed too
  const save = (b: { tags?: string[]; notes?: string; collab?: boolean }, then?: () => void) => m.update.mutate({ chat: p, ...b }, { onSuccess: then });
  const contacts = th.leads.flatMap((l) => [l.email, l.phone]).filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const h3 = "text-lead font-semibold tracking-[-0.012em] text-ink";
  return (
    <Sheet open={open} onClose={onClose} title={who(p)} sub={about(p).join(", ") || undefined}>
      <div className="space-y-7">
        {(p.username || contacts.length > 0) && (
          <ul className="-mt-2 divide-y divide-line">
            {contacts.map((x) => <li key={x}><a className="flex min-h-13 items-center justify-between gap-3 text-body" href={(x.includes("@") ? "mailto:" : "tel:") + x}><span className="text-muted-foreground">{x.includes("@") ? "Email" : "Phone"}</span><span className="min-w-0 truncate font-medium text-brand-ink">{x}</span></a></li>)}
            {p.username && <li><a className="flex min-h-13 items-center gap-2 text-body font-medium text-brand-ink" href={`https://www.instagram.com/${p.username}/`} target="_blank" rel="noreferrer"><AtSign aria-hidden className="size-4.5" />{p.username} on Instagram</a></li>}
          </ul>
        )}
        <section>
          <h3 className={h3}>Tags</h3>
          {p.tags.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {p.tags.map((t) => <li key={t} className={cn("inline-flex h-11 items-center rounded-full bg-soft text-ui text-ink-2", readOnly ? "px-4" : "pl-4")}>{t}{!readOnly && <button type="button" aria-label={`Remove tag ${t}`} className="grid size-11 place-items-center rounded-full text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring" onClick={() => save({ tags: p.tags.filter((x) => x !== t) })}><X className="size-4.5" /></button>}</li>)}
            </ul>
          )}
          {!readOnly && p.tags.length < 10 && (
            <form className="mt-2.5 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) save({ tags: [...p.tags, tag] }, () => setTag("")); }}>
              <label htmlFor={tagId} className="sr-only">New tag</label>
              <input id={tagId} className={field} value={tag} maxLength={30} onChange={(e) => setTag(e.target.value)} placeholder="Wholesale, order, VIP" />
              <button type="submit" className={cn(btn.secondary, btn.tall)} disabled={!tag.trim() || m.update.isPending}>Add</button>
            </form>
          )}
          {readOnly && !p.tags.length && <p className="mt-1 text-ui text-muted-foreground">No tags</p>}
        </section>
        <section>
          {readOnly ? <h3 className={h3}>Notes</h3> : <label htmlFor={noteId} className={cn("block", h3)}>Notes</label>}
          <p className="mt-0.5 text-ui text-muted-foreground">Only your team sees this</p>
          {readOnly ? <p className="mt-2 whitespace-pre-wrap text-body text-ink">{p.notes || <span className="text-muted-foreground">No notes</span>}</p> : <textarea id={noteId} rows={4} maxLength={2000} value={notes} onChange={(e) => keep(k, e.target.value === p.notes ? "" : "=" + e.target.value)} placeholder="What to remember about this person" className={cn(field, "mt-2.5 h-auto resize-y py-3 md:h-auto")} />}
          {!!typed && !readOnly && <button type="button" className={cn(btn.primary, btn.sm, "mt-2.5")} disabled={m.update.isPending} onClick={() => save({ notes }, () => { keep(k, ""); toast("Note saved"); })}>{m.update.isPending ? "Saving" : "Save note"}</button>}
        </section>
        {readOnly ? !!p.collab && <p className="text-body text-ink">Wants to work with you</p> : <button type="button" role="switch" aria-checked={!!p.collab} disabled={m.update.isPending} onClick={() => save({ collab: !p.collab })} className="flex min-h-14 w-full items-center justify-between gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
          <span><span className="block text-lead font-medium text-ink">Wants to work with you</span><span className="block text-ui text-muted-foreground">Shows this chat under Collabs</span></span><SwitchTrack on={!!p.collab} />
        </button>}
        <p className="text-ui text-muted-foreground">Messages are kept for {th.keep_days} days. If they write “delete”, this chat is erased</p>
      </div>
    </Sheet>
  );
}
