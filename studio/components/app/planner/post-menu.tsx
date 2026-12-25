"use client";
/* The quick menu of a post in a list or a week. The open post has the same entries, and more. */
import { CalendarDays, Copy, MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { useActs } from "./context";
import { nameOf } from "./words";

export function PostMenu({ x, className }: { x: PlanItem; className?: string }) {
  const acts = useActs();
  if (!acts) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`More for ${nameOf(x)}`} className={cn("group/menu grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
        <span className="grid size-8 place-items-center rounded-lg transition-colors group-hover/menu:bg-soft group-hover/menu:text-ink"><MoreHorizontal aria-hidden className="size-5" /></span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {x.status !== "posted" && <DropdownMenuItem onClick={() => acts.onMove(x)}><CalendarDays />Move to another day</DropdownMenuItem>}
        <DropdownMenuItem onClick={() => acts.onCopy(x)}><Copy />Duplicate</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
