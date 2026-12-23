"use client";
// Private campaign page of one creator: /creator-brief/?t=<token>. No login; the server decides whether the link still works.
import { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, ImageUp } from "lucide-react";
import { btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { cap, inr } from "@/lib/format";
import { longDate } from "@/lib/clients";
import { pictureData, type CreatorBrief } from "@/lib/pages";
import { cn } from "@/lib/utils";

type Post = CreatorBrief["deliverables"][number];

export function CreatorBriefPage() {
  const [d, setD] = useState<CreatorBrief | null>(null);
  const [err, setErr] = useState("");
  const token = useRef("");
  const ask = async (path = "", body?: object) => {
    const r = await fetch(`/api/public/creator-brief/${encodeURIComponent(token.current || "none")}${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || (r.status === 413 ? "That file is too large" : "Something went wrong. Try again"));
    setD(j);
  };
  useEffect(() => { token.current = new URLSearchParams(location.search).get("t") || ""; ask().catch((e: Error) => setErr(e.message)); }, []);
  const c = d?.campaign;
  const when = c?.starts ? (c.ends ? `${longDate(c.starts)} to ${longDate(c.ends)}` : `From ${longDate(c.starts)}`) : c?.ends ? `Until ${longDate(c.ends)}` : "";
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-[680px] px-4 py-6 sm:py-10">
        {err && <div className="card-surface mx-auto mt-[18vh] max-w-md p-8 text-center"><h1 className="text-title font-semibold text-ink">This page is not available</h1><p className="mt-2 text-ui text-muted-foreground">{err}</p></div>}
        {!err && !d && <p className="mt-[30vh] text-center text-ui text-muted-foreground" role="status">Loading the brief</p>}
        {d && c && (
          <div className="space-y-5">
            <header className="cobalt-hero rounded-2xl p-6 text-white sm:p-8">
              <p className="hero-muted text-ui">{c.brand ? `@${c.brand} with @${d.username}` : `For @${d.username}`}</p>
              <h1 className="mt-1 font-display text-[28px] font-semibold leading-[34px] tracking-[-0.03em] sm:text-h1">{c.name}</h1>
              {when && <p className="mt-2 text-ui">{when}</p>}
              {d.message && <p className="hero-line mt-5 whitespace-pre-line border-t pt-4 text-body [overflow-wrap:anywhere]">{d.message}</p>}
            </header>

            {(c.brief || c.hashtags) && (
              <section className="card-surface p-5 sm:p-6">
                <h2 className="text-lead font-semibold text-ink">Brief</h2>
                {c.brief && <p className="mt-2 whitespace-pre-line text-body leading-6 text-ink-2 [overflow-wrap:anywhere]">{c.brief}</p>}
                {c.hashtags && <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3"><p className="min-w-0 text-ui text-ink [overflow-wrap:anywhere]"><span className="text-muted-foreground">Hashtags </span>{c.hashtags}</p>
                  <button type="button" className={cn(btn.secondary, btn.sm)} onClick={() => navigator.clipboard.writeText(c.hashtags).then(() => toast("Hashtags copied"), () => toast("Copy was blocked. Select the text instead"))}><Copy />Copy</button></div>}
              </section>
            )}

            <section>
              <h2 className="mb-1 text-lead font-semibold text-ink">Your posts</h2>
              <p className="mb-3 text-ui text-muted-foreground">Paid posts need Instagram&apos;s paid partnership label or #ad in the caption</p>
              {d.deliverables.length ? <ul className="space-y-3">{d.deliverables.map((x) => <PostCard key={x.id} x={x} ask={ask} />)}</ul> : <p className="card-surface p-6 text-center text-ui text-muted-foreground">The brand has not added any posts yet</p>}
            </section>

            <footer className="space-y-2 pb-4 text-caption leading-5 text-muted-foreground">
              <p>Google Gemini reads the numbers on your screenshots, then a person at the brand checks them. Screenshots are deleted within 30 days after that, or 90 days after you send them. <a className="underline" href="/privacy">Privacy</a> · <a className="underline" href="/creator-removal">Remove my data</a></p>
              <p className="flex flex-wrap justify-between gap-2"><span>This link is only for you. It works until {longDate(d.expires_at)}</span><span>Made with Flowingo</span></p>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}

function PostCard({ x, ask }: { x: Post; ask: (path: string, body: object) => Promise<void> }) {
  const [url, setUrl] = useState(x.url || "");
  const [busy, setBusy] = useState<"link" | "shot" | null>(null);
  const [err, setErr] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  const story = x.kind === "story", s = x.screenshots;
  const run = async (what: "link" | "shot", go: () => Promise<void>, done: string) => {
    setBusy(what); setErr("");
    try { await go(); toast(done); } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  };
  const send = (f: File) => run("shot", async () => {
    let image: string;
    try { image = await pictureData(f, 1080, 2400); } catch { throw new Error("That file is not a PNG, JPG or WebP picture"); }
    await ask("/proof", { deliverable_id: x.id, image });
  }, "Screenshot sent");
  return (
    <li className="card-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-body font-semibold text-ink">{cap(x.kind)}{x.fee != null && <span className="font-normal text-muted-foreground"> {inr(x.fee)}</span>}</h3>
        <span className="flex items-center gap-2 text-ui text-ink-2"><span aria-hidden className={cn("size-1.5 rounded-full", x.status === "posted" ? "bg-up" : "border border-ink-2")} />{x.status === "posted" ? "Live" : x.due ? `Due ${longDate(x.due)}` : "Not posted yet"}</span>
      </div>
      {!story && (x.can_change ? (
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); run("link", () => ask("/link", { deliverable_id: x.id, url: url.trim() }), "Post link saved"); }}>
          <input className={cn(field, "min-w-0 sm:flex-1")} type="text" inputMode="url" aria-label={`Link of the ${x.kind}`} placeholder="Paste the post link when it is live" value={url} onChange={(e) => setUrl(e.target.value)} required />
          <button className={cn(btn.primary, "h-10")} disabled={busy !== null || !url.trim() || url.trim() === x.url}>{busy === "link" ? "Saving" : x.url ? "Change link" : "Save link"}</button>
        </form>
      ) : x.url && <a className="mt-3 inline-flex items-center gap-1.5 text-ui font-medium text-brand-ink hover:underline" href={x.url} target="_blank" rel="noreferrer">Open on Instagram<ExternalLink className="size-3.5" /></a>)}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="min-w-0 flex-1 basis-56 text-ui text-muted-foreground">
          {s.waiting ? `${s.waiting} screenshot${s.waiting === 1 ? "" : "s"} sent, waiting for the brand` : s.confirmed ? "Numbers confirmed by the brand" : s.rejected ? "The brand could not use your last screenshot. Send a clear one of the Insights screen" : story ? "Stories disappear after 24 hours, so send the Insights screenshot before that" : "Open Insights on the post and send a screenshot of the numbers"}</p>
        <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) send(f); }} />
        <button type="button" className={btn.secondary} disabled={busy !== null} onClick={() => pick.current?.click()}><ImageUp />{busy === "shot" ? "Sending" : "Send screenshot"}</button>
      </div>
      {err && <p className="mt-3 text-ui text-bad" role="alert">{err}</p>}
    </li>
  );
}
