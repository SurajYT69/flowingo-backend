"use client";
// Private client report: /client-report/?t=<token>. No login; the server decides whether the link still works.
import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Paper, ReportPaper } from "@/components/app/report-paper";
import { btn } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { longDate, type PublicReport } from "@/lib/clients";

export function ClientReport() {
  const [d, setD] = useState<PublicReport | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("t") || "";
    fetch(`/api/public/client-report/${encodeURIComponent(t || "none")}`)
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "This link does not work. Ask for a new one."); setD(j); })
      .catch((e: Error) => setErr(e.message));
  }, []);
  async function download() {
    if (!d) return;
    setBusy(true);
    try { const s = await import("@/lib/sheet"); await s.saveSheet(s.reportSheet(d.report, d.note, d.brand)); }
    catch { toast("The PDF could not be made. Use your browser's print instead"); }
    setBusy(false);
  }
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-[960px] px-4 py-6 sm:py-10">
        {err && <Paper className="mx-auto mt-[18vh] max-w-md text-center"><h1 className="text-title font-semibold text-ink">This report is not available</h1><p className="mt-2 text-ui text-muted-foreground">{err}</p></Paper>}
        {!err && !d && <p className="mt-[30vh] text-center text-ui text-muted-foreground" role="status">Loading the report</p>}
        {d && (
          <>
            <div className="mb-4 flex items-center justify-end print:hidden"><button type="button" className={btn.secondary} onClick={download} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Download />}Download PDF</button></div>
            <Paper><ReportPaper r={d.report} note={d.note} brand={d.brand} /></Paper>
            <footer className="mt-5 flex flex-wrap justify-between gap-2 text-caption text-muted-foreground"><span>Numbers from Instagram, saved on {longDate(d.made_at)}. This link works until {longDate(d.expires_at)}</span><span>Made with Flowingo</span></footer>
          </>
        )}
      </div>
    </div>
  );
}
