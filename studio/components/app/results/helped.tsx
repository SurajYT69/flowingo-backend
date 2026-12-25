"use client";
/* Why it went that way, and the one thing to do next. */
import Link from "next/link";
import { CalendarPlus, ChevronRight, CircleDashed, Clapperboard, GalleryHorizontal, Image as Picture, Star, UserPlus, Users } from "lucide-react";
import { btn, Card } from "@/components/ui/kit";
import type { Post } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { LIMITS, type Fact, type Tip } from "./insight";

const TYPES: Record<string, React.ElementType> = { Reels: Clapperboard, Carousels: GalleryHorizontal, Stories: CircleDashed, Followers: Users };
const iconOf = (f: Fact) => TYPES[f.type || ""] || { best: Star, people: UserPlus, type: Picture }[f.kind];
const row = "flex min-h-10 w-full items-center gap-3 py-1 text-left text-ui text-ink md:min-h-11 xl:text-body";

/** `waiting`: the posts are still loading, so a fact about them may follow. */
export function Helped({ facts, waiting, onOpen }: { facts: Fact[]; waiting: boolean; onOpen: (p: Post) => void }) {
  return (
    <Card className="rounded-2xl">
      <h2 className="text-title font-semibold tracking-[-0.02em] text-ink">What helped</h2>
      {facts.length || waiting ? (
        <ul className="mt-1 md:mt-1.5">
          {facts.map((f) => {
            const Icon = iconOf(f), inner = <><Icon className="size-5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden /><span className="min-w-0 flex-1">{f.text}</span></>, post = f.post;
            return <li key={f.kind}>{post ? <button type="button" onClick={() => onOpen(post)} className={cn(row, "min-h-11 rounded-lg outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-ring")}>{inner}<ChevronRight className="size-5 shrink-0 text-faint" aria-hidden /></button> : <span className={row}>{inner}</span>}</li>;
          })}
          {waiting && <li className={row}><span className="h-5 w-3/5 rounded bg-soft" /></li>}
        </ul>
      ) : <p className="mt-1.5 text-ui text-muted-foreground">Too early to say. It takes {LIMITS.posts} posts and {LIMITS.views} views in this time</p>}
    </Card>
  );
}

export function Next({ tip, canEdit }: { tip: Tip; canEdit: boolean }) {
  return (
    <Card className="flex items-center justify-between gap-3 rounded-2xl md:block">
      <div className="min-w-0">
        <h2 className="sr-only font-semibold tracking-[-0.02em] text-ink md:not-sr-only md:text-title">What to do next</h2>
        <p className="text-balance text-lead font-medium text-ink md:mt-1.5">{tip.title}</p>
        <p className="text-ui text-muted-foreground">{tip.why}</p>
      </div>
      {canEdit && <Link href={tip.href} aria-label="Plan a post" className={cn(btn.primary, btn.sm, "md:mt-3.5")}><CalendarPlus className="hidden md:block" aria-hidden /><span>Plan<span className="hidden md:inline"> a post</span></span></Link>}
    </Card>
  );
}
