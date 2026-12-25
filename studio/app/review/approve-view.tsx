"use client";
/* The page a client opens from WhatsApp: /review/?t=<key>. No login, made for a phone.
   Phones: one post is open at a time and the next one opens after each answer. Wider screens show all of them side by side. */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, CircleCheck, Clock3, CloudOff, Maximize2, MessageSquareText, Minimize2 } from "lucide-react";
import { useMedia } from "@/components/app/planner/use-media";
import { longDay, whenOf } from "@/components/app/planner/words";
import { Avatar } from "@/components/ui/avatar";
import { BottomActions } from "@/components/ui/bottom-actions";
import { btn, field } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { istDay } from "@/lib/format";
import { stripDm } from "@/lib/v2";
import { cn } from "@/lib/utils";

interface Post { id: number; date: string; time_ist: string | null; format: string; title: string; hook: string; caption: string; hashtags: string; cta: string; status: string; permalink: string | null; picture?: string | null; comments: { author_name: string; kind: string; body: string; at: string }[] }
interface Page { account?: { username: string; name: string | null; picture: string | null } | null; from_name?: string | null; expires_at: string; items: Post[] }
type Answer = { decision: "approved" | "changes"; note?: string };

/** The link is too old (or was cut in half on the way). `who` is the person to ask for a new one, when we know. */
class Gone extends Error { constructor(public who?: string) { super("gone"); } }
/** The link works, but this post cannot be answered now: it is live, or the team is changing it. The server says it in words. */
class Closed extends Error {}
/** Nothing arrived. `hint` says what helps: the visitor's connection is only to blame when no answer came at all. */
class Failed extends Error { constructor(public hint: string) { super("That did not go through. " + hint); } }
const OFFLINE = "Check your internet connection, then try again", BROKEN = "The fault is on our side. Try again in a moment";

async function ask<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch("/api/public/review/" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined); } catch { throw new Failed(OFFLINE); }
  const d = await r.json().catch(() => null);
  if (r.status === 404 && (!body || (d && "from_name" in d))) throw new Gone(d?.from_name || undefined);
  if (!r.ok || !d) throw r.status < 500 && d?.error ? new Closed(plainError(new Error(d.error)).replace(/\.$/, "")) : new Failed(BROKEN);
  return d;
}
/** Small things this phone remembers: who sent the link, the visitor's own name, words of a request that did not go through. */
const memo = { get: (k: string) => { try { return localStorage.getItem("fg_ok_" + k) || ""; } catch { return ""; } }, set: (k: string, v: string) => { try { if (v) localStorage.setItem("fg_ok_" + k, v); else localStorage.removeItem("fg_ok_" + k); } catch { /* storage is blocked: nothing is remembered */ } } };

const waits = (i: Post) => i.status === "in_review";
const answered = (i: Post) => i.status === "approved" || i.status === "changes";
/** The server only sends what this side wrote, so an answer without a line of its own came from the team. */
const ours = (i: Post) => answered(i) && i.comments.some((c) => c.kind === "status" && c.body.includes("-> " + i.status));
const over = (i: Post) => i.status === "posted" || i.status === "skipped";
const nameOf = (i: Post) => i.title || i.hook || "Untitled post";
const place = (i: Post) => (waits(i) ? 0 : answered(i) ? 2 : 1);

