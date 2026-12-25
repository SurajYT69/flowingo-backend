"use client";
/* The rows under a creator's numbers. A row opens right there (Fold), opens a panel (RowButton) or leads somewhere (RowLink). Same look, so the list reads as one. */
import Link from "next/link";
import { useId, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const row = "flex min-h-16 w-full items-center gap-3 rounded-lg py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring";
const Words = ({ title, sub }: { title: string; sub?: React.ReactNode }) => <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{title}</span>{sub && <span className="block text-ui text-muted-foreground">{sub}</span>}</span>;

export function Fold({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false), id = useId();
  return (
    <li>
      <button type="button" className={row} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><Words title={title} sub={sub} /><ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden /></button>
      {open && <div id={id} className="pb-5">{children}</div>}
    </li>
  );
}
const Next = () => <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />;
export const RowButton = ({ title, sub, onClick }: { title: string; sub?: React.ReactNode; onClick: () => void }) => <li><button type="button" className={row} onClick={onClick}><Words title={title} sub={sub} /><Next /></button></li>;
export const RowLink = ({ title, sub, href }: { title: string; sub?: React.ReactNode; href: string }) => <li><Link href={href} className={row}><Words title={title} sub={sub} /><Next /></Link></li>;

/** One number with its name and, under it, what it means or what is missing. */
export function Fact({ label, note, value, className }: { label: string; note?: React.ReactNode; value: React.ReactNode; className?: string }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2.5">
      <dt className="min-w-0"><span className="block text-body text-ink">{label}</span>{note && <span className="block text-ui text-muted-foreground">{note}</span>}</dt>
      <dd className={cn("shrink-0 text-lead font-medium text-ink tnum", className)}>{value}</dd>
    </div>
  );
}
