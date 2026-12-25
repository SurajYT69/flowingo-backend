"use client";
/* Boxes for the texts and buttons an auto-reply sends. */
import { useEffect, useId, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { isUrl } from "@/components/app/messages/url";
import { NAME } from "@/components/app/messages/words";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** The server's {username} reads as @name in the box. Both have the same meaning, only one of them makes sense to a shop owner. */
const show = (s: string) => s.replaceAll(NAME, "@name"), store = (s: string) => s.replace(/@name\b/g, NAME);
const bytes = (s: string) => new TextEncoder().encode(s).length;
const label = "block text-ui font-medium text-ink-2";

/** A message, with a button that puts the person's name in. `max` counts like Instagram does: Hindi letters take three. */
export function MessageField({ label: l, value, onChange, rows = 2, placeholder, max, onRemove }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; max?: number; onRemove?: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null), id = useId(), text = show(value), left = max ? max - bytes(value) : null;
  const insert = () => {
    const el = ref.current, a = el?.selectionStart ?? text.length, b = el?.selectionEnd ?? text.length, pad = a > 0 && !/\s/.test(text[a - 1]) ? " " : "";
    onChange(store(text.slice(0, a) + pad + "@name" + text.slice(b)));
    requestAnimationFrame(() => { const p = a + pad.length + 5; el?.focus(); el?.setSelectionRange(p, p); });
  };
  return (
    <div>
      <label htmlFor={id} className={label}>{l}</label>
      <div className="mt-1.5 rounded-lg border border-line-strong bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-brand/60 focus-within:shadow-[0_0_0_3px_rgb(27_54_209/.12)]">
        <textarea ref={ref} id={id} rows={rows} value={text} placeholder={placeholder} onChange={(e) => onChange(store(e.target.value))} style={{ minHeight: rows * 24 + 20 }} className="field-sizing-content block w-full resize-none bg-transparent px-3.5 pt-3 text-ink outline-none placeholder:text-faint" />
        <div className="flex min-h-11 items-center justify-between gap-2 px-1.5">
          <button type="button" onClick={insert} className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-ui font-medium text-brand-ink outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring"><Plus aria-hidden className="size-4" />Their name</button>
          <span className="flex items-center gap-1">
            {left != null && left < max! * 0.2 && <span className={cn("text-caption tnum", left < 0 ? "font-medium text-bad" : "text-muted-foreground")}>{left < 0 ? "Too long" : `${left} left`}</span>}
            {onRemove && <button type="button" className={btn.icon} aria-label={`Remove: ${l}`} onClick={onRemove}><Trash2 /></button>}
          </span>
        </div>
      </div>
    </div>
  );
}