export function ApproveView() {
  const t = useSearchParams().get("t") || "", key = encodeURIComponent(t), qc = useQueryClient();
  const q = useQuery({ queryKey: ["approve", t], enabled: !!t, staleTime: Infinity, retry: (n, e) => !(e instanceof Gone) && n < 2, queryFn: () => ask<Page>(key) });
  const d = q.data, who = d?.from_name || "", tag = "from_" + t.slice(-10);
  useEffect(() => { if (who) memo.set(tag, who); }, [who, tag]);

  const wide = useMedia("(min-width: 768px)");
  const [picked, setPicked] = useState<number | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(""); // Approve all
  const [refused, setRefused] = useState<Record<number, { name: string; why: string }>>({}); // answers the server could not take, and its reason
  const top = useRef<HTMLHeadingElement>(null);
  // What needs an answer stands first. The order is fixed once, so nothing jumps while somebody answers.
  const [order, setOrder] = useState<number[] | null>(null);
  if (d && !order) setOrder([...d.items].sort((a, b) => place(a) - place(b)).map((i) => i.id));
  const items = (d?.items || []).filter((i) => i.status !== "skipped").sort((a, b) => (order || []).indexOf(a.id) - (order || []).indexOf(b.id)), left = items.filter(waits), done = items.filter(over);
  const rows = [...(order || []), ...items.map((i) => i.id).filter((id) => !order?.includes(id))]; // also what has left the plan since: it says so in its place
  const openId = picked ?? left[0]?.id;

  const from = who || memo.get(tag), gone = `Ask ${from || "the person who sent it to you"} for a new one`;
  /** Throws when it did not arrive. A post that cannot be answered keeps the reason, and the list is read again. */
  const send = async (i: Post, what: "decision" | "comments", body: object) => {
    try { await ask(`${key}/items/${i.id}/${what}`, body); }
    catch (e) { if (e instanceof Closed) { setRefused((r) => ({ ...r, [i.id]: { name: nameOf(i), why: e.message } })); q.refetch(); } throw e; }
    setRefused((r) => { const c = { ...r }; delete c[i.id]; return c; });
  };
  /** An older list that is still on its way must not undo what has just been answered. */
  const show = async (i: Post, line: Pick<Post["comments"][0], "author_name" | "kind" | "body">, status = i.status) => {
    const late = qc.isFetching({ queryKey: ["approve", t] }) > 0;
    if (late) await qc.cancelQueries({ queryKey: ["approve", t] });
    qc.setQueryData<Page>(["approve", t], (p) => p && { ...p, items: p.items.map((x) => (x.id === i.id ? { ...x, status, comments: [...x.comments, { ...line, at: new Date().toISOString() }] } : x)) });
    if (late) q.refetch();
  };
  /** Sends one answer and shows it at once. */
  const answer = async (i: Post, a: Answer) => {
    const name = memo.get("name") || "Client";
    await send(i, "decision", { ...a, name });
    setFailed("");
    await show(i, { author_name: name, kind: "status", body: `${i.status} -> ${a.decision}${a.note ? ": " + a.note : ""}` }, a.decision);
  };
  /** Phones: the open post closes when another one opens, and the one that was tapped would slide out of sight. */
  const openPost = (id: number) => { flushSync(() => setPicked(id)); if (!wide) document.getElementById("post-" + id)?.scrollIntoView({ block: "start" }); };
  const next = (was: Post) => {
    const rest = left.filter((x) => x.id !== was.id);
    setPicked(null);
    if (!rest.length) { scrollTo({ top: 0, behavior: "smooth" }); top.current?.focus({ preventScroll: true }); }
    else if (!wide) setTimeout(() => document.getElementById("post-" + rest[0].id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const approveAll = async () => {
    let n = left.length;
    setBusy(true); setFailed("");
    try { for (const i of left) { try { await answer(i, { decision: "approved" }); } catch (e) { if (!(e instanceof Closed)) throw e; } n--; } }
    catch (e) { setFailed(e instanceof Gone ? `This link does not work any more. ${gone}` : `Not every OK went through. ${e instanceof Failed ? e.hint : BROKEN} for the ${n === 1 ? "one post" : `${n} posts`} left`); }
    setBusy(false); setPicked(null); scrollTo({ top: 0, behavior: "smooth" }); top.current?.focus({ preventScroll: true });
  };
  const comment = async (i: Post, body: string) => {
    const name = memo.get("name") || "Client";
    await send(i, "comments", { body, name });
    await show(i, { author_name: name, kind: "comment", body });
  };

  if (!t || q.error instanceof Gone) return <Message title={t ? "This link does not work any more" : "This link is not complete"}>{q.error instanceof Gone && q.error.who ? `Ask ${q.error.who} for a new one` : gone}</Message>;
  if (q.isError && !d) return <Message icon={CloudOff} title="We could not open this page" action={<button type="button" className={btn.primary} disabled={q.isFetching} onClick={() => q.refetch()}>{q.isFetching ? "Trying" : "Try again"}</button>}>{q.error instanceof Failed ? q.error.hint : BROKEN}</Message>;

  const n = left.length, until = d && longDay(istDay(d.expires_at)), many = n === 2 ? "both" : `all ${n}`;
  const title = !d ? "" : n ? `${n} ${n === 1 ? "post needs" : "posts need"} your OK` : items.some(ours) ? "Thank you, that is all" : "Nothing needs your OK right now";
  const under = !d ? "" : n || !items.some(ours) ? `${who && n ? `${who} sent ${items.length === 1 ? "this" : "these"}. ` : ""}The link works until ${until}` : `${who || "The team"} can see your answers. You can change them until ${until}`;
  const allButton = (cls: string) => <button type="button" className={cls} disabled={busy} onClick={approveAll}>{busy ? "Sending" : <><Check aria-hidden className="max-md:hidden" />Approve {many}</>}</button>;

  return (
    // While somebody writes, "Approve all" is out of the way: it would also approve the post they are writing about.
    <div className={cn("flex min-h-dvh flex-col bg-background has-[form]:[&_[data-bottom-actions]]:hidden", n > 1 && "max-md:pb-32")}>
      <header className="cobalt-hero !shadow-none">
        <div className="mx-auto max-w-[1040px] px-5 pb-6 pt-[calc(28px+env(safe-area-inset-top))] md:pb-14 md:pt-9">
          {!d ? <div role="status" aria-label="Loading" className="space-y-5"><div className="h-11 w-44 rounded-lg bg-white/15" /><div className="h-9 w-64 rounded-lg bg-white/15" /><div className="h-5 w-72 max-w-full rounded-lg bg-white/15" /></div> : <>
            {d.account && (
              <div className="flex items-center gap-3">
                <Avatar src={img(d.account.picture)} name={d.account.name || d.account.username} size={44} className="bg-white/20 text-white ring-white/25" />
                <div className="min-w-0"><p className="truncate text-lead font-medium">{d.account.name || "@" + d.account.username}</p>{d.account.name && <p className="truncate text-ui text-white/80">@{d.account.username}</p>}</div>
              </div>
            )}
            <div className="mt-5 flex items-end justify-between gap-8">
              <div className="min-w-0" aria-live="polite">
                <h1 ref={top} tabIndex={-1} className="text-kpi font-semibold tracking-[-0.03em] outline-none md:text-h1">{title}</h1>
                <p className="mt-1.5 text-ui text-white/85 md:text-body">{under}</p>
              </div>
              {n > 1 && allButton(cn(btn.secondary, btn.tall, "border-transparent font-medium text-brand-ink max-md:hidden"))}
            </div>
            {failed && <p role="alert" className="mt-4 rounded-xl bg-white/15 px-4 py-3 text-ui">{failed}</p>}
          </>}
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1040px] flex-1 px-4 py-4 md:px-5 md:py-6">
        {!d ? <div className="grid gap-3 md:grid-cols-2 md:gap-6">{[0, 1].map((i) => <div key={i} className="h-96 rounded-2xl bg-soft" />)}</div> : <>
          <ul className={cn("grid gap-3 md:items-start md:gap-6", items.length - done.length > 1 ? "md:grid-cols-2" : "md:mx-auto md:max-w-[560px]")}>
            {rows.map((id) => {
              const i = items.find((x) => x.id === id), no = refused[id];
              if (!i) return no && <li key={id} role="status" className="rounded-2xl bg-soft px-4 py-3.5"><p className="text-lead font-medium text-ink [overflow-wrap:anywhere]">{no.name}</p><p className="mt-0.5 text-ui text-ink-2">{no.why}</p></li>;
              if (over(i)) return null;
              return (
                <li key={id} id={"post-" + id} className="scroll-mt-4">
                  <PostCard i={i} wide={wide} open={wide || id === openId} refused={no?.why} onOpen={() => openPost(id)} onAnswer={async (a) => { await answer(i, a); next(i); }} onComment={(b) => comment(i, b)} gone={gone} from={from} />
                </li>
              );
            })}
          </ul>
          {done.length > 0 && (
            <section className={cn(done.length < items.length && "mt-8")}>
              <h2 className="mb-2 text-lead font-semibold text-ink">Already on Instagram</h2>
              <ul className="divide-y divide-line rounded-2xl bg-card px-4 shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]">
                {done.map((i) => <li key={i.id} className="flex items-center gap-3.5 py-3"><Thumb src={i.picture} kind={i.format} className="w-10" /><span className="min-w-0 flex-1"><span className="block truncate text-lead font-medium text-ink">{nameOf(i)}</span><span className="block text-ui text-muted-foreground">{whenOf(i)}</span></span>{i.permalink && <a href={i.permalink} target="_blank" rel="noreferrer" className={cn(btn.ghost, "text-brand")}>See it</a>}</li>)}
              </ul>
            </section>
          )}
        </>}
      </div>
      {d && <footer className="pb-6 pt-2 text-center text-caption text-muted-foreground">Made with Flowingo. <a href="/privacy" className="hit underline underline-offset-2">Privacy</a></footer>}

      {n > 1 && (
        <BottomActions>
          <div className="min-w-0 flex-1 self-center"><p className="text-lead font-medium text-ink">Happy with {many}?</p><p className="text-ui text-muted-foreground">You can still ask for a change later</p></div>
          {allButton(cn(btn.secondary, btn.tall, "self-center"))}
        </BottomActions>
      )}
    </div>
  );
}

function Message({ title, children, action, icon: Icon = MessageSquareText }: { title: string; children: React.ReactNode; action?: React.ReactNode; icon?: React.ElementType }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-6 pb-[12vh]">
      <div className="max-w-sm text-center"><span aria-hidden className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><Icon className="size-7" strokeWidth={1.75} /></span>
        <h1 className="mt-5 text-head font-semibold tracking-[-0.03em] text-ink">{title}</h1><p className="mt-2 text-balance text-lead text-muted-foreground">{children}</p>{action && <div className="mt-6">{action}</div>}</div>
    </div>
  );
}

/** `refused`: why the last answer could not be taken. `gone`: whom to ask for a new link. */
function PostCard({ i, wide, open, refused, onOpen, onAnswer, onComment, gone, from }: { i: Post; wide: boolean; open: boolean; refused?: string; onOpen: () => void; onAnswer: (a: Answer) => Promise<void>; onComment: (body: string) => Promise<void>; gone: string; from: string }) {
  const [full, setFull] = useState(false), [again, setAgain] = useState(false), [form, setForm] = useState<"" | "change" | "comment">(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [look, setLook] = useState(false); // look: an answered post, opened again to read it
  const said = !waits(i) && !again, src = img(i.picture), meta = whenOf(i);
  const run = async (go: () => Promise<void>) => {
    let ok = false;
    setBusy(true); setErr("");
    try { await go(); ok = true; setForm(""); setAgain(false); } catch (e) { if (e instanceof Closed) { setForm(""); setAgain(false); } else setErr(e instanceof Gone ? `This link does not work any more. ${gone}` : (e as Error).message); }
    setBusy(false);
    return ok;
  };
  const note = [...i.comments].reverse().find((c) => c.kind === "status" && c.body.includes("-> changes"))?.body.replace(/^.*?-> changes:?\s*/, "");
  const mine = answered(i) && !refused, words = refused || (i.status === "approved" ? (ours(i) ? "You said it looks good" : "Already approved") : !ours(i) ? "The team is still working on this one" : note ? `You asked: “${note}”` : "You asked for a change");
  const wrote = i.comments.filter((c) => c.kind === "comment").map((c) => <p key={c.at} className="mt-3 rounded-xl bg-soft px-3.5 py-2.5 text-ui text-ink [overflow-wrap:anywhere]"><span className="text-muted-foreground">You wrote: </span>{c.body}</p>);
  const reply = (
    <div className="flex items-start gap-2.5 border-t border-line pt-1.5 text-ui">
      {refused ? <Clock3 aria-hidden className="mt-3 size-5 shrink-0 text-muted-foreground" /> : i.status === "approved" ? <CircleCheck aria-hidden className="mt-3 size-5 shrink-0 text-good" /> : ours(i) ? <MessageSquareText aria-hidden className="mt-3 size-5 shrink-0 text-warn" /> : <Clock3 aria-hidden className="mt-3 size-5 shrink-0 text-muted-foreground" />}
      <p className="min-w-0 flex-1 py-2.5 text-ink [overflow-wrap:anywhere]">{words}</p>
      {mine && <button type="button" aria-label={`Change the answer for “${nameOf(i)}”`} className={cn(btn.ghost, "-mr-2 text-brand")} onClick={() => { setAgain(true); onOpen(); }}>Change</button>}
    </div>
  );

  // Closed on a phone: one line to open it, or the answer that was given.
  if (said ? !wide && !look : !open) {
    const head = <><Thumb src={i.picture} kind={i.format} className="w-14 rounded-xl" /><span className="min-w-0 flex-1"><span className="block text-ui text-muted-foreground">{meta}</span><span className="line-clamp-2 text-lead font-medium text-ink [overflow-wrap:anywhere]">{nameOf(i)}</span></span></>;
    return (
      <article className="rounded-2xl bg-card shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]">
        {said ? <div className="p-3 pb-1.5"><button type="button" aria-expanded={false} onClick={() => setLook(true)} className="flex w-full items-center gap-3.5 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">{head}<ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground" /></button>{wrote}<div className="mt-3">{reply}</div></div>
          : <button type="button" aria-expanded={false} onClick={onOpen} className="flex w-full items-center gap-3.5 rounded-2xl p-3 text-left outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring">{head}<ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground" /></button>}
      </article>
    );
  }
  return (
    <article className="overflow-hidden rounded-2xl bg-card shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]">
      {src && (
        <button type="button" aria-label={full ? "Show the picture smaller" : "Show the whole picture"} aria-expanded={full} onClick={() => setFull(!full)} className="relative block w-full bg-soft outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <img src={src} alt={`Picture of the post “${nameOf(i)}”`} className={cn("w-full", full ? "h-auto" : "h-52 object-cover md:h-75")} />
          <span aria-hidden className="absolute bottom-2.5 right-2.5 grid size-9 place-items-center rounded-lg bg-ink/60 text-white">{full ? <Minimize2 className="size-4.5" /> : <Maximize2 className="size-4.5" />}</span>
        </button>
      )}
      <div className="p-4 md:p-5">
        <div className="flex items-center gap-3.5">{!src && <Thumb kind={i.format} className="w-12 rounded-xl" />}<div className="min-w-0"><p className="text-ui text-muted-foreground">{meta}</p><h2 className="mt-0.5 text-title font-semibold tracking-[-0.02em] text-ink [overflow-wrap:anywhere]">{nameOf(i)}</h2></div></div>
        <Text i={i} />
        {waits(i) && note && <p className="mt-3 rounded-xl bg-soft px-3.5 py-2.5 text-ui text-ink [overflow-wrap:anywhere]"><span className="text-muted-foreground">You asked before: </span>{note}</p>}
        {wrote}
        <div className="mt-4">
          {form ? <Reply key={form} kind={form} slot={`${form}_${i.id}`} busy={busy} from={from} onCancel={() => { setForm(""); setErr(""); }} onSend={(words) => run(() => (form === "change" ? onAnswer({ decision: "changes", note: words }) : onComment(words)))} />
            : said ? reply : <>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" className={cn(btn.primary, "px-2")} disabled={busy} onClick={() => run(() => onAnswer({ decision: "approved" }))}><Check aria-hidden />{busy ? "Sending" : "Looks good"}</button>
                <button type="button" className={cn(btn.secondary, btn.tall, "px-2")} disabled={busy} onClick={() => setForm("change")}>Ask for a change</button>
              </div>
              <div className="-mb-2 mt-1 flex justify-center">
                <button type="button" className={cn(btn.ghost, "text-ui font-normal text-muted-foreground")} disabled={busy} onClick={() => setForm("comment")}>Write a comment</button>
                {again && <button type="button" className={cn(btn.ghost, "text-ui font-normal text-muted-foreground")} disabled={busy} onClick={() => { setErr(""); setAgain(false); }}>Keep my answer</button>}
              </div>
            </>}
          {(err || (refused && !said)) && <p role="alert" className="mt-3 text-ui text-bad">{err || refused}</p>}
        </div>
      </div>
    </article>
  );
}

/** The caption, short at first. Everything else that goes out with the post stands behind Read all. */
function Text({ i }: { i: Post }) {
  const [all, setAll] = useState(false);
  const caption = stripDm(i.caption || "").trim(), flat = caption.replace(/\s+/g, " "), short = flat.length > 120 ? flat.slice(0, 100).replace(/\s+\S*$/, "") + "…" : flat;
  const rest = ([["First line", i.hook && i.hook !== i.title ? i.hook : ""], ["Hashtags", i.hashtags], ["What people should do", i.cta]] as const).filter(([, v]) => v);
  const long = short !== caption || rest.length > 0, toggle = <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="hit rounded-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{all ? "Show less" : "Read all"}</button>;
  if (!caption && !rest.length) return <p className="mt-2 text-ui text-muted-foreground">No text yet</p>;
  if (!all) return <p className="mt-2 text-body text-ink-2 [overflow-wrap:anywhere]">{short} {long && toggle}</p>;
  return (
    <div className="mt-2 text-body text-ink-2 [overflow-wrap:anywhere]">
      <p className="whitespace-pre-line">{caption || "No text yet"}</p>
      {rest.map(([k, v]) => <p key={k} className="mt-3"><span className="block text-ui text-muted-foreground">{k}</span>{v}</p>)}
      <p className="mt-3">{toggle}</p>
    </div>
  );
}

function Reply({ kind, slot, busy, from, onSend, onCancel }: { kind: "change" | "comment"; slot: string; busy: boolean; from: string; onSend: (words: string) => Promise<boolean>; onCancel: () => void }) {
  const [words, setWords] = useState(() => memo.get(slot)), [name, setName] = useState(() => memo.get("name")), ask = kind === "change";
  return (
    <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (!words.trim()) return; memo.set("name", name.trim()); if (await onSend(words.trim())) memo.set(slot, ""); }}>
      <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">{ask ? "What should change?" : "Your comment"}</span>
        <textarea autoFocus maxLength={1000} required className={cn(field, "h-auto min-h-24 resize-none py-3 [field-sizing:content] md:h-auto md:resize-y")} value={words} onChange={(e) => { setWords(e.target.value); memo.set(slot, e.target.value); }} placeholder={ask ? "Shorter first line, add the price" : "I like this one"} /></label>
      <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Your name</span><input className={field} maxLength={80} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={from ? `So ${from} knows who wrote this` : "So the team knows who wrote this"} /></label>
      <div className="flex gap-2.5"><button type="button" className={cn(btn.secondary, btn.tall)} disabled={busy} onClick={onCancel}>Cancel</button><button className={cn(btn.primary, "flex-1")} disabled={busy || !words.trim()}>{busy ? "Sending" : "Send"}</button></div>
    </form>
  );
}
