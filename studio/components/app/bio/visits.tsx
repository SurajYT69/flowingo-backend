"use client";
/* Who came, what they tapped, and who left an email or phone number. Counts are daily totals: Flowingo does not know who a visitor is. */
import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { btn, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { Segment } from "@/components/ui/tabs";
import { dayWord } from "@/lib/clients";
import { cap, compact } from "@/lib/format";
import { demoBio, demoLeads, useBio, useBioLeads, useBioMutations, type Lead } from "@/lib/pages";
import { cn } from "@/lib/utils";

const who = (l: Lead) => l.email || (l.phone?.length === 10 ? `+91 ${l.phone.slice(0, 5)} ${l.phone.slice(5)}` : "+" + l.phone);

export function Visits({ open, onClose, ig, demo, canEdit }: { open: boolean; onClose: () => void; ig?: string; demo: boolean; canEdit: boolean }) {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const q = useBio(ig, Number(days), open && !demo), leads = useBioLeads(ig, open && !demo), m = useBioMutations(ig);
  const d = demo ? demoBio : q.data, s = d?.stats, list = demo ? demoLeads : leads.data;
  const posts = Object.values(s?.posts || {}).reduce((a, b) => a + b, 0);
  const h2 = "text-title font-semibold tracking-[-0.015em] text-ink";
  return (
    <Sheet open={open} onClose={onClose} title="Visits and contacts">
      <Segment value={days} onChange={setDays} items={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
      {!d && q.isError ? <ErrorNote bare className="mt-4" what="your visits" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /> : (
        <>
          <dl className={cn("mt-4 grid grid-cols-3 overflow-hidden rounded-2xl ring-1 ring-line transition-opacity", q.isPlaceholderData && "opacity-60")}>
            {([["Visits", s?.views], ["Taps", s?.clicks], ["Contacts", s?.contacts]] as const).map(([k, v], i) => <div key={k} className={cn("p-3.5", i && "border-l border-line")}><dt className="text-ui text-muted-foreground">{k}</dt><dd className="mt-0.5 text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{v == null ? "–" : compact(v)}</dd></div>)}
          </dl>
          <p className="mt-2 text-caption text-muted-foreground">One person can visit more than once. Search robots and link previews are left out{s && s.views >= 20 ? `. ${Math.round((100 * s.clicks) / s.views)} taps for every 100 visits` : ""}</p>
        </>
      )}
      {d && s && (d.links.length > 0 || posts > 0) && (
        <section className="mt-7">
          <h2 className={h2}>What they tapped</h2>
          <ul className="mt-1.5 divide-y divide-line">
            {[...d.links].map((l) => ({ k: String(l.id), t: l.title, n: s.links[l.id!] || 0 })).concat(posts ? [{ k: "posts", t: "Latest posts", n: posts }] : []).sort((a, b) => b.n - a.n).map((x) => <li key={x.k} className="flex min-h-13 items-center justify-between gap-3 text-body"><span className="min-w-0 truncate text-ink">{x.t}</span><span className="shrink-0 text-ink-2 tnum">{compact(x.n)}</span></li>)}
          </ul>
        </section>
      )}
      <section className="mt-7">
        <h2 className={h2}>Contacts</h2>
        {!list ? (leads.isError ? <ErrorNote bare what="your contacts" error={leads.error} onRetry={() => leads.refetch()} retrying={leads.isFetching} /> : <div role="status" aria-label="Loading contacts" className="mt-3 h-24 rounded-xl bg-soft" />)
          : !list.length ? <p className="mt-1.5 text-body text-muted-foreground">{d?.page.form_on ? "Nobody has left an email or phone number yet" : "Turn on “Ask for an email or phone” and people can leave theirs here"}</p> : (
            <ul className="mt-1.5 divide-y divide-line">
              {list.map((l) => (
                <li key={l.id} className="flex min-h-15 items-center gap-2"><span className="min-w-0 flex-1"><span className="block truncate text-body text-ink">{who(l)}</span><span className="block text-ui text-muted-foreground">{cap(dayWord(l.captured_at))}</span></span>
                  {canEdit && !demo && <button type="button" className={btn.icon} aria-label={`Delete ${who(l)}`} onClick={async () => { if (await confirmAsk({ title: "Delete this contact?", body: "Do this when someone asks you to remove their details." })) m.dropLead.mutate(l.id); }}><Trash2 /></button>}</li>
              ))}
            </ul>
          )}
        {!!list?.length && !demo && <div className="mt-4"><a href="/api/automation/leads.csv" className={cn(btn.secondary, "max-sm:w-full")}><Download />Download all contacts</a><p className="mt-2 text-caption text-muted-foreground">A spreadsheet with everyone who left a contact, here and in messages</p></div>}
      </section>
    </Sheet>
  );
}
