"use client";
/* The name and logo on top of the report. They are stored per account and also change on links that were sent before. */
import { useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { Field } from "./pieces";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import type { Brand, useReportMutations } from "@/lib/clients";
import { cn } from "@/lib/utils";

/** Shrink the logo in the browser first, so a large file never has to travel. */
async function logoData(f: File): Promise<string> {
  const im = await createImageBitmap(f), k = Math.min(1, 480 / im.width, 160 / im.height), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export function BrandForm({ brand, of, off, m }: { brand: Brand; of: string; off: boolean; m: ReturnType<typeof useReportMutations> }) {
  const [name, setName] = useState(brand.name);
  const pick = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-4">
      <form className="flex items-end gap-2.5" onSubmit={(e) => { e.preventDefault(); m.brand.mutate({ name }, { onSuccess: () => toast("Name saved") }); }}>
        <span className="min-w-0 flex-1"><Field label="Name on the report"><input className={field} placeholder="Your name or your agency" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} disabled={off} /></Field></span>
        <button type="submit" className={cn(btn.secondary, btn.tall)} disabled={off || m.brand.isPending || name.trim() === brand.name}>Save</button>
      </form>
      <div className="flex flex-wrap items-center gap-2.5">
        {brand.logo && <span className="grid h-13 w-28 shrink-0 place-items-center rounded-lg border border-line bg-white p-1.5"><img src={brand.logo} alt="Your logo" className="max-h-full max-w-full object-contain" /></span>}
        <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Logo file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { m.brand.mutate({ logo: await logoData(f) }, { onSuccess: () => toast("Logo saved") }); } catch { toast("That file is not a PNG, JPG or WebP picture"); } }} />
        <button type="button" className={btn.secondary} disabled={off || m.brand.isPending} onClick={() => pick.current?.click()}><ImageUp />{brand.logo ? "Replace the logo" : "Add a logo"}</button>
        {brand.logo && <button type="button" className={btn.ghost} disabled={off || m.brand.isPending} onClick={() => { const old = brand.logo; m.brand.mutate({ logo: null }, { onSuccess: () => toast("Logo removed", { undo: () => m.brand.mutate({ logo: old }) }) }); }}>Remove</button>}
      </div>
      <p className="text-ui text-muted-foreground">For reports of {of} only</p>
    </div>
  );
}
