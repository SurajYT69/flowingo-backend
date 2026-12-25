"use client";
/* Laptops and tablets: the parts of the page in one column, each opens in place, so the live page beside it stays in view. */
import { useState } from "react";
import { Reorder, useDragControls } from "motion/react";
import { ChevronUp, GripVertical, Pencil, Plus } from "lucide-react";
import { KINDS, MAX_BUTTONS, missing, target, type Draft, type Editor } from "./draft";
import { AddressField, ButtonFields, ColorFields, colorWord, FormFields, KIND_ICON, LookFields, PostsFields } from "./fields";
import { Fold, RowWords } from "@/components/app/clients/pieces";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { Switch } from "@/components/ui/switch";
import { compact } from "@/lib/format";
import type { BioData, LinkKind } from "@/lib/pages";
import { cn } from "@/lib/utils";

const card = "card-surface rounded-2xl px-5";

export function Desk({ ed, d, username, picture, host, live, demo, canEdit, open, setOpen }: { ed: Editor; d: BioData; username: string; picture: string | null; host: string; live: boolean; demo: boolean; canEdit: boolean; open: string; setOpen: (key: string) => void }) {
  const { page: p, links } = ed.f, [more, setMore] = useState<"" | "posts" | "form">("");
  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="flex min-h-19 items-center justify-between gap-3 border-b border-line">
          <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Buttons</h2>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger className={btn.secondary} disabled={links.length >= MAX_BUTTONS}><Plus />{links.length >= MAX_BUTTONS ? `${MAX_BUTTONS} is the most` : "Add a button"}</DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-78">
                {(Object.keys(KINDS) as LinkKind[]).map((k) => { const I = KIND_ICON[k]; return <DropdownMenuItem key={k} className="min-h-14" onClick={() => setOpen(ed.add(k))}><I className="size-5 text-brand" /><span><span className="block font-medium text-ink">{KINDS[k].word}</span><span className="block text-caption text-muted-foreground">{KINDS[k].about}</span></span></DropdownMenuItem>; })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {links.length ? (
          <Reorder.Group as="ul" axis="y" values={links.map((l) => l.key)} onReorder={ed.order} className="divide-y divide-line">
            {links.map((l) => <Row key={l.key} l={l} ed={ed} taps={d.stats && live && l.id != null ? d.stats.links[l.id] || 0 : null} canEdit={canEdit} many={links.length > 1} open={open === l.key} onToggle={() => setOpen(open === l.key ? "" : l.key)} />)}
          </Reorder.Group>
        ) : <p className="py-6 text-body text-muted-foreground">Add the first place people should go. The top button gets your colour</p>}
      </section>

      {canEdit && (
        <section className={cn(card, "divide-y divide-line")}>
          <Fold title="Name, photo and colour" sub={`${p.title || "@" + username}, ${colorWord(p.color)}${p.dark ? ", dark page" : ""}`}>
            <div className="space-y-6"><LookFields ed={ed} username={username} picture={picture} /><ColorFields ed={ed} /><AddressField ed={ed} host={host} live={live} /></div>
          </Fold>
          <div>
            <Toggle title="Show my latest posts" sub="9 newest, updated by itself" on={p.show_posts} onChange={(show_posts) => ed.page({ show_posts })} edit={d.posts.length ? "Give a post its own link" : undefined} open={more === "posts"} onEdit={() => setMore(more === "posts" ? "" : "posts")} />
            {p.show_posts && more === "posts" && <div className="pb-5"><PostsFields ed={ed} d={d} demo={demo} inline /></div>}
          </div>
          <div>
            <Toggle title="Ask for an email or phone" sub={p.form_on ? `“${p.form_title || "Get in touch"}”` : "A small form. People agree before they send"} on={p.form_on} onChange={(form_on) => { ed.page({ form_on }); if (form_on) setMore("form"); }} edit="Change the words above the box" open={more === "form"} onEdit={() => setMore(more === "form" ? "" : "form")} />
            {p.form_on && more === "form" && <div className="pb-5"><FormFields ed={ed} inline /></div>}
          </div>
        </section>
      )}
    </div>
  );
}

function Toggle({ title, sub, on, onChange, edit, open, onEdit }: { title: string; sub: string; on: boolean; onChange: (v: boolean) => void; edit?: string; open: boolean; onEdit: () => void }) {
  return (
    <div className="flex min-h-17 items-center gap-2 py-3">
      <RowWords title={title} sub={sub} />
      {on && edit && <button type="button" className={btn.icon} aria-label={edit} aria-expanded={open} onClick={onEdit}>{open ? <ChevronUp /> : <Pencil />}</button>}
      <Switch on={on} onChange={onChange} label={title} />
    </div>
  );
}

function Row({ l, ed, taps, canEdit, many, open, onToggle }: { l: Draft["links"][number]; ed: Editor; taps: number | null; canEdit: boolean; many: boolean; open: boolean; onToggle: () => void }) {
  const drag = useDragControls(), I = KIND_ICON[l.kind], need = missing(l), count = `${compact(taps)} ${taps === 1 ? "tap" : "taps"}`;
  return (
    <Reorder.Item as="li" value={l.key} dragListener={false} dragControls={drag} tabIndex={-1} className="bg-card">
      <div className="flex min-h-18 items-center gap-3 py-2.5">
        {canEdit && many && <span aria-hidden onPointerDown={(e) => drag.start(e)} className="-ml-2 grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted-foreground hover:bg-soft active:cursor-grabbing"><GripVertical className="size-5" /></span>}
        <I className="size-5.5 shrink-0 text-brand max-xl:hidden" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 flex-1"><span className="block truncate text-lead font-medium text-ink">{l.title || "No name yet"}</span><span className={cn("block truncate text-ui", need ? "text-warn" : "text-muted-foreground")}>{taps != null && !need && <span className="xl:hidden">{count}, </span>}{need || target(l)}</span></span>
        {taps != null && <span className="shrink-0 text-ui text-muted-foreground tnum max-xl:hidden">{count}</span>}
        {canEdit && <button type="button" className={btn.icon} aria-expanded={open} aria-label={`${open ? "Close" : "Change"} ${l.title || "this button"}`} onClick={onToggle}>{open ? <ChevronUp /> : <Pencil />}</button>}
      </div>
      {open && canEdit && <div className="pb-5 pt-1"><ButtonFields ed={ed} id={l.key} onGone={onToggle} inline /></div>}
    </Reorder.Item>
  );
}
