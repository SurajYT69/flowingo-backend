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
  const [note, setNote] = useState("");
  const qc = useQueryClient();
  const handles = parseHandles(text);

  async function run() {
    if (!handles.length && !sheet.trim()) return;
    setBusy(true); setNote("");
    setRows(handles.map((h) => ({ handle: h, ok: false, message: "", state: "wait" })));
    try {
      // batches of 5 so each line updates as Instagram answers (about a second per creator)
      for (let i = 0; i < handles.length; i += 5) {
        const res = await api.fetchHandles(handles.slice(i, i + 5).join(" "));
        setRows((rs) => rs.map((r) => { const x = res.find((y) => y.handle === r.handle); return x ? { ...x, state: "done" } : r; }));
      }
      if (sheet.trim()) {
        const res = await api.fetchHandles("", sheet.trim());
        setRows((rs) => [...rs, ...res.map((x) => ({ ...x, state: "done" as const }))]);
      }
      setText(""); setSheet("");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["creators"] }); qc.invalidateQueries({ queryKey: qk.suggestions });
    }
  }
  const done = rows.filter((r) => r.state === "done");

  return (
    <>
      <PageHeader title="Add creators" sub="Paste handles, profile links or a CSV, or link a Google Sheet. Each creator is fetched with its last 25 posts." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
        <section className="card-surface p-5">
          <label className="block"><span className="mb-1.5 block text-[12px] text-muted-foreground">Handles or links</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} rows={8}
              placeholder={"@creator_one\nhttps://instagram.com/creator_two\ncreator_three"}
              className={cn(field, "h-auto resize-y py-2.5 font-mono text-[13px] leading-6")} />
          </label>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input className={field} value={sheet} onChange={(e) => setSheet(e.target.value)} placeholder="Google Sheet link, shared as “Anyone with the link”" aria-label="Google Sheet link" />
            <label className={cn(btn.secondary, "h-10 cursor-pointer")}><FileUp aria-hidden />CSV file
              <input type="file" accept=".csv,.txt" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const body = await f.text(); setText((t) => t + (t ? "\n" : "") + body); }} />
            </label>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button type="button" className={btn.primary} onClick={run} disabled={busy || (!handles.length && !sheet.trim())}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}{busy ? "Fetching…" : handles.length ? `Fetch ${handles.length} creator${handles.length > 1 ? "s" : ""}` : "Fetch creators"}
            </button>
            <span className="text-[13px] text-muted-foreground" aria-live="polite">
              {note || (rows.length ? `${done.filter((r) => r.ok).length} of ${rows.length} added${busy ? " so far" : ""}` : handles.length > 30 ? "Large batch: keep to 30 at a time to stay under Meta's limit" : "")}
            </span>
          </div>

          <AnimatePresence>
            {rows.length > 0 && (
              <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-5 divide-y divide-line overflow-hidden rounded-lg border border-line">
                {rows.map((r) => (
                  <li key={r.handle} className="flex h-11 items-center gap-3 px-3.5 text-[13px]">
                    <span className={cn("grid size-5 place-items-center rounded-full", r.state === "wait" ? "text-faint" : r.ok ? "bg-good/10 text-good" : "bg-bad/10 text-bad")}>
                      {r.state === "wait" ? <Loader2 className="size-3.5 animate-spin" /> : r.ok ? <Check className="size-3" /> : <X className="size-3" />}
                    </span>
                    {r.ok ? <Link href={`/creator/?u=${encodeURIComponent(r.handle)}`} className="font-medium text-ink hover:underline">@{r.handle}</Link> : <span className="font-medium text-ink">@{r.handle}</span>}
                    <span className="ml-auto truncate text-muted-foreground">{r.state === "wait" ? "Waiting" : r.ok ? "Added" : r.message}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </section>

        <aside className="card-surface space-y-3 p-5 text-[13px] leading-5 text-ink-2">
          <p><span className="font-medium text-ink">Business and Creator accounts only.</span> Personal and private accounts return “Invalid user id”.</p>
          <p>One creator costs one API call. Keep batches to 30; the app allows about 200 calls an hour.</p>
          <p>Engagement uses the median of posts older than 48 hours, so one viral reel does not inflate it.</p>
          <p>Refresh everyone daily with <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px]">python engine.py refresh</code> to build follower growth history.</p>
        </aside>
      </div>
    </>
  );
}
