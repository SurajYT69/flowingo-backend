"use client";
/* The money of a campaign: what is left, promised, agreed for the posts that are out, and what a payment comes to after TDS and GST.
   What was really paid is written down nowhere, so it is not shown. */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { call } from "@/lib/api";
import type { CampaignReport } from "@/lib/types";
import { cn } from "@/lib/utils";
import { exact, plural, rupees } from "./campaign-words";

/** "₹31K left", "₹5K over budget" or, without a budget, "₹29K promised". */
export function moneyWords(t: CampaignReport["totals"]) {
  if (t.budget == null) return { big: t.fee ? `${exact(t.fee)} promised` : "No fees yet", over: false };
  const over = (t.budget_left ?? 0) < 0;
  return { big: over ? `${exact(-t.budget_left!)} over budget` : `${exact(t.budget_left ?? 0)} left`, over };
}

export function MoneyCard({ r, canEdit, onBudget, onTax, className }: { r: CampaignReport; canEdit: boolean; onBudget: () => void; onTax: () => void; className?: string }) {
  const t = r.totals, m = moneyWords(t), live = r.deliverables.filter((d) => d.status === "posted"), bare = live.filter((d) => !d.fee).length;
  return (
    <section className={cn("card-surface rounded-2xl p-4 pb-2.5 md:grid md:grid-cols-2 md:gap-x-10 md:p-5 md:pb-5 xl:block xl:pb-3", className)} aria-labelledby="money-h">
      <div>
      <h2 id="money-h" className="text-title font-semibold tracking-[-0.015em] text-ink">Money</h2>
      <p className={cn("mt-1.5 text-kpi font-semibold tracking-[-0.03em] tnum", m.over ? "text-bad" : "text-ink")}>{m.big}</p>
      {t.budget != null && <>
        <p className="mt-0.5 text-ui text-muted-foreground tnum">{exact(t.fee)} of {exact(t.budget)} promised</p>
        <div aria-hidden className="mt-3.5 h-2 overflow-hidden rounded-full bg-soft"><div className={cn("h-full rounded-full", m.over ? "bg-bad" : "bg-brand")} style={{ width: `${t.budget ? Math.min(100, (t.fee / t.budget) * 100) : 100}%` }} /></div>
      </>}
      {t.budget == null && canEdit && <button type="button" onClick={onBudget} className="hit mt-1 text-ui font-medium text-brand outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">Set a budget to see what is left</button>}
      </div>
      <div className="md:flex md:flex-col md:justify-end xl:block">
      {live.length > 0 && (
        <dl className="mt-4 flex items-start justify-between gap-4 border-t border-line pt-3.5 text-body md:mt-0 md:border-t-0 md:pt-0 xl:mt-4 xl:border-t xl:pt-3.5">
          <dt className="min-w-0"><span className="block text-ink">Fees of live posts</span><span className="block text-ui text-muted-foreground">Agreed for what is already out. Flowingo does not know what you have paid{bare > 0 && `. ${plural(bare, "live post")} ${bare === 1 ? "has" : "have"} no fee yet`}</span></dt>
          <dd className="shrink-0 font-medium text-ink tnum">{rupees(t.fee_posted)}</dd>
        </dl>
      )}
      <div className="mt-3.5 flex min-h-11 items-center justify-between gap-3 border-t border-line pt-2.5">
        <span className="text-body text-ink">Tax and GST on a payment</span>
        <button type="button" className={cn(btn.ghost, "-mr-3 text-brand hover:text-brand")} onClick={onTax}>Work it out</button>
      </div>
      </div>
    </section>
  );
}

interface Payout { base_inr: number; tds_deducted_inr: number; gst_amount_inr: number; net_payable_inr: number }
const TDS = [{ value: "1", label: "1%", who: "A person" }, { value: "2", label: "2%", who: "A company" }, { value: "0", label: "None", who: "No TDS" }];