/** The name on a button. Instagram cuts it after 20 letters. */
export function ButtonField({ label: l, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className={label}>
      <span className="flex items-baseline justify-between gap-3">{l}{value.length >= 14 && <span className="text-caption font-normal text-muted-foreground tnum">{20 - value.length} left</span>}</span>
      <input className={cn(field, "mt-1.5 font-normal")} value={value} maxLength={20} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A button that opens a link: its name and its address, with or without https:// */
export function LinkButton({ n, title, url, onChange, onRemove }: { n: number; title: string; url: string; onChange: (b: { title: string; url: string }) => void; onRemove: () => void }) {
  const bad = !!url.trim() && !isUrl(url);
  return (
    <div className="rounded-xl border border-line-strong p-3">
      <div className="flex items-end gap-1.5"><div className="min-w-0 flex-1"><ButtonField label={n > 1 ? `Name of button ${n}` : "Name of the button"} value={title} placeholder="Get the link" onChange={(v) => onChange({ title: v, url })} /></div><button type="button" className={cn(btn.icon, "size-13 md:size-12")} aria-label={`Remove button ${n}`} onClick={onRemove}><Trash2 /></button></div>
      <label className={cn(label, "mt-3")}>Link<input className={cn(field, "mt-1.5 font-normal", bad && "border-bad/60")} inputMode="url" autoCapitalize="none" aria-invalid={bad || undefined} value={url} placeholder="yoursite.com/page" onChange={(e) => onChange({ title, url: e.target.value })} /></label>
      {bad && <p className="mt-1.5 text-ui text-bad">Check the link</p>}
    </div>
  );
}

/** What people can tap in the message. Instagram buttons only open https links, so a link to pay by UPI goes into the message itself. */
export function AddButton({ room, onButton, onText }: { room: boolean; onButton: (b: { title: string; url: string }) => void; onText: (s: string) => void }) {
  const [form, setForm] = useState<"whatsapp" | "upi" | null>(null), row = useRef<HTMLDivElement>(null), last = useRef(form);
  // When the form closes, the focus goes back to the button that opened it.
  useEffect(() => { if (!form && last.current) row.current?.querySelector<HTMLElement>(`[data-k=${last.current}]`)?.focus(); last.current = form; }, [form]);
  const close = () => setForm(null);
  if (form) return <PayOrChat kind={form} onClose={close} onDone={(url) => { if (form === "whatsapp") onButton({ title: "Chat on WhatsApp", url }); else onText(url); close(); }} />;
  return (
    <div ref={row} className="flex flex-wrap gap-2">
      {room && <button type="button" className={btn.secondary} onClick={() => onButton({ title: "", url: "" })}><Plus />Link button</button>}
      {room && <button type="button" data-k="whatsapp" className={btn.secondary} onClick={() => setForm("whatsapp")}><Plus />WhatsApp</button>}
      <button type="button" data-k="upi" className={btn.secondary} onClick={() => setForm("upi")}><Plus />UPI payment</button>
    </div>
  );
}

function PayOrChat({ kind, onDone, onClose }: { kind: "whatsapp" | "upi"; onDone: (url: string) => void; onClose: () => void }) {
  const wa = kind === "whatsapp", [v, setV] = useState({ a: "", b: "", c: "" }), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = v.a.replace(/\D/g, "").length;
    if (wa ? digits < 10 || digits > 15 : !/^\S+@\S+$/.test(v.a.trim())) return setErr(wa ? "Check the number. It has 10 digits, or a country code in front" : "Check the UPI ID. It looks like name@bank");
    setBusy(true); setErr("");
    try {
      onDone((await call<{ url: string }>("/api/automation/button-url", { method: "POST", body: wa ? { kind, phone: v.a, text: v.b } : { kind, vpa: v.a.trim(), name: v.b, amount: v.c.replace(/[^\d.]/g, "") || null } })).url);
      toast(wa ? "WhatsApp button added" : "UPI link added to the message");
    } catch (x) { setErr(plainError(x)); setBusy(false); }
  };
  const input = (k: "a" | "b" | "c", l: string, placeholder: string, mode?: "tel" | "decimal") => <label className={label}>{l}<input className={cn(field, "mt-1.5 font-normal")} autoFocus={k === "a"} inputMode={mode} autoCapitalize={k === "a" ? "none" : undefined} value={v[k]} placeholder={placeholder} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setErr(""); }} /></label>;
  return (
    <form onSubmit={add} className="space-y-3 rounded-xl border border-line-strong p-3">
      {wa ? <>{input("a", "WhatsApp number", "98765 43210", "tel")}{input("b", "Their first message, optional", "Hi, I came from Instagram")}</>
        : <>{input("a", "UPI ID", "name@bank")}{input("b", "Name they see", "Your shop")}{input("c", "Amount in rupees, optional", "499", "decimal")}<p className="text-ui text-muted-foreground">It goes into the message as text. On some phones a UPI link cannot be tapped, so a button to a payment page works better</p></>}
      {err && <p role="alert" className="text-ui text-bad">{err}</p>}
      <div className="flex gap-2.5"><button type="button" className={cn(btn.secondary, btn.tall)} onClick={onClose}>Cancel</button><button type="submit" className={cn(btn.primary, "flex-1")} disabled={!v.a.trim() || busy}>{busy ? "Adding" : wa ? "Add button" : "Add to the message"}</button></div>
    </form>
  );
}
