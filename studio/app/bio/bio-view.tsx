"use client";
/* Link in bio. Phones: your page, tap the part you want to change. Laptops: the parts on the left, the live page on the right. */
import { useEffect, useRef, useState } from "react";
import { ChevronRight, ExternalLink, Eye, FileDown, Globe, MapPin, MoreHorizontal, Palette, Power, Smartphone, SquarePen, Undo2 } from "lucide-react";
import { Desk } from "@/components/app/bio/desk";
import { goodAddress, missing, untouched, useDraft } from "@/components/app/bio/draft";
import { AddressField, ButtonFields, ColorFields, FormFields, LookFields, PickKind, PostsFields } from "@/components/app/bio/fields";
import { PhonePage, type Part } from "@/components/app/bio/phone-page";
import { Preview } from "@/components/app/bio/preview";
import { PutInBio } from "@/components/app/bio/put-in-bio";
import { Visits } from "@/components/app/bio/visits";
import { confirmAsk } from "@/components/app/ask";
import { RowWords, rowCls, useWide } from "@/components/app/clients/pieces";
import { NotConnected } from "@/components/app/connect";
import { CopyButton } from "@/components/app/share";
import { MobileBack } from "@/components/shell/mobile-bar";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { img } from "@/lib/api";
import { compact } from "@/lib/format";
import { demoBio, pictureData, useBio, useBioMutations, type BioData } from "@/lib/pages";
import { cn } from "@/lib/utils";
import { useAccount, useCanEdit, useDemo } from "@/lib/v2";

