"use client";
/* Creators, Saved: everybody the team saved, once. The chips are the lists, the label says where it stands with that person.
   /pipeline/ is the same page sorted by stage. Both addresses take ?id= (a list) and ?by=list|stage. */
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Download, FileText, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { AddToCampaign } from "@/components/app/add-to-campaign";
import { confirmAsk } from "@/components/app/ask";
import { byStage, SavedBoard } from "@/components/app/creators/saved-board";
import { personLine, useSaved, useSavedMutations, type SavedPerson } from "@/components/app/creators/saved-data";
import { NewList } from "@/components/app/creators/saved-list-dialog";
import { PersonSheet } from "@/components/app/creators/saved-person";
import { StageMenu, STAGES } from "@/components/app/stage-menu";
import { CreatorsTabs } from "@/components/shell/section-tabs";
import { Avatar } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { csvUrl } from "@/lib/api";
import { compact, costRange, inr, lakh } from "@/lib/format";
import type { ShortList } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";

const chip = (on: boolean) => cn("inline-flex h-11 max-w-64 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-body outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4.5", on ? "border-ink bg-ink text-white" : "border-line bg-card text-ink-2 hover:bg-soft");
const Count = ({ n, on }: { n: number; on: boolean }) => <span className={cn("tnum", on ? "text-white/75" : "text-muted-foreground")}>{n}</span>;

