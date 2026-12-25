"use client";
/* Many people at once: paste names, or bring them from a file or a Google Sheet. Nothing is spent before the button is pressed, and the button says how much it will be.
   Stays mounted while the panel is closed, so what you typed is still there when you open it again. */
import Link from "next/link";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, FileUp, LoaderCircle, X } from "lucide-react";
import { plural } from "@/components/app/creators/campaign-words";
import { useLeft } from "@/components/app/creators/find-new";
import { lookupProblem, noneLeft, pageOf, readMany } from "@/components/app/creators/person-words";
import { btn, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { qk, useAllCreators } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface Row { name: string; state: "wait" | "ok" | "no"; note: string }
const AT_ONCE = 30; // Instagram asks for a pause after more than this
const box = (names: string[], rest: string[]) => [...names.map((h) => "@" + h), rest.join(" ")].filter(Boolean).join("\n");
const some = (all: string[]) => all.slice(0, 3).map((w) => (w.length > 28 ? w.slice(0, 27) + "…" : w)).join(", ") + (all.length > 3 ? ` and ${all.length - 3} more` : "");

export function AddMany({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (users: string[]) => void }) {
  const qc = useQueryClient(), { left, words } = useLeft();
  const mine = new Set((useAllCreators(open).data?.results || []).map((r) => r.username));
  const [text, setText] = useState(""), [sheet, setSheet] = useState(""), [note, setNote] = useState("");
  const [reading, setReading] = useState(false), [busy, setBusy] = useState(false), [rows, setRows] = useState<Row[]>([]);
  const { names, plain, rest } = useMemo(() => readMany(text), [text]), fresh = names.filter((h) => !mine.has(h)), here = names.length - fresh.length;
  const go = left === null ? fresh : fresh.slice(0, left), over = fresh.length - go.length;
  const got = rows.filter((r) => r.state === "ok"), failed = rows.filter((r) => r.state === "no");

  /** A sheet or a file only fills the box, so you see who is in it first. */
  async function read(from: { text?: string; sheet?: string }) {
    setReading(true); setNote("");
    try {
      const r = await api.readHandles(from), add = r.handles.filter((h) => !r.already.includes(h));
      setText((t) => { const old = readMany(t); return box([...new Set([...old.names, ...add])], old.rest); });
      if (from.sheet) setSheet("");
      setNote(!r.found ? "There are no @names in it" : `${plural(r.found, "name")} found${r.already.length ? `, you know ${r.already.length} of them already` : ""}`);
    } catch (e) { setNote(plainError(e)); }
    finally { setReading(false); }
  }

  async function run() {
    const all = go;
    setBusy(true); setNote(""); setRows(all.map((name) => ({ name, state: "wait", note: "" })));
    try {
      // Five at a time, so every line gets its answer as soon as Instagram gives it.
      for (let i = 0; i < all.length; i += 5) {
        const res = await api.lookup(all.slice(i, i + 5));
        setRows((rs) => rs.map((r) => { const x = res.find((y) => y.handle === r.name); return x ? { name: r.name, state: x.ok ? "ok" : "no", note: x.ok ? "" : lookupProblem(x.message) } : r; }));
      }
      setText((t) => { const now = readMany(t); return box(now.names.filter((h) => !all.includes(h) && !mine.has(h)), now.rest); });
    } catch (e) {
      toast(plainError(e));
      setRows((rs) => rs.filter((r) => r.state !== "wait")); // those not asked yet stay in the box
    } finally {
      setBusy(false);
      for (const queryKey of [["inf-usage"], ["creators"], qk.suggestions]) qc.invalidateQueries({ queryKey });
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add many at once" sub="Flowingo gets the numbers of each person from Instagram"
      footer={!names.length && got.length ? <>
        <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => { setRows([]); onClose(); }}>Done</button>
        <button type="button" className={cn(btn.primary, "flex-1")} onClick={() => { const us = got.map((r) => r.name); setRows([]); onClose(); onSave(us); }}>Save {got.length === 1 ? "them" : `all ${got.length}`} to a list</button>
      </> : <button type="button" className={cn(btn.primary, "flex-1")} disabled={busy || !go.length} onClick={run}>{busy ? `${got.length + failed.length} of ${rows.length} done` : go.length ? `Get numbers for ${plural(go.length, "person", "people")}` : "Get their numbers"}</button>}>
      <div className="space-y-6">
        {rows.length > 0 && (
          <section>
            <h3 className="text-lead font-medium text-ink" aria-live="polite">{busy ? "Asking Instagram" : `${got.length} of ${rows.length} added`}</h3>
            {!busy && rest.length > 0 && <p className="text-ui text-warn">{rest.length === 1 ? "1 word is not an @name. It is" : `${rest.length} words are not @names. They are`} still in the box below</p>}
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line px-3.5">
              {rows.map((r) => (
                <li key={r.name} className="flex min-h-13 items-center gap-3 py-2 text-body">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", r.state === "wait" ? "text-muted-foreground" : r.state === "ok" ? "bg-good/10 text-good" : "bg-bad/10 text-bad")} aria-hidden>
                    {r.state === "wait" ? <LoaderCircle className="size-4.5 animate-spin" /> : r.state === "ok" ? <Check className="size-4" /> : <X className="size-4" />}</span>
                  <span className="min-w-0 flex-1">
                    {r.state === "ok" ? <Link href={pageOf(r.name)} className="hit block truncate font-medium text-ink underline-offset-4 hover:underline">@{r.name}</Link> : <span className="block truncate font-medium text-ink">@{r.name}</span>}
                    {r.note && <span className="block text-ui text-muted-foreground">{r.note}</span>}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <label className="block"><span className="mb-1.5 block text-ui font-medium text-ink-2">Their @names or links</span>
          <textarea rows={5} value={text} onChange={(e) => { setText(e.target.value); setNote(""); }} disabled={busy} spellCheck={false} autoCapitalize="none" autoCorrect="off" placeholder={"@first.name\ninstagram.com/second.name"} className={cn(field, "h-auto py-3 md:h-auto")} /></label>
        <div role="status" className="rounded-xl bg-brand-soft px-4 py-3 text-body text-ink-2">
          {go.length > 0 ? <><span className="font-medium text-ink">Uses {plural(go.length, "new creator")}.</span> {words}{here > 0 && `. You know ${here} of them already, which costs nothing`}</>
            : here > 0 ? `You know ${here === 1 ? "this person" : "all of them"} already` : left === 0 ? noneLeft() : `Each person you do not know yet counts as 1 new creator${words ? `. ${words}` : ""}`}
          {over > 0 && <span className="mt-1 block text-warn">{over} more than you have left. They stay in the box</span>}
          {go.length > AT_ONCE && <span className="mt-1 block text-warn">Instagram may ask for a pause. {AT_ONCE} at a time works best</span>}
          {plain.length > 0 && <span className="mt-1 block">Also read as names: {some(plain)}. Take out what is not one</span>}
          {rest.length > 0 && <span className="mt-1 block text-warn [overflow-wrap:anywhere]">{rest.length === 1 ? "This is not an @name and stays" : "These are not @names and stay"} in the box: {some(rest)}</span>}
        </div>
        <section>
          <h3 className="text-ui font-medium text-ink-2">Or bring them from a sheet or a file</h3>
          <form className="mt-1.5 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); if (sheet.trim()) read({ sheet: sheet.trim() }); }}>
            <input className={field} inputMode="url" value={sheet} onChange={(e) => setSheet(e.target.value)} placeholder="Google Sheet link" aria-label="Google Sheet link" />
            <button className={cn(btn.secondary, btn.tall)} disabled={reading || !sheet.trim()}>{reading ? "Reading" : "Read it"}</button>
          </form>
          <p className="mt-1.5 text-ui text-muted-foreground">Share the sheet as “Anyone with the link” first</p>
          <label className={cn(btn.secondary, "mt-3 cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-ring")}><FileUp aria-hidden />Choose a CSV file
            <input type="file" accept=".csv,.txt" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) await read({ text: await f.text() }); }} /></label>
          {note && <p role="status" className="mt-3 text-ui font-medium text-ink">{note}</p>}
        </section>
        <p className="text-ui text-muted-foreground">Only Business and Creator accounts share their numbers. Personal and private accounts do not, and they cost nothing</p>
      </div>
    </Sheet>
  );
}
