"use client";
/* One campaign: how many posts are live and who is late (the blue card), the creators with the next step for each, screenshots to check, money, results. */
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpDown, Download, Flag, Image as ImageIcon, MoreHorizontal, Plus, RefreshCw, Settings2, UserPlus } from "lucide-react";
import { AddToCampaign } from "@/components/app/add-to-campaign";
import { openedByThem, ProofSheet } from "@/components/app/creator-links";
import { WhatsAppButton, WhatsAppLink } from "@/components/app/share";
import { MobileBack } from "@/components/shell/mobile-bar";
import { Avatar } from "@/components/ui/avatar";
import { Fab } from "@/components/ui/bottom-actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { Thumb } from "@/components/ui/thumb";
import { toast } from "@/components/ui/toast";
import { api, ApiError, img } from "@/lib/api";
import { plainError } from "@/lib/errors";
import { compact, inr, istDay, rate } from "@/lib/format";
import { creatorPage, useCreatorLinkMutations, useCreatorLinks, type CreatorLink, type Proof } from "@/lib/pages";
import { qk, usePipeline } from "@/lib/queries";
import type { CampaignReport, Deliverable } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { LinksCard } from "./campaign-links";
import { MoneyCard, moneyWords, TaxSheet } from "./campaign-money";
import { PickCreators } from "./campaign-pick";
import { PostSheet, useMarkPosted } from "./campaign-post";
import { CampaignSettings } from "./campaign-settings";
import { briefText, exact, kindWord, liveWords, numbersText, onDay, plural, postLine, remindText, rupees, writeText } from "./campaign-words";

const nameOf = (d: { name: string | null; username: string }) => d.name || "@" + d.username;
/** Late first, then by date. */
const byNeed = (a: Deliverable, b: Deliverable) => Number(b.missed) - Number(a.missed) || (a.due || "9").localeCompare(b.due || "9") || a.id - b.id;
const most = (of: (d: Deliverable) => number | null) => (a: Deliverable, b: Deliverable) => (of(b) ?? -1) - (of(a) ?? -1);
const SORTS = {
  next: { word: "Most urgent first", by: byNeed },
  name: { word: "Name, A to Z", by: (a: Deliverable, b: Deliverable) => nameOf(a).localeCompare(nameOf(b)) },
  status: { word: "Live posts first", by: (a: Deliverable, b: Deliverable) => Number(b.status === "posted") - Number(a.status === "posted") },
  fee: { word: "Highest fee first", by: most((d) => d.fee) },
  views: { word: "Most views first", by: most((d) => d.views) },
  likes: { word: "Most likes and comments first", by: most((d) => d.engagements) },
};
type Sort = keyof typeof SORTS;
/** The chosen order, then what is urgent. Cancelled posts always stand last. */
const sorted = (ds: Deliverable[], by: Sort) => [...ds].sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || SORTS[by].by(a, b) || byNeed(a, b));
// The next step of a row: words on a phone, a button on wider screens.
const STEP = "h-11 min-w-11 justify-center -mr-2 rounded-lg px-2 text-ui font-medium text-brand md:mr-0 md:border md:border-line-strong md:bg-card md:px-4 md:text-body md:text-ink md:shadow-xs md:hover:bg-soft";
const SEND = cn(STEP, "bg-transparent bg-none shadow-none hover:brightness-100 md:h-11 [&_svg]:hidden");

