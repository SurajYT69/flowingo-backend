"use client";
/* The day a post goes out: its text for the clipboard, and the way to Instagram. Flowingo does not post by itself. */
import { ExternalLink } from "lucide-react";
import { CopyButton } from "@/components/app/share";
import { btn } from "@/components/ui/kit";
import { istDay } from "@/lib/format";
import { stripDm, type PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";

const MOST = 2200; // Instagram's limit for a caption
export const isDue = (x: Pick<PlanItem, "status" | "date">) => x.status === "approved" && x.date <= istDay();

/** Caption, call to action, hashtags. A part that already stands in the caption is not added twice. */
export function postText(x: Pick<PlanItem, "caption" | "cta" | "hashtags">) {
  const caption = stripDm(x.caption || "").trim();
  return [caption, ...[x.cta, x.hashtags].map((s) => (s || "").trim()).filter((s) => s && !caption.includes(s))].filter(Boolean).join("\n\n");
}

export function PostingDay({ x, className }: { x: Pick<PlanItem, "caption" | "cta" | "hashtags">; className?: string }) {
  const text = postText(x), n = Array.from(text).length;
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        {text && <CopyButton text={text} label="Copy text" />}
        <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" className={cn(btn.secondary)}><ExternalLink aria-hidden />Open Instagram</a>
      </div>
      {n > MOST && <p role="status" className="mt-2 text-ui font-medium text-warn">The text has {n.toLocaleString("en-IN")} characters. Instagram takes {MOST.toLocaleString("en-IN")}, so shorten it first</p>}
      {!text && <p className="mt-2 text-ui text-muted-foreground">This post has no text to copy yet</p>}
    </div>
  );
}
