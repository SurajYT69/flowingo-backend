"use client";
/* An auto-reply as the chat a person gets. Short by default: what they write, the first message, what they get.
   One tap shows every message: the reply under the comment, the step for followers, the question for a phone or email. */
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { BOT, buttonsOf, withName, type AutoReply } from "@/components/app/messages/words";
import { cn } from "@/lib/utils";

/** A message on the cobalt surface: theirs white on the left, ours glass on the right. The inbox draws its chats with the same one. */
export function Bubble({ out, children, buttons, className }: { out?: boolean; children: React.ReactNode; buttons?: string[]; className?: string }) {
  return (
    <div className={cn("w-fit max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-ui", out ? "ml-auto rounded-br-md bg-white/16 text-white" : "rounded-bl-md bg-white text-ink", className)}>
      {children}
      {!!buttons?.length && <span className="mt-2 flex flex-col gap-1.5">{buttons.map((b, i) => <span key={i} className={cn("rounded-[10px] px-3 py-1.5 text-center font-medium", out ? "bg-white/18" : "bg-soft")}>{b}</span>)}</span>}
    </div>
  );
}

export interface Shown { key: string; out: boolean; text: React.ReactNode; buttons?: string[]; note?: string; more?: boolean }
/** Every message in the order a person meets them. `more` = only in the long version. `ask` = this one is there to collect contacts, so the short version shows the question too. */
export function messagesOf(r: AutoReply, long = false, ask = false): Shown[] {
  const comment = r.trigger === "comment", word = r.keywords?.[0], out: Shown[] = [], asks = ask && !!r.ask_contact;
  const say = (s: string | null | undefined, own: string) => withName(s || own, comment ? undefined : null);
  const quiet = (s: string) => <span className="text-muted-foreground">{s}</span>;
  out.push({ key: "when", out: false, text: r.trigger === "story_mention" ? quiet("Mentions you in their story") : word || quiet(comment ? "Any comment" : r.trigger === "dm" ? "Any message" : "Any reply to your story") });
  const pub = comment && r.public_replies?.find((x) => x.trim());
  if (pub) out.push({ key: "public", out: true, text: say(pub, pub), note: "Under the comment, everyone can see it", more: true });
  if (comment && r.opener !== false) out.push({ key: "opener", out: true, text: say(r.opener_text, BOT.opener_text), buttons: [r.opener_button_text || BOT.opener_button_text], note: pub ? "In their inbox" : undefined, more: asks });
  if (r.follow_gate) out.push({ key: "gate", out: true, text: say(r.follow_gate_text, BOT.follow_gate_text), note: "Only if they do not follow you yet", more: true,
    buttons: [...(r.profile_button_text === "" ? [] : [r.profile_button_text || BOT.profile_button_text]), r.follow_button_text || BOT.follow_button_text] });
  if (r.ask_contact) {
    out.push({ key: "ask", out: true, text: say(r.ask_text, BOT.ask_text) + "\n\n" + (r.consent_text || BOT.consent_text), more: !asks });
    out.push({ key: "contact", out: false, text: "name@email.com", more: !asks });
  }
  // The server says thank you after a contact, in the same message.
  out.push({ key: "reward", out: true, text: ((long || asks) && r.ask_contact ? `${r.thanks_text || BOT.thanks_text}\n\n` : "") + withName(r.dm_text || "…", r.ask_contact || !comment ? null : undefined), buttons: buttonsOf(r).map((b) => b.title).filter(Boolean) });
  return out;
}

export function ReplyPreview({ rule, ask, className }: { rule: AutoReply; ask?: boolean; className?: string }) {
  const [all, setAll] = useState(false);
  const list = messagesOf(rule, all, ask), extra = list.some((m) => m.more);
  return (
    <div className={cn("relative", className)}>
      <ol aria-label="What people see" className="space-y-2.5">
        {list.filter((m) => all || !m.more).map((m) => (
          <li key={m.key}>
            {all && m.note && <p className="mb-1.5 mt-3 text-center text-caption text-white/85">{m.note}</p>}
            <Bubble out={m.out} buttons={m.buttons} className={m.key === "when" && extra ? "max-w-[calc(100%-150px)]" : undefined}>{m.text}</Bubble>
          </li>
        ))}
      </ol>
      {extra && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="absolute -right-2 top-0 inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-ui text-white/85 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70">
          {all ? "Show less" : "Show all"}<ChevronDown aria-hidden className={cn("size-4.5 transition-transform", all && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
