"use client";
import { useState } from "react";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";

export function IgAvatar({ src, name, className }: { src?: string | null; name?: string; className?: string }) {
  const [bad, setBad] = useState(false);
  if (src && !bad) return <img src={img(src) || undefined} alt="" onError={() => setBad(true)} className={cn("size-6 rounded-full object-cover", className)} />;
  return <span className={cn("grid size-6 place-items-center rounded-full bg-surface-2 text-micro font-medium text-muted-foreground ring-1 ring-line", className)}>{(name || "?").slice(0, 1).toUpperCase()}</span>;
}
