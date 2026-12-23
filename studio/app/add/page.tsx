"use client";
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, FileUp, Loader2, Plus, X } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { btn, field } from "@/components/ui/kit";
import { api } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/queries";
import { useInfluencerUsage } from "@/lib/v2";
import type { FetchResult } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Same idea as engine.handles_from_text: @handles, profile links or plain names. */
function parseHandles(t: string) {
  const out: string[] = [];
  for (const raw of t.split(/[\s,;]+/)) {
    const m = raw.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
    const h = (m ? m[1] : raw.replace(/^@/, "")).toLowerCase().replace(/[^a-z0-9._]/g, "");
    if (h && h.length <= 30 && !["p", "reel", "reels", "stories", "explore"].includes(h) && !out.includes(h)) out.push(h);
  }
  return out;
}

type Row = FetchResult & { state: "wait" | "done" };

export default function Add() {
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState("");
  const qc = useQueryClient();
  const usage = useInfluencerUsage().data;
  const handles = parseHandles(text);

  /** A sheet or CSV only fills the box: you see who is in it before any lookup is spent. */
  async function read(src: { text?: string; sheet?: string }) {
    setReading(true); setNote("");
    try {
      const r = await api.readHandles(src);
      const fresh = r.handles.filter((h) => !r.already.includes(h));
      setText((t) => [...new Set([...parseHandles(t), ...fresh])].map((h) => "@" + h).join("\n"));
      if (src.sheet) setSheet("");
      setNote(r.found ? `${r.found} found, ${r.already.length} already saved` : "No handles found in it");
    } catch (e) { setNote(e instanceof Error ? e.message : "Could not read it"); }
    finally { setReading(false); }
  }

  async function run() {
    if (!handles.length) return;
    setBusy(true); setNote("");
    setRows(handles.map((h) => ({ handle: h, ok: false, message: "", state: "wait" })));
    try {
      // batches of 5 so each line updates as Instagram answers (about a second per creator)
      for (let i = 0; i < handles.length; i += 5) {
        const res = await api.lookup(handles.slice(i, i + 5));
        setRows((rs) => rs.map((r) => { const x = res.find((y) => y.handle === r.handle); return x ? { ...x, state: "done" } : r; }));
      }
      setText("");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["inf-usage"] }); qc.invalidateQueries({ queryKey: ["creators"] }); qc.invalidateQueries({ queryKey: qk.suggestions });
    }
  }
  const done = rows.filter((r) => r.state === "done");

  return (
    <>
      <PageHeader title="Add creators" sub="Paste handles, profile links or a CSV, or link a Google Sheet. Each creator is fetched with its last 25 posts.">
        <Link href="/discover/" className={btn.secondary}>Back to Discover</Link>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
        <section className="card-surface p-5">
          <label className="block"><span className="mb-1.5 block text-caption text-muted-foreground">Handles or links</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} rows={8}
              placeholder={"@creator_one\nhttps://instagram.com/creator_two\ncreator_three"}
              className={cn(field, "h-auto resize-y py-2.5 font-mono text-ui leading-6")} />
          </label>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input className={field} value={sheet} onChange={(e) => setSheet(e.target.value)} placeholder="Google Sheet link, shared as “Anyone with the link”" aria-label="Google Sheet link" />
            <button type="button" className={cn(btn.secondary, "h-10")} disabled={reading || !sheet.trim()} onClick={() => read({ sheet: sheet.trim() })}>{reading ? "Reading…" : "Read sheet"}</button>
            <label className={cn(btn.secondary, "h-10 cursor-pointer")}><FileUp aria-hidden />CSV file
              <input type="file" accept=".csv,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; await read({ text: await f.text() }); }} />
            </label>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button type="button" className={btn.primary} onClick={run} disabled={busy || !handles.length}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}{busy ? "Fetching…" : handles.length ? `Fetch ${handles.length} creator${handles.length > 1 ? "s" : ""}` : "Fetch creators"}
            </button>
            <span className="text-ui text-muted-foreground" aria-live="polite">
              {note || (rows.length ? `${done.filter((r) => r.ok).length} of ${rows.length} added${busy ? " so far" : ""}` : usage && handles.length > usage.left ? `Only ${usage.left} lookups left this month` : handles.length > 30 ? "Large batch: keep to 30 at a time to stay under Meta's limit" : "")}
            </span>
          </div>

          <AnimatePresence>
            {rows.length > 0 && (
              <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-5 divide-y divide-line overflow-hidden rounded-lg border border-line">
                {rows.map((r) => (
                  <li key={r.handle} className="flex h-11 items-center gap-3 px-3.5 text-ui">
                    <span className={cn("grid size-5 place-items-center rounded-full", r.state === "wait" ? "text-faint" : r.ok ? "bg-good/10 text-good" : "bg-bad/10 text-bad")}>
                      {r.state === "wait" ? <Loader2 className="size-3.5 animate-spin" /> : r.ok ? <Check className="size-3" /> : <X className="size-3" />}
                    </span>
                    {r.ok ? <Link href={`/creator/?u=${encodeURIComponent(r.handle)}`} className="font-medium text-ink hover:underline">@{r.handle}</Link> : <span className="font-medium text-ink">@{r.handle}</span>}
                    <span className="ml-auto truncate text-muted-foreground">{r.state === "wait" ? "Waiting" : r.ok ? r.message || "Added" : r.message}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </section>

        <aside className="card-surface space-y-3 p-5 text-ui leading-5 text-ink-2">
          <p><span className="font-medium text-ink">Business and Creator accounts only.</span> Personal and private accounts return “Invalid user id”.</p>
          <p>Each new creator uses one lookup. {usage ? <span className="font-medium text-ink tnum">{usage.left} of {usage.limit} left this month.</span> : null} Creators you already saved are free.</p>
          <p>Engagement on followers uses the median of posts older than 48 hours, so one viral reel does not inflate it.</p>
          <p>Numbers refresh on their own, so follower growth builds up over time.</p>
        </aside>
      </div>
    </>
  );
}
