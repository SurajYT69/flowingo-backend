"use client";
import { ChevronDown, X } from "lucide-react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const chip = (on: boolean) => cn(
  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-[background-color,border-color,color] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
  on ? "border-ink/80 bg-ink text-white" : "border-line-strong bg-white text-ink-2 hover:border-ink/30 hover:text-ink");

export function FilterChip({ label, value, options, onChange }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  const cur = options.find((o) => o.value === value);
  return (
    <span className="relative inline-flex">
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(chip(!!value), value && "pr-8")}>
          {cur ? cur.label : label}
          {!value && <ChevronDown className="size-3.5 opacity-60" aria-hidden />}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56 rounded-xl p-1.5 shadow-lg">
          <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(String(v))}>
            {options.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value} className="h-8 rounded-md text-[13px]">{o.label}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label={`Clear ${label}`}
          className="absolute right-1 top-1 grid size-6 place-items-center rounded-full text-white/70 hover:bg-white/15 hover:text-white">
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </span>
  );
}

export function MultiChip({ label, values, options, onChange }: {
  label: string; values: string[]; options: string[]; onChange: (v: string[]) => void;
}) {
  const on = values.length > 0;
  return (
    <span className="relative inline-flex">
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(chip(on), on && "pr-8")}>
          {on ? (values.length === 1 ? cap(values[0]) : `${label} · ${values.length}`) : label}
          {!on && <ChevronDown className="size-3.5 opacity-60" aria-hidden />}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-80 w-56 rounded-xl p-1.5 shadow-lg">
          {options.map((o) => (
            <DropdownMenuCheckboxItem key={o} checked={values.includes(o)} closeOnClick={false} className="h-8 rounded-md text-[13px]"
              onCheckedChange={(c) => onChange(c ? [...values, o] : values.filter((v) => v !== o))}>{cap(o)}</DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {on && (
        <button type="button" onClick={() => onChange([])} aria-label={`Clear ${label}`}
          className="absolute right-1 top-1 grid size-6 place-items-center rounded-full text-white/70 hover:bg-white/15 hover:text-white">
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </span>
  );
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
