"use client";
// Public client review page: /review/?t=<signed token>. No login; the token decides what is shown.
import { useCallback, useEffect, useState } from "react";
import { Check, MessageSquare, PencilLine } from "lucide-react";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

interface RItem { id: number; date: string; time_ist: string | null; format: string; title: string; hook: string; caption: string; hashtags: string; cta: string; status: string; permalink: string | null; comments: { author_name: string; kind: string; body: string; at: string }[] }

// Status = a shape + words, not a pill: hollow = not ready, amber = needs you, filled = done.
const STATUS: Record<string, [string, string, string]> = {
  idea: ["Idea", "text-muted-foreground", "border-[1.5px] border-faint"], draft: ["Draft", "text-ink-2", "border-[1.5px] border-faint"],
  in_review: ["Waiting for you", "font-medium text-warn", "bg-warn"], changes: ["Changes asked", "font-medium text-warn", "bg-warn"],
  approved: ["Approved", "text-good", "bg-good"], posted: ["Posted", "text-brand-ink", "bg-brand"], skipped: ["Skipped", "text-faint", "border-[1.5px] border-faint"],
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
        <header className="cobalt-hero mb-8 rounded-2xl px-6 py-7">
          <div className="text-ui text-white/75">Content review</div>
          <h1 className="mt-1 text-h1 font-medium leading-tight tracking-[-0.02em] text-white">{data ? (waiting ? `${waiting} ${waiting === 1 ? "post needs" : "posts need"} your OK` : "All caught up") : "Posts to review"}</h1>
          {data && <p className="mt-2 text-body text-white/75">{data.items.length} posts in this plan · link works until {new Date(data.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}</p>}
        </header>

        {err && <div className="rounded-xl border border-bad/30 bg-bad/10 px-4 py-3 text-body text-bad">{err}</div>}
        {!err && !data && <p className="text-body text-muted-foreground">Loading…</p>}

        {data && (
          <>
            <label className="mb-6 block max-w-xs text-ui text-muted-foreground">Your name (shown with your replies)
              <input className={cn(field, "mt-1")} placeholder="Priya from Chai Co." value={name} onChange={(e) => keepName(e.target.value)} />
            </label>
            <div className="space-y-4">
              {data.items.map((i) => <ItemCard key={i.id} i={i} tok={tok} name={name} onDone={() => load(tok)} />)}
              {!data.items.length && <p className="text-body text-muted-foreground">Nothing to review in this link</p>}
            </div>
          </>
        )}
        <p className="mt-10 text-center text-caption text-faint">Shared with you by your social media team through Flowingo</p>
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
  const [label, tone, dot] = STATUS[i.status] || [i.status, "text-muted-foreground", "bg-faint"];
  const caption = (i.caption || "").replace(/\s*\[DM:\d+\]/g, "");
  const open = i.status !== "posted" && i.status !== "skipped";

  return (
    <article className="card-surface p-5">
      <div className="flex flex-wrap items-center gap-2 text-ui">
        <span className="font-medium text-ink tnum">{new Date(i.date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}{i.time_ist ? ` · ${i.time_ist.slice(0, 5)} IST` : ""}</span>
        <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-micro font-medium capitalize text-ink-2">{i.format}</span>
        <span className={cn("ml-auto inline-flex items-center gap-1.5 text-caption", tone)}><span aria-hidden className={cn("size-2 rounded-full", dot)} />{label}</span>
      </div>
      <h2 className="mt-3 text-title font-medium leading-snug text-ink">{i.title || i.hook || "Untitled post"}</h2>
      {i.hook && i.title && <p className="mt-1.5 text-body font-medium text-ink-2">“{i.hook}”</p>}
      {caption && <p className="mt-3 whitespace-pre-wrap text-body leading-relaxed text-ink-2">{caption}</p>}
      {(i.hashtags || i.cta) && <p className="mt-3 text-ui text-muted-foreground">{i.cta && <span className="text-ink-2">{i.cta}</span>}{i.cta && i.hashtags && " · "}{i.hashtags}</p>}
      {i.permalink && <a href={i.permalink} target="_blank" rel="noreferrer" className="mt-3 inline-block text-ui font-medium text-brand-ink hover:underline">See it on Instagram</a>}

      {i.comments.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-ui">
          {i.comments.filter((c) => c.kind === "comment" || c.body.includes(":")).slice(-5).map((c, n) => (
            <li key={n} className="text-muted-foreground"><b className="font-medium text-ink-2">{c.author_name || "Team"}</b>: {c.kind === "status" ? c.body.replace(/^.*?:\s*/, "") : c.body}</li>
          ))}
        </ul>
      )}

      {open && (
        <div className="mt-4 border-t border-line pt-4">
          {mode ? (
            <form onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act(() => mode === "changes" ? post(`${base}/decision`, { decision: "changes", note: text.trim(), name: name || "Client" }) : post(`${base}/comments`, { body: text.trim(), name: name || "Client" }), mode === "changes" ? "Sent back to the team" : "Comment sent"); }}>
              <textarea rows={3} autoFocus className={cn(field, "h-auto py-2")} placeholder={mode === "changes" ? "What should change? Like: shorter hook, add the price" : "Your comment"} value={text} onChange={(e) => setText(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <button type="submit" className={btn.primary} disabled={busy || !text.trim()}>{mode === "changes" ? "Send back" : "Send comment"}</button>
                <button type="button" className={btn.ghost} onClick={() => setMode("")}>Cancel</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {i.status !== "approved" && <button type="button" className={btn.primary} disabled={busy} onClick={() => act(() => post(`${base}/decision`, { decision: "approved", name: name || "Client" }), "Approved, thank you")}><Check />Approve</button>}
              <button type="button" className={btn.secondary} onClick={() => setMode("changes")}><PencilLine />Ask for changes</button>
              <button type="button" className={btn.ghost} onClick={() => setMode("comment")}><MessageSquare />Comment</button>
            </div>
          )}
          {msg && <p className="mt-2 text-ui text-muted-foreground">{msg}</p>}
        </div>
      )}
    </article>
  );
}
