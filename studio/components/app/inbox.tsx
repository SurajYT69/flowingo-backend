"use client";
/* Inbox: who is waiting, and answer them before Instagram's 24 hours run out.
   List → open conversation (the screen's one cobalt surface) → person. On phones the conversation replaces the list. */
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, ChevronDown, Inbox as InboxIcon, Lock, MessageCircle, RotateCcw, Search, SendHorizontal, X } from "lucide-react";
import { useAccount, useDemo } from "@/lib/v2";
import { sampleChats, sampleThreads, useChats, useInboxMutations, useThread, type Chat, type ChatFilter, type ChatMessage, type ChatThread } from "@/lib/inbox";
import { img } from "@/lib/api";
import { compact } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const FILTERS: [ChatFilter, string][] = [["all", "All"], ["unanswered", "Unanswered"], ["followup", "Follow up"], ["leads", "Leads"], ["collabs", "Collabs"], ["done", "Done"]];
const NONE: Record<ChatFilter, [string, string]> = {
  all: ["No conversations yet", "New messages to this account show up here. Chats from before the inbox was turned on are not imported."],
  unanswered: ["Nobody is waiting", "Every chat you can still reply to has an answer."],
  followup: ["No one to follow up with", "People you answered over 2 hours ago who have not replied, while you can still write to them."],
  leads: ["No leads yet", "People who shared an email or phone number with one of your rules."],
  collabs: ["No collab messages", "Messages that mention a collaboration, sponsorship or paid reel are sorted here."],
  done: ["Nothing marked done", "A chat you mark done comes back when the person writes again."],
};
const MIN = 60_000, HOUR = 60 * MIN;
const who = (c: Chat) => c.name || (c.username ? `@${c.username}` : "Instagram user");
const bytes = (s: string) => new TextEncoder().encode(s).length;
const time = (at: string) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const day = (at: string) => new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const short = (at: string, now: number) => {
  const d = now - +new Date(at);
  return d < MIN ? "now" : d < HOUR ? `${Math.floor(d / MIN)} min` : d < 24 * HOUR ? `${Math.floor(d / HOUR)} h` : day(at);
};
const left = (ms: number) => (ms >= HOUR ? `${Math.floor(ms / HOUR)} h ${Math.floor((ms % HOUR) / MIN)} min` : `${Math.max(1, Math.ceil(ms / MIN))} min`);

function useNow() {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), 20_000); return () => clearInterval(t); }, []);
  return now;
}

