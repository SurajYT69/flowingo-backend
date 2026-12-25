// Auto-replies and their problems in plain sentences: "Someone comments “link”", "Sends your winter menu". One place, so every screen says the same.
import { plainError } from "@/lib/errors";
import type { HealthError, Rule } from "@/lib/v2";

/** What the server really stores: the button names and the smaller texts come with it too. */
export type AutoReply = Rule & Partial<Record<"opener_button_text" | "follow_button_text" | "profile_button_text" | "not_following_text" | "thanks_text" | "consent_text", string | null>>;

/** Texts the server sends when one is left as it is (modules/automation.py). Unchanged texts are saved as null, so the server's own stay. */
export const BOT = {
  opener_text: "Hey {username}! Tap the button below and I will send it right away.",
  opener_button_text: "Send it",
  follow_gate_text: "You are one step away {username}! This is for followers only. Follow the account, then tap the button below.",
  not_following_text: "We cannot see your follow yet. Follow the account, then tap the button again.",
  follow_button_text: "I am following",
  profile_button_text: "Visit profile",
  ask_text: "Reply with your email or phone number and I will send the link.",
  consent_text: 'Your email or phone is used only for this offer. Reply "delete" anytime to remove it.',
  thanks_text: "Thank you! Here is your link.",
};
export const NAME = "{username}";
/** Instagram writes the person's @name in. When it does not know the name, the bot leaves it out (automation.fill). */
export const withName = (s: string, who: string | null = "@riya.cooks") => (who ? s.replaceAll(NAME, who) : s.replace(/\s*\{username\}/g, ""));
export const buttonsOf = (r: Pick<Rule, "buttons">) => { try { return typeof r.buttons === "string" ? (JSON.parse(r.buttons || "[]") as { title: string; url: string }[]) : r.buttons || []; } catch { return []; } };

export const quote = (s: string) => `“${s}”`;
/** “link” · “link” or “recipe” · “price”, “rate” or 2 more */
const words = (ks: string[]) => { const w = ks.map((k) => k.trim()).filter(Boolean); return w.length <= 2 ? w.map(quote).join(" or ") : `${w.slice(0, 2).map(quote).join(", ")} or ${w.length - 2} more`; };

export function whenWords(r: Pick<Rule, "trigger" | "keywords">) {
  const w = words(r.keywords || []);
  if (r.trigger === "story_mention") return "Someone mentions you in a story";
  if (r.trigger === "story_reply") return w ? `Someone replies ${w} to a story` : "Someone replies to a story";
  if (r.trigger === "dm") return w ? `Someone writes ${w}` : "Someone writes to you";
  return w ? `Someone comments ${w}` : "Someone writes any comment";
}
export function whereWords(r: Pick<Rule, "trigger" | "media_ids" | "next_post_since">) {
  if (r.trigger === "dm") return "In your inbox";
  if (r.trigger === "story_reply") return "On any story";
  if (r.trigger === "story_mention") return "In their story";
  return r.next_post_since ? "On your next post" : r.media_ids?.length ? `On ${r.media_ids.length} ${r.media_ids.length === 1 ? "post" : "posts"}` : "On any post";
}
/** What it sends. Most texts start with "Here is …", so the thing itself can be named. Anything else is quoted. */
/** Letters still free in the last message. With a button Instagram takes 640 letters, without one 1,000 bytes (Hindi letters take three). `before` is what the server puts in front of it. */
export function lettersLeft(text: string, button: boolean, before?: string | null) {
  const all = (before ? before + "\n\n" : "") + text;
  return button ? 640 - [...all].length : 1000 - new TextEncoder().encode(all).length;
}

