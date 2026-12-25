"use client";
/* The parts of the post form. */
import { useRef, useState } from "react";
import { CalendarDays, ChevronDown, Clock3, ImagePlus, Sparkles, X } from "lucide-react";
import { BrandVoiceDialog } from "@/components/app/brand-voice";
import { tellApart } from "@/components/app/messages/words";
import { btn, field } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { plainError } from "@/lib/errors";
import { cap, clock, dayName } from "@/lib/format";
import { LANGS, useBrandVoice } from "@/lib/pages";
import { useMembers, useRules, type Rule } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { captionMax, MAX, planApi, titleOf, useBestTimes, type Draft, type Words } from "./data";
import { inSlot, isDay, slotNext, slotWords, TYPES } from "./words";

export type Change = (w: Partial<Words>) => void;
const label = "mb-1.5 block text-ui font-medium text-ink-2";
const area = cn(field, "h-auto resize-none py-3 [field-sizing:content] md:h-auto md:resize-y"); // it grows with the words, so only a mouse gets the handle

/* ---------- which type, when ---------- */
export function TypePicker({ value, onChange }: { value: string; onChange: Change }) {
  return (
    <div role="group" aria-label="Type of post" className="flex flex-wrap gap-2">
      {TYPES.map((t) => (
        <button key={t} type="button" aria-pressed={value === t} onClick={() => onChange({ format: t })}
          className={cn("h-11 rounded-full border px-3.5 text-body outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring min-[380px]:px-4", value === t ? "border-ink bg-ink text-white" : "border-line-strong bg-card text-ink-2 hover:bg-soft")}>{cap(t)}</button>
      ))}
    </div>
  );
}

/** The phone's own picker behind our words: "Fri 25 Dec" reads faster than 25/12/2026. */
function Pick({ type, name, value, text, icon: Icon, onPick, className }: { type: "date" | "time"; name: string; value: string; text: string; icon: React.ElementType; onPick: (v: string) => void; className?: string }) {
  return (
    <span className={cn(field, "relative flex items-center gap-2.5 focus-within:border-brand/60 focus-within:shadow-[0_0_0_3px_rgb(27_54_209/.12)]", className)}>
      <Icon aria-hidden className="size-5 shrink-0 text-ink-2" strokeWidth={1.75} />
      <span aria-hidden className={cn("truncate", !value && "text-faint")}>{text}</span>
      <input type={type} aria-label={name} value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0"
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* older browsers open it by themselves */ } }} />
    </span>
  );
}

