"use client";
import { useState } from "react";
import { img } from "@/lib/api";
import { cn } from "@/lib/utils";

export function IgAvatar({ src, name, className }: { src?: string | null; name?: string; className?: string }) {
  const [bad, setBad] = useState(false);
  if (src && !bad) return <img src={img(src) || undefined} alt="" onError={() => setBad(true)} className={cn("size-6 rounded-full object-cover", className)} />;
  return <span className={cn("grid size-6 place-items-center rounded-full bg-[conic-gradient(from_200deg,#f58529,#dd2a7b,#8134af,#515bd4,#f58529)] text-micro font-semibold text-white", className)}>{(name || "?").slice(0, 1).toUpperCase()}</span>;
}
