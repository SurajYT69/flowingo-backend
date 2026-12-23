"use client";
/* What this creator should cost, per format, and whether the fee they asked for fits. */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { Creator, Kind, Quote } from "@/lib/types";
import { cap, inr, lakh } from "@/lib/format";
import { cn } from "@/lib/utils";

const KINDS: Kind[] = ["reel", "carousel", "photo", "story"];

function verdict(q: Quote): { text: string; tone: string } {
  if (q.verdict === "above" && q.off_pct >= 200) return { text: `${Math.round(q.off_pct / 100 + 1)} times the top of our range`, tone: "text-down" };
  if (q.verdict === "above") return { text: `${q.off_pct}% above our range`, tone: "text-down" };
  if (q.verdict === "below") return { text: `${q.off_pct}% below our range`, tone: "text-up" };
  return { text: "Inside our range", tone: "text-ink" };
}

export function RateCardCard({ c }: { c: Creator }) {
  const [kind, setKind] = useState<Kind>("reel");
  const [fee, setFee] = useState("");
  const check = useMutation({ mutationFn: () => api.quote(c.username, { fee: Number(fee), kind }), onError: (e) => toast(e.message) });
  const q = check.data;
  const rates = c.rate_card.per_deliverable_inr;
  return (
    <Card title="Rate card" aside="Our estimate">
      <dl className="divide-y divide-line text-ui">
        {KINDS.filter((k) => rates[k]).map((k) => (
          <div key={k} className="flex items-baseline justify-between py-2 first:pt-0">
            <dt className="text-ink-2">{cap(k)}</dt><dd className="font-medium text-ink tnum">{inr(rates[k].low)}–{lakh(rates[k].high)}</dd>
          </div>
        ))}
      </dl>
      <form className="mt-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); if (Number(fee) > 0) check.mutate(); }}>
        <h3 className="text-ui font-medium text-ink">Check their quote</h3>
        <div className="mt-2 grid grid-cols-[108px_minmax(0,1fr)_auto] gap-2">
          <select aria-label="Format" value={kind} onChange={(e) => { setKind(e.target.value as Kind); check.reset(); }} className={cn(field, "h-9 px-2 text-ui")}>
            {KINDS.map((k) => <option key={k} value={k}>{cap(k)}</option>)}
          </select>
          <input aria-label="Quoted fee in rupees" type="number" min="1" inputMode="numeric" value={fee} onChange={(e) => { setFee(e.target.value); check.reset(); }} placeholder="Fee ₹" className={cn(field, "h-9 text-ui")} />
          <button className={btn.secondary} disabled={check.isPending || !(Number(fee) > 0)}>Check</button>
        </div>
        {q && (
          <p className="mt-3 text-ui text-muted-foreground" aria-live="polite">
            <span className={cn("block text-body font-medium", verdict(q).tone)}>{verdict(q).text}</span>
            {q.cost_per_view_inr != null ? `₹${q.cost_per_view_inr} per view at their median reel views` : "No public views for this format, so no cost per view"}
          </p>
        )}
      </form>
      <p className="mt-4 text-caption leading-5 text-muted-foreground">{c.rate_card.basis}. Before agency fee; usage rights, whitelisting and exclusivity cost extra.</p>
    </Card>
  );
}
