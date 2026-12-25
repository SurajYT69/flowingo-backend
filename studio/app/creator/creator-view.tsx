"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Bookmark, Ellipsis } from "lucide-react";
import { AddToCampaign } from "@/components/app/add-to-campaign";
import { kindWord, onDay, plural } from "@/components/app/creators/campaign-words";
import { GetPerson, useLeft } from "@/components/app/creators/find-new";
import { About, Named, TopicDialog, VisitLinkDialog, YouTubeDialog } from "@/components/app/creators/person-about";
import { useBack } from "@/components/app/creators/person-back";
import { Numbers } from "@/components/app/creators/person-numbers";
import { LatestPosts, PostByPost } from "@/components/app/creators/person-posts";
import { AskDialog, AskRow, SharedNumbers, useRealNumbers } from "@/components/app/creators/person-real";
import { Fold, RowButton, RowLink } from "@/components/app/creators/person-rows";
import { lookupProblem, nameOf, placeOf, shortName } from "@/components/app/creators/person-words";
import { Outreach } from "@/components/app/outreach";
import { OtherPrices, PriceCard, QuoteCheck } from "@/components/app/rate-card";
import { SaveCreator } from "@/components/app/save-creator";
import { StageMenu } from "@/components/app/stage-menu";
import { MobileBack } from "@/components/shell/mobile-bar";
import { Avatar } from "@/components/ui/avatar";
import { BottomActions } from "@/components/ui/bottom-actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { api, ApiError, img } from "@/lib/api";
import { istDay, moment } from "@/lib/format";
import { qk, useLists, useLookup } from "@/lib/queries";
import type { Creator } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

export function CreatorView() {
  const u = (useSearchParams().get("u") || "").trim().replace(/^@/, "").toLowerCase();
  const back = useBack(), canEdit = useCanEdit();
  const q = useQuery({ queryKey: qk.creator(u), queryFn: () => api.creator(u), enabled: !!u, retry: false });
  if (q.data) return <Person key={u} c={q.data} back={back} canEdit={canEdit} old={q.isError ? <ErrorNote bare what="the latest numbers" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} /> : null} />;
  const unknown = q.error instanceof ApiError && q.error.status === 404;
  return (
    <div>
      <MobileBack {...back} />
      <BackLink {...back} />
      {!u ? <Empty title="Pick a creator" action={<Link href="/discover/" className={btn.primary}>Find creators</Link>}>Open one of the creators you know to see their numbers</Empty>
        : unknown ? (canEdit ? <GetPerson name={u} /> : <Empty title={`You do not know @${u} yet`}>Someone in your team who can write has to get their numbers first</Empty>)
        : q.isError ? <ErrorNote what="this creator" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} />
        : <Loading />}
    </div>
  );
}

const BackLink = ({ label, ...to }: ReturnType<typeof useBack>) => <Link {...to} className="hit mb-5 inline-flex items-center gap-2 rounded-sm text-body text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring max-md:hidden"><ArrowLeft className="size-4.5" aria-hidden />{label}</Link>;

const aside = "lg:col-start-2 lg:row-span-2 lg:row-start-1";
type Panel = "save" | "camp" | "price" | "write" | "real" | "topic" | "youtube" | "link";

