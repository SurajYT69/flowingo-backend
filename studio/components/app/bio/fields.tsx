"use client";
/* The boxes behind each part of the link page. On a phone they stand in a sheet, on a laptop in place. */
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImageUp, IndianRupee, LinkIcon, MessageCircle, Trash2 } from "lucide-react";
import { goodAddress, KINDS, missing, untouched, type Editor } from "./draft";
import { Field, RowWords, rowCls, SwitchRow } from "@/components/app/clients/pieces";
import { btn, field } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { img } from "@/lib/api";
import { pictureData, type BioData, type LinkKind } from "@/lib/pages";
import { cn } from "@/lib/utils";

export const KIND_ICON: Record<LinkKind, typeof LinkIcon> = { link: LinkIcon, whatsapp: MessageCircle, upi: IndianRupee };
export const COLORS = [["#1B36D1", "blue"], ["#0F1426", "black"], ["#0E7A5F", "green"], ["#B4232F", "red"], ["#E8A317", "yellow"], ["#8A3FFC", "purple"]] as const;
export const colorWord = (c: string) => COLORS.find(([x]) => x === c.toUpperCase())?.[1] || "your own colour";
const kindOf = (permalink: string) => (/\/reel\//.test(permalink) ? "reel" : "photo");

/** The page's photo, or the Instagram picture that a new page starts with. */
export function PagePhoto({ src, name, className }: { src: string | null; name: string; className?: string }) {
  return <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full bg-soft text-title font-semibold text-muted-foreground ring-1 ring-line", className)}>{src ? <img src={img(src) || undefined} alt="" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}</span>;
}

export function LookFields({ ed, username, picture }: { ed: Editor; username: string; picture: string | null }) {
  const p = ed.f.page, pick = useRef<HTMLInputElement>(null), photo = p.photo || picture;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <PagePhoto src={photo} name={p.title || username} className="size-16" />
        <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Photo file" onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ""; if (!x) return; try { ed.page({ photo: await pictureData(x, 400, 400, true) }); } catch { toast("That file is not a PNG, JPG or WebP picture"); } }} />
        <button type="button" className={btn.secondary} onClick={() => pick.current?.click()}><ImageUp />{photo ? "Change photo" : "Add a photo"}</button>
        {p.photo && <button type="button" className={btn.ghost} onClick={() => { const was = p.photo; ed.page({ photo: null }); toast("Photo removed", { undo: () => ed.page({ photo: was }) }); }}>Remove</button>}
      </div>
      <Field label="Name"><input className={field} maxLength={60} value={p.title} onChange={(e) => ed.page({ title: e.target.value })} placeholder={"@" + username} /></Field>
      <Field label="Short text" hint={`${p.bio.length} of 200`}><textarea rows={3} maxLength={200} className={cn(field, "h-auto py-3 md:h-auto")} value={p.bio} onChange={(e) => ed.page({ bio: e.target.value })} placeholder="What you make and who it is for" /></Field>
    </div>
  );
}

