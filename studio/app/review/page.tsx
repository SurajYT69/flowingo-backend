"use client";
// Public client review page: /review/?t=<signed token>. No login; the token decides what is shown.
import { useCallback, useEffect, useState } from "react";
import { Check, MessageSquare, PencilLine } from "lucide-react";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

interface RItem { id: number; date: string; time_ist: string | null; format: string; title: string; hook: string; caption: string; hashtags: string; cta: string; status: string; permalink: string | null; comments: { author_name: string; kind: string; body: string; at: string }[] }

const STATUS: Record<string, [string, string]> = {
  idea: ["Idea", "bg-surface-2 text-muted-foreground"], draft: ["Draft", "bg-surface-2 text-ink-2"], in_review: ["Waiting for you", "bg-amber-50 text-amber-800"],
  changes: ["Changes asked", "bg-amber-50 text-amber-800"], approved: ["Approved", "bg-emerald-50 text-emerald-700"], posted: ["Posted", "bg-ink text-white"], skipped: ["Skipped", "bg-surface-2 text-faint"],
};

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong");
  return d;
}

export default function Review() {
  const [tok, setTok] = useState("");
  const [data, setData] = useState<{ items: RItem[]; expires_at: string } | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");

  const load = useCallback((t: string) => {
    fetch(`/api/public/review/${encodeURIComponent(t)}`)
      .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "This link does not work."); setData(d); })
      .catch((e: Error) => setErr(e.message));
  }, []);

  useEffect(() => {
    const t = new URLSearchParams(location.search).get("t") || "";
    const saved = localStorage.getItem("fg_review_name") || "";
    setTimeout(() => { setTok(t); setName(saved); if (!t) setErr("This link is missing its code. Ask for a new one."); });
    if (t) load(t);
  }, [load]);

  const keepName = (v: string) => { setName(v); localStorage.setItem("fg_review_name", v); };
  const waiting = data?.items.filter((i) => i.status === "in_review" || i.status === "changes").length || 0;

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-3xl px-5 py-10">
        <header className="mb-8">
          <div className="text-[13px] font-medium text-brand-ink">Flowingo · content review</div>
          <h1 className="mt-1 text-[30px] font-semibold leading-tight text-ink">Posts to review</h1>
          {data && <p className="mt-1.5 text-[14px] text-muted-foreground">{data.items.length} posts, {waiting} waiting for you. This link works until {new Date(data.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}.</p>}
        </header>

        {err && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-800">{err}</div>}
        {!err && !data && <p className="text-[14px] text-muted-foreground">Loading…</p>}

        {data && (
          <>
            <label className="mb-6 block max-w-xs text-[12.5px] text-muted-foreground">Your name (shown with your replies)
              <input className={cn(field, "mt-1")} placeholder="Priya from Chai Co." value={name} onChange={(e) => keepName(e.target.value)} />
            </label>
            <div className="space-y-4">
              {data.items.map((i) => <ItemCard key={i.id} i={i} tok={tok} name={name} onDone={() => load(tok)} />)}
              {!data.items.length && <p className="text-[14px] text-muted-foreground">Nothing to review in this link.</p>}
            </div>
          </>
        )}
        <p className="mt-10 text-center text-[12px] text-faint">Shared with you by your social media team through Flowingo.</p>
      </div>
    </div>
  );
}

function ItemCard({ i, tok, name, onDone }: { i: RItem; tok: string; name: string; onDone: () => void }) {
  const [mode, setMode] = useState<"" | "changes" | "comment">("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const base = `/api/public/review/${encodeURIComponent(tok)}/items/${i.id}`;
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg("");
    try { await fn(); setMode(""); setText(""); setMsg(ok); onDone(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const [label, tone] = STATUS[i.status] || [i.status, "bg-surface-2"];
  const caption = (i.caption || "").replace(/\s*\[DM:\d+\]/g, "");
  const open = i.status !== "posted" && i.status !== "skipped";

  return (
    <article className="card-surface p-5">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span className="font-medium text-ink tnum">{new Date(i.date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}{i.time_ist ? ` · ${i.time_ist.slice(0, 5)} IST` : ""}</span>
        <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium capitalize text-ink-2">{i.format}</span>
        <span className={cn("ml-auto rounded-full px-2.5 py-0.5 text-[11.5px] font-medium", tone)}>{label}</span>
      </div>
      <h2 className="mt-3 text-[17px] font-semibold leading-snug text-ink">{i.title || i.hook || "Untitled post"}</h2>
      {i.hook && i.title && <p className="mt-1.5 text-[14px] font-medium text-ink-2">“{i.hook}”</p>}
      {caption && <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{caption}</p>}
      {(i.hashtags || i.cta) && <p className="mt-3 text-[13px] text-muted-foreground">{i.cta && <span className="text-ink-2">{i.cta}</span>}{i.cta && i.hashtags && " · "}{i.hashtags}</p>}
      {i.permalink && <a href={i.permalink} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[13px] font-medium text-brand-ink hover:underline">See it on Instagram</a>}

      {i.comments.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12.5px]">
          {i.comments.filter((c) => c.kind === "comment" || c.body.includes(":")).slice(-5).map((c, n) => (
            <li key={n} className="text-muted-foreground"><b className="font-medium text-ink-2">{c.author_name || "Team"}</b>: {c.kind === "status" ? c.body.replace(/^.*?:\s*/, "") : c.body}</li>
          ))}
        </ul>
      )}

      {open && (
        <div className="mt-4 border-t border-line pt-4">
          {mode ? (
            <form onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act(() => mode === "changes" ? post(`${base}/decision`, { decision: "changes", note: text.trim(), name: name || "Client" }) : post(`${base}/comments`, { body: text.trim(), name: name || "Client" }), mode === "changes" ? "Sent back to the team." : "Comment sent."); }}>
              <textarea rows={3} autoFocus className={cn(field, "h-auto py-2")} placeholder={mode === "changes" ? "What should change? Like: shorter hook, add the price" : "Your comment"} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <button type="submit" className={btn.primary} disabled={busy || !text.trim()}>{mode === "changes" ? "Send back" : "Send comment"}</button>
                <button type="button" className={btn.ghost} onClick={() => setMode("")}>Cancel</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {i.status !== "approved" && <button type="button" className={btn.primary} disabled={busy} onClick={() => act(() => post(`${base}/decision`, { decision: "approved", name: name || "Client" }), "Approved. Thank you!")}><Check />Approve</button>}
              <button type="button" className={btn.secondary} onClick={() => setMode("changes")}><PencilLine />Ask for changes</button>
              <button type="button" className={btn.ghost} onClick={() => setMode("comment")}><MessageSquare />Comment</button>
            </div>
          )}
          {msg && <p className="mt-2 text-[12.5px] text-muted-foreground">{msg}</p>}
        </div>
      )}
    </article>
  );
}
