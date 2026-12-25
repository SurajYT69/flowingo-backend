"use client";
/* What to fix, most useful first. Every point ends in a button that does something. */
import Link from "next/link";
import { CalendarPlus, ChartColumn, Link as LinkIcon, Pencil, Sparkles } from "lucide-react";
import { CopyButton } from "@/components/app/share";
import { Badge } from "@/components/ui/badge";
import { btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Act, Point } from "./points";

/** A copy button that may hold a long text: it wraps instead of running off a small phone. */
const LONG = "h-auto min-h-11 max-w-full whitespace-normal py-2 text-left";

interface Whose { own: boolean; /** The account is connected here, so its Link in bio and planner can be opened. */ ig?: string; canEdit: boolean; onBio: () => void }
function Action({ a, send, own, ig, canEdit, onBio }: Whose & { a: Act | null; send: string }) {
  const tip = !own && <CopyButton text={send} label="Copy this point" onCopied={() => toast("Copied. Paste it in a message to them")} />;
  if (!a) return tip || null;
  if (a.do === "name") return <CopyButton text={a.text} label={`Copy “${a.text}”`} className={LONG} onCopied={() => toast(own ? "Copied. Open Instagram, tap Edit profile, then Name, and paste it" : "Copied. Send it to them")} />;
  if (a.do === "tags") return <CopyButton text={a.text} label={own ? "Copy the 5 you use most" : "Copy the 5 they use most"} className={LONG} onCopied={() => toast("Copied. Paste them under the next post")} />;
  if (a.do === "bio") return <button type="button" className={btn.secondary} onClick={onBio}><Sparkles aria-hidden />Help me write it</button>;
  if (a.do === "instagram") return own ? <a href="https://www.instagram.com/accounts/edit/" target="_blank" rel="noreferrer" className={btn.secondary}><Pencil aria-hidden />Change it on Instagram</a> : tip || null;
  if (!("href" in a) || (!own && !ig)) return tip || null;
  if (!canEdit && a.do !== "posts") return null;
  const [Icon, label] = a.do === "link" ? [LinkIcon, own ? "Make your Link in bio" : "Make their Link in bio"] : a.do === "plan" ? [CalendarPlus, "Plan a post"] : [ChartColumn, own ? "See your best posts" : "See their best posts"];
  return <Link href={own ? a.href : `${a.href}${a.href.includes("?") ? "&" : "?"}ig=${ig}`} className={btn.secondary}><Icon aria-hidden />{label}</Link>;
}

/** How many points are on screen before "Show more", on a phone and on a laptop. */
export const PHONE = 3, WIDE = 6;

export function PointList({ points, fresh, all, acts = true, ...whose }: Whose & { points: Point[]; fresh?: string[]; all: boolean; acts?: boolean }) {
  return (
    <ol className="space-y-2.5 md:space-y-3">
      {points.map((p, i) => (
        <li key={p.key} className={cn("card-surface rounded-2xl px-4 py-3.5 md:flex md:items-center md:justify-between md:gap-6 md:px-5 md:py-4", !all && i >= PHONE && "max-md:hidden", !all && i >= WIDE && "md:hidden")}>
          <div className="flex min-w-0 gap-3">
            <span aria-hidden className={cn("mt-2 size-2 shrink-0 rounded-full", p.urgent ? "bg-bad" : "bg-warn")} />
            <div className="min-w-0">
              <h3 className="break-words text-lead font-medium text-ink">{p.urgent && <span className="sr-only">Matters most: </span>}{p.title}{fresh?.includes(p.text) && <Badge tone="brand" className="ml-2 h-6 align-middle">New</Badge>}</h3>
              {p.why && <p className="mt-0.5 break-words text-ui text-muted-foreground">{p.why}</p>}
            </div>
          </div>
          {acts && <div className="ml-5 mt-2.5 flex shrink-0 empty:hidden md:ml-0 md:mt-0 md:max-w-[46%]"><Action a={p.act} send={p.send} {...whose} /></div>}
        </li>
      ))}
    </ol>
  );
}