export function ColorFields({ ed }: { ed: Editor }) {
  const p = ed.f.page;
  return (
    <div>
      <fieldset>
        <legend className="mb-2 text-ui font-medium text-ink-2">Colour of the first button</legend>
        <div className="flex flex-wrap items-center gap-2">
          {COLORS.map(([c, w]) => <button key={c} type="button" aria-label={w} aria-pressed={p.color === c} onClick={() => ed.page({ color: c })} className="grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className={cn("size-8 rounded-full ring-1 ring-line", p.color === c && "ring-2 ring-ink ring-offset-2 ring-offset-card")} style={{ background: c }} /></button>)}
          <label className="flex h-11 cursor-pointer items-center gap-2 rounded-full border border-line-strong pl-2 pr-3.5 text-ui text-ink focus-within:ring-2 focus-within:ring-ring"><input type="color" className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0 text-body" value={p.color} onChange={(e) => ed.page({ color: e.target.value.toUpperCase() })} />My own</label>
        </div>
      </fieldset>
      <div className="mt-2"><SwitchRow title="Dark page" sub="Light words on a dark background" on={p.dark} onChange={(dark) => ed.page({ dark })} /></div>
    </div>
  );
}

export function AddressField({ ed, host, live }: { ed: Editor; host: string; live: boolean }) {
  const p = ed.f.page, ok = goodAddress(p.slug);
  return (
    <div>
      <Field label="Address of the page" note={ok ? `${host}/b/${p.slug}` : undefined}><input className={field} maxLength={30} value={p.slug} onChange={(e) => ed.page({ slug: e.target.value.toLowerCase().replace(/[\s@/]/g, "") })} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!ok} /></Field>
      {!ok && <p className="mt-1.5 text-ui text-warn">3 to 30 letters, numbers, dots or dashes</p>}
      {ok && live && p.slug !== ed.base.page.slug && <p className="mt-1.5 text-ui text-warn">The old address stops working when you save. Change it in your Instagram profile too</p>}
    </div>
  );
}

/** Turning the posts on and off, and the link that a single post opens. */
export function PostsFields({ ed, d, demo, inline }: { ed: Editor; d: BioData; demo: boolean; inline?: boolean }) {
  const [id, setId] = useState<string | null>(null), on = ed.f.page.show_posts, open = d.posts.find((x) => x.media_id === id);
  return (
    <div>
      {!inline && <SwitchRow title="Show my latest posts" sub="The 9 newest, updated by itself" on={on} onChange={(show_posts) => ed.page({ show_posts })} />}
      {on && (d.posts.length ? (
        <div className={inline ? undefined : "mt-3"}>
          <p className="mb-2.5 text-ui text-muted-foreground">Tap a post to let it open your shop instead of Instagram</p>
          <div className="grid grid-cols-5 gap-2 md:grid-cols-9 md:gap-1.5">
            {d.posts.map((x) => (
              <button key={x.media_id} type="button" aria-pressed={id === x.media_id} aria-label={`${ed.f.urls[x.media_id] ? "Change" : "Set"} the link of the post “${x.caption.slice(0, 60) || "without a caption"}”`} onClick={() => setId(id === x.media_id ? null : x.media_id)}
                className={cn("relative rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring", id === x.media_id && "ring-2 ring-brand ring-offset-2 ring-offset-card")}>
                <Thumb src={x.thumb} kind={kindOf(x.permalink)} className="w-full" />
                {ed.f.urls[x.media_id] && <span className="absolute bottom-1 right-1 grid size-5 place-items-center rounded-full bg-brand text-white"><LinkIcon className="size-3" aria-hidden /></span>}
              </button>
            ))}
          </div>
          {open && <div className="mt-4"><Field label="This post opens" note={open.caption.slice(0, 90) || undefined}><input className={field} inputMode="url" autoCapitalize="none" value={ed.f.urls[open.media_id] || ""} placeholder="The post on Instagram" onChange={(e) => ed.post(open.media_id, e.target.value.trim())} /></Field></div>}
        </div>
      ) : <p className="mt-2 text-ui text-muted-foreground">{demo ? "The sample account has no pictures" : d.exists ? "They appear after the next check of this account" : "They appear when you save the page"}</p>)}
    </div>
  );
}

export function FormFields({ ed, inline }: { ed: Editor; inline?: boolean }) {
  const p = ed.f.page;
  return (
    <div className="space-y-3">
      {!inline && <SwitchRow title="Ask for an email or phone" sub="People agree first. You find them under Contacts" on={p.form_on} onChange={(form_on) => ed.page({ form_on })} />}
      {p.form_on && <Field label="Words above the box"><input className={field} maxLength={80} value={p.form_title} onChange={(e) => ed.page({ form_title: e.target.value })} placeholder="Get in touch" /></Field>}
    </div>
  );
}

/** Which kind of button? The first question for a new one. */
export function PickKind({ onPick }: { onPick: (k: LinkKind) => void }) {
  return (
    <ul className="-my-2 divide-y divide-line">
      {(Object.keys(KINDS) as LinkKind[]).map((k) => { const I = KIND_ICON[k]; return <li key={k}><button type="button" className={rowCls} onClick={() => onPick(k)}><I className="size-5.5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden /><RowWords title={KINDS[k].word} sub={KINDS[k].about} /></button></li>; })}
    </ul>
  );
}

/** `inline`: stands in the list on a laptop, so a new button takes the cursor to its first empty box. */
export function ButtonFields({ ed, id, onGone, inline }: { ed: Editor; id: string; onGone: () => void; inline?: boolean }) {
  const i = ed.f.links.findIndex((l) => l.key === id), l = ed.f.links[i];
  if (!l) return null;
  const set = (k: Parameters<Editor["link"]>[1]) => ed.link(id, k), what = missing(l), first = inline && untouched(l);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Words on the button"><input className={field} autoFocus={first && l.kind === "link"} maxLength={60} value={l.title} onChange={(e) => set({ title: e.target.value })} placeholder={KINDS[l.kind].title || "Order the winter blend"} /></Field>
        {l.kind === "link" && <Field label="Opens this page"><input className={field} inputMode="url" value={l.url || ""} onChange={(e) => set({ url: e.target.value })} placeholder="yourshop.in/new" autoCapitalize="none" autoCorrect="off" /></Field>}
        {l.kind === "whatsapp" && <><Field label="WhatsApp number"><input className={field} autoFocus={first} inputMode="tel" value={l.phone || ""} onChange={(e) => set({ phone: e.target.value })} placeholder="98765 43210" /></Field><div className="md:col-span-2"><Field label="Their first message, if you like"><input className={field} maxLength={300} value={l.text || ""} onChange={(e) => set({ text: e.target.value })} placeholder="Hi, I want to order" /></Field></div></>}
        {l.kind === "upi" && <><Field label="UPI ID"><input className={field} autoFocus={first} value={l.vpa || ""} onChange={(e) => set({ vpa: e.target.value })} placeholder="shop@okaxis" autoCapitalize="none" autoCorrect="off" /></Field><Field label="Paid to"><input className={field} maxLength={60} value={l.name || ""} onChange={(e) => set({ name: e.target.value })} placeholder="Your shop name" /></Field><Field label="Amount in ₹, if it is always the same"><input className={field} inputMode="decimal" value={l.amount || ""} onChange={(e) => set({ amount: e.target.value })} placeholder="The buyer decides" /></Field></>}
      </div>
      {what && !untouched(l) && <p className="text-ui text-warn">{what}</p>}
      {(l.id != null || !what) && (
        <div className="flex items-center gap-2">
          {ed.f.links.length > 1 && <><button type="button" className={btn.secondary} disabled={!i} onClick={() => ed.move(id, -1)}><ArrowUp /><span><span className="sr-only">Move </span>Up</span></button><button type="button" className={btn.secondary} disabled={i === ed.f.links.length - 1} onClick={() => ed.move(id, 1)}><ArrowDown /><span><span className="sr-only">Move </span>Down</span></button></>}
          <button type="button" className={cn(btn.ghost, "-mr-3 ml-auto text-bad hover:text-bad")} onClick={() => { onGone(); ed.drop(id); }}><Trash2 />Remove</button>
        </div>
      )}
    </div>
  );
}