export function InboxTab() {
  const demo = useDemo();
  const { account } = useAccount();
  const now = useNow();
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(50);
  const [open, setOpen] = useState<Chat | null>(null);
  const [details, setDetails] = useState(false);
  // Unsent text stays with its chat when you look at another one. key = one id per message, so a retry can never send twice.
  const [drafts, setDrafts] = useState<Record<string, { text: string; key: string }>>({});
  useEffect(() => { const t = setTimeout(() => setQ(text), 250); return () => clearTimeout(t); }, [text]);

  const live = useChats(account?.ig_user_id, filter, q, limit, !demo);
  const data = demo ? sampleChats(filter, q) : live.data;
  // Wide screens always have a conversation open: the newest one until you pick.
  const picked = open && open.ig_user_id === (demo ? "sample" : account?.ig_user_id) ? open : null;
  const cur = picked || data?.chats[0] || null;
  const live2 = useThread(cur, !demo);
  const th = demo ? sampleThreads().find((t) => t.person.user_id === cur?.user_id) : live2.data;

  if (!demo && live.error && !live.data) return <ErrorNote error={live.error} />;
  if (data && !data.counts.all && !data.counts.done) return <Empty icon={InboxIcon} title={NONE.all[0]}>{NONE.all[1]}</Empty>;

  return (
    <div className="grid grid-cols-1 gap-5 lg:h-[max(560px,calc(100dvh-220px))] lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_280px]">
      <section aria-label="Conversations" className={cn("card-surface min-h-0 min-w-0 flex-col overflow-hidden", details ? "hidden xl:flex" : "flex")}>
        <div className="space-y-3 p-4 pb-3">
          <label className="relative block">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input type="search" className={cn(field, "h-9 pl-9 text-ui")} value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, tag or last message" aria-label="Search conversations" />
          </label>
          <div role="group" aria-label="Filter" className="flex flex-wrap gap-1">
            {FILTERS.map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setLimit(50); setOpen(null); }}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-caption font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", filter === k ? "bg-ink text-white" : "text-muted-foreground hover:bg-soft hover:text-ink")}>
                {l}{!!data?.counts[k] && <span className={cn("tnum", filter === k ? "text-white/70" : "text-faint")}>{data.counts[k]}</span>}
              </button>
            ))}
          </div>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto border-t border-line p-2">
          {!data && [0, 1, 2, 3].map((i) => <li key={i} className="flex items-center gap-3 px-2 py-3"><span className="size-10 rounded-full bg-soft" /><span className="h-8 flex-1 rounded bg-soft" /></li>)}
          {data?.chats.map((c) => {
            const on = cur?.user_id === c.user_id;
            const ms = +new Date(c.window_ends_at) - now;
            const closing = c.last_from === "them" && ms > 0 && ms < 3 * HOUR;
            return (
              <li key={c.user_id}>
                <button type="button" aria-current={on} onClick={() => { setOpen(c); setDetails(false); }}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", on ? "lg:bg-brand-soft/70" : "hover:bg-soft/60")}>
                  <Avatar src={img(c.picture)} name={who(c)} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={cn("min-w-0 flex-1 truncate text-ui text-ink", c.unread ? "font-semibold" : "font-medium")}>{who(c)}</span>
                      <span className="shrink-0 text-micro text-muted-foreground tnum">{short(c.last_at, now)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className={cn("min-w-0 flex-1 truncate text-caption", c.unread ? "text-ink-2" : "text-muted-foreground")}>{c.last_from === "us" && "You: "}{c.last_text}</span>
                      {closing ? <span className="shrink-0 text-micro font-medium text-warn tnum">{left(ms)} left</span> : c.unread && <span aria-label="Unread" role="img" className="size-2 shrink-0 rounded-full bg-brand" />}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {data?.more && <li><button type="button" className={cn(btn.ghost, "w-full")} onClick={() => setLimit(200)}>Show more</button></li>}
          {data && !data.chats.length && (
            <li className="px-4 py-10 text-center"><p className="text-ui font-medium text-ink">{q ? "No match" : NONE[filter][0]}</p><p className="mt-1 text-caption text-muted-foreground">{q ? "Try a name, a tag or words from the last message." : NONE[filter][1]}</p></li>
          )}
        </ul>
      </section>

      <section aria-label="Conversation" className={cn("cobalt-hero min-w-0 flex-col overflow-hidden max-lg:fixed max-lg:inset-0 max-lg:z-50 lg:relative lg:flex lg:min-h-0 lg:rounded-2xl", picked ? "flex" : "hidden")}>
        {cur ? (
          <Conversation key={cur.user_id} chat={th?.person || cur} th={th} demo={demo} now={now} error={live2.error && !th ? live2.error : null}
            details={details} onDetails={() => setDetails((v) => !v)} onBack={() => { setOpen(null); setDetails(false); }}
            draft={drafts[cur.user_id]} onDraft={(t) => setDrafts((d) => ({ ...d, [cur.user_id]: { text: t, key: d[cur.user_id]?.text === t ? d[cur.user_id].key : crypto.randomUUID() } }))} />
        ) : (
          <div className="m-auto p-8 text-center"><MessageCircle aria-hidden className="mx-auto size-6 text-white/70" strokeWidth={1.5} /><p className="mt-3 text-body font-medium text-white">Pick a conversation</p></div>
        )}
      </section>

      {th && <Person key={"p" + th.person.user_id} th={th} demo={demo} className={cn("min-h-0 overflow-y-auto max-lg:hidden xl:block", details ? "lg:max-xl:-order-1" : "hidden")} />}
    </div>
  );
}

const SOURCE = { rule: "Rule", manual: "Sent from Flowingo", app: "Sent from Instagram", person: "" };

function Conversation({ chat, th, demo, now, error, details, onDetails, onBack, draft, onDraft }: {
  chat: Chat; th?: ChatThread; demo: boolean; now: number; error: unknown; details: boolean; onDetails: () => void; onBack: () => void; draft?: { text: string; key: string }; onDraft: (t: string) => void;
}) {
  const m = useInboxMutations();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [fail, setFail] = useState("");
  const n = th?.messages.length || 0;
  const msgs = th?.messages || [];
  const lastId = msgs[n - 1]?.id;
  // Follow the newest message, unless the person reading has scrolled up.
  const near = useRef(true);
  useEffect(() => { if (box.current && near.current) box.current.scrollTop = box.current.scrollHeight; }, [lastId]);

  const text = draft?.text || "";
  const long = bytes(text) > 1000;
  const ms = +new Date(chat.window_ends_at) - now;
  const blocked = th?.cannot_reply || (th && ms <= 0 ? "Instagram only allows replies within 24 hours of their last message. You can reply again when they write." : null);
  const send = () => {
    if (!draft || !text.trim() || long || m.reply.isPending || demo) return;
    setFail(""); near.current = true;
    m.reply.mutate({ chat, text: text.trim(), key: draft.key }, { onSuccess: () => { onDraft(""); input.current?.focus(); }, onError: (e) => setFail(e.message) });
  };
  const glass = "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-ui text-white/85 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-50";

  return (
    <>
      <header className="flex items-center gap-3 border-b border-white/15 px-4 py-3">
        <button type="button" aria-label="Back to conversations" className={cn(glass, "-ml-2 w-8 justify-center px-0 lg:hidden")} onClick={onBack}><ArrowLeft className="size-4" /></button>
        <Avatar src={img(chat.picture)} name={who(chat)} size={36} className="ring-white/25" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-body font-semibold text-white">{who(chat)}</h2>
          {chat.username && <a href={`https://www.instagram.com/${chat.username}/`} target="_blank" rel="noreferrer" className="block truncate text-caption text-white/70 hover:text-white">@{chat.username}</a>}
        </div>
        <button type="button" className={cn(glass, "xl:hidden")} aria-expanded={details} onClick={onDetails}>Details<ChevronDown className={cn("size-4 transition-transform", details && "rotate-180")} /></button>
        <button type="button" className={glass} disabled={demo || m.update.isPending}
          onClick={() => m.update.mutate({ chat, done: !chat.done_at }, { onSuccess: () => { toast(chat.done_at ? "Back in the inbox" : "Marked done"); if (!chat.done_at) onBack(); } })}>
          {chat.done_at ? <RotateCcw className="size-4" /> : <Check className="size-4" />}<span className="max-sm:sr-only">{chat.done_at ? "Reopen" : "Mark done"}</span>
        </button>
      </header>

      {details && th && <div className="min-h-0 flex-1 overflow-y-auto p-3 lg:hidden"><Person th={th} demo={demo} /></div>}
      <div ref={box} onScroll={(e) => { const b = e.currentTarget; near.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} tabIndex={0} aria-label="Messages" className={cn("min-h-0 flex-1 overflow-y-auto px-4 py-4 outline-none", details && "max-lg:hidden")}>
        {!!error && <p className="py-8 text-center text-ui text-white/80">{error instanceof Error ? error.message : "Could not load this conversation"}</p>}
        {!th && !error && <div className="space-y-3">{["w-1/2", "ml-auto w-2/3", "w-2/5"].map((w) => <div key={w} className={cn("h-10 rounded-[20px] bg-white/10", w)} />)}</div>}
        <ol className="space-y-1.5">
          {msgs.map((x, i) => <Line key={x.id} m={x} prev={msgs[i - 1]} next={msgs[i + 1]} />)}
        </ol>
        {th && !n && <p className="py-8 text-center text-ui text-white/70">These messages are no longer stored</p>}
      </div>

      <footer className={cn("border-t border-white/15 bg-ink/15 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3", details && "max-lg:hidden")}>
        {blocked ? (
          <p className="flex items-start gap-2 text-ui leading-snug text-white/85"><Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-white/60" />{blocked}</p>
        ) : (
          <>
            {/* The signature: how much of Instagram's 24 hours is left to answer. */}
            <div className="mb-2.5 flex items-center gap-3 text-caption text-white/75">
              <span aria-hidden className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-white" style={{ width: `${Math.max(1, Math.min(100, (ms / (24 * HOUR)) * 100))}%` }} /></span>
              <span className={cn("shrink-0 tnum", ms < 3 * HOUR && "font-medium text-white")}>{left(ms)} left to reply</span>
            </div>
            {!!th?.collab_missing.length && !text && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {th.collab_missing.map((x) => <button key={x} type="button" disabled={demo} onClick={() => { onDraft(x); input.current?.focus(); }} className="rounded-md bg-white/12 px-2.5 py-1.5 text-left text-caption text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60">{x}</button>)}
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea ref={input} rows={2} value={text} disabled={demo || !th} aria-label={`Reply to ${who(chat)}`} placeholder={demo ? "Turn off sample data to reply" : "Write a reply"}
                onChange={(e) => { onDraft(e.target.value); setFail(""); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }}
                className="max-h-40 min-h-[60px] flex-1 resize-none rounded-lg bg-white px-3 py-2 text-body text-ink outline-none field-sizing-content placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-white/60 disabled:bg-white/85" />
              <button type="button" onClick={send} disabled={demo || !text.trim() || long || m.reply.isPending} aria-label="Send reply"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-white px-3.5 text-ui font-medium text-brand-ink outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-45">
                <SendHorizontal className="size-4" /><span className="max-sm:sr-only">{m.reply.isPending ? "Sending" : "Send"}</span>
              </button>
            </div>
            {(fail || long) && <p role="alert" className="mt-2 text-caption text-white">{long ? "Too long for one Instagram message. Shorten it or send it in two parts." : fail}</p>}
          </>
        )}
      </footer>
    </>
  );
}

function Line({ m, prev, next }: { m: ChatMessage; prev?: ChatMessage; next?: ChatMessage }) {
  const out = m.direction === "out";
  const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString();
  // Time and sender once per run of messages, not under every bubble.
  const last = !next || next.direction !== m.direction || next.source !== m.source || +new Date(next.at) - +new Date(m.at) > 10 * MIN;
  const note = m.kind === "story_reply" ? "Replied to your Story" : m.kind === "postback" ? "Tapped a button" : "";
  const plain = !["text", "postback", "story_reply", "template"].includes(m.kind);
  return (
    <>
      {newDay && <li className="py-2 text-center text-micro text-white/65">{day(m.at)}</li>}
      <li className={cn("flex flex-col", out ? "items-end" : "items-start")}>
        {note && <span className="mb-1 px-1 text-micro text-white/65">{note}</span>}
        <div className={cn("max-w-[82%] whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-ui leading-snug sm:max-w-[72%]", out ? "rounded-br-md bg-ink/35 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/.12)]" : "rounded-bl-md bg-white text-ink")}>
          {plain ? <span className={out ? "text-white/75" : "text-ink-2"}>{m.text}{["image", "video", "audio"].includes(m.kind) && ". Open Instagram to see it"}</span> : m.text}
          {m.buttons.length > 0 && <span className="mt-2 flex flex-col gap-1">{m.buttons.map((b) => <span key={b} className="rounded-lg bg-white/15 px-3 py-1.5 text-center text-caption font-medium shadow-[inset_0_0_0_1px_rgb(255_255_255/.2)]">{b}</span>)}</span>}
        </div>
        {last && <span className="mb-1.5 mt-1 px-1 text-micro text-white/65 tnum">{time(m.at)}{out && ` · ${m.source === "rule" && m.rule ? `Rule: ${m.rule}` : SOURCE[m.source]}`}</span>}
      </li>
    </>
  );
}

function Person({ th, demo, className }: { th: ChatThread; demo: boolean; className?: string }) {
  const p = th.person;
  const m = useInboxMutations();
  const noteId = useId();
  const [tag, setTag] = useState("");
  const [notes, setNotes] = useState(p.notes);
  const save = (b: { tags?: string[]; notes?: string; collab?: boolean }) => m.update.mutate({ chat: p, ...b });
  const label = "text-caption font-medium text-ink";
  return (
    <aside aria-label="About this person" className={cn("card-surface p-5", className)}>
      <h2 className="break-words text-body font-semibold tracking-[-0.01em] text-ink">{who(p)}</h2>
      <dl className="mt-2 space-y-1.5 text-ui">
        {p.followers != null && <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Followers</dt><dd className="text-ink tnum">{compact(p.followers)}</dd></div>}
        {p.follows != null && <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Follows you</dt><dd className="text-ink">{p.follows ? "Yes" : "No"}</dd></div>}
        {th.leads.flatMap((l) => [l.email, l.phone]).filter((x, i, a): x is string => !!x && a.indexOf(x) === i).map((x) => (
          <div key={x} className="flex justify-between gap-3"><dt className="shrink-0 text-muted-foreground">{x.includes("@") ? "Email" : "Phone"}</dt><dd className="min-w-0 truncate"><a className="text-brand-ink hover:underline" href={(x.includes("@") ? "mailto:" : "tel:") + x}>{x}</a></dd></div>
        ))}
      </dl>
      <div className="mt-5 space-y-5 border-t border-line pt-5">
        <div>
          <h3 className={label}>Tags</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.tags.map((t) => (
              <span key={t} className="inline-flex h-7 items-center gap-1 rounded-md bg-soft pl-2.5 pr-1 text-caption text-ink-2">{t}
                <button type="button" disabled={demo} aria-label={`Remove tag ${t}`} className="grid size-5 place-items-center rounded text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring" onClick={() => save({ tags: p.tags.filter((x) => x !== t) })}><X className="size-3" /></button>
              </span>
            ))}
          </div>
          <form className="mt-2" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) { save({ tags: [...p.tags, tag] }); setTag(""); } }}>
            <input className={cn(field, "h-9 text-ui")} disabled={demo || p.tags.length >= 10} value={tag} maxLength={30} onChange={(e) => setTag(e.target.value)} placeholder="Add a tag, then Enter" aria-label="Add a tag" />
          </form>
        </div>
        <div>
          <label htmlFor={noteId} className={label}>Notes</label>
          <textarea id={noteId} rows={4} disabled={demo} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only your team sees this" className={cn(field, "mt-2 h-auto resize-y py-2 text-ui leading-snug")} />
          {notes !== p.notes && <button type="button" className={cn(btn.secondary, btn.sm, "mt-2")} disabled={m.update.isPending} onClick={() => save({ notes })}>Save note</button>}
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 text-ui text-ink">
          <input type="checkbox" className="size-4 accent-(--brand)" disabled={demo} checked={!!p.collab} onChange={(e) => save({ collab: e.target.checked })} />Collab request
        </label>
      </div>
      <p className="mt-5 flex gap-2 text-caption leading-snug text-muted-foreground"><CheckCheck aria-hidden className="mt-0.5 size-3.5 shrink-0" />Messages are kept for {th.keep_days} days. If they write &quot;delete&quot;, this chat is erased.</p>
    </aside>
  );
}
