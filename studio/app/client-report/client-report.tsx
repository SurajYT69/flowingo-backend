"use client";
// Private monthly report: /client-report/?t=<token>. No login; the server decides whether the link still works.
import { useEffect, useState } from "react";
import { Download, LinkIcon, Loader2 } from "lucide-react";
import { Paper, ReportPaper } from "@/components/app/clients/report-paper";
import { btn, Empty } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { longDate, type PublicReport } from "@/lib/clients";

type State = { d?: PublicReport; gone?: string; failed?: boolean };

export function ClientReport() {
  const [s, setS] = useState<State>({}), [busy, setBusy] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("t") || "none";
    fetch(`/api/public/client-report/${encodeURIComponent(t)}`).then(async (r) => {
      const j = await r.json().catch(() => null);
      if (r.ok && j) setS({ d: j });
      // Only the server may say that a link is over. Everything else is a hiccup, and trying again helps.
      else setS(r.status === 404 && j?.error ? { gone: j.error } : { failed: true });
    }, () => setS({ failed: true }));
  }, [tries]);
  const { d } = s;
  async function download() {
    if (!d) return;
    setBusy(true);
    try { const m = await import("@/lib/sheet"); await m.saveSheet(m.reportSheet(d.report, d.note, d.brand)); }
    catch { toast("The PDF was not made. You can print this page instead"); }
    setBusy(false);
  }
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-[960px] px-4 py-4 md:py-9">
        {s.gone && <Empty className="mx-auto mt-[14vh] max-w-md" icon={LinkIcon} title="This report is not available">{s.gone}</Empty>}
        {s.failed && <Empty className="mx-auto mt-[14vh] max-w-md" icon={LinkIcon} title="The report did not load" action={<button type="button" className={btn.primary} onClick={() => { setS({}); setTries((n) => n + 1); }}>Try again</button>}>Your link is fine. Check your internet connection and try once more.</Empty>}
        {!d && !s.gone && !s.failed && <Paper><div role="status" aria-label="Loading the report" className="space-y-4"><div className="h-4 w-28 rounded bg-soft" /><div className="h-9 w-4/5 rounded-lg bg-soft" /><div className="h-4 w-full rounded bg-soft" /><div className="h-4 w-3/5 rounded bg-soft" /><div className="h-28 rounded-2xl bg-soft" /><div className="h-56 rounded-2xl bg-soft" /></div></Paper>}
        {d && (
          <>
            <div className="mb-3 flex justify-end md:mb-4 print:hidden"><button type="button" className={btn.secondary} onClick={download} disabled={busy}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}{busy ? "Making the PDF" : "Download PDF"}</button></div>
            <Paper><ReportPaper r={d.report} note={d.note} brand={d.brand} /></Paper>
            <footer className="mt-5 flex flex-wrap justify-between gap-x-6 gap-y-1 text-ui text-muted-foreground"><p>Numbers from Instagram, saved on {longDate(d.made_at)}. This link works until {longDate(d.expires_at)}</p><p>Made with Flowingo</p></footer>
          </>
        )}
      </div>
    </div>
  );
}
