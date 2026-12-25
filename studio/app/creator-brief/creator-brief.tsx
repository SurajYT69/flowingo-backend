"use client";
// Private campaign page of one creator: /creator-brief/?t=<token>. No login; the server decides whether the link still works.
import { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, ImageUp } from "lucide-react";
import { rupees } from "@/components/app/creators/campaign-words";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { cap, dayName, istDay } from "@/lib/format";
import { longDate } from "@/lib/clients";
import { pictureData, type CreatorBrief } from "@/lib/pages";
import { cn } from "@/lib/utils";

type Post = CreatorBrief["deliverables"][number];

export function CreatorBriefPage() {
  const [d, setD] = useState<CreatorBrief | null>(null);
  const [err, setErr] = useState<Error | null>(null), [busy, setBusy] = useState(false);
  const token = useRef("");
  const ask = async (path = "", body?: object) => {
    const r = await fetch(`/api/public/creator-brief/${encodeURIComponent(token.current || "none")}${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(j.error || (r.status === 413 ? "That file is too large" : ""), r.status);
    setD(j);
  };
  const load = () => ask().then(() => setErr(null), setErr);
  useEffect(() => { token.current = new URLSearchParams(location.search).get("t") || ""; load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const c = d?.campaign;
  const when = c?.starts ? (c.ends ? `${longDate(c.starts)} to ${longDate(c.ends)}` : `From ${longDate(c.starts)}`) : c?.ends ? `Until ${longDate(c.ends)}` : "";
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-[680px] px-4 py-6 sm:py-10">
        {/* A link that ended is not the same as a page that did not load: only the second one can be tried again. */}
        {err && (err instanceof ApiError && err.status === 404
          ? <div className="card-surface mx-auto mt-[18vh] max-w-md rounded-2xl p-6 text-center sm:p-8"><h1 className="text-title font-semibold text-ink">This page is not available</h1><p className="mt-2 text-body text-muted-foreground">{err.message}</p></div>
          : <ErrorNote what="your page" error={err} retrying={busy} onRetry={() => { setBusy(true); load().finally(() => setBusy(false)); }} className="rounded-2xl" />)}
        {!err && !d && <div role="status" aria-label="Loading the brief" className="space-y-4"><div className="h-48 rounded-2xl bg-soft" /><div className="h-32 rounded-2xl bg-soft" /><div className="h-44 rounded-2xl bg-soft" /></div>}
        {d && c && (
          <div className="space-y-5">
            <header className="cobalt-hero rounded-2xl p-5 text-white shadow-none! sm:p-8">
              <p className="text-ui text-white/82">{c.brand ? `@${c.brand} with @${d.username}` : `For @${d.username}`}</p>
              <h1 className="mt-1 text-head font-semibold tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-h1">{c.name}</h1>
              {when && <p className="mt-2 text-ui">{when}</p>}
              {d.message && <p className="hero-line mt-5 whitespace-pre-line border-t pt-4 text-body [overflow-wrap:anywhere]">{d.message}</p>}
            </header>

            {(c.brief || c.hashtags) && (
              <section className="card-surface rounded-2xl p-4 sm:p-6">
                <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Brief</h2>
                {c.brief && <p className="mt-2 whitespace-pre-line text-body text-ink-2 [overflow-wrap:anywhere]">{c.brief}</p>}
                {c.hashtags && <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3"><p className="min-w-0 text-body text-ink [overflow-wrap:anywhere]"><span className="text-muted-foreground">Hashtags </span>{c.hashtags}</p>
                  <button type="button" className={btn.secondary} onClick={() => navigator.clipboard.writeText(c.hashtags).then(() => toast("Hashtags copied"), () => toast("Copy was blocked. Select the text instead"))}><Copy />Copy</button></div>}
              </section>
            )}

            <section>
              <h2 className="mb-1 text-title font-semibold tracking-[-0.015em] text-ink">Your posts</h2>
              <p className="mb-3 text-ui text-muted-foreground">Paid posts need Instagram’s paid partnership label or #ad in the caption</p>
              {d.deliverables.length ? <ul className="space-y-3">{d.deliverables.map((x) => <PostCard key={x.id} x={x} ask={ask} />)}</ul> : <p className="card-surface rounded-2xl p-6 text-center text-body text-muted-foreground">The brand has not added any posts yet</p>}
            </section>

            <footer className="space-y-2 pb-4 text-ui text-muted-foreground">
              <p>Google Gemini reads the numbers on your screenshots, then a person at the brand checks them. Screenshots are deleted within 30 days after that, or 90 days after you send them</p>
              <p className="flex flex-wrap gap-x-5">{[["/privacy", "Privacy"], ["/creator-removal", "Remove my data"]].map(([href, label]) => <a key={href} href={href} className="inline-flex h-11 items-center rounded-lg text-ui text-ink-2 underline underline-offset-4 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring">{label}</a>)}</p>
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
  const [err, setErr] = useState<{ at: "link" | "shot"; text: string } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const story = x.kind === "story", s = x.screenshots, late = !!x.due && x.due.slice(0, 10) < istDay();
  const run = async (what: "link" | "shot", go: () => Promise<void>, done: string) => {
    setBusy(what); setErr(null);
    try { await go(); toast(done); } catch (e) { setErr({ at: what, text: plainError(e) }); }
    setBusy(null);
  };
  const send = (f: File) => run("shot", async () => {
    let image: string;
    try { image = await pictureData(f, 1080, 2400); } catch { throw new Error("That file is not a PNG, JPG or WebP picture"); }
    await ask("/proof", { deliverable_id: x.id, image });
  }, "Screenshot sent");
  const problem = (at: "link" | "shot") => err?.at === at && <p className={cn("text-ui text-bad", at === "link" ? "mt-2" : "mt-3")} role="alert">{err.text}</p>;
  return (
    <li className="card-surface rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-lead font-semibold text-ink">{cap(x.kind)}{x.fee != null && <span className="font-normal text-muted-foreground"> {rupees(x.fee)}</span>}</h3>
        <span className="flex items-baseline gap-2 text-ui text-ink-2"><span aria-hidden className={cn("size-1.5 self-center rounded-full", x.status === "posted" ? "bg-up" : late ? "bg-bad" : "border border-ink-2")} />{x.status === "posted" ? "Live" : x.due ? `${late ? "Was due" : "Due"} ${dayName(x.due)}` : "Not posted yet"}</span>
      </div>
      {!story && (x.can_change ? (
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); run("link", () => ask("/link", { deliverable_id: x.id, url: url.trim() }), "Post link saved"); }}>
          <input className={cn(field, "min-w-0 sm:flex-1")} type="text" inputMode="url" autoCapitalize="none" aria-label={`Link of the ${x.kind}`} placeholder="Paste the post link when it is live" value={url} onChange={(e) => setUrl(e.target.value)} required />
          <button className={btn.primary} disabled={busy !== null || !url.trim() || url.trim() === x.url}>{busy === "link" ? "Saving" : x.url ? "Change link" : "Save link"}</button>
        </form>
      ) : x.url && <a className="mt-1 inline-flex h-11 items-center gap-1.5 rounded-lg text-body font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" href={x.url} target="_blank" rel="noreferrer">Open on Instagram<ExternalLink className="size-4.5" aria-hidden /></a>)}
      {problem("link")}
      <div className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4", x.url && !x.can_change ? "mt-2" : "mt-4")}>
        <p className="min-w-0 flex-1 basis-56 text-body text-muted-foreground">
          {s.waiting ? `${s.waiting} screenshot${s.waiting === 1 ? "" : "s"} sent, waiting for the brand` : s.confirmed ? "Numbers confirmed by the brand" : s.rejected ? "The brand could not use your last screenshot. Send a clear one of the Insights screen" : story ? "Stories disappear after 24 hours, so send the Insights screenshot before that" : "Open Insights on the post and send a screenshot of the numbers"}</p>
        <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) send(f); }} />
        <button type="button" className={btn.secondary} disabled={busy !== null} onClick={() => pick.current?.click()}><ImageUp />{busy === "shot" ? "Sending" : "Send screenshot"}</button>
      </div>
      {problem("shot")}
    </li>
  );
}
