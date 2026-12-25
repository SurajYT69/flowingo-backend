"use client";
/* Sending a link to a person outside Flowingo. WhatsApp opens with the words ready; the customer picks the chat and presses send. Flowingo sends nothing. */
import { useState } from "react";
import { Check, Copy, Send } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { plainError } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** With a number the chat with that person opens, without one WhatsApp asks whom to send it to. Ten digits are an Indian number. */
export const whatsapp = (text: string, phone?: string | null) => `https://wa.me/${(phone || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}?text=` + encodeURIComponent(text);

/** The words are ready: a plain link. Works everywhere, also in browsers that block new tabs. */
export function WhatsAppLink({ text, phone, onClick, className, children = "Send on WhatsApp" }: { text: string; phone?: string | null; onClick?: () => void; className?: string; children?: React.ReactNode }) {
  return <a href={whatsapp(text, phone)} target="_blank" rel="noreferrer" onClick={onClick} className={cn(btn.primary, className)}><Send aria-hidden />{children}</a>;
}

/** The link still has to be made first. Phones only allow a new tab inside the tap itself, so the tab opens at once and gets its address when `make` is done. */
export function WhatsAppButton({ make, phone, disabled, className, children = "Send on WhatsApp" }: { make: () => Promise<string>; phone?: string | null; disabled?: boolean; className?: string; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    try { const url = whatsapp(await make(), phone); if (tab) tab.location.href = url; else location.href = url; }
    catch (e) { tab?.close(); toast(plainError(e)); }
    finally { setBusy(false); }
  };
  return <button type="button" disabled={disabled || busy} onClick={go} className={cn(btn.primary, className)}><Send aria-hidden />{busy ? "Getting the link" : children}</button>;
}

/** Some browsers inside other apps refuse the clipboard. Then the old way, and if that fails too, the words themselves to mark and copy. */
async function copy(text: string) {
  try { return await navigator.clipboard.writeText(text); } catch { /* not allowed here */ }
  const box = document.createElement("textarea");
  box.value = text; box.readOnly = true; box.style.cssText = "position:fixed;opacity:0";
  (document.querySelector("[role=dialog]") || document.body).append(box); // an open dialog holds the focus
  box.select();
  const ok = document.execCommand("copy");
  box.remove();
  if (!ok) await confirmAsk({ title: "Press and hold to copy", body: text, confirm: "Done", danger: false });
}

/** `text` may be a function that makes the link first. The button itself says when it is done. */
export function CopyButton({ text, label = "Copy link", done = "Copied", disabled, onCopied, className }: { text: string | (() => Promise<string>); label?: string; done?: string; disabled?: boolean; onCopied?: () => void; className?: string }) {
  const [state, setState] = useState<"" | "busy" | "ok">("");
  const go = async () => {
    setState("busy");
    try { await copy(typeof text === "string" ? text : await text()); setState("ok"); onCopied?.(); setTimeout(() => setState(""), 4000); }
    catch (e) { setState(""); toast(plainError(e)); }
  };
  return <button type="button" disabled={disabled || state === "busy"} onClick={go} className={cn(btn.secondary, className)}>{state === "ok" ? <Check aria-hidden /> : <Copy aria-hidden />}<span aria-live="polite">{state === "ok" ? done : label}</span></button>;
}