export function CampaignPage({ id }: { id: number }) {
  const qc = useQueryClient(), canEdit = useCanEdit();
  const q = useQuery({ queryKey: qk.campaign(id), queryFn: () => api.campaign(id), retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2 });
  const links = useCreatorLinks(id), pipe = usePipeline(), pages = useCreatorLinkMutations(id);
  const [sheet, setSheet] = useState<"pick" | "add" | "settings" | "tax" | null>(null), [picked, setPicked] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("next"), [post, setPost] = useState<{ id: number; open: boolean } | null>(null), [proof, setProof] = useState<{ p: Proof; open: boolean } | null>(null);
  const changed = () => { for (const queryKey of [qk.campaign(id), qk.campaigns, ["creator"], ["creator-links", id]]) qc.invalidateQueries({ queryKey }); };
  const mark = useMarkPosted(id, changed);
  const check = useMutation({
    mutationFn: () => api.matchCampaign(id),
    onSuccess: (r) => { changed(); toast(r.errors[0] ? plainError(new Error(r.errors[0])) : r.matched ? `${plural(r.matched, "new live post")} found` : r.refreshed ? "No new posts. The numbers are up to date" : "No new posts found"); },
    onError: (e) => toast(plainError(e)),
  });

  if (!q.data) return (
    <div>
      <MobileBack href="/campaigns/" label="Campaigns" />
      {q.isError ? (q.error instanceof ApiError && q.error.status === 404
        ? <Empty icon={Flag} title="This campaign does not exist any more" action={<Link href="/campaigns/" className={btn.primary}>See all campaigns</Link>}>It was deleted, or the link is not complete</Empty>
        : <ErrorNote what="this campaign" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />) : <Waiting />}
    </div>
  );
  const r = q.data, { campaign: c, totals: t, status: s } = r;
  const rows = sorted(r.deliverables, sort), active = rows.filter((d) => d.status !== "cancelled"), money = moneyWords(t);
  const creators = [...new Map(active.map((d) => [d.username, nameOf(d)]))].map(([username, name]) => ({ username, name }));
  const waiting = (links.data?.proofs || []).filter((p) => p.status === "new");
  const pageOf = (u: string) => links.data?.pages.find((p) => p.username === u), person = (u: string) => pipe.data?.items.find((p) => p.username === u);
  const when = c.starts ? (c.ends ? `${onDay(c.starts)} to ${onDay(c.ends)}` : `From ${onDay(c.starts)}`) : c.ends ? `Until ${onDay(c.ends)}` : "";
  const add = () => setSheet("pick");
  const step = (d: Deliverable, long = false) => <NextStep d={d} campaign={c} page={pageOf(d.username)} phone={person(d.username)?.phone} asked={waiting.some((p) => p.deliverable_id === d.id)} canEdit={canEdit} pages={links.data ? "here" : links.isError ? "failed" : "loading"} onMade={pages.fresh} long={long} onPosted={() => mark.mutate({ d, name: nameOf(d) })} busy={mark.isPending && mark.variables.d.id === d.id} />;
  const shown = r.deliverables.find((d) => d.id === post?.id);
  const menu = (cls: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger className={cls} aria-label="More for this campaign"><MoreHorizontal aria-hidden /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {s.posted > 0 && <DropdownMenuItem className="md:hidden" render={<Link href={`/report/?campaign=${id}`} />}><Download aria-hidden />Results as PDF</DropdownMenuItem>}
        {canEdit && <DropdownMenuItem disabled={check.isPending || !active.length} onClick={() => check.mutate()}><RefreshCw aria-hidden />Check Instagram now</DropdownMenuItem>}
        {canEdit && <DropdownMenuItem onClick={() => setSheet("settings")}><Settings2 aria-hidden />Campaign settings</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div>
      <MobileBack href="/campaigns/" label="Campaigns">{(canEdit || s.posted > 0) && menu(cn(btn.icon, "-mr-2.5"))}</MobileBack>
      <Link href="/campaigns/" className="-mt-2 mb-1 hidden h-11 w-fit items-center gap-2 rounded-lg pr-2 text-ui text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"><ArrowLeft className="size-4.5" aria-hidden />All campaigns</Link>
      <PageHeader title={c.name} sub={[when, c.client && `for ${c.client}`].filter(Boolean).join(", ").replace(/^f/, "F") || undefined} className="mb-3.5! md:mb-6!">
        <span className="hidden items-center gap-2.5 md:flex">
          {canEdit && menu(cn(btn.secondary, "h-12 w-12 px-0"))}
          {s.posted > 0 && <Link href={`/report/?campaign=${id}`} className={cn(btn.secondary, "h-12")}><Download aria-hidden />Results as PDF</Link>}
          {canEdit && <button type="button" className={btn.primary} onClick={add}><Plus aria-hidden />Add a creator</button>}
        </span>
      </PageHeader>
      {q.isError && <ErrorNote bare what="the newest numbers" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} className="mb-3" />}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start md:gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:gap-5">
        <div className="contents xl:flex xl:flex-col xl:gap-4">
          {active.length ? (
            <section aria-label="How it is going" className="cobalt-hero order-1 rounded-2xl px-5 py-4 shadow-none! md:col-span-2 md:px-6 md:py-5.5">
              <div className="flex items-center justify-between gap-3"><h2 className="text-title font-semibold tracking-[-0.02em] text-white">{liveWords(s.posted, active.length)}</h2>{s.missed > 0 && <span className="shrink-0 rounded-md bg-white/18 px-2.5 py-1 text-caption font-medium text-white">{s.missed} {s.missed === 1 ? "is" : "are"} late</span>}</div>
              <div aria-hidden className="mb-3 mt-3.5 h-2 overflow-hidden rounded-full bg-white/25 md:mb-4.5 md:mt-4"><div className="h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${(s.posted / active.length) * 100}%` }} /></div>
              <p className="text-ui text-white/85 md:hidden">{t.views ? `${compact(t.views)} views so far` : "No views yet"}. {t.budget != null && !money.over ? `${exact(t.budget_left ?? 0)} left of ${exact(t.budget)}` : money.big}</p>
              <dl className="hidden flex-wrap gap-x-12 gap-y-3 md:flex">
                {[["Views so far", t.views ? compact(t.views) : "None yet"], ["Likes and comments", t.engagements ? compact(t.engagements) : "None yet"], ["Cost per 1,000 views", t.cpm ? rate(t.cpm) : "–"]].map(([k, v]) => <div key={k}><dt className="text-ui text-white/82">{k}</dt><dd className="text-h3 font-semibold tracking-[-0.02em] text-white tnum">{v}</dd></div>)}
              </dl>
            </section>
          ) : (
            <Empty className="order-1 md:col-span-2" icon={UserPlus} title="Who will post for you?" action={canEdit && <button type="button" className={btn.primary} onClick={add}><Plus aria-hidden />Add a creator</button>}>Add the first creator. They get their own page with the brief, and you see here who is late and who is live</Empty>
          )}

          {rows.length > 0 && (
            <section aria-label="Creators" className="card-surface order-2 rounded-2xl px-4 md:col-span-2 md:px-5">
              {/* A few posts need no sorting on a phone: what is urgent stands on top. */}
              {rows.length > 1 && (
                <div className={cn("items-center justify-between gap-3 border-b border-line py-1", rows.length > 5 ? "flex" : "hidden md:flex")}>
                  <p className="text-ui text-muted-foreground">{plural(active.length, "post")}{rows.length > active.length && `, ${rows.length - active.length} cancelled`}</p>
                  <DropdownMenu>
                    <DropdownMenuTrigger className={cn(btn.ghost, "-mr-3 text-ui")} aria-label={`Sorted by: ${SORTS[sort].word}. Change the order`}><ArrowUpDown aria-hidden />{SORTS[sort].word}</DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-76"><DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>{Object.entries(SORTS).map(([k, v]) => <DropdownMenuRadioItem key={k} value={k} closeOnClick>{v.word}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
              <ul className="divide-y divide-line">
                {rows.map((d) => {
                  const l = postLine(d);
                  return (
                    <li key={d.id} className="relative flex min-h-19 items-center gap-3 py-3">
                      <Avatar src={img(d.picture)} name={nameOf(d)} size={44} className={cn(d.status === "cancelled" && "opacity-55")} />
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={() => setPost({ id: d.id, open: true })} className="block max-w-full truncate text-left text-lead font-medium text-ink outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring">{nameOf(d)}</button>
                        <p className={cn("text-ui", l.late ? "text-bad" : "text-muted-foreground")}>{l.long ? <><span className="md:hidden">{l.text}</span><span className="hidden md:inline">{l.long}</span></> : l.text}</p>
                      </div>
                      <span className="hidden w-22 text-right text-body text-ink tnum md:block">{d.fee != null && d.status !== "cancelled" ? rupees(d.fee) : ""}</span>
                      <span className="z-[1] flex shrink-0 justify-end md:w-38">{step(d)}</span>
                    </li>
                  );
                })}
              </ul>
              {canEdit && active.some((d) => d.status === "planned") && (!c.brief || (!c.brand && !c.hashtags)) && (
                <p className="border-t border-line py-3.5 text-ui text-muted-foreground">{!c.brief ? "The brief is still empty, so creators see only their post and the date. " : "We cannot find live posts yet: the brand’s @name and a hashtag are missing. "}
                  <button type="button" onClick={() => setSheet("settings")} className="hit font-medium text-brand outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring">{!c.brief ? "Write the brief" : "Add one"}</button></p>
              )}
            </section>
          )}
          {active.length > 0 && <Results r={r} className="order-5 md:col-span-2" />}
        </div>

        <div className="contents xl:flex xl:flex-col xl:gap-4">
          {links.isError && !links.data && active.length > 0 && <ErrorNote className="order-3 md:col-span-2" what="the creator pages and screenshots" error={links.error} retrying={links.isFetching} onRetry={() => links.refetch()} />}
          {waiting.length > 0 && (
            <ul className="card-surface order-3 divide-y divide-line rounded-2xl px-4 md:col-span-2 md:px-5 xl:order-4">
              {waiting.map((p) => {
                const who = r.deliverables.find((d) => d.id === p.deliverable_id);
                return (
                  <li key={p.id} className="flex items-center gap-3 py-4">
                    <ImageIcon aria-hidden className="mx-0.5 size-5.5 shrink-0 text-brand md:hidden" /><Thumb src={p.image} className="hidden w-12 md:grid" />
                    <div className="min-w-0 flex-1"><h2 className="text-lead font-medium text-ink">{nameOf(who || { name: null, username: p.username })} sent a screenshot</h2><p className="text-ui text-muted-foreground">{canEdit ? "Check the numbers before they count" : "The numbers count once someone has checked them"}</p></div>
                    {canEdit && <button type="button" className={btn.secondary} aria-label={`Check the screenshot from ${nameOf(who || { name: null, username: p.username })}`} onClick={() => setProof({ p, open: true })}>Check</button>}
                  </li>
                );
              })}
            </ul>
          )}
          <MoneyCard r={r} canEdit={canEdit} onBudget={() => setSheet("settings")} onTax={() => setSheet("tax")} className="order-4 md:col-span-2 xl:order-3" />
          {!canEdit && <About c={c} className="order-5 md:col-span-2 xl:order-4" />}
          <LinksCard c={c} creators={creators} canEdit={canEdit} onSettings={() => setSheet("settings")} className="order-6 md:col-span-2 xl:order-5" />
        </div>
      </div>

      {canEdit && active.length > 0 && <Fab icon={Plus} onClick={add}>Add a creator</Fab>}
      <PickCreators open={sheet === "pick"} onClose={() => setSheet(null)} campaign={c.name} inside={creators.map((x) => x.username)} onPick={(u) => { setPicked(u); setSheet("add"); }} />
      <AddToCampaign open={sheet === "add"} onClose={() => setSheet(null)} usernames={picked} campaign={{ id, name: c.name }} />
      <CampaignSettings c={c} open={sheet === "settings"} onClose={() => setSheet(null)} onSaved={changed} />
      <TaxSheet open={sheet === "tax"} onClose={() => setSheet(null)} fees={active.filter((d) => d.fee).sort((a, b) => Number(b.status === "posted") - Number(a.status === "posted")).map((d) => ({ name: nameOf(d), fee: d.fee! }))} />
      {shown && <PostSheet d={shown} name={nameOf(shown)} campaign={c} open={!!post?.open} onClose={() => setPost((p) => p && { ...p, open: false })} onSaved={changed} page={pageOf(shown.username)}
        stages={pipe.data?.items || { missing: pipe.isError ? <ErrorNote bare what="where it stands with them" error={pipe.error} retrying={pipe.isFetching} onRetry={() => pipe.refetch()} /> : <p role="status" className="text-ui text-muted-foreground">Getting where it stands</p> }} next={canEdit && !links.isLoading && (shown.status === "planned" || (shown.status === "posted" && !shown.url && !shown.insights && links.data && !waiting.some((p) => p.deliverable_id === shown.id))) ? step(shown, true) : null} />}
      {proof && <ProofSheet key={proof.p.id} id={id} p={proof.p} open={proof.open} onClose={() => setProof((p) => p && { ...p, open: false })} name={nameOf(r.deliverables.find((d) => d.id === proof.p.deliverable_id) || { name: null, username: proof.p.username })} kind={kindWord(r.deliverables.find((d) => d.id === proof.p.deliverable_id)?.kind || "reel")} />}
    </div>
  );
}

/** Does the creator know about this post? Their page shows all their posts, so they do once they opened it after this one was added.
 *  Whether a link was really sent is written down nowhere: a link that exists and was never opened may lie in a chat or not. */
function told(d: Deliverable & { created_at?: string }, page: CreatorLink | undefined): "yes" | "no" | "unsure" {
  if (!page) return "no";
  const seen = openedByThem(page);
  if (!seen || !d.created_at) return "unsure";
  return new Date(seen) >= new Date(d.created_at) ? "yes" : "no";
}
const WRITE = {
  brief: { text: briefText, short: "Send brief", long: "Send the brief" },
  remind: { text: remindText, short: "Remind", long: "Remind on WhatsApp" },
  either: { text: writeText, short: "Write to them", long: "Write to them on WhatsApp" }, // right in both cases
  numbers: { text: numbersText, short: "Ask for numbers", long: "Ask for the numbers" },
};

/** What to do next about one post. `long`: the main button inside its sheet. */
function NextStep({ d, campaign, page, phone, asked, canEdit, pages, onMade, onPosted, busy, long }: {
  d: Deliverable; campaign: CampaignReport["campaign"]; page: CreatorLink | undefined; phone?: string | null; asked: boolean; canEdit: boolean; pages: "here" | "loading" | "failed"; onMade: () => void; onPosted: () => void; busy: boolean; long: boolean;
}) {
  if (d.status === "cancelled") return null;
  if (d.status === "posted" && d.url) return long ? null : <a href={d.url} target="_blank" rel="noreferrer" aria-label={`See the post of ${nameOf(d)}`} className={cn("inline-flex items-center outline-none focus-visible:ring-2 focus-visible:ring-ring", STEP)}><span>See<span className="hidden md:inline"> the post</span></span></a>;
  if (!canEdit || (d.status === "posted" && (d.insights || asked || pages !== "here"))) return null;
  const today = d.kind === "story" && d.due?.slice(0, 10) === istDay();
  if (today && d.status === "planned" && !long) return <button type="button" disabled={busy} onClick={onPosted} className={cn("inline-flex items-center outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", STEP)}>Mark as posted</button>;
  if (pages === "loading") return null;
  const kind = d.status === "posted" ? "numbers" : ({ yes: "remind", no: "brief", unsure: "either" } as const)[pages === "here" ? told(d, page) : "unsure"];
  const { text: words, short, long: full } = WRITE[kind], of = { campaign: campaign.name, kind: d.kind, due: d.due?.slice(0, 10) };
  const text = long ? full : kind === "brief" ? <span>Send <span className="hidden md:inline">the </span>brief</span> : short;
  const cls = long ? "flex-1" : SEND;
  // A page that is open already needs no waiting. Otherwise the link is made in the same tap.
  return page?.url ? <WhatsAppLink phone={phone} text={words(of, page.url)} className={cls}>{text}</WhatsAppLink>
    : <WhatsAppButton phone={phone} make={async () => { const url = await creatorPage(campaign.id, d.username); onMade(); return words(of, url); }} className={cls}>{text}</WhatsAppButton>;
}

/** What it brought, each number with one line that explains it. */
function Results({ r, className }: { r: CampaignReport; className?: string }) {
  const t = r.totals, ad = r.ad_label, live = r.deliverables.filter((d) => d.status === "posted");
  if (!t.views && !t.engagements) return (
    <section className={cn("card-surface rounded-2xl p-4 md:p-5", className)}><h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Results</h2>
      <p className="mt-1 text-body text-muted-foreground">{!live.length ? "Views, likes and what each view costs stand here once the first post is live" : live.some((d) => d.url) ? "We have not read the numbers yet. That happens every 6 hours, or with Check Instagram now" : "The numbers of a story come from a screenshot. Ask the creator for it"}</p></section>
  );
  const perView = t.cpm == null ? null : t.cpm / 1000;
  const rows: [string, string, string][] = [
    ["Views", t.views ? compact(t.views) : "–", "From reels, and from screenshots you checked. Instagram shows no views for other posts"],
    ["Likes and comments", t.engagements ? compact(t.engagements) : "–", t.engagements ? `${compact(t.likes)} likes and ${compact(t.comments)} comments` : "Not read yet"],
    ["Cost per view", perView == null ? "–" : rate(perView < 1 ? Math.round(perView * 100) / 100 : Math.round(perView * 10) / 10), perView == null ? "Needs a fee and views" : `${rate(t.cpm!)} for 1,000 views. Fees of the posts with views, divided by those views`],
    ["Cost per like or comment", t.cpe == null ? "–" : rate(t.cpe), t.cpe == null ? "Needs a fee and likes" : "Fees of the live posts, divided by their likes and comments"],
    ["What this would cost as ads", t.emv ? inr(t.emv) : "–", "An estimate from views and likes. It is not money you earned"],
  ];
  const silent = live.filter((d) => d.disclosure && d.disclosure !== "properly_disclosed").map((d) => nameOf(d));
  return (
    <section className={cn("card-surface rounded-2xl px-4 pb-1 pt-4 md:px-5 md:pt-5", className)}>
      <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Results</h2>
      <dl className="mt-1 divide-y divide-line">
        {rows.map(([k, v, why]) => <div key={k} className="flex items-center justify-between gap-4 py-3"><dt className="min-w-0"><span className="block text-body text-ink">{k}</span><span className="block text-ui text-muted-foreground">{why}</span></dt><dd className="shrink-0 text-lead font-medium text-ink tnum">{v}</dd></div>)}
        {ad.checked > 0 && <div className="flex items-center justify-between gap-4 py-3"><dt className="min-w-0"><span className="block text-body text-ink">#ad in the caption</span><span className="block text-ui text-muted-foreground">{silent.length ? `Not found for ${silent.join(", ")}. ` : ""}We read captions only. Instagram’s own paid partnership label is not visible to us, so look at the post before you write to them</span></dt><dd className={cn("shrink-0 text-lead font-medium tnum", ad.missing ? "text-warn" : "text-ink")}>{ad.checked - ad.missing} of {ad.checked}</dd></div>}
      </dl>
    </section>
  );
}

/** For people who may only look: what the settings say, as text. */
function About({ c, className }: { c: CampaignReport["campaign"]; className?: string }) {
  const rows = [["Brief for the creators", c.brief], ["What it should bring", c.goal], ["Hashtags", c.hashtags], ["The brand", c.brand && "@" + c.brand]].filter(([, v]) => v);
  return (
    <section className={cn("card-surface rounded-2xl p-4 md:p-5", className)} aria-labelledby="about-h">
      <h2 id="about-h" className="text-title font-semibold tracking-[-0.015em] text-ink">About this campaign</h2>
      {rows.length ? <dl className="mt-3 space-y-3">{rows.map(([k, v]) => <div key={k}><dt className="text-ui text-muted-foreground">{k}</dt><dd className="whitespace-pre-line text-body text-ink [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
        : <p className="mt-1 text-body text-muted-foreground">There is no brief, goal or hashtag yet</p>}
    </section>
  );
}

function Waiting() {
  return (
    <div role="status" aria-label="Loading the campaign" className="space-y-3 md:space-y-4">
      <div className="space-y-2 md:pt-9"><div className="h-9 w-64 max-w-full rounded-lg bg-soft" /><div className="h-4 w-36 rounded bg-soft" /></div>
      <div className="h-28 rounded-2xl bg-soft md:h-40" />
      <div className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">{[0, 1, 2].map((i) => <div key={i} className="flex min-h-19 items-center gap-3"><div className="size-11 shrink-0 rounded-full bg-soft" /><div className="flex-1 space-y-2"><div className="h-4 w-32 rounded bg-soft" /><div className="h-3.5 w-44 max-w-full rounded bg-soft" /></div></div>)}</div>
    </div>
  );
}