function Person({ c, back, canEdit, old }: { c: Creator; back: ReturnType<typeof useBack>; canEdit: boolean; old: React.ReactNode }) {
  const m = c.metrics, u = c.username, name = nameOf(c), who = shortName(c), place = placeOf(m);
  const [panel, setPanel] = useState<Panel | null>(null), close = () => setPanel(null);
  const lists = useLists().data || [], real = useRealNumbers(u), look = useLookup(), { left, words } = useLeft();
  const saved = c.lists.length > 0 || !!c.pipeline;
  const update = () => look.mutate({ handles: [u], refresh: true }, {
    onSuccess: ([r]) => toast(r?.ok ? "The numbers are up to date" : lookupProblem(r?.message || "")),
  });
  const bio = (c.biography || "").split(/\n+/).map((s) => s.trim()).filter((s) => s && !/^[-–•.]+$/.test(s)).join(" · ");
  const save = <button type="button" className={cn(btn.secondary, btn.tall, saved && "border-brand text-brand-ink")} onClick={() => setPanel("save")}><Bookmark className={cn(saved && "fill-brand/15 text-brand")} aria-hidden />{saved ? "Saved" : "Save"}</button>;
  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(btn.icon, "text-ink max-md:-mr-3 md:size-12 md:border md:border-line-strong md:bg-card")} aria-label="More"><Ellipsis /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-76">
        {canEdit && <>
          <DropdownMenuItem onClick={() => setPanel("write")}>Write a message</DropdownMenuItem>
          {!real.shared && <DropdownMenuItem onClick={() => setPanel("real")}>{real.waiting ? "Send the link for their real numbers again" : "Ask for their real numbers"}</DropdownMenuItem>}
          <DropdownMenuItem disabled={look.isPending || left === 0} onClick={update}><span><span className="block">Update numbers</span>{words && <span className="block text-caption text-muted-foreground">Counts as 1 new creator. {words}</span>}</span></DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPanel("topic")}>Change the topic</DropdownMenuItem>
          {c.youtube_enabled && <DropdownMenuItem onClick={() => setPanel("youtube")}>YouTube channel</DropdownMenuItem>}
        </>}
        <DropdownMenuItem onClick={() => setPanel("link")}>Website link that counts visits</DropdownMenuItem>
        <DropdownMenuItem render={<a href={`https://www.instagram.com/${u}/`} target="_blank" rel="noreferrer" />}>Open on Instagram<ArrowUpRight className="ml-auto" aria-hidden /></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <article>
      <MobileBack {...back}>{menu}</MobileBack>
      <BackLink {...back} />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 md:gap-x-5">
        <Avatar src={img(c.profile_picture_url)} name={name} size={64} className="md:size-19!" />
        <div className="min-w-0 flex-1 md:basis-64">
          <h1 className={cn("line-clamp-2 font-semibold tracking-[-0.03em] text-ink [overflow-wrap:anywhere] md:text-h1", c.name?.trim() ? "text-head" : "text-h3")}>{name}</h1>
          <p className="truncate text-ui text-muted-foreground md:text-body">{[c.name?.trim() && "@" + u, place].filter(Boolean).join(", ")}</p>
        </div>
        <div className="hidden items-center gap-2.5 md:flex">{menu}{canEdit && <>{save}<button type="button" className={btn.primary} onClick={() => setPanel("camp")}>Add to campaign</button></>}</div>
      </header>
      {bio && <p className="mt-3 line-clamp-3 max-w-[72ch] text-ui text-ink-2 md:text-body">{bio}</p>}
      {m.brand_safe === false && <p className="mt-3 rounded-xl bg-warn/10 px-4 py-3 text-ui text-warn">Look at their posts before you work with them{m.safety_note && `. ${m.safety_note}`}</p>}
      {old && <div className="mt-3">{old}</div>}

      {/* Laptops: what they shared stands on the right. Until then the rows stand there. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-3 md:mt-6 md:gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="space-y-3 md:space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-5"><PriceCard c={c} onCheck={() => setPanel("price")} /><Numbers c={c} /></div>
          <div className="pt-1"><LatestPosts c={c} /></div>
          {!!m.posts?.length && <ul className="card-surface rounded-2xl px-4 md:px-5"><Fold title="Post by post" sub={`Their last ${plural(m.posts.length, "post")}, with every number`}><PostByPost c={c} /></Fold></ul>}
        </div>
        {real.shared && <SharedNumbers c={c} real={real} canEdit={canEdit} onAsk={() => setPanel("real")} className={aside} />}
        <ul className={cn("card-surface divide-y divide-line rounded-2xl px-4 md:px-5", !real.shared && aside)}>
          {saved && (
            <li className="flex min-h-16 items-center gap-3 py-3">
              <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">Where it stands</span><span className="block text-ui text-muted-foreground">{c.lists.length ? `In ${c.lists.map((i) => lists.find((l) => l.id === i)?.name).filter(Boolean).join(", ") || plural(c.lists.length, "list")}` : "Not in a list"}</span></span>
              <StageMenu username={u} stage={c.pipeline?.stage || "shortlisted"} name={name} />
            </li>
          )}
          {c.campaigns.map((x, i) => <RowLink key={i} href={`/campaigns/?id=${x.id}`} title={x.name} sub={`Campaign, ${kindWord(x.kind).toLowerCase()}${x.status === "posted" ? " is live" : x.status === "cancelled" ? " cancelled" : x.due ? ` ${x.due.slice(0, 10) < istDay() ? "was " : ""}due ${onDay(x.due)}` : " has no date yet"}`} />)}
          {canEdit && <AskRow c={c} real={real} onOpen={() => setPanel("real")} />}
          {canEdit && <RowButton title={`Write to ${who}`} sub="A draft for a message, an email or the brief" onClick={() => setPanel("write")} />}
          <Fold title="Prices for other posts" sub="Carousel, photo and story"><OtherPrices c={c} /></Fold>
          <Fold title={`About ${who}`} sub="Topic, size, language, posts, contact"><About c={c} onTopic={canEdit ? () => setPanel("topic") : undefined} onYouTube={canEdit ? () => setPanel("youtube") : undefined} /></Fold>
          {!!m.collabs?.length && <Fold title="Who they name in captions" sub={plural(m.collabs.length, "account")}><Named c={c} canEdit={canEdit} /></Fold>}
        </ul>
      </div>
      <p className="mt-4 text-ui text-muted-foreground">Numbers from {moment(new Date(c.fetched_at).toISOString())}{istDay(c.fetched_at) === istDay() && " today"}
        {canEdit && left !== 0 && <button type="button" disabled={look.isPending} onClick={update} className="hit ml-3 rounded-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">{look.isPending ? "Asking Instagram" : "Update"}</button>}</p>

      {canEdit && <BottomActions>{save}<button type="button" className={cn(btn.primary, "flex-1")} onClick={() => setPanel("camp")}>Add to campaign</button></BottomActions>}
      <QuoteCheck c={c} open={panel === "price"} onClose={close} />
      <VisitLinkDialog c={c} open={panel === "link"} onClose={close} />
      {canEdit && <>
        <SaveCreator open={panel === "save"} onClose={close} usernames={[u]} />
        <AddToCampaign open={panel === "camp"} onClose={close} usernames={[u]} />
        <Outreach c={c} open={panel === "write"} onClose={close} />
        <AskDialog c={c} real={real} open={panel === "real"} onClose={close} />
        <TopicDialog c={c} open={panel === "topic"} onClose={close} />
        <YouTubeDialog c={c} open={panel === "youtube"} onClose={close} />
      </>}
    </article>
  );
}

/** Never taller than the screen. Next leaves the scroll position alone while the top of a new page is in sight, and a page that then grows would open in the middle. */
function Loading() {
  return (
    <div role="status" aria-label="Loading" className="max-h-[55dvh] overflow-hidden [mask-image:linear-gradient(#000_65%,transparent)]">
      <div className="flex items-center gap-4"><div className="size-16 rounded-full bg-soft" /><div className="space-y-2.5"><div className="h-7 w-44 rounded-lg bg-soft" /><div className="h-4.5 w-32 rounded bg-soft" /></div></div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 md:gap-5"><div className="h-40 rounded-2xl bg-soft md:h-72" /><div className="h-72 rounded-2xl bg-soft" /></div>
      <div className="mt-5 grid grid-cols-4 gap-1.5 md:grid-cols-6 md:gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/5] rounded-lg bg-soft" />)}</div>
    </div>
  );
}