export function BioView() {
  const demo = useDemo(), { account } = useAccount(), ig = demo ? undefined : account?.ig_user_id;
  const q = useBio(ig, 30), d = demo ? demoBio : q.data;
  if (d && (demo || account)) return <Page key={demo ? "demo" : ig} d={d} ig={ig} demo={demo} username={demo ? "chaiandcode" : account!.username} picture={demo ? null : account!.picture || null} />;
  return (
    <>
      <MobileBack href="/more/" label="More" />
      <PageHeader title="Link in bio" />
      {!account ? <NotConnected icon={Globe} title="Connect Instagram to make your page">One page for the link in your profile: your shop, WhatsApp, UPI, your latest posts and a small contact form</NotConnected>
        : q.isError ? <><ErrorNote what="your page" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /><p className="mt-2.5 text-ui text-muted-foreground">If your page is online, it keeps working</p></>
        : <div role="status" aria-label="Loading your page" className="rounded-3xl bg-card p-5 ring-1 ring-line md:max-w-[560px]"><div className="flex gap-3"><div className="size-14 rounded-full bg-soft" /><div className="flex-1 space-y-2 py-1"><div className="h-5 w-1/2 rounded bg-soft" /><div className="h-4 w-4/5 rounded bg-soft" /></div></div><div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-13 rounded-xl bg-soft" />)}</div><div className="mt-4 grid grid-cols-3 gap-1">{[0, 1, 2].map((i) => <div key={i} className="aspect-[8/7] rounded-md bg-soft" />)}</div></div>}
    </>
  );
}

const TITLE: Record<string, string> = { look: "Name, photo and text", colour: "Colour", address: "Address", posts: "Latest posts", form: "Contact form", add: "What should the button do?" };

function Page({ d, ig, demo, username, picture }: { d: BioData; ig?: string; demo: boolean; username: string; picture: string | null }) {
  const canEdit = useCanEdit(), wide = useWide(), roomy = useWide(1280), ed = useDraft(d, ig), m = useBioMutations(ig);
  const [part, setPart] = useState<Part>(""), [row, setRow] = useState(""), [panel, setPanel] = useState<"" | "visits" | "put" | "look">(""), [fresh, setFresh] = useState(false);
  const { f, base, dirty } = ed, live = base.page.published, busy = m.save.isPending;
  // A page that does not exist yet starts with the Instagram picture. The server takes the same one when the page is saved for the first time.
  const start = d.exists || f.page.photo !== base.page.photo ? null : picture, [startPhoto, setStartPhoto] = useState<string | null>(null);
  useEffect(() => {
    if (d.exists || !picture) return;
    let on = true;
    fetch(img(picture)!).then((r) => r.blob()).then((b) => pictureData(new File([b], "picture"), 400, 400, true)).then((x) => { if (on) setStartPhoto(x); }, () => {});
    return () => { on = false; };
  }, [d.exists, picture]);
  const url = d.url || "", host = (url ? url.replace(/\/b\/.*$/, "") : typeof location === "undefined" ? "" : location.origin).replace(/^https?:\/\//, "");
  const no = () => toast("This is the sample page, so nothing is saved");

  const save = (published: boolean) => {
    if (demo) return no();
    const bad = f.links.find((l) => missing(l));
    if (bad) { toast(`${bad.title ? `“${bad.title}”` : "One button"}: ${missing(bad)!.replace(/^N/, "n")}`); if (wide) setRow(bad.key); else setPart(`b:${bad.key}`); return; }
    if (!goodAddress(f.page.slug)) { toast("The address needs 3 to 30 letters, numbers, dots or dashes"); if (!wide) setPart("address"); return; }
    const { photo, ...page } = f.page, posts = Object.fromEntries(d.posts.map((p) => [p.media_id, f.urls[p.media_id] || null]));
    m.save.mutate({ ...page, published, ...(photo !== base.page.photo ? { photo } : {}), links: f.links, posts: Object.entries(posts).map(([media_id, u]) => ({ media_id, url: u })) }, {
      onSuccess: (r) => { ed.saved(r); setRow(""); if (published && !live) { setFresh(true); setPanel("put"); } else toast(published ? "Saved. Your page shows the changes" : live ? "The page is off" : "Saved. The page is still off"); },
    });
  };
  const off = async () => { if (demo) return no(); if (await confirmAsk({ title: "Turn the page off?", body: "Visitors read that it is not available. Your buttons and counts stay, and you can turn it on again.", confirm: "Turn off" })) save(false); };

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger className={wide ? cn(btn.secondary, "w-11 px-0") : cn(btn.icon, "text-ink")} aria-label="More for your page"><MoreHorizontal /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-66">
        {!wide && canEdit && <><DropdownMenuItem onClick={() => setPart("colour")}><Palette />Colour and dark page</DropdownMenuItem><DropdownMenuItem onClick={() => setPart("address")}><MapPin />Address</DropdownMenuItem><DropdownMenuItem onClick={() => setPart("form")}><SquarePen />Contact form</DropdownMenuItem><DropdownMenuSeparator /></>}
        {!wide && (dirty || !live) && <DropdownMenuItem onClick={() => setPanel("look")}><Eye />See how it looks</DropdownMenuItem>}
        {live && <DropdownMenuItem onClick={() => (demo ? no() : window.open(url, "_blank", "noreferrer"))}><ExternalLink />See the live page</DropdownMenuItem>}
        {live && (dirty || !canEdit) && <DropdownMenuItem onClick={() => setPanel("put")}><Smartphone />Put it in my Instagram bio</DropdownMenuItem>}
        {demo ? <DropdownMenuItem onClick={no}><FileDown />Download all contacts</DropdownMenuItem> : <DropdownMenuItem render={<a href="/api/automation/leads.csv" />}><FileDown />Download all contacts</DropdownMenuItem>}
        {!live && dirty && canEdit && <><DropdownMenuItem onClick={() => save(false)}><SquarePen />Save, but keep it off</DropdownMenuItem><DropdownMenuItem onClick={ed.discard}><Undo2 />Discard my changes</DropdownMenuItem></>}
        {live && canEdit && <DropdownMenuItem onClick={off}><Power />Turn the page off</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const main = (cls?: string) => !canEdit ? (live && !demo ? <CopyButton text={url} className={cn(btn.tall, cls)} /> : null)
    : !live ? <button type="button" className={cn(btn.primary, cls)} disabled={busy} onClick={() => save(true)}>{busy ? "Putting it online" : d.exists ? "Turn my page on" : "Put my page online"}</button>
    : dirty ? <><button type="button" className={cn(btn.secondary, btn.tall)} disabled={busy} onClick={ed.discard}>Discard</button><button type="button" className={cn(btn.primary, cls)} disabled={busy} onClick={() => save(true)}>{busy ? "Saving" : wide ? "Save changes" : "Save"}</button></>
    : <button type="button" className={cn(btn.primary, cls)} onClick={() => { setFresh(false); setPanel("put"); }}>Put it in my Instagram bio</button>;

  const bar = main("flex-1"), s = d.stats, key = part.startsWith("b:") ? part.slice(2) : "", sheet = useRef<HTMLDivElement>(null);
  const shut = () => { // a new button that nobody touched does not stay behind; anything typed does
    const l = f.links.find((x) => x.key === key);
    if (l && untouched(l)) ed.drop(l.key, true);
    setPart("");
  };
  const openRow = (k: string) => { const l = f.links.find((x) => x.key === row); if (l && k !== row && untouched(l)) ed.drop(l.key, true); setRow(k); };
  const hint = ed.behind ? "Someone saved this page after you. Saving puts your version online" : dirty && live ? "Not online yet. Save to show your changes" : dirty ? "Your changes are kept here until you save them" : null;
  const state = live ? url.replace(/^https?:\/\//, "") : d.exists ? "The page is off. Nobody can open it" : canEdit ? `A page for the link on @${username}, ready to go online` : `There is no page for @${username} yet`;

  return (
    <div>
      <MobileBack href="/more/" label="Link in bio">{menu}</MobileBack>
      <PageHeader title="Link in bio" className={cn("md:mb-6!", !wide && "sr-only")} sub={hint ? <span role="status" className="text-warn">{hint}</span> : state}>
        {wide && <>{menu}{live && (demo ? <button type="button" className={cn(btn.secondary, btn.tall)} onClick={no}>Copy link</button> : canEdit && <CopyButton text={url} className={btn.tall} />)}{main()}</>}
      </PageHeader>

      {wide ? (
        <div className="grid grid-cols-[minmax(0,1fr)_268px] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-8">
          <div className="min-w-0 space-y-4">
            {s && <div className="grid grid-cols-3 gap-3 xl:gap-4">{([["Visits", s.views], ["Taps", s.clicks], [roomy ? "Contacts left" : "Contacts", s.contacts]] as const).map(([k, v]) => <button key={k} type="button" onClick={() => setPanel("visits")} className="card-surface hover-card rounded-2xl px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="block text-ui text-muted-foreground">{k}<span className="max-[1399px]:hidden">, 30 days</span></span><span className="mt-0.5 block text-h3 font-semibold tracking-[-0.02em] text-ink tnum">{compact(v)}</span><span className="block text-caption text-muted-foreground min-[1400px]:hidden">30 days</span></button>)}</div>}
            <Desk ed={ed} d={d} username={username} picture={start} host={host} live={live} demo={demo} canEdit={canEdit} open={row} setOpen={openRow} />
          </div>
          <Preview ed={ed} ig={ig} demo={demo} startPhoto={start && startPhoto} className="sticky top-9" />
        </div>
      ) : (
        <>
          <p role="status" className={cn("mb-2.5 text-ui", hint ? "text-warn" : "text-muted-foreground")}>{hint || (!canEdit ? state : live ? "Tap any part to change it" : d.exists ? "The page is off. Tap any part to change it" : "Your page is ready. Tap any part to change it")}</p>
          <PhonePage ed={ed} d={d} username={username} picture={start} taps={live && s ? s.links : null} canEdit={canEdit} onPart={setPart} />
          {s && <button type="button" onClick={() => setPanel("visits")} className={cn(rowCls, "card-surface mt-3 rounded-2xl px-4")}><RowWords title={`${compact(s.views)} ${s.views === 1 ? "visit" : "visits"}, ${compact(s.clicks)} ${s.clicks === 1 ? "tap" : "taps"}`} sub={`Last 30 days, ${s.contacts ? `${compact(s.contacts)} left a contact` : "no new contacts"}`} /><ChevronRight className="size-5 shrink-0 text-ink-2" aria-hidden /></button>}
          {/* Above the bottom bar, on a band of page colour, so what scrolls under it does not show through */}
          {bar && <div className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 flex gap-2.5 bg-linear-to-t from-page from-70% to-transparent px-4 pb-3 pt-8 *:pointer-events-auto print:hidden">{bar}</div>}
          <Dialog open={!!part} onOpenChange={(v) => { if (!v) shut(); }}>
            {/* The sheet itself gets the focus, not its first box: otherwise the keyboard covers it at once */}
            <DialogContent ref={sheet} initialFocus={sheet} className="gap-0">
              <DialogTitle className="mb-4 pr-12 text-title font-semibold tracking-[-0.015em] text-ink">{TITLE[part] || f.links.find((l) => l.key === key)?.title || "New button"}</DialogTitle>
              {part === "look" && <LookFields ed={ed} username={username} picture={start} />}
              {part === "colour" && <ColorFields ed={ed} />}
              {part === "address" && <AddressField ed={ed} host={host} live={live} />}
              {part === "posts" && <PostsFields ed={ed} d={d} demo={demo} />}
              {part === "form" && <FormFields ed={ed} />}
              {part === "add" && <PickKind onPick={(k) => setPart(`b:${ed.add(k)}`)} />}
              {key && <ButtonFields ed={ed} id={key} onGone={() => setPart("")} />}
              {part !== "add" && <button type="button" className={cn(btn.primary, "mt-5 w-full")} onClick={shut}>Done</button>}
            </DialogContent>
          </Dialog>
        </>
      )}
      <Sheet open={panel === "look"} onClose={() => setPanel("")} title="How visitors see it"><div className="-mx-4 -my-5 h-[calc(100%+40px)]"><Preview ed={ed} ig={ig} demo={demo} startPhoto={start && startPhoto} plain /></div></Sheet>
      <Visits open={panel === "visits"} onClose={() => setPanel("")} ig={ig} demo={demo} canEdit={canEdit} />
      <PutInBio open={panel === "put"} onClose={() => setPanel("")} url={url || `${host}/b/${base.page.slug}`} username={username} demo={demo} fresh={fresh} />
    </div>
  );
}
