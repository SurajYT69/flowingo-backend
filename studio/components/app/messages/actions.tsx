"use client";
/* The three things behind the dots of an auto-reply: try it out, reply to older comments, delete. */
import { useState } from "react";
import { CircleCheck, CircleSlash } from "lucide-react";
import { SOFT_BAD } from "@/components/app/messages/hooks";
import { messagesOf } from "@/components/app/messages/preview";
import { whenWords, type AutoReply } from "@/components/app/messages/words";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { useRuleActions } from "@/lib/inbox";
import { compact } from "@/lib/format";
import type { RewindPreview } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** Type what somebody could write and see if it answers. The server checks the saved auto-reply; nothing is sent. */
export function TryOut({ rule, onClose }: { rule: AutoReply; onClose: () => void }) {
  const { test } = useRuleActions();
  const [text, setText] = useState("");
  const said = test.variables?.text, res = said === text.trim() ? test.data : undefined;
  const first = messagesOf(rule).find((m) => m.out && m.key !== "public");
  const what = rule.trigger === "comment" ? "comment" : rule.trigger === "dm" ? "message" : "reply";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-0">
        <DialogTitle>Try it out</DialogTitle>
        <DialogDescription className="mt-1 text-body">{whenWords(rule)}. Nothing is sent</DialogDescription>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (text.trim()) test.mutate({ id: rule.id, text: text.trim() }); }}>
          <label className="block text-ui font-medium text-ink-2">Type a {what}
            <span className="mt-1.5 flex gap-2.5">
              <input autoFocus className={field} value={text} onChange={(e) => setText(e.target.value)} placeholder={rule.keywords?.[0] ? `${rule.keywords[0]} please` : "Love this"} />
              <button type="submit" className={cn(btn.primary, btn.tall)} disabled={!text.trim() || test.isPending}>{test.isPending ? "Checking" : "Check"}</button>
            </span>
          </label>
        </form>
        <div aria-live="polite" className="mt-4 empty:mt-0">
          {res && (res.matches
            ? <div className="rounded-xl bg-good/10 p-3.5 text-body"><p className="flex items-center gap-2 font-medium text-good"><CircleCheck aria-hidden className="size-5 shrink-0" />It answers{rule.enabled ? "" : " once you turn it on"}</p>{first && <p className="mt-1.5 whitespace-pre-wrap text-ink-2">{first.text}</p>}</div>
            : <div className="rounded-xl bg-soft p-3.5 text-body"><p className="flex items-center gap-2 font-medium text-ink"><CircleSlash aria-hidden className="size-5 shrink-0" />No answer</p><p className="mt-1 text-ink-2">It waits for {rule.keywords.map((k) => `“${k}”`).join(" or ")}</p></div>)}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Comments of the last 7 days that got no message. First the count, then a person decides. */
export function OlderComments({ found, blocked, onFix, onClose }: { found: RewindPreview; blocked: boolean; onFix: () => void; onClose: () => void }) {
  const { older } = useRuleActions();
  const n = Math.min(found.runnable, 50);
  const send = () => older.mutate({ id: found.rule_id, dry_run: false }, { onSuccess: (r) => { toast(r.queued_now ? `${r.queued_now} ${r.queued_now === 1 ? "person gets" : "people get"} a message now` : "Nothing was sent. These comments were already handled once"); onClose(); } });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-0">
        <DialogTitle>Reply to older comments</DialogTitle>
        <DialogDescription className="mt-1 text-body">The last 7 days on {found.posts_scanned === 1 ? "1 post" : `${found.posts_scanned} posts`}{found.runnable > 50 && ". 50 people at a time"}</DialogDescription>
        <dl className="mt-4 divide-y divide-line border-y border-line text-body">
          {([["Comments", found.total_comments_7d], ["With the right word", found.matched], ["Already answered", found.already_sent], ["Can get a message now", found.runnable]] as const).map(([l, v]) => (
            <div key={l} className="flex items-center justify-between gap-3 py-2.5"><dt className="text-ink-2">{l}</dt><dd className="font-medium text-ink tnum">{compact(v)}</dd></div>
          ))}
        </dl>
        {found.sample.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-ui text-ink-2">{found.sample.map((s, i) => <li key={s.id || i} className="truncate"><span className="font-medium text-ink">{s.username ? "@" + s.username : "Someone"}</span> {s.text}</li>)}</ul>
        )}
        {blocked && <p className={cn("mt-4 rounded-xl p-3.5 text-ui text-ink-2", SOFT_BAD)}><span className="font-medium text-bad">Instagram is blocking your replies.</span> Turn on message access first, then nobody is missed</p>}
        <div className="mt-5 flex gap-2.5 [&>*]:flex-1">
          <button type="button" className={cn(btn.secondary, btn.tall)} onClick={onClose}>Close</button>
          {blocked ? <button type="button" className={btn.primary} onClick={onFix}>Show me how</button>
            : <button type="button" className={btn.primary} disabled={!n || older.isPending} onClick={send}>{older.isPending ? "Sending" : n ? `Send to ${n} ${n === 1 ? "person" : "people"}` : "Nobody to answer"}</button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