export function sendsWords(r: Pick<AutoReply, "dm_text" | "ask_contact" | "thanks_text">) {
  const text = withName([r.ask_contact && r.thanks_text, r.dm_text].filter(Boolean).join(" "), null).trim();
  const thing = /(?:^|[.!?,]\s+)here(?:['’]s| is| are) ([^.!?\n]{2,})/i.exec(text)?.[1].split(/\s*https?:/)[0].trim();
  if (thing) return "Sends " + thing.replace(/^your\b/i, "the").replace(/\bour\b/gi, "your").replace(/\bfor you\b/gi, "for them");
  return text ? "Sends " + quote(text) : "Sends nothing yet";
}
/** One auto-reply among others, in as many words as it takes: its sentence, what it sends, where it answers, and only then its own name. */
export function tellApart(r: Rule, all: Rule[], order: ((x: Rule) => string)[] = [whenWords, sendsWords, whereWords]) {
  let twins = all.filter((x) => x.id !== r.id);
  const said: string[] = [];
  for (const f of order) { said.push(f(r)); twins = twins.filter((x) => f(x) === f(r)); if (!twins.length) return said.join(". "); }
  return `${said.join(". ")}. ${quote(r.name)}`;
}
/** The server's note about two auto-replies on the same word, without its numbers. */
export const warningWords = (w: string) => w.replace(/^(.*) \(rule \d+\) answers/, (_, n) => `${quote(n)} answers`).replace("older rule replies", "older one replies").replace("this rule answers", "this one answers");

/** Delivery problems: what happened, what to do. The code stays in the technical detail. */
const PROBLEM: Record<string, [string, string]> = {
  permission: ["Instagram did not let a message out", "Turn on message access in the Instagram app"],
  block: ["Instagram paused messages from this account", "It usually opens again after a day or two. The Instagram app says more under Settings, Account status"],
  rate_limit: ["Too many messages in one hour", "The rest goes out by itself"],
  recipient: ["A person could not be reached", "Nothing to do. They closed the chat or do not take messages"],
  comment: ["A comment could not be answered", "Nothing to do. It was deleted, older than 7 days or already answered"],
  routing: ["Another app answers your chats", "In Meta Business Suite open Inbox settings, then Conversation routing, and put Flowingo first"],
  window: ["The 24 hours to reply were over", "Nothing to do. They have to write again first"],
  auth: ["Instagram signed Flowingo out", "Connect the account again in Settings"],
  unsure: ["Instagram did not confirm a message", "It may have arrived. Look in the chat before you send it again"],
  off: ["The auto-reply was turned off before it went out", "Nothing to do"],
  stopped: ["They asked for no more messages", "Nothing to do"],
};
export const kindOf = (e: HealthError) => (e.category === "permissions" ? "permission" : e.category);
export const problemWords = (e: HealthError): [string, string] => PROBLEM[kindOf(e)] || [plainError(new Error(e.reason)).replace(/\.$/, ""), "If it keeps happening, send the technical detail below to support"];

/** The server names the reason in a sentence (automation.ERROR_MAP, inbox.why_not). This finds which one it is. */
const REASON: [RegExp, keyof typeof PROBLEM][] = [
  [/did not confirm/i, "unsure"], [/turned off before/i, "off"], [/wrote stop/i, "stopped"],
  [/disabled access|permissions? (?:setting|error)/i, "permission"], [/token expired|not connected|disconnected/i, "auth"], [/temporarily blocked|paused messaging/i, "block"], [/hourly message limit|rate limit|limiting messages/i, "rate_limit"],
  [/another app/i, "routing"], [/unavailable|has blocked messages|archived|does not exist/i, "recipient"], [/private reply/i, "comment"], [/24.hour/i, "window"],
];
const rawOf = (x: unknown) => (x instanceof Error ? x.message : String(x || ""));
const reasonOf = (x: unknown) => REASON.find(([re]) => re.test(rawOf(x)))?.[1];
const plain = (x: unknown) => plainError(x instanceof Error ? x : new Error(rawOf(x))).replace(/ Your message was not sent\.$/, "").replace(/\.$/, "");
/** One line for a message in the log that did not go out. */
export const whyWords = (reason?: string | null) => { const k = reasonOf(reason); return k ? PROBLEM[k][0] : reason ? plain(reason) : "Instagram gave no reason"; };

const ANSWER: Partial<Record<keyof typeof PROBLEM, { text: string; fix?: "access" | "connect" }>> = {
  permission: { text: "Instagram did not let it out, because message access is off. Turn it on, then press Send again", fix: "access" },
  auth: { text: "Instagram has signed Flowingo out. Connect the account again, then press Send", fix: "connect" },
  block: { text: "Instagram has paused messages from this account. It usually opens again after a day or two" },
  rate_limit: { text: "You have sent a lot in the last hour. Try again in a few minutes" },
  routing: { text: PROBLEM.routing.join(". ") },
  recipient: { text: "This person cannot get messages from you right now" },
  window: { text: "The 24 hours to reply are over. You can answer when they write again" },
};
/** Why a typed answer did not go out: what happened, what to do, and where the fix is. */
export const notSent = (x: unknown): { text: string; fix?: "access" | "connect" } => ANSWER[reasonOf(x) || ""] || { text: plain(x) };