/** Moved here from Settings: you need it when you pay somebody. */
export function TaxSheet({ open, onClose, fees }: { open: boolean; onClose: () => void; fees: { name: string; fee: number }[] }) {
  const [fee, setFee] = useState(""), [tds, setTds] = useState("1"), [gst, setGst] = useState(false);
  const [was, setWas] = useState(open);
  if (open !== was) { setWas(open); if (open && !fee && fees.length) setFee(String(fees[0].fee)); }
  const [asked, setAsked] = useState(""); // wait until the typing stops
  useEffect(() => { const t = setTimeout(() => setAsked(fee), 350); return () => clearTimeout(t); }, [fee]);
  const amount = Number(asked), on = open && amount > 0;
  const q = useQuery({ queryKey: ["payout", amount, tds, gst], queryFn: () => call<Payout>("/api/influencers/invoice/calc", { method: "POST", body: { gross_inr: amount, tds_pct: Number(tds), gst_registered: gst } }), enabled: on, staleTime: Infinity, placeholderData: (p) => p, retry: false });
  const r = on ? q.data : undefined;
  return (
    <Sheet open={open} onClose={onClose} title="Tax and GST on a payment" sub="What you pay the creator, and what goes to the tax office">
      <div className="space-y-6">
        <div>
          <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Fee you agreed on, in ₹</span><input type="number" min="0" inputMode="numeric" className={field} value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          {fees.length > 0 && <div className="mt-2.5 flex flex-wrap gap-2">{fees.slice(0, 6).map((x, i) => <button key={i} type="button" aria-pressed={fee === String(x.fee)} onClick={() => setFee(String(x.fee))} className={cn("inline-flex h-11 max-w-full items-center gap-1.5 rounded-full border px-4 text-ui outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", fee === String(x.fee) ? "border-ink bg-ink text-white" : "border-line-strong bg-card text-ink-2 hover:bg-soft")}><span className="truncate">{x.name}</span><span className="tnum">{exact(x.fee)}</span></button>)}</div>}
        </div>
        <fieldset>
          <legend className="mb-1.5 text-ui font-medium text-ink-2">Who gets the money?</legend>
          <div className="grid grid-cols-3 gap-2">
            {TDS.map((x) => (
              <label key={x.value} className="flex min-h-15 cursor-pointer flex-col items-center justify-center rounded-lg border border-line-strong bg-card px-2 text-center transition-colors has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input type="radio" name="tds" className="sr-only" checked={tds === x.value} onChange={() => setTds(x.value)} /><span className="text-ui font-medium text-ink">{x.who}</span><span className="text-caption text-muted-foreground">{x.value === "0" ? "Below the limit" : `${x.label} TDS`}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center justify-between gap-3"><span><span className="block text-body text-ink">They charge GST</span><span className="block text-ui text-muted-foreground">18%, when they have a GST number</span></span><Switch label="They charge GST" on={gst} onChange={setGst} /></div>
        {q.isError && on ? <ErrorNote bare what="the calculation" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /> : (
          <dl aria-live="polite" className="divide-y divide-line rounded-xl border border-line px-4 text-body">
            {([["You pay them", r?.net_payable_inr, true], ["You keep back as TDS and pay to the tax office", r?.tds_deducted_inr], ...(gst ? [["GST in this payment", r?.gst_amount_inr]] : [])] as [string, number | undefined, boolean?][]).map(([k, v, big]) => (
              <div key={k} className="flex min-h-14 items-center justify-between gap-4 py-2.5"><dt className={big ? "font-medium text-ink" : "text-ink-2"}>{k}</dt><dd className={cn("shrink-0 tnum", big ? "text-title font-semibold text-ink" : "font-medium text-ink")}>{v == null ? "–" : rupees(v)}</dd></div>
            ))}
          </dl>
        )}
        <p className="text-ui text-muted-foreground">A guide, not tax advice. TDS follows section 194C: 1% for a person, 2% for a company. Ask your accountant before you pay</p>
      </div>
    </Sheet>
  );
}