export function SavedView({ sorted = "list" }: { sorted?: "list" | "stage" }) {
  const sp = useSearchParams(), path = usePathname(), router = useRouter();
  const s = useSaved(), canEdit = useCanEdit();
  const [making, setMaking] = useState(!!sp.get("new") && canEdit);
  const [who, setWho] = useState<string | null>(null), [open, setOpen] = useState(false), [camp, setCamp] = useState<string[] | null>(null);
  const by = sp.get("by") || sorted, id = Number(sp.get("id")) || null, staged = by === "stage" && s.ready; // without the stages there is only the list
  const list = s.lists.find((l) => l.id === id) || null;
  const people = list ? s.people.filter((p) => p.lists.includes(list.id)) : s.people;
  const person = s.people.find((p) => p.username === who);
  const to = (o: { id?: number | null; by?: string }) => {
    const p = new URLSearchParams(), l = o.id === undefined ? id : o.id, b = o.by || by;
    if (l) p.set("id", String(l));
    if (b !== sorted) p.set("by", b);
    return path + (p.size ? "?" + p : "");
  };
  const views = s.ready && s.people.length > 0; // "by stage" needs the stages
  const show = (u: string) => { setWho(u); setOpen(true); };
  useEffect(() => {
    const onNew = () => { if (canEdit) setMaking(true); };
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, [canEdit]);
  const chosen = useRef<HTMLAnchorElement>(null);
  useEffect(() => { chosen.current?.scrollIntoView({ inline: "center", block: "nearest" }); }, [list?.id]); // a list far to the right is still in sight

  return (
    <div>
      <PageHeader title="Creators" className="max-md:items-center md:min-h-11">
        {views && (
          <span role="group" aria-label="Show as" className="-my-0.5 flex rounded-full border border-line-strong bg-card p-0.5 md:hidden">
            {[["list", "List"], ["stage", "By stage"]].map(([k, label]) => <Link key={k} href={to({ by: k })} replace scroll={false} aria-current={by === k ? "true" : undefined} className={cn("hit inline-flex h-8 items-center rounded-full px-3 text-ui font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring", by === k ? "bg-ink text-white" : "text-muted-foreground")}>{label}</Link>)}
          </span>
        )}
        {s.people.length > 0 && <span className="hidden md:inline-flex"><Pdf lists={s.lists.filter((l) => l.count)} list={list} /></span>}
      </PageHeader>
      <CreatorsTabs />
      {s.waiting || (s.loading && !s.error && !s.people.length) ? <Waiting /> : s.error && !s.some ? <ErrorNote what="your saved creators" error={s.error} retrying={s.fetching} onRetry={s.retry} /> : (
        <>
          {s.error && <ErrorNote bare what={s.missing} error={s.error} retrying={s.fetching} onRetry={s.retry} className="mb-4" />}
          {(s.people.length > 0 || s.lists.length > 0) && (
            <div className="mb-3 flex items-center justify-between gap-4 md:mb-4">
              <nav aria-label="Lists" className="no-scrollbar -mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 py-0.5 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
                <Link href={to({ id: null })} replace scroll={false} aria-current={!list ? "true" : undefined} className={chip(!list)}>All {s.whole && <Count n={s.people.length} on={!list} />}</Link>
                {s.lists.map((l) => <Link key={l.id} ref={l.id === list?.id ? chosen : undefined} href={to({ id: l.id })} replace scroll={false} aria-current={l.id === list?.id ? "true" : undefined} className={chip(l.id === list?.id)}><span className="truncate">{l.name}</span> <Count n={l.count} on={l.id === list?.id} /></Link>)}
                {canEdit && <button type="button" className={chip(false)} onClick={() => setMaking(true)}><Plus aria-hidden />New list</button>}
              </nav>
              {views && (
                <div role="group" aria-label="Show as" className="hidden shrink-0 gap-2 self-start py-0.5 md:flex">
                  {[["list", "As a list"], ["stage", "By stage"]].map(([k, label]) => <Link key={k} href={to({ by: k })} replace scroll={false} aria-current={by === k ? "true" : undefined} className={chip(by === k)}>{label}</Link>)}
                </div>
              )}
            </div>
          )}
          {list && <ListBar list={list} people={people} all={s.ready ? s.people : null} canEdit={canEdit} onGone={() => router.replace(to({ id: null }))} />}
          {!s.people.length ? (
            <Empty icon={Bookmark} title="Save the creators you like" action={<Link href="/discover/" className={btn.primary}>Find creators</Link>}>They wait here with a label for where things stand: messaged, talking, agreed, posted, paid</Empty>
          ) : !people.length ? (
            <Empty title="Nobody is in this list yet" action={<Link href="/discover/" className={btn.secondary}>Find creators</Link>}>Tap a person under All and choose this list, or save someone new to it</Empty>
          ) : staged ? (
            <>
              <div className="hidden md:block"><SavedBoard people={people} onOpen={show} /></div>
              <div className="space-y-5 md:hidden">
                {byStage(people).map((g) => <section key={g.key}><h2 className="mb-2 text-lead font-semibold tracking-[-0.012em] text-ink">{g.word} <span className="font-normal text-muted-foreground tnum">{g.people.length}</span></h2><Rows people={g.people} onOpen={show} /></section>)}
              </div>
            </>
          ) : <Rows people={people} onOpen={show} head />}
          {people.length > 0 && canEdit && s.ready && <p className={cn("mt-3 text-ui text-muted-foreground", staged && "md:hidden")}>Tap the label to say where things stand: {STAGES.map((x) => x.word).join(", ")}</p>}
        </>
      )}
      {making && <NewList onClose={() => setMaking(false)} onMade={(n) => router.replace(to({ id: n }))} />}
      {person && <PersonSheet p={person} open={open} onClose={() => setOpen(false)} lists={s.lists} onCampaign={(u) => { setOpen(false); setCamp([u]); }}
        missing={s.error ? <ErrorNote bare what="where it stands, the price and your notes" error={s.error} retrying={s.fetching} onRetry={s.retry} /> : <p role="status" className="text-ui text-muted-foreground">Getting where it stands</p>} />}
      <AddToCampaign open={!!camp} onClose={() => setCamp(null)} usernames={camp || []} />
    </div>
  );
}

/** The list as a PDF needs one list. With several, ask which. */
function Pdf({ lists, list }: { lists: ShortList[]; list: ShortList | null }) {
  const one = list || (lists.length === 1 ? lists[0] : null);
  if (!lists.length || list?.count === 0) return null;
  if (one) return <Link href={`/report/?list=${one.id}`} className={btn.secondary}><Download aria-hidden />PDF for a client</Link>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={btn.secondary}><Download aria-hidden />PDF for a client</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">{lists.map((l) => <DropdownMenuItem key={l.id} render={<Link href={`/report/?list=${l.id}`} />}><span className="min-w-0 flex-1 truncate">{l.name}</span><span className="text-caption text-muted-foreground tnum">{l.count}</span></DropdownMenuItem>)}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One list: whom it is for, what it would cost, and everything you can do with it. */
function ListBar({ list, people, all, canEdit, onGone }: { list: ShortList; people: SavedPerson[]; all: SavedPerson[] | null; canEdit: boolean; onGone: () => void }) {
  const { dropList } = useSavedMutations();
  const priced = people.filter((p) => p.row?.cost), sum = (k: "low" | "high") => priced.reduce((n, p) => n + p.row!.cost![k], 0);
  const drop = async () => {
    const leave = all?.filter((p) => !p.entry && p.lists.length === 1 && p.lists[0] === list.id).length;
    const gone = !all ? "Who is only in this list leaves Saved. " : leave ? `${leave === 1 ? "1 person is" : `${leave} people are`} only in this list and will leave Saved. ` : "";
    if (await confirmAsk({ title: `Delete the list “${list.name}”?`, body: `${gone}You still find everybody under Find.`, confirm: "Delete" })) dropList.mutateAsync(list.id).then(onGone, () => {}); // this bar is gone with the list, so its own callbacks would not run
  };
  return (
    <div className="mb-3 flex items-center gap-3">
      <p className="min-w-0 flex-1 text-ui text-muted-foreground">
        {list.client && <span className="text-ink-2">For {list.client}. </span>}
        {priced.length > 0 ? `One reel from ${priced.length === people.length ? "each" : `${priced.length} of them`} would cost about ${inr(sum("low"))} to ${lakh(sum("high"))}` : !list.client && list.name}
      </p>
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(btn.secondary, "w-11 px-0")} aria-label={`More for the list ${list.name}`}><MoreHorizontal aria-hidden /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {people.length > 0 && <DropdownMenuItem render={<Link href={`/report/?list=${list.id}`} />}><FileText aria-hidden />PDF for a client</DropdownMenuItem>}
          {people.length > 0 && <DropdownMenuItem render={<a href={csvUrl({ list: list.id, name: list.name })} download />}><Download aria-hidden />Download as a spreadsheet</DropdownMenuItem>}
          {canEdit && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={drop}><Trash2 aria-hidden />Delete this list</DropdownMenuItem></>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const GRID = "flex items-center gap-3 md:grid md:grid-cols-[minmax(0,1fr)_150px_112px] md:gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_84px_104px_146px_112px]";
function Rows({ people, onOpen, head }: { people: SavedPerson[]; onOpen: (u: string) => void; head?: boolean }) {
  return (
    <div className="card-surface rounded-2xl px-4 md:px-5">
      {head && (
        <div aria-hidden className={cn(GRID, "hidden border-b border-line py-3 text-caption text-muted-foreground md:grid")}>
          <span>Creator</span><span className="hidden xl:block">Agreed and notes</span><span className="hidden text-right xl:block">Followers</span><span className="hidden text-right xl:block">Usual views</span><span className="text-right">Price for a reel</span><span className="text-right">Where it stands</span>
        </div>
      )}
      <ul className="divide-y divide-line">
        {people.map((p) => (
          <li key={p.username} className={cn(GRID, "relative min-h-19 py-3")}>
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar src={p.picture} name={p.name} size={44} />
              <span className="min-w-0">
                <button type="button" onClick={() => onOpen(p.username)} className="block max-w-full truncate text-left text-lead font-medium text-ink outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring">{p.name}</button>
                <span className="block truncate text-ui text-muted-foreground xl:hidden">{personLine(p) || p.about || "@" + p.username}</span>
                <span className="hidden truncate text-ui text-muted-foreground xl:block">{p.about || "@" + p.username}</span>
              </span>
            </span>
            <span className="hidden min-w-0 truncate text-ui text-ink-2 xl:block">{personLine(p)}</span>
            <Num word="Followers">{compact(p.row?.followers)}</Num>
            <Num word="Usual views">{compact(p.row?.views_median)}</Num>
            <Num word="Price for a reel" md>{costRange(p.row?.cost)}</Num>
            <span className="flex shrink-0 justify-end">{p.stage !== undefined && <StageMenu username={p.username} stage={p.stage || "shortlisted"} name={p.name} className="z-[1]" />}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
const Num = ({ word, md, children }: { word: string; md?: boolean; children: React.ReactNode }) => <span className={cn("hidden whitespace-nowrap text-right text-ui text-ink tnum", md ? "md:block" : "xl:block")}><span className="sr-only">{word} </span>{children}</span>;

function Waiting() {
  return (
    <div role="status" aria-label="Loading your saved creators">
      <div className="mb-3 flex gap-2 overflow-hidden md:mb-4">{[72, 148, 124].map((w) => <div key={w} className="h-11 shrink-0 rounded-full bg-soft" style={{ width: w }} />)}</div>
      <div className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex min-h-19 items-center gap-3"><div className="size-11 shrink-0 rounded-full bg-soft" /><div className="flex-1 space-y-2"><div className="h-4 w-32 rounded bg-soft" /><div className="h-3.5 w-44 max-w-full rounded bg-soft" /></div><div className="h-9 w-22 rounded-md bg-soft" /></div>)}</div>
    </div>
  );
}
