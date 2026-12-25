"use client";
/* The filter buttons above the results. A dark button means the filter is on; "Any" at the top of its menu turns it off. */
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cap } from "@/lib/format";
import { cn } from "@/lib/utils";

/** `short`: for the button itself, where the row has to fit on a phone. */
export interface Option { value: string; label: string; short?: string }

export const chip = (on: boolean) => cn(
  "inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-body outline-none md:px-4 transition-colors focus-visible:ring-2 focus-visible:ring-ring",
  on ? "border-ink bg-ink text-white" : "border-line-strong bg-card text-ink-2 hover:bg-soft hover:text-ink");

/** One choice of a few. */
export function FilterChip({ label, any, value, options, onChange, hint }: { label: string; any: string; value: string; options: Option[]; onChange: (v: string) => void; hint?: string }) {
  const cur = options.find((o) => o.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={chip(!!cur)} aria-label={cur ? `${label}: ${cur.label}` : label}>{cur?.short || cur?.label || label}</DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(String(v))}>
          {[{ value: "", label: any }, ...options].map((o) => <DropdownMenuRadioItem key={o.value} value={o.value} closeOnClick>{o.label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
        {hint && <p className="border-t border-line px-3 pb-2 pt-2.5 text-caption text-muted-foreground">{hint}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Several choices at once. The menu stays open while you tick. */
export function MultiChip({ label, any, values, options, onChange }: { label: string; any: string; values: string[]; options: string[]; onChange: (v: string[]) => void }) {
  const on = values.length > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={chip(on)} aria-label={on ? `${label}: ${values.map(cap).join(", ")}` : label}>{!on ? label : values.length === 1 ? cap(values[0]) : `${cap(values[0])} and ${values.length - 1} more`}</DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-96 w-64">
        {on && <><DropdownMenuItem onClick={() => onChange([])}>{any}</DropdownMenuItem><DropdownMenuSeparator /></>}
        {options.map((o) => (
          <DropdownMenuCheckboxItem key={o} checked={values.includes(o)} closeOnClick={false} onCheckedChange={(c) => onChange(c ? [...values, o] : values.filter((v) => v !== o))}>{cap(o)}</DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
