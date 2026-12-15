"use client";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";

export function PromptDialog({ open, onOpenChange, title, description, label, placeholder, submit, onSubmit, extra }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; label: string; placeholder?: string;
  submit: string; onSubmit: (value: string, extra?: string) => void; extra?: { label: string; placeholder?: string };
}) {
  const [v, setV] = useState("");
  const [x, setX] = useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setV(""); setX(""); } }}>
      <DialogContent className="gap-0 rounded-2xl p-6 shadow-lg sm:max-w-[420px]">
        <DialogTitle className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</DialogTitle>
        {description && <DialogDescription className="mt-1 text-[13px] text-muted-foreground">{description}</DialogDescription>}
        <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!v.trim()) return; onSubmit(v.trim(), x.trim()); onOpenChange(false); setV(""); setX(""); }}>
          <label className="block"><span className="mb-1.5 block text-[12px] text-muted-foreground">{label}</span>
            <input autoFocus className={field} value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} required /></label>
          {extra && <label className="block"><span className="mb-1.5 block text-[12px] text-muted-foreground">{extra.label}</span>
            <input className={field} value={x} onChange={(e) => setX(e.target.value)} placeholder={extra.placeholder} /></label>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)}>Cancel</button>
            <button type="submit" className={btn.primary}>{submit}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({ open, onOpenChange, title, body, confirm, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; body?: string; confirm: string; onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 rounded-2xl p-6 shadow-lg sm:max-w-[400px]" showCloseButton={false}>
        <DialogTitle className="text-[17px] font-semibold text-ink">{title}</DialogTitle>
        {body && <DialogDescription className="mt-1.5 text-[13px] text-muted-foreground">{body}</DialogDescription>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)}>Cancel</button>
          <button type="button" className={btn.primary + " bg-bad hover:bg-bad/90"} onClick={() => { onConfirm(); onOpenChange(false); }}>{confirm}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
