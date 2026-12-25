"use client";
/* Phones: the page itself, and every part of it is a button that opens its settings. */
import { Reorder, useDragControls } from "motion/react";
import { GripVertical, Pencil, Plus } from "lucide-react";
import { MAX_BUTTONS, missing, type Draft, type Editor } from "./draft";
import { PagePhoto } from "./fields";
import { Thumb } from "@/components/ui/thumb";
import { compact } from "@/lib/format";
import { inkOn, type BioData } from "@/lib/pages";
import { cn } from "@/lib/utils";

/** "": closed. Anything else is a part of the page, or the key of one button as "b:<key>". */
export type Part = "" | "look" | "colour" | "address" | "posts" | "form" | "add" | `b:${string}`;

/* The colours of the public page (LIGHT and DARK in modules/bio.py). */
const PAPER = {
  light: { "--p-bg": "#FFFFFF", "--p-ink": "#0F1426", "--p-mute": "#535B73", "--p-warn": "#B45309", "--p-link": "#1B36D1", "--p-line": "rgb(15 20 38 / .14)", "--p-soft": "#F1F3F8" },
  dark: { "--p-bg": "#191B21", "--p-ink": "#F3F4F8", "--p-mute": "#A9AEBF", "--p-warn": "#F6B100", "--p-link": "#A9B6FF", "--p-line": "rgb(255 255 255 / .2)", "--p-soft": "#23252D" },
} as Record<string, React.CSSProperties>;
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const dashed = cn("flex min-h-13 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-(--p-line) px-4 text-body font-medium text-(--p-link)", focus);

export function PhonePage({ ed, d, username, picture, taps, canEdit, onPart }: { ed: Editor; d: BioData; username: string; picture: string | null; taps: Record<string, number> | null; canEdit: boolean; onPart: (p: Part) => void }) {
  const { page: p, links } = ed.f, name = p.title || "@" + username, posts = d.posts.slice(0, 3);
  return (
    <section aria-label="Your page" className="rounded-3xl bg-(--p-bg) p-5 text-(--p-ink) shadow-xs ring-1 ring-line" style={PAPER[p.dark ? "dark" : "light"]}>
      <Tap on={canEdit} label="Change your name, photo and text" onClick={() => onPart("look")} className="flex w-full items-center gap-3 rounded-xl text-left">
        <PagePhoto src={p.photo || picture} name={p.title || username} className="size-14" />
        <span className="min-w-0 flex-1"><span className="block truncate text-title font-semibold tracking-[-0.02em]">{name}</span><span className="line-clamp-2 whitespace-pre-line text-ui text-(--p-mute)">{p.bio.trim().replace(/\n{2,}/g, "\n") || (canEdit ? "Add a short text" : "")}</span></span>
        {canEdit && <Pencil className="size-4.5 shrink-0 text-(--p-mute)" aria-hidden />}
      </Tap>

      <Reorder.Group as="ul" axis="y" values={links.map((l) => l.key)} onReorder={ed.order} className="mt-4 space-y-2">
        {links.map((l, i) => <Row key={l.key} l={l} first={!i} color={p.color} taps={taps && l.id != null ? taps[l.id] || 0 : null} canEdit={canEdit} many={links.length > 1} onOpen={() => onPart(`b:${l.key}`)} />)}
      </Reorder.Group>
      {canEdit && links.length < MAX_BUTTONS && <button type="button" className={cn(dashed, links.length > 0 && "mt-2")} onClick={() => onPart("add")}><Plus className="size-5" aria-hidden />Add a button</button>}
      {!canEdit && !links.length && <p className="mt-4 text-ui text-(--p-mute)">There are no buttons yet</p>}

      {p.show_posts ? (
        <Tap on={canEdit} label="Change the latest posts" onClick={() => onPart("posts")} className="mt-4 block w-full rounded-xl text-left">
          <span className="block text-lead font-medium">Latest posts</span>
          <span className="mt-2 grid grid-cols-3 gap-1">{[0, 1, 2].map((i) => <Thumb key={i} src={posts[i]?.thumb} kind={["reel", "carousel", "photo"][i]} className="aspect-[8/7] w-full rounded-md bg-(--p-soft)" />)}</span>
          {!posts.length && <span className="mt-1.5 block text-ui text-(--p-mute)">Your newest posts stand here by themselves</span>}
        </Tap>
      ) : canEdit && <button type="button" className={cn(dashed, "mt-2")} onClick={() => onPart("posts")}><Plus className="size-5" aria-hidden />Show my latest posts</button>}

      {p.form_on ? (
        <Tap on={canEdit} label="Change the contact form" onClick={() => onPart("form")} className="mt-4 block w-full rounded-xl border border-(--p-line) p-3.5 text-left">
          <span className="block text-lead font-medium">{p.form_title || "Get in touch"}</span>
          <span className="mt-2 flex items-center gap-2 text-ui"><span className="min-w-0 flex-1 truncate rounded-lg border border-(--p-line) px-3 py-2 text-(--p-mute)">Email or phone number</span><span className="rounded-lg px-3.5 py-2 font-medium" style={{ background: p.color, color: inkOn(p.color) }}>Send</span></span>
        </Tap>
      ) : canEdit && <button type="button" className={cn(dashed, "mt-2")} onClick={() => onPart("form")}><Plus className="size-5" aria-hidden />Ask for an email or phone</button>}
    </section>
  );
}

/** A part of the page: a button for people who may change it, plain content for everyone else. */
function Tap({ on, label, onClick, className, children }: { on: boolean; label: string; onClick: () => void; className: string; children: React.ReactNode }) {
  return on ? <button type="button" onClick={onClick} className={cn(className, focus)}><span className="sr-only">{label}: </span>{children}</button> : <div className={className}>{children}</div>;
}

function Row({ l, first, color, taps, canEdit, many, onOpen }: { l: Draft["links"][number]; first: boolean; color: string; taps: number | null; canEdit: boolean; many: boolean; onOpen: () => void }) {
  const drag = useDragControls(), need = missing(l), title = l.title || "No name yet";
  const words = <><span className="line-clamp-2 min-w-0 flex-1 text-body">{title}</span><span className={cn("shrink-0 text-caption tnum", !first && "text-(--p-mute)")}>{need && canEdit ? <span className={cn("font-medium", !first && "text-(--p-warn)")}>{need.replace(/,.*$/, "")}</span> : taps != null && `${compact(taps)} ${taps === 1 ? "tap" : "taps"}`}</span></>;
  return (
    <Reorder.Item as="li" value={l.key} dragListener={false} dragControls={drag} tabIndex={-1} className={cn("flex min-h-13 items-stretch rounded-xl", !first && "border border-(--p-line) bg-(--p-bg)")} style={first ? { background: color, color: inkOn(color) } : undefined}>
      {canEdit && many && <span aria-hidden onPointerDown={(e) => drag.start(e)} className="grid w-10 shrink-0 cursor-grab touch-none place-items-center active:cursor-grabbing"><GripVertical className="size-4.5" /></span>}
      {canEdit ? <button type="button" onClick={onOpen} className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2 pr-3.5 text-left", !many && "pl-3.5", focus)}><span className="sr-only">Change the button: </span>{words}</button>
        : <span className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-2">{words}</span>}
    </Reorder.Item>
  );
}
