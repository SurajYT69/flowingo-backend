"use client";
/* What happened to a post, and what people said about it, in words. */
import { useState } from "react";
import { ChevronDown, Send } from "lucide-react";
import { useKept } from "@/components/app/clients/pieces";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { plainError } from "@/lib/errors";
import { moment } from "@/lib/format";
import type { PlanComment } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { planApi, useRefreshPlan } from "./data";

export const byClient = (c: PlanComment) => c.author.startsWith("client");
export const whoOf = (c: PlanComment) => c.author_name || c.author.replace(/^client:?/, "") || (byClient(c) ? "Your client" : "Someone");
/** The newest thing the client wrote since the team last did something with the post. Home links here for it. */
export const news = (cs: PlanComment[] = []) => cs.slice(cs.findLastIndex((c) => !byClient(c) && c.author_name !== "Flowingo") + 1).findLast((c) => c.kind === "comment");
/** The log says "in_review -> changes: shorter first line". */
export const stepOf = (c: PlanComment) => { const m = c.kind === "status" ? c.body.match(/^\w+ -> (\w+)(?::\s*([\s\S]+))?/) : null; return m ? { to: m[1], note: (m[2] || "").trim() } : null; };

const DID: Record<string, string> = { idea: "set it back to draft", draft: "set it back to draft", in_review: "sent it for approval", approved: "approved it", posted: "marked it as posted", skipped: "skipped it" };
function say(c: PlanComment) {
  const s = stepOf(c), who = whoOf(c);
  if (!s) return c.body.startsWith("Content changed after approval") ? `${who} changed it after the OK, so it waits for an OK again` : `${who}: ${c.body}`;
  if (s.to === "changes") return `${who} asked for a change: “${s.note}”`;
  if (s.to === "posted" && s.note.startsWith("matched")) return "Flowingo found it on Instagram" + (s.note.includes("armed DM rule") ? " and switched on its auto-reply" : "");
  if (s.to === "approved" && byClient(c)) return `${who} said it looks good`;
  return `${who} ${DID[s.to] || "changed it"}`;
}

export function History({ id, comments, error, onRetry, start }: { id: number; comments?: PlanComment[]; error?: unknown; onRetry: () => void; start?: boolean }) {
  const [text, setText] = useKept("note_" + id); // typed and not sent: still there next time
  const [open, setOpen] = useState(!!start || !!text), [busy, setBusy] = useState(false);
  const refresh = useRefreshPlan();
  const list = comments || [], last = list[list.length - 1];
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await planApi.comment(id, text.trim()); setText(""); refresh(); } catch (x) { toast(plainError(x)); }
    setBusy(false);
  };
  return (
    <section className="border-t border-line pt-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-15 w-full items-center gap-3 rounded-lg py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">Comments and history</span><span className="block truncate text-ui text-muted-foreground">{last ? say(last) : "What your team and your client said"}</span></span>
        <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-ink transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="pb-1 pt-2">
          {error && !comments ? <ErrorNote bare what="the comments" error={error} onRetry={onRetry} /> : !comments ? <div role="status" aria-label="Loading" className="h-16 rounded-xl bg-soft" /> : (
            <ul className="space-y-3">
              {!list.length && <li className="text-ui text-muted-foreground">Nothing yet</li>}
              {list.map((c) => c.kind === "status" ? (
                <li key={c.id} className="flex items-baseline justify-between gap-3 text-ui text-muted-foreground"><span className="[overflow-wrap:anywhere]">{say(c)}</span><span className="shrink-0 text-caption tnum">{moment(c.created_at)}</span></li>
              ) : (
                <li key={c.id} className={cn("rounded-xl p-3.5", byClient(c) ? "bg-brand-soft" : "bg-soft")}>
                  <p className="flex items-baseline justify-between gap-3 text-ui"><span className="font-medium text-ink">{whoOf(c)}{byClient(c) && c.author_name && <span className="font-normal text-muted-foreground"> (your client)</span>}</span><span className="shrink-0 text-caption text-muted-foreground tnum">{moment(c.created_at)}</span></p>
                  <p className="mt-1 whitespace-pre-wrap text-body text-ink [overflow-wrap:anywhere]">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={send} className="mt-4 flex gap-2">
            <input className={cn(field, "min-w-0 flex-1")} aria-label="Comment for your team" placeholder="Write to your team" maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} />
            <button className={cn(btn.secondary, btn.tall, "px-4")} aria-label="Send the comment" disabled={busy || !text.trim()}><Send /></button>
          </form>
        </div>
      )}
    </section>
  );
}
