"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, ExternalLink, Globe, ImageUp, IndianRupee, LinkIcon, MessageCircle, Plus, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { Switch } from "@/components/app/comment-shield";
import { PageHeader } from "@/components/ui/page-header";
import { Segment } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { StatGrid } from "@/components/ui/stat";
import { Card, Empty, ErrorNote, btn, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/api";
import { ago, compact } from "@/lib/format";
import { copyLink, demoBio, demoLeads, pictureData, useBio, useBioLeads, useBioMutations, type BioData, type BioLink, type LinkKind } from "@/lib/pages";
import { useAccount, useDemo } from "@/lib/v2";
import { cn } from "@/lib/utils";

const COLORS = [["#1B36D1", "Cobalt"], ["#0F1426", "Ink"], ["#0E7A5F", "Green"], ["#B4232F", "Red"], ["#E8A317", "Amber"], ["#8A3FFC", "Violet"]];
const KIND: Record<LinkKind, { word: string; icon: typeof LinkIcon }> = { link: { word: "Web link", icon: LinkIcon }, whatsapp: { word: "WhatsApp", icon: MessageCircle }, upi: { word: "UPI payment", icon: IndianRupee } };

export function BioView() {
  const demo = useDemo();
  const { account, loading } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const q = useBio(ig, Number(days));
  const d = demo ? demoBio : q.data;
  if (!demo && !loading && !account) return (
    <><PageHeader title="Link in bio" /><Empty icon={Globe} title="Connect an Instagram account first" action={<Link href="/settings/" className={btn.primary}>Open Settings</Link>}>Then make one page with your links, latest posts and a contact form</Empty></>
  );
  if (!demo && q.isError && !d) return <><PageHeader title="Link in bio" /><ErrorNote error={q.error} /></>;
  if (!d) return <><PageHeader title="Link in bio" /><Skeleton className="h-[560px] rounded-xl" /></>;
  return <Editor key={demo ? "demo" : ig} d={d} ig={ig} demo={demo} username={demo ? "chaiandcode" : account!.username} days={days} setDays={setDays} />;
}

type Draft = Omit<BioData, "exists" | "url" | "stats">;
let n = 0;
const draftOf = (d: BioData): Draft => ({ page: d.page, posts: d.posts, links: d.links.map((l) => ({ ...l, key: String(l.id) })) });
const L = ({ text, hint, children }: { text: string; hint?: string; children: React.ReactNode }) => <label className="block min-w-0"><span className="mb-1.5 flex justify-between gap-2 text-caption text-muted-foreground"><span>{text}</span>{hint && <span className="tnum">{hint}</span>}</span>{children}</label>;

function Editor({ d, ig, demo, username, days, setDays }: { d: BioData; ig?: string; demo: boolean; username: string; days: "7" | "30" | "90"; setDays: (v: "7" | "30" | "90") => void }) {
  const [f, setF] = useState(() => draftOf(d));
  const [base, setBase] = useState(f);
  const [tile, setTile] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const m = useBioMutations(ig);
  const page = (k: Partial<Draft["page"]>) => setF((c) => ({ ...c, page: { ...c.page, ...k } }));
  const link = (i: number, k: Partial<BioLink>) => setF((c) => ({ ...c, links: c.links.map((l, j) => (j === i ? { ...l, ...k } : l)) }));
  const move = (i: number, by: number) => setF((c) => { const x = [...c.links]; [x[i], x[i + by]] = [x[i + by], x[i]]; return { ...c, links: x }; });
  const p = f.page, live = base.page.published, dirty = JSON.stringify(f) !== JSON.stringify(base);
  const photoChanged = p.photo !== base.page.photo;
  const body = () => { const { photo, ...rest } = p; return { ...rest, ...(photoChanged ? { photo } : {}), links: f.links, posts: f.posts.map((x) => ({ media_id: x.media_id, url: x.url })) }; };
  const save = (published: boolean, done: string) => m.save.mutate({ ...body(), published }, { onSuccess: (r) => { const next = draftOf(r); setF(next); setBase(next); toast(done); } });
  const s = d.stats, taps = (id?: number) => (s && id ? s.links[id] || 0 : 0);
  const open = f.posts.find((x) => x.media_id === tile);
  return (
    <div className="space-y-6">
      <PageHeader title="Link in bio" sub={demo ? "Sample page of @chaiandcode" : live ? <>Live at <a className="text-ink underline-offset-2 hover:underline" href={d.url || undefined} target="_blank" rel="noreferrer">{d.url?.replace(/^https?:\/\//, "")}</a></> : `One page for the link on @${username}'s profile`}
        more={live && !demo ? [{ label: "Take offline", onClick: async () => { if (await confirmAsk({ title: "Take the page offline?", body: "Visitors see that it is not available. Your buttons and counts stay, and you can publish it again.", confirm: "Take offline" })) save(false, "The page is offline"); } }] : []}>
        {live && d.url && <><a className={cn(btn.icon, "size-9", demo && "pointer-events-none opacity-40")} href={d.url} target="_blank" rel="noreferrer" aria-label="Open the page"><ExternalLink /></a><button type="button" className={btn.secondary} disabled={demo} onClick={() => copyLink(d.url!)}><Copy />Copy link</button></>}
        {!live && <button type="button" className={btn.secondary} disabled={demo || !dirty || m.save.isPending} onClick={() => save(false, "Draft saved")}>Save draft</button>}
        <button type="button" className={btn.primary} disabled={demo || m.save.isPending || (live && !dirty)} onClick={() => save(true, live ? "Changes are live" : "Your page is live. Add the link to your Instagram profile")}>{m.save.isPending ? "Saving" : live ? "Save changes" : "Publish"}</button>
      </PageHeader>

      {s && live && (
        <section className="space-y-3">
          <StatGrid cols={3} items={[
            { label: "Visits", hero: true, value: compact(s.views), note: s.views ? `Last ${s.days} days` : "Counted from the first visit", info: "Times the page was opened. The same person can count more than once. Previews by apps and search bots are left out." },
            { label: "Taps", value: compact(s.clicks), note: s.views >= 20 ? `${Math.round((100 * s.clicks) / s.views)} per 100 visits` : "On buttons and posts" },
            { label: "Contacts", value: compact(s.contacts), note: p.form_on ? "From the form on the page" : "The form is off" },
          ]} />
          <Segment value={days} onChange={setDays} items={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_375px]">
        <div className="min-w-0 space-y-5">
          <Card title="Profile">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-soft text-title font-semibold text-muted-foreground">{p.photo ? <img src={p.photo} alt="Page photo" className="size-full object-cover" /> : (p.title || username).charAt(0).toUpperCase()}</span>
                <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Page photo file" onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ""; if (!x) return; try { page({ photo: await pictureData(x, 400, 400, true) }); } catch { toast("That file is not a PNG, JPG or WebP picture"); } }} />
                <button type="button" className={cn(btn.secondary, btn.sm)} onClick={() => pick.current?.click()}><ImageUp />{p.photo ? "Replace" : "Add photo or logo"}</button>
                {p.photo && <button type="button" className={cn(btn.ghost, btn.sm)} onClick={() => page({ photo: null })}>Remove</button>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <L text="Name"><input className={field} maxLength={60} value={p.title} onChange={(e) => page({ title: e.target.value })} placeholder={"@" + username} /></L>
                <L text="Address"><span className="flex items-center gap-2"><span className="text-body text-muted-foreground">/b/</span><input className={field} maxLength={30} value={p.slug} onChange={(e) => page({ slug: e.target.value.toLowerCase().trim() })} autoCapitalize="none" spellCheck={false} /></span></L>
              </div>
              {live && p.slug !== base.page.slug && <p className="text-caption text-warn">The old address stops working when you save. Change it in your Instagram profile too</p>}
              <L text="Short bio" hint={`${p.bio.length}/200`}><textarea rows={3} maxLength={200} className={cn(field, "h-auto py-2")} value={p.bio} onChange={(e) => page({ bio: e.target.value })} placeholder="What you make and who it is for" /></L>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <fieldset className="flex flex-wrap items-center gap-2"><legend className="float-left mr-1 text-caption text-muted-foreground">Colour</legend>
                  {COLORS.map(([c, w]) => <button key={c} type="button" aria-label={w} aria-pressed={p.color === c} onClick={() => page({ color: c })} className={cn("size-7 rounded-full border border-line outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", p.color === c && "ring-2 ring-ink ring-offset-2 ring-offset-card")} style={{ background: c }} />)}
                  <input type="color" aria-label="Own colour" className="h-7 w-9 cursor-pointer rounded border border-line bg-card" value={p.color} onChange={(e) => page({ color: e.target.value.toUpperCase() })} />
                </fieldset>
                <Segment value={p.dark ? "dark" : "light"} onChange={(v) => page({ dark: v === "dark" })} items={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
              </div>
            </div>
          </Card>

          <Card title="Buttons" aside={`${f.links.length} of 15`}>
            <ul className="divide-y divide-line">
              {f.links.map((l, i) => {
                const K = KIND[l.kind];
                return (
                  <li key={l.key} className="space-y-3 py-4 first:pt-1">
                    <div className="flex items-center gap-1">
                      <K.icon className="mr-1.5 size-4 text-muted-foreground" aria-hidden /><span className="flex-1 text-ui font-medium text-ink">{K.word}{live && l.id && <span className="ml-2 font-normal text-muted-foreground tnum">{compact(taps(l.id))} tap{taps(l.id) === 1 ? "" : "s"}</span>}</span>
                      <button type="button" className={btn.icon} disabled={!i} aria-label={`Move ${l.title || "button"} up`} onClick={() => move(i, -1)}><ArrowUp /></button>
                      <button type="button" className={btn.icon} disabled={i === f.links.length - 1} aria-label={`Move ${l.title || "button"} down`} onClick={() => move(i, 1)}><ArrowDown /></button>
                      <button type="button" className={btn.icon} aria-label={`Remove ${l.title || "button"}`} onClick={() => setF((c) => ({ ...c, links: c.links.filter((_, j) => j !== i) }))}><Trash2 /></button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <L text="Button text"><input className={field} maxLength={60} value={l.title} onChange={(e) => link(i, { title: e.target.value })} placeholder={l.kind === "link" ? "Shop the new blend" : l.kind === "whatsapp" ? "Chat on WhatsApp" : "Pay by UPI"} /></L>
                      {l.kind === "link" && <L text="Opens"><input className={field} inputMode="url" value={l.url || ""} onChange={(e) => link(i, { url: e.target.value })} placeholder="yourshop.in/new" autoCapitalize="none" /></L>}
                      {l.kind === "whatsapp" && <><L text="WhatsApp number"><input className={field} inputMode="tel" value={l.phone || ""} onChange={(e) => link(i, { phone: e.target.value })} placeholder="98765 43210" /></L><div className="sm:col-span-2"><L text="First message, optional"><input className={field} maxLength={300} value={l.text || ""} onChange={(e) => link(i, { text: e.target.value })} placeholder="Hi, I want to order" /></L></div></>}
                      {l.kind === "upi" && <><L text="UPI ID"><input className={field} value={l.vpa || ""} onChange={(e) => link(i, { vpa: e.target.value })} placeholder="shop@okaxis" autoCapitalize="none" /></L><L text="Paid to"><input className={field} maxLength={60} value={l.name || ""} onChange={(e) => link(i, { name: e.target.value })} placeholder="Your shop name" /></L><L text="Amount ₹, optional"><input className={field} inputMode="decimal" value={l.amount || ""} onChange={(e) => link(i, { amount: e.target.value })} placeholder="Buyer decides" /></L></>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {!f.links.length && <p className="mb-3 text-ui text-muted-foreground">Add the first place people should go. The top button gets your colour</p>}
            <div className="flex flex-wrap gap-2 pt-1">{(Object.keys(KIND) as LinkKind[]).map((k) => <button key={k} type="button" className={cn(btn.secondary, btn.sm)} disabled={f.links.length >= 15} onClick={() => setF((c) => ({ ...c, links: [...c.links, { key: `n${++n}`, kind: k, title: "" }] }))}><Plus />{KIND[k].word}</button>)}</div>
          </Card>

          <Card>
            <Switch label="Latest posts" sub="Your 9 newest posts, updated every few hours. Each can open its own link" on={p.show_posts} onChange={(show_posts) => page({ show_posts })} />
            {p.show_posts && (f.posts.length ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                  {f.posts.map((x) => <button key={x.media_id} type="button" aria-pressed={tile === x.media_id} aria-label={`Set the link of: ${x.caption.slice(0, 60) || "post"}`} onClick={() => setTile(tile === x.media_id ? null : x.media_id)}
                    className={cn("relative aspect-[4/5] overflow-hidden rounded-[4px] bg-soft outline-none focus-visible:ring-2 focus-visible:ring-ring", tile === x.media_id && "ring-2 ring-brand ring-offset-2 ring-offset-card")}>{x.thumb && <img src={x.thumb} alt="" className="size-full object-cover" />}{x.url && <span className="absolute bottom-1 right-1 grid size-4 place-items-center rounded-full bg-brand text-white"><LinkIcon className="size-2.5" aria-hidden /></span>}</button>)}
                </div>
                {open ? <L text={open.caption.slice(0, 90) || "This post opens"}><input className={field} inputMode="url" autoCapitalize="none" value={open.url || ""} placeholder="The post on Instagram" onChange={(e) => setF((c) => ({ ...c, posts: c.posts.map((x) => (x.media_id === tile ? { ...x, url: e.target.value || null } : x)) }))} /></L>
                  : <p className="text-caption text-muted-foreground">Tap a post to give it its own link</p>}
              </div>
            ) : <p className="mt-3 text-caption text-muted-foreground">{demo ? "The sample account has no pictures" : d.exists ? "No saved posts yet. They appear after the next check of this account" : "They appear when you save the page"}</p>)}
          </Card>

          <Card>
            <Switch label="Contact form" sub="Asks for an email or phone number, with consent" on={p.form_on} onChange={(form_on) => page({ form_on })} />
            {p.form_on && <div className="mt-4"><L text="Heading"><input className={field} maxLength={80} value={p.form_title} onChange={(e) => page({ form_title: e.target.value })} placeholder="Get in touch" /></L></div>}
          </Card>
          <Contacts ig={ig} demo={demo} m={m} />
        </div>
        <Preview f={f} ig={ig} demo={demo} photoChanged={photoChanged} />
      </div>
    </div>
  );
}

/** The real page, drawn by the server from the unsaved draft, so what you see is what visitors get. */
function Preview({ f, ig, demo, photoChanged }: { f: Draft; ig?: string; demo: boolean; photoChanged: boolean }) {
  const [html, setHtml] = useState("");
  const [err, setErr] = useState("");
  const { photo, ...page } = f.page;
  const body = JSON.stringify({ ig, sample: demo, ...page, ...(photoChanged ? { photo } : {}), links: f.links });
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => call<{ html: string }>("/api/bio/preview", { method: "POST", body: JSON.parse(body) }).then((r) => { if (on) { setHtml(r.html); setErr(""); } }, (e: Error) => { if (on) setErr(e.message); }), 350);
    return () => { on = false; clearTimeout(t); };
  }, [body]);
  return (
    <aside className="lg:sticky lg:top-20 lg:self-start" aria-label="Preview">
      <p className="mb-2 text-caption text-muted-foreground">{err ? `Preview failed: ${err}` : "Preview"}</p>
      <div className="mx-auto h-[667px] max-w-[375px] overflow-hidden rounded-2xl border border-line-strong bg-card lg:max-h-[calc(100dvh-140px)]">
        {html ? <iframe title="Preview of the page" sandbox="" srcDoc={html} className="size-full" /> : <Skeleton className="size-full" />}
      </div>
    </aside>
  );
}

function Contacts({ ig, demo, m }: { ig?: string; demo: boolean; m: ReturnType<typeof useBioMutations> }) {
  const q = useBioLeads(ig, !demo);
  const list = demo ? demoLeads : q.data || [];
  if (!list.length) return null;
  return (
    <Card title="Contacts from the page" aside={!demo && <a href="/api/automation/leads.csv" className="font-medium text-brand-ink hover:underline">All leads as CSV</a>}>
      <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
        {list.map((l) => (
          <li key={l.id} className="flex items-center gap-3 py-2 text-ui"><span className="min-w-0 flex-1 truncate text-ink">{l.email || (l.phone?.length === 10 ? "+91 " : "+") + l.phone}</span><span className="shrink-0 text-caption text-muted-foreground">{ago(l.captured_at)}</span>
            <button type="button" className={btn.icon} disabled={demo} aria-label={`Delete ${l.email || l.phone}`} onClick={async () => { if (await confirmAsk({ title: "Delete this contact?", body: "Do this when someone asks you to remove their details.", confirm: "Delete" })) m.dropLead.mutate(l.id); }}><Trash2 /></button></li>
        ))}
      </ul>
    </Card>
  );
}