export function When({ date, time, ig, onChange }: { date: string; time: string; ig?: string; onChange: Change }) {
  const best = useBestTimes(ig).data;
  const slot = best?.enough ? best.slots.find((s) => s.posts > 1) || best.slots[0] : undefined; // the same choice as the tip in Results
  return (
    <div role="group" aria-label="When">
      <span className={label}>When</span>
      <div className="flex gap-2">
        <Pick type="date" name="Day" value={date} text={isDay(date) ? dayName(date) : "Pick a day"} icon={CalendarDays} onPick={(d) => { if (isDay(d)) onChange({ date: d }); }} className="min-w-0 flex-1" />
        <Pick type="time" name="Time" value={time} text={clock(time) || "Time"} icon={Clock3} onPick={(t) => onChange({ time_ist: t })} className="w-34 shrink-0" />
      </div>
      {slot && (
        <p className="mt-1.5 text-ui text-muted-foreground">{slotWords(slot)} is when your posts do best{!inSlot(slot, date, time) && <button type="button" onClick={() => onChange(slotNext(slot))} className="hit ml-2 rounded-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Use it</button>}</p>
      )}
    </div>
  );
}

/* ---------- picture ---------- */
export function PictureField({ src, format, clients, hint, busy, failed, onChoose, onRemove, onRetry }: { src?: string | null; format: string; clients: boolean; hint?: string; busy: boolean; failed: boolean; onChoose: (f: File) => void; onRemove: () => void; onRetry: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const choose = () => input.current?.click();
  return (
    <div>
      {/* No HEIC in this list: that makes iPhones hand over a JPEG by themselves. */}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Picture of the post" tabIndex={-1} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onChoose(f); }} />
      {!src ? (
        <button type="button" onClick={choose} className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-line-strong bg-card p-3.5 text-left outline-none transition-colors hover:bg-soft focus-visible:ring-2 focus-visible:ring-ring">
          <ImagePlus aria-hidden className="size-6 shrink-0 text-brand" strokeWidth={1.75} />
          <span><span className="block text-lead font-medium text-ink">Add a picture</span><span className="block text-ui text-muted-foreground">{hint || (clients ? "So your client can see the post, not only read it" : "So you see at a glance what goes out")}</span></span>
        </button>
      ) : (
        <div className="flex items-center gap-4">
          <Thumb src={src} kind={format} className={cn("w-24 rounded-xl", busy && "opacity-60")} />
          <div className="min-w-0 space-y-2">
            <p role="status" className={cn("text-ui", failed ? "text-bad" : "text-muted-foreground", !busy && !failed && "sr-only")}>{failed ? "The picture is not saved yet" : busy ? "Saving the picture" : "Picture added"}</p>
            {hint && !busy && !failed && <p className="text-ui text-muted-foreground">{hint}</p>}
            <div className="flex flex-wrap gap-2">
              {failed && <button type="button" className={btn.secondary} disabled={busy} onClick={onRetry}>Try again</button>}
              <button type="button" className={btn.secondary} disabled={busy} onClick={choose}>Change picture</button>
              <button type="button" className={btn.ghost} disabled={busy} onClick={onRemove}>Remove</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- caption, and "Write it for me" ---------- */
export function CaptionField({ f, id, ig, demo, onChange, onNoTopic, onHooks }: { f: Words; id?: number; ig?: string; demo: boolean; onChange: Change; onNoTopic: () => void; onHooks: (h: string[]) => void }) {
  const voice = useBrandVoice(ig, !demo).data;
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(""), [last, setLast] = useState<(Draft & { language: string }) | null>(null);
  const [spare, setSpare] = useState<{ text: string; mine: boolean } | null>(null), [talk, setTalk] = useState(false);
  const max = captionMax(f.rules);

  const write = async (language: string) => {
    const topic = titleOf(f);
    if (!topic) return onNoTopic();
    setOpen(true); setBusy(language);
    try {
      const { draft } = await planApi.write({ item_id: id, topic, format: f.format, ig, language });
      // Only empty boxes are filled, or boxes that still hold the last draft. Words somebody typed are never replaced.
      const free = (k: "hook" | "caption" | "hashtags" | "cta" | "brief") => !f[k].trim() || (!!last && f[k] === (k === "hook" ? last.hooks[0] : last[k]));
      const next: Partial<Words> = {};
      if (free("hook")) next.hook = draft.hooks[0] || "";
      for (const k of ["caption", "hashtags", "cta", "brief"] as const) if (free(k)) next[k] = draft[k] || "";
      setSpare(free("caption") ? null : { text: draft.caption, mine: false });
      setLast({ ...draft, language }); onHooks(draft.hooks || []); onChange(next);
    } catch (e) { toast(plainError(e)); }
    setBusy("");
  };
  const start = () => { if (!titleOf(f)) onNoTopic(); else if (voice?.saved && !last) write(voice.voice.language); else setOpen(!open); };

  return (
    <div className={cn(!demo && "-mt-1.5")}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="post-caption" className="text-ui font-medium text-ink-2">Caption</label>
        {!demo && <button type="button" onClick={start} disabled={!!busy} aria-expanded={open} className="-mr-2 inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-ui font-medium text-brand outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"><Sparkles aria-hidden className="size-4.5" />{busy ? "Writing, about 10 seconds" : "Write it for me"}</button>}
      </div>
      <textarea id="post-caption" maxLength={max} className={cn(area, "min-h-26", demo && "mt-1.5")} value={f.caption} onChange={(e) => onChange({ caption: e.target.value })} placeholder="What do you want to say?" />
      {f.caption.length > max - 200 && <p className="mt-1 text-caption text-muted-foreground tnum">{f.caption.length.toLocaleString("en-IN")} of {max.toLocaleString("en-IN")} characters</p>}
      {open && !busy && (
        <div className="mt-2 rounded-xl bg-soft p-3.5">
          {last && <p role="status" className="mb-3 text-ui text-ink">Written in {last.language}. Read it once before you send it</p>}
          {!!last?.avoid_hits?.length && <p role="status" className="mb-3 text-ui font-medium text-warn">It uses {last.avoid_hits.length === 1 ? "a word" : "words"} you avoid: {last.avoid_hits.join(", ")}</p>}
          {spare && (
            <div className="mb-3 rounded-lg border border-line bg-card p-3">
              <p className="text-ui text-muted-foreground">{spare.mine ? "This was your own caption" : "Your own caption is still there. This is the new one"}</p>
              <p className="mt-1.5 line-clamp-6 whitespace-pre-line text-ui text-ink">{spare.text}</p>
              <button type="button" className={cn(btn.secondary, "mt-2.5")} onClick={() => { onChange({ caption: spare.text }); setSpare({ text: f.caption, mine: !spare.mine }); }}>Use this one</button>
            </div>
          )}
          <p className="text-ui font-medium text-ink-2">{last ? "Write it again in" : "In which language?"}</p>
          <div className="mt-2 flex flex-wrap gap-2">{LANGS.map((l) => <button key={l} type="button" className={btn.secondary} onClick={() => write(l)}>{l}</button>)}</div>
          <button type="button" onClick={() => setTalk(true)} className="mt-1.5 inline-flex h-11 items-center rounded-lg text-left text-ui font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">{voice?.saved ? "Change how my brand talks" : "Say once how my brand talks"}</button>
        </div>
      )}
      {talk && <BrandVoiceDialog ig={ig} demo={demo} onClose={() => setTalk(false)} />}
    </div>
  );
}

/* ---------- more details ---------- */
const FILLED: [keyof Words, string][] = [["hook", "first line"], ["hashtags", "hashtags"], ["cta", "what they should do"], ["brief", "shot list"], ["notes", "notes"], ["assignee", "who"], ["pillar", "topic"], ["occasion", "occasion"], ["rules", "auto-reply"]];

/** The same box on the server, asked in the words of each type. */
export const BRIEF: Record<string, string> = { reel: "Shot list", carousel: "What is on each slide", photo: "What the photo shows", story: "What each story shows" };

export function MoreDetails({ f, ig, hooks, demo, live, onChange }: { f: Words; ig?: string; hooks: string[]; demo: boolean; live: boolean; onChange: Change }) {
  const [open, setOpen] = useState(false);
  const has = FILLED.filter(([k]) => f[k].length && !(live && k === "rules")).map(([, l]) => l);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-15 w-full items-center gap-3 rounded-lg py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">More details</span><span className="block text-ui text-muted-foreground">{has.length ? `Filled in: ${has.join(", ")}` : "First line, hashtags, shot list, auto-reply"}</span></span>
        <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-ink transition-transform", open && "rotate-180")} />
      </button>
      {open && <Details f={f} ig={ig} hooks={hooks} demo={demo} live={live} onChange={onChange} />}
    </div>
  );
}

function Details({ f, ig, hooks, demo, live, onChange }: { f: Words; ig?: string; hooks: string[]; demo: boolean; live: boolean; onChange: Change }) {
  const members = useMembers().data?.members || [];
  const text = (k: "hook" | "hashtags" | "cta" | "pillar" | "occasion", l: string, hint: string) => <label className="block"><span className={label}>{l}</span><input className={field} maxLength={MAX[k]} value={f[k]} placeholder={hint} onChange={(e) => onChange({ [k]: e.target.value })} /></label>;
  const long = (k: "brief" | "notes", l: string, hint: string) => <label className="block"><span className={label}>{l}</span><textarea className={cn(area, "min-h-20")} maxLength={MAX[k]} value={f[k]} placeholder={hint} onChange={(e) => onChange({ [k]: e.target.value })} /></label>;
  const tags = f.hashtags.split(/[\s,]+/).filter(Boolean).length;
  return (
    <div className="space-y-4 pt-2">
      <div>
        {text("hook", "First line", "Your chai is missing one step")}
        {hooks.length > 1 && (
          <div role="group" aria-label="Other first lines" className="mt-2 space-y-1.5">
            {hooks.map((h) => <button key={h} type="button" aria-pressed={f.hook === h} onClick={() => onChange({ hook: h })} className={cn("block min-h-11 w-full rounded-lg border px-3.5 py-2 text-left text-ui outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", f.hook === h ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong bg-card text-ink hover:bg-soft")}>{h}</button>)}
          </div>
        )}
      </div>
      <div>{text("hashtags", "Hashtags", "#masalachai #wintermorning")}{tags > 5 && <p role="status" className="mt-1.5 text-ui text-warn">Instagram allows 5 hashtags. You have {tags}</p>}</div>
      {text("cta", "What should they do?", "Comment “recipe” for the full list")}
      {long("brief", BRIEF[f.format] || BRIEF.reel, "1. Ginger  2. Boil  3. Pour")}
      {long("notes", "Notes", "Only your team sees this")}
      {(members.length > 1 || f.assignee) && (
        <label className="block"><span className={label}>Who makes it</span>
          <select className={field} value={f.assignee} onChange={(e) => onChange({ assignee: e.target.value })}>
            <option value="">Nobody yet</option>
            {members.map((m) => <option key={m.user_id} value={m.email.toLowerCase()}>{m.name || m.email}</option>)}
            {f.assignee && !members.some((m) => m.email.toLowerCase() === f.assignee) && <option value={f.assignee}>{f.assignee}</option>}
          </select>
        </label>
      )}
      {text("pillar", "Topic", "Recipes")}
      {text("occasion", "Occasion", "Christmas")}
      {/* A post that is live is not looked for any more, so an auto-reply added here would never start. */}
      {!demo && !live && (f.format !== "story" || f.rules.length > 0) && <AutoReply rules={f.rules} ig={ig} story={f.format === "story"} onChange={(rules) => onChange({ rules })} />}
    </div>
  );
}

/** Which auto-reply starts on this post when it goes out. The choice travels with the caption as a mark nobody sees. */
function AutoReply({ rules, ig, story, onChange }: { rules: number[]; ig?: string; story: boolean; onChange: (r: number[]) => void }) {
  // Only auto-replies on comments belong to a post. One for messages or stories would start for everybody.
  const q = useRules(), all = (q.data || []).filter((r) => !ig || r.ig_user_id === ig), mine = all.filter((r) => r.trigger === "comment");
  // One that answers on every post works here too. Tying it to this post would switch it off everywhere else.
  const every = mine.filter((r) => r.enabled && !r.media_ids?.length && !r.next_post_since && !rules.includes(r.id));
  const free = story ? [] : mine.filter((r) => !rules.includes(r.id) && !every.includes(r));
  const words = (r: Rule) => tellApart(r, all);
  const say = (id: number) => { const r = all.find((x) => x.id === id); return r ? words(r) : "An auto-reply that was deleted"; };
  return (
    <div>
      <span className={label}>Auto-reply</span>
      {rules.map((id) => (
        <div key={id} className="mb-2 flex min-h-13 items-center gap-2 rounded-lg border border-line-strong bg-card pl-3.5 pr-1 text-body text-ink"><span className="min-w-0 flex-1 truncate">{say(id)}</span>
          <button type="button" aria-label={`Take ${say(id)} off this post`} className={btn.icon} onClick={() => onChange(rules.filter((x) => x !== id))}><X /></button></div>
      ))}
      {free.length > 0 ? (
        <select aria-label="Choose an auto-reply" className={field} value="" onChange={(e) => onChange([...rules, Number(e.target.value)])}>
          <option value="">{rules.length ? "Add another one" : "None"}</option>
          {free.map((r) => <option key={r.id} value={r.id}>{words(r)}{r.enabled ? "" : " (off now)"}</option>)}
        </select>
      ) : !mine.length && !q.isLoading && <p className="text-ui text-muted-foreground">{q.isError ? "We could not load your auto-replies" : "No auto-reply for comments yet. Make one in Messages"}</p>}
      {(rules.length > 0 || free.length > 0) && <p className="mt-1.5 text-ui text-muted-foreground">{story ? "Flowingo cannot see your stories, so this does not start by itself. Switch it on in Messages" : "It starts by itself when this post is on Instagram"}</p>}
      {every.length > 0 && !story && <p className="mt-1.5 text-ui text-muted-foreground">On for every post already: {every.map(words).join(", ")}</p>}
    </div>
  );
}
