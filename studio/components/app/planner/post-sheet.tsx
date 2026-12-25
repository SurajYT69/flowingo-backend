"use client";
/* One post, new or planned. Three questions first (what, which type, when), the rest under More details.
   Every change is kept in this browser until it is saved, so closing by accident never costs a word. */
import { useEffect, useRef, useState } from "react";
import { Ban, CalendarCheck, CalendarDays, CheckCheck, Copy, MessageSquareWarning, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { confirmAsk, textAsk } from "@/components/app/ask";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { clock, dayName, istDay, moment } from "@/lib/format";
import { pictureData } from "@/lib/pages";
import { stripDm, useCanManage, useHasClients, usePlanItem, type Festival, type IgAccount, type PlanComment, type PlanItem, type PlanStatus } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { bodyOf, changedKeys, keepWords, keptWords, MAX, mayMarkPosted, planApi, titleOf, useRefreshPlan, waitingPictures, wordsOf, type Words } from "./data";
import { byClient, History, news, stepOf, whoOf } from "./history";
import { BRIEF, CaptionField, MoreDetails, PictureField, TypePicker, When, type Change } from "./post-fields";
import { isDue, PostingDay } from "./posting-day";
import { Whose } from "./context";
import { sayKept, UnsavedNote } from "./unsaved";
import type { Preset } from "./use-panel";
import { BAD_INK, mayMove, missed, nameOf, pill, plusDays, SOFT, standOf, unsure, whenOf } from "./words";

const BLANK: Words = { title: "", date: "", time_ist: "", format: "reel", caption: "", hook: "", hashtags: "", cta: "", brief: "", notes: "", assignee: "", pillar: "", occasion: "", rules: [] };
const DONE: Partial<Record<PlanStatus, string>> = { draft: "Back to draft", in_review: "Waiting for an OK", changes: "Sent back with your note", approved: "Approved", posted: "Marked as posted", skipped: "Skipped. It stays in the month" };

/** What somebody said OK to. When a member changes one of these, or the picture, the server asks for a new OK. */
const APPROVED: (keyof Words)[] = ["title", "format", "caption", "rules", "hook", "hashtags", "cta", "brief"];
const REOPENED = "Saved. You changed an approved post, so it waits for an OK again";

/** `accounts`: all of them are on screen, so a new post asks whose it is. */
interface Shared { ig?: string; accounts?: IgAccount[]; onMove?: (x: PlanItem) => void; onCopy?: (x: PlanItem, w: Words) => void; demo: boolean; onClose: () => void; onSend: (id: number) => void; onSaved: (x: PlanItem) => void }

/** `id` opens a planned post, also one that is not on screen (a link from Home). Without it: a new one. */
export function PostSheet({ open, id, items, preset, fests, canEdit, ...p }: Shared & { open: boolean; id?: number; items: PlanItem[]; preset?: Preset; fests: Festival[]; canEdit: boolean }) {
  const q = usePlanItem(p.demo ? undefined : id);
  const gone = q.error instanceof ApiError && q.error.status === 404, item = gone ? undefined : q.data || items.find((x) => x.id === id);
  if (!id) return <PostForm open={open} preset={preset} fest={fests.find((f) => (preset?.occasion ? f.name === preset.occasion : f.date === preset?.date))} {...p} />;
  if (item && canEdit) return <PostForm open={open} item={item} comments={q.data?.comments} error={q.error} onRetry={q.refetch} {...p} />;
  if (item) return <PostRead open={open} item={item} comments={q.data?.comments} error={q.error} onRetry={q.refetch} onClose={p.onClose} />;
  return (
    <Sheet open={open} onClose={p.onClose} title="Post">
      {gone ? <Empty bare title="This post is not in your plan any more" action={<button type="button" className={btn.secondary} onClick={p.onClose}>Back to the planner</button>}>Somebody deleted it</Empty>
        : q.isError ? <ErrorNote bare what="this post" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />
        : <div role="status" aria-label="Loading" className="space-y-4">{["h-13", "h-11 w-3/4", "h-13", "h-20", "h-32"].map((c, i) => <div key={i} className={cn("rounded-lg bg-soft", c)} />)}</div>}
    </Sheet>
  );
}

function PostForm({ open, item, preset, fest, comments, error, onRetry, ig, accounts, demo, onMove, onCopy, onClose, onSend, onSaved }: Shared & { open: boolean; item?: PlanItem; preset?: Preset; fest?: Festival; comments?: PlanComment[]; error?: unknown; onRetry?: () => unknown }) {
  const refresh = useRefreshPlan(), manager = useCanManage(), clients = useHasClients();
  const [made, setMade] = useState<PlanItem | null>(null); // a new post, once the server has it
  const [whose, setWhose] = useState(ig);
  const cur = item || made, acct = cur?.ig_user_id || whose;
  const slot = cur ? String(cur.id) : `new-${ig || "none"}${preset?.occasion ? "-" + preset.occasion : ""}`; // where words and a picture wait until they are saved

  const given: Words = cur ? wordsOf(cur) : { ...BLANK, date: preset?.date || plusDays(istDay(), 1), time_ist: preset?.time_ist || "", format: preset?.format || "reel", occasion: preset?.occasion || "", title: preset?.occasion || "" };
  const text = JSON.stringify(given);
  const [back] = useState(() => (demo ? null : keptWords(slot)));
  const [base, setBase] = useState({ text, words: given });
  const [f, setF] = useState<Words>(() => ({ ...given, ...back?.words, ...(preset?.date ? { date: preset.date } : {}), ...(preset?.time_ist ? { time_ist: preset.time_ist } : {}), ...(preset?.format ? { format: preset.format } : {}) }));
  const keys = changedKeys(base.words, f);
  if (text !== base.text) { // the server has a newer version: take it, except for the boxes changed here
    setBase({ text, words: given });
    setF({ ...given, ...Object.fromEntries(keys.map((k) => [k, f[k]])) });
  }
  useEffect(() => { if (!demo) keepWords(slot, f, changedKeys(base.words, f)); }, [demo, slot, f, base]);

  const [note, setNote] = useState(!!back), [miss, setMiss] = useState(false), [hooks, setHooks] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "save" | "send" | "move" | "picture">("");
  const [pic, setPic] = useState<string | null | undefined>(() => waitingPictures.get(slot)), [lost, setLost] = useState(() => !!item && waitingPictures.has(slot)); // undefined: what the server has
  const title = useRef<HTMLInputElement>(null);
  const set: Change = (w) => { setF((c) => ({ ...c, ...w })); if (w.title || w.caption || w.hook) setMiss(false); };
  const needTopic = () => { setMiss(true); title.current?.focus(); };
  const run = async (what: typeof busy, go: () => Promise<unknown>) => { setBusy(what); try { await go(); } catch (e) { toast((what === "save" || what === "send" ? "Not saved yet. " : "") + plainError(e)); } setBusy(""); };

  const got = (x: PlanItem) => { if (!item) setMade(x); refresh(x); };
  /** Saves what is typed, and a picture that waited for the post to exist. Null: there is nothing to save yet, or the picture did not make it. */
  const store = async (over: Partial<Words> = {}): Promise<PlanItem | null> => {
    const w = { ...f, ...over, title: titleOf({ ...f, ...over }) }, was = cur?.status, image = waitingPictures.get(slot);
    if (!w.title) { needTopic(); return null; }
    const changed = changedKeys(base.words, w);
    let x = cur!;
    // Only a title is a thought, not a promise. The server keeps it as an idea: it never says "did not go out" about it, and never takes another post for it.
    const rough = ![w.caption, w.hook, w.time_ist, image || cur?.picture].some((v) => v?.trim());
    if (!x) x = await planApi.create({ ...bodyOf(w, Object.keys(w) as (keyof Words)[]), status: rough ? "idea" : "draft", ig: whose });
    else {
      if (changed.length) x = { ...x, ...(await planApi.update(x.id, bodyOf(w, changed))) };
      if (x.status === "idea" && !rough) x = { ...x, ...(await planApi.status(x.id, "draft")) };
    }
    const words = wordsOf(x);
    keepWords(slot, w, []); setNote(false); got(x);
    setF((now) => ({ ...words, ...Object.fromEntries(changedKeys(f, now).map((k) => [k, now[k]])) })); // typed while it was being saved: that stays
    if (was === "approved" && x.status === "in_review") toast(REOPENED);
    if (image) {
      waitingPictures.delete(slot); waitingPictures.set(String(x.id), image);
      try { x = { ...x, ...(await planApi.setPicture(x.id, image)) }; waitingPictures.delete(String(x.id)); got(x); }
      catch (e) { setLost(true); toast("The post is saved, but its picture is not. " + plainError(e)); return null; }
    }
    return x;
  };
  const save = () => run("save", async () => { const x = await store(); if (x) { if (x.status === cur?.status || !cur) toast(!item ? "Saved to your plan" : x.date === item.date ? "Saved" : `Moved to ${dayName(x.date)}`); onSaved(x); } });
  const send = () => run("send", async () => { const x = await store(); if (x) onSend(x.id); });
  const move = (to: PlanStatus, why?: string) => run("move", async () => {
    if (to === "posted" && !await mayMarkPosted(cur!)) return;
    const from = cur!.status, x = keys.length ? await store() : cur;
    if (!x) return;
    got({ ...x, ...(await planApi.status(x.id, to, why)) });
    const undo = () => { planApi.status(x.id, from).then(refresh, (e) => toast(plainError(e))); };
    toast(DONE[to] || "Saved", mayMove(manager, to, from) && from !== "changes" ? { undo } : {});
    if (to !== "draft") onClose();
  });
  const tomorrow = plusDays(istDay(), 1);
  const later = () => run("move", async () => {
    const day = cur!.date;
    if (!(await store({ date: tomorrow }))) return;
    toast(`Moved to ${dayName(tomorrow)}`, { undo: () => { planApi.update(cur!.id, { date: day }).then(refresh, (e) => toast(plainError(e))); } });
    onClose();
  });
  const drop = async () => {
    if (!await confirmAsk({ title: "Delete this post?", body: "It leaves your plan with its comments and history. You cannot undo this." })) return;
    run("move", async () => { await planApi.remove(cur!.id); keepWords(slot, f, []); waitingPictures.delete(slot); refresh(cur!, true); toast("Deleted"); onClose(); });
  };

  /** The server's answer to a new or removed picture. It does not say so, but for a member the OK is gone with it. */
  const pictured = (picture: string | null) => { got({ ...cur!, picture, status: guarded ? "in_review" : cur!.status }); if (guarded) toast(REOPENED); };
  const put = (image: string) => run("picture", async () => {
    waitingPictures.set(slot, image);
    if (!cur) return; // it goes up with the first save
    setLost(false);
    try { const { picture } = await planApi.setPicture(cur.id, image); waitingPictures.delete(slot); pictured(picture); } catch (e) { setLost(true); throw e; }
  });
  const choose = async (file: File) => {
    let image: string;
    try { image = await pictureData(file, 1080, 1920); } catch { toast("That file is not a JPG, PNG or WebP picture"); return; }
    setPic(image); put(image);
  };
  const unpicture = () => run("picture", async () => {
    if (!cur || lost) { waitingPictures.delete(slot); setLost(false); setPic(undefined); return; } // it never reached the server
    await planApi.dropPicture(cur.id); setPic(null); pictured(null);
  });

  const close = () => { if (keys.length && !demo) sayKept(); onClose(); };
  const discard = () => { const was = f, k = keys; setF(base.words); setNote(false); toast("Your words are discarded", { undo: () => { keepWords(slot, was, k); setF(was); } }); };

  const st = cur?.status, stand = cur && standOf(cur), over = st === "posted" || st === "skipped", may = (to: PlanStatus) => !!st && mayMove(manager, st, to);
  const sendFirst = !over && st !== "approved" && (clients || st === "changes"); // the main button
  const guarded = st === "approved" && !manager, again = guarded && keys.some((k) => APPROVED.includes(k)); // saving takes the OK away
  const off = demo || !!busy, said = news(comments);
  const saveButton = <button key="save" type="button" className={sendFirst ? cn(btn.secondary, btn.tall) : cn(btn.primary, "flex-1")} disabled={off} onClick={save}>{busy === "save" ? "Saving" : again ? "Save and ask for an OK again" : "Save"}</button>;
  const sendButton = <button key="send" type="button" className={sendFirst ? cn(btn.primary, "flex-1") : cn(btn.secondary, btn.tall)} disabled={off} onClick={send}>{busy === "send" ? "Saving" : st === "in_review" ? "Send again" : "Send for approval"}</button>;

  return (
    <Sheet open={open} onClose={close} title={item ? "Edit post" : "New post"} sub={stand ? <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><Badge tone={stand.tone} className={pill(stand.tone)}>{stand.word}</Badge><Whose x={cur!} /></span> : undefined}
      aside={item && !demo && (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label="More for this post" className={btn.icon} disabled={!!busy}><MoreHorizontal /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {onMove && st !== "posted" && <DropdownMenuItem onClick={() => { set({ date: base.words.date }); onMove(cur!); }}><CalendarDays />Move to another day</DropdownMenuItem>}
            {onCopy && <DropdownMenuItem onClick={() => onCopy(cur!, f)}><Copy />Duplicate</DropdownMenuItem>}
            {!over && <DropdownMenuSeparator />}
            {may("approved") && !over && <DropdownMenuItem onClick={() => move("approved")}><CheckCheck />Approve it myself</DropdownMenuItem>}
            {st === "in_review" && may("changes") && <DropdownMenuItem onClick={async () => { const why = await textAsk({ title: "Ask for a change", label: "What should change?", placeholder: "Shorter first line, add the price", confirm: "Send" }); if (why) move("changes", why); }}><MessageSquareWarning />Ask for a change</DropdownMenuItem>}
            {may("posted") && !over && <DropdownMenuItem onClick={() => move("posted")}><CalendarCheck />Mark as posted</DropdownMenuItem>}
            {may("draft") && st !== "idea" && <DropdownMenuItem onClick={() => move("draft")}><RotateCcw />Back to draft</DropdownMenuItem>}
            {may("skipped") && !over && <DropdownMenuItem onClick={() => move("skipped")}><Ban />Skip this post</DropdownMenuItem>}
            {(manager || st !== "approved") && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={drop}><Trash2 />Delete</DropdownMenuItem></>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      footer={demo ? <p className="flex min-h-13 items-center text-ui text-muted-foreground md:min-h-12">This is sample data, so nothing is saved</p> : <>
        {st === "approved" ? stand?.word === "Approved" && !again && <button type="button" className={cn(btn.secondary, btn.tall)} disabled={off} onClick={() => move("posted")}>Mark as posted</button> : !over && (sendFirst ? saveButton : sendButton)}
        {sendFirst ? sendButton : saveButton}
      </>}>
      <div className="space-y-5">
        {cur && <StandNote x={cur} comments={comments} busy={off} checked={!!acct} onLater={later} onPosted={may("posted") ? () => move("posted") : undefined} />}
        {cur && !demo && isDue(cur) && <PostingDay x={f} className="-mt-2" />}
        {!cur && accounts && (
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Which account?</span>
            <select className={field} value={whose} onChange={(e) => { setWhose(e.target.value); set({ rules: [] }); }}>{accounts.map((a) => <option key={a.ig_user_id} value={a.ig_user_id}>{a.username}</option>)}</select>
          </label>
        )}
        {said && (
          <div className="rounded-2xl bg-brand-soft p-4">
            <h3 className="text-lead font-medium text-brand-ink">{whoOf(said)} wrote</h3>
            <p className="mt-1 whitespace-pre-wrap text-body text-ink [overflow-wrap:anywhere]">{said.body}</p>
            <p className="mt-1.5 text-ui text-ink-2">{moment(said.created_at)}</p>
          </div>
        )}
        {guarded && <p className="text-ui text-muted-foreground">If you change the words or the picture, this post needs an OK again</p>}
        {note && keys.length > 0 && <UnsavedNote at={back!.at} onDiscard={discard} />}
        <div>
          <label htmlFor="post-title" className="mb-1.5 block text-ui font-medium text-ink-2">What is it about?</label>
          <input id="post-title" ref={title} className={cn(field, miss && "border-bad")} autoFocus={!cur && !back} maxLength={MAX.title} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="New Year gift box" aria-invalid={miss} aria-describedby={miss ? "post-miss" : undefined} autoComplete="off" enterKeyHint="done" />
          {miss && <p id="post-miss" role="alert" className="mt-1.5 text-ui text-bad">Say it in a few words first</p>}
          {fest?.angle && !miss && <p className="mt-1.5 text-ui text-muted-foreground">Ideas for {fest.name}: {fest.angle.charAt(0).toLowerCase() + fest.angle.slice(1).replace(/\.$/, "")}</p>}
        </div>
        <TypePicker value={f.format} onChange={set} />
        <When date={f.date} time={f.time_ist} ig={demo || over ? undefined : acct} onChange={set} />
        <PictureField src={pic === undefined ? cur?.picture : pic} format={f.format} clients={clients} hint={guarded ? "A change here asks for an OK again" : undefined} busy={busy === "picture"} failed={lost} onChoose={choose} onRemove={unpicture} onRetry={() => pic && put(pic)} />
        <CaptionField f={f} id={cur?.id} ig={acct} demo={demo || over} onChange={set} onNoTopic={needTopic} onHooks={setHooks} />
        <MoreDetails f={f} ig={acct} hooks={hooks} demo={demo} live={st === "posted"} onChange={set} />
        {item && !demo && <History id={item.id} comments={comments} error={error} onRetry={() => onRetry?.()} />}
      </div>
    </Sheet>
  );
}

/** What this post needs from you now, in one sentence, with the button for it. */
function StandNote({ x, comments = [], busy, checked, onLater, onPosted }: { x: PlanItem; comments?: PlanComment[]; busy: boolean; checked: boolean; onLater: () => void; onPosted?: () => void }) {
  const last = (to: string) => comments.findLast((c) => stepOf(c)?.to === to);
  const box = "rounded-2xl p-4", day = dayName(x.date);
  if (x.status === "changes") {
    const c = last("changes");
    return (
      <div className={cn(box, SOFT.warn)}>
        <h3 className="text-lead font-medium text-warn">{c ? whoOf(c) : "Your client"} asked for a change</h3>
        {c && <p className="mt-1 whitespace-pre-wrap text-body text-ink [overflow-wrap:anywhere]">{stepOf(c)!.note}</p>}
        <p className="mt-1.5 text-ui text-ink-2">{c ? moment(c.created_at) + ". " : ""}Change it{missed(x) && ", pick a new day"}, then send it again</p>
      </div>
    );
  }
  if (missed(x)) {
    const ask = unsure(x), waits = x.status === "in_review", calm = ask || waits;
    return (
      <div className={cn(box, calm ? SOFT.warn : SOFT.bad)}>
        <h3 className={cn("text-lead font-medium", calm ? "text-warn" : BAD_INK)}>{ask ? `Did this ${x.format === "story" ? "story" : "post"} go out on ${day}?` : waits ? `${day} has passed, and it still waits for an OK` : `It did not go out on ${day}`}</h3>
        <p className="mt-1 text-ui text-ink-2">{x.format === "story" ? "Instagram does not let us check stories" : !x.ig_user_id ? "Flowingo can check this by itself once your Instagram is connected" : ask ? "We look again within the next hours" : "Give it a new day below, or move it with one tap"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ask && onPosted && <button type="button" className={btn.secondary} disabled={busy} onClick={onPosted}>Yes, it did</button>}
          <button type="button" className={btn.secondary} disabled={busy} onClick={onLater}>Move to tomorrow</button>
          {!ask && onPosted && <button type="button" className={btn.ghost} disabled={busy} onClick={onPosted}>It did go out</button>}
        </div>
      </div>
    );
  }
  if (x.status === "in_review") {
    const c = last("in_review");
    return c ? <p className="text-ui text-muted-foreground">Sent for approval {moment(c.created_at)}. You see the answer here and on Home</p> : null;
  }
  if (x.status === "approved") {
    const c = last("approved");
    return (
      <div className={cn(box, "bg-brand-soft")}>
        <h3 className="text-lead font-medium text-brand-ink">{c && byClient(c) ? `${whoOf(c)} said it looks good` : "Approved"}</h3>
        <p className="mt-1 text-ui text-ink-2">Post it on Instagram on {[day, clock(x.time_ist)].filter(Boolean).join(", ")}{x.format === "story" || !checked ? ", then mark it as posted here" : ". Flowingo sees it within about 6 hours and marks it as posted"}</p>
      </div>
    );
  }
  if (x.status === "posted" && x.permalink) return <p className="text-ui text-muted-foreground">It is on Instagram. <a href={x.permalink} target="_blank" rel="noreferrer" className="hit font-medium text-brand hover:underline">See the post</a></p>;
  return null;
}

/** People who may only look: the post as text, and a place to comment. */
function PostRead({ open, item: x, comments, error, onRetry, onClose }: { open: boolean; item: PlanItem; comments?: PlanComment[]; error?: unknown; onRetry: () => unknown; onClose: () => void }) {
  const s = standOf(x), rows = ([["First line", x.hook], ["Hashtags", x.hashtags], ["What they should do", x.cta], [BRIEF[x.format] || BRIEF.reel, x.brief], ["Notes", x.notes], ["Who makes it", x.assignee], ["Topic", x.pillar], ["Occasion", x.occasion]] as const).filter(([, v]) => v);
  return (
    <Sheet open={open} onClose={onClose} title={nameOf(x)} sub={<span className="flex flex-wrap items-center gap-2 pt-1"><Badge tone={s.tone} className={pill(s.tone)}>{s.word}</Badge>{whenOf(x)}<Whose x={x} /></span>}>
      <div className="space-y-5">
        {isDue(x) && <PostingDay x={x} />}
        {x.picture && <Thumb src={x.picture} kind={x.format} className="w-40 rounded-xl" />}
        <div><h3 className="text-ui font-medium text-ink-2">Caption</h3><p className="mt-1 whitespace-pre-wrap text-body text-ink [overflow-wrap:anywhere]">{stripDm(x.caption || "") || "No caption yet"}</p></div>
        {rows.length > 0 && <dl className="space-y-3">{rows.map(([k, v]) => <div key={k}><dt className="text-ui font-medium text-ink-2">{k}</dt><dd className="mt-0.5 whitespace-pre-wrap text-body text-ink [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>}
        {x.permalink && <a href={x.permalink} target="_blank" rel="noreferrer" className={btn.secondary}>See it on Instagram</a>}
        <History id={x.id} comments={comments} error={error} onRetry={() => onRetry()} start />
      </div>
    </Sheet>
  );
}
