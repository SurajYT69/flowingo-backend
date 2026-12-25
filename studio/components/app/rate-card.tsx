"use client";
/* What a creator usually costs: the blue card, the check of a price they quoted, and the prices for other posts.
   Everything here is our estimate from public numbers. The answer comes in words, with the range beside it. */
import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { KindPicker } from "@/components/app/creators/campaign-kind";
import { KINDS, kindWord } from "@/components/app/creators/campaign-words";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { costRange, inr, lakh, rate } from "@/lib/format";
import type { Creator, Kind, Quote } from "@/lib/types";
import { cn } from "@/lib/utils";

const range = (r: { low: number; high: number }) => `${inr(r.low)} to ${lakh(r.high)}`;

export function PriceCard({ c, onCheck }: { c: Creator; onCheck: () => void }) {
  const cost = c.metrics.cost;
  return (
    <section aria-label="Usual price" className="cobalt-hero flex flex-col justify-between gap-3 rounded-2xl px-5 py-4 md:p-6">
      <div>
        <p className="text-ui text-white/85">Usual price for one reel</p>
        <p className="mt-0.5 text-h1 font-semibold tracking-[-0.035em] tnum">{cost ? costRange(cost) : "No price yet"}</p>
        <p className="mt-0.5 text-ui text-white/85">{cost ? "Our estimate, before agency fee" : "There are too few posts to estimate one"}</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-ui text-white/85">Did they quote you a price?</span>
        <button type="button" onClick={onCheck} className={cn(btn.secondary, "border-0 text-brand-ink focus-visible:ring-white")}>Check it</button>
      </div>
    </section>
  );
}

/** The verdict in words, then how far off it is. */
function verdict(q: Quote) {
  const usual = `the usual ${range(q.range_inr)} for a ${kindWord(q.kind).toLowerCase()}`;
  if (q.verdict === "above") return { title: "Higher than usual", text: q.off_pct >= 200 ? `${Math.round(q.off_pct / 100 + 1)} times the top of ${usual}` : `${q.off_pct}% above ${usual}`, look: "bg-warn/10 text-warn" };
  if (q.verdict === "below") return { title: "Lower than usual", text: `${q.off_pct}% below ${usual}`, look: "bg-good/10 text-good" };
  return { title: "A usual price", text: `Inside ${usual}`, look: "bg-good/10 text-good" };
}

export function QuoteCheck({ c, open, onClose }: { c: Creator; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="gap-0 sm:max-w-[460px]"><Check c={c} /></DialogContent>
    </Dialog>
  );
}

function Check({ c }: { c: Creator }) {
  const id = useId(), [kind, setKind] = useState<Kind>("reel"), [fee, setFee] = useState(""), [tried, setTried] = useState(false);
  const check = useMutation({ mutationFn: () => api.quote(c.username, { fee: Number(fee), kind }), onError: (e) => toast(plainError(e)) });
  const ok = Number(fee) > 0, v = check.data && verdict(check.data);
  return (
    <form onSubmit={(e) => { e.preventDefault(); setTried(true); if (ok) check.mutate(); }}>
      <DialogTitle className="text-ink">Check their price</DialogTitle>
      <DialogDescription className="mt-1 text-ui">Compared with our estimate for @{c.username}</DialogDescription>
      <fieldset className="mt-5"><legend className="mb-1.5 text-ui font-medium text-ink-2">What is it for?</legend>
        <KindPicker name={id} value={kind} onChange={(k) => { setKind(k); check.reset(); }} /></fieldset>
      <label className="mt-4 block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Their price in ₹</span>
        <input type="number" min="1" inputMode="numeric" autoFocus className={field} value={fee} onChange={(e) => { setFee(e.target.value); check.reset(); }} placeholder="12000" aria-invalid={tried && !ok} aria-describedby={tried && !ok ? id + "e" : undefined} />
        {tried && !ok && <span id={id + "e"} role="alert" className="mt-1.5 block text-ui text-bad">Type the price they told you</span>}</label>
      <div aria-live="polite">
        {v && (
          <div className={cn("mt-4 rounded-xl px-4 py-3.5", v.look)}>
            <p className="text-title font-semibold tracking-[-0.015em]">{v.title}</p>
            <p className="mt-0.5 text-body text-ink-2">{v.text}</p>
            <p className="mt-1.5 text-ui text-ink-2">{check.data!.cost_per_view_inr != null ? `${rate(check.data!.cost_per_view_inr)} for each view they usually get` : "Instagram gives no views for this type, so there is no price for each view"}</p>
          </div>
        )}
      </div>
      <button className={cn(btn.primary, "mt-5 w-full")} disabled={check.isPending}>{check.isPending ? "Checking" : "Check"}</button>
    </form>
  );
}

/** The estimate explains itself in the server's words; these are ours. */
const because = (basis: string) => basis.replace(/median /gi, "usual ").replace(/tier rate$/, "the rate for this size").replace(/₹([\d,]+)\/1k views/g, "₹$1 for 1,000 views").replace(/tier-2\/3 city/g, "smaller city").replace(/tier minimum/g, "lowest price for this size").replace(/capped at tier rate-card/g, "highest price for this size");

export function OtherPrices({ c }: { c: Creator }) {
  const rates = c.rate_card.per_deliverable_inr;
  return (
    <>
      <dl className="divide-y divide-line">
        {KINDS.filter((k) => k.value !== "reel" && rates[k.value]).map((k) => (
          <div key={k.value} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-body text-ink-2">{k.label}</dt><dd className="text-body font-medium text-ink tnum">{range(rates[k.value])}</dd></div>
        ))}
      </dl>
      <p className="mt-2 text-ui text-muted-foreground">Our estimate, before agency fee. Using their post in your ads, or asking them not to work with others, costs extra</p>
      {c.rate_card.basis && <p className="mt-2 text-ui text-muted-foreground">Based on: {because(c.rate_card.basis)}</p>}
    </>
  );
}
