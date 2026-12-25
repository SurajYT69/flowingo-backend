"use client";
/* Your posts. Phone: a list with one number, chosen in one menu, five first and then all. Wider: the table. Where not every column fits, the same menu picks the order. */
import { useMemo, useState } from "react";
import { ChevronDown, Download, ExternalLink, Search } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Card, ErrorNote, field } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { KIND } from "@/lib/clients";
import { download } from "@/lib/csv";
import { compact, dayName, shortDate } from "@/lib/format";
import type { Post } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { firstWords } from "./answer";
import type { PeriodPosts } from "./data";
import { rate } from "./insight";
import { useMedia, useWide } from "./media";

type SortKey = "reach" | "date" | "views" | "engagement_on_reach" | "likes" | "comments" | "saves" | "shares";
/** [name in the menu, unit for one, unit for more]. Newest first still shows the people reached. */
const SORTS: Record<SortKey, [string, string, string]> = {
  reach: ["People reached", "person", "people"],
  date: ["Newest first", "person", "people"],
  views: ["Views", "view", "views"],
  engagement_on_reach: ["Engagement on reach", "engagement", "engagement"],
  likes: ["Likes", "like", "likes"],
  comments: ["Comments", "comment", "comments"],
  saves: ["Saves", "save", "saves"],
  shares: ["Shares", "share", "shares"],
};
const typeOf = (p: Post) => KIND[p.kind] || "Post";
const FIRST = 5;

/** Excel and Google Sheets open it as it is (the first character tells them it is UTF-8). A caption that starts with = + - @ would run as a formula there, so it gets an apostrophe. */
export function postsCsv(posts: Post[]) {
  const cell = (v: unknown) => `"${String(typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : v ?? "").replace(/"/g, '""')}"`;
  const head = ["Date", "Type", "Caption", "People reached", "Views", "Likes", "Comments", "Saves", "Shares", "Engagement on reach (%)", "Link"];
  const rows = posts.map((p) => [p.date.slice(0, 10), typeOf(p), p.caption, p.reach, p.views, p.likes, p.comments, p.saves, p.shares, p.engagement_on_reach == null ? null : +(p.engagement_on_reach * 100).toFixed(2), p.url]);
  return String.fromCharCode(0xfeff) + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

/** The page holds these, so the order, the search and the open list stay when the posts change (older ones, another time) or a phone is turned. */
export function useListView() {
  const [view, set] = useState<{ sort: { key: SortKey; dir: "asc" | "desc" }; q: string; all: boolean }>({ sort: { key: "reach", dir: "desc" }, q: "", all: false });
  return { ...view, set: (next: Partial<typeof view>) => set((old) => ({ ...old, ...next })) };
}
type ListView = ReturnType<typeof useListView>;

interface Older {
  /** They are in the list now. Until then, and when they do not load, the list stays as it was. */
  on: boolean;
  /** There are some to show. */
  any: boolean;
  /** "older posts" */
  name: string;
  busy: boolean; error: unknown; toggle: () => void;
}
interface Props {
  /** Undefined while they load. */
  data?: PeriodPosts; error: unknown; retry: () => unknown; retrying: boolean;
  /** "in the last 30 days" */
  when: string; fileName: string; onOpen: (p: Post) => void; view: ListView; older: Older;
}
const title = "text-title font-semibold tracking-[-0.02em] text-ink";

export function YourPosts(props: Props) {
  const { data, error, older } = props, wide = useWide();
  if (!data && !!error) return <ErrorNote className="rounded-2xl" what="your posts" error={error} onRetry={props.retry} retrying={props.retrying} />;
  if (!data) return <Card className="rounded-2xl"><h2 className={title}>Your posts</h2><Waiting /></Card>;
  if (!data.posts.length) {
    return (
      <Card className="rounded-2xl">
        <h2 className={title}>Your posts</h2>
        <p className="mt-1 text-body text-muted-foreground">No post went out {props.when}</p>
        <OlderPosts older={older} alone className={cn(btn.secondary, "mt-3.5")} />
      </Card>
    );
  }
  return wide ? <PostTable {...props} data={data} /> : <PostList {...props} data={data} />;
}

/** `alone`: this time has no posts, so the older ones do not come "too". */
function OlderPosts({ older, alone, className }: { older: Older; alone?: boolean; className?: string }) {
  if (older.error) return <ErrorNote bare className="order-last basis-full" what={older.name} error={older.error} onRetry={older.toggle} />;
  if (!older.on && !older.any) return null;
  return <button type="button" disabled={older.busy} className={className} onClick={older.toggle}>{older.busy ? `Loading ${older.name}` : older.on ? "Only this time" : `Show ${older.name}${alone ? "" : " too"}`}</button>;
}
const SaveList = ({ name, posts, className }: { name: string; posts: Post[]; className?: string }) => (
  <button type="button" className={cn(btn.ghost, className)} onClick={() => download(name, postsCsv(posts))}><Download aria-hidden />Download as a spreadsheet</button>
);
/** Every order in one menu, for screens that have no room for all the columns. */
function SortMenu({ view, className }: { view: ListView; className?: string }) {
  const [name] = SORTS[view.sort.key];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Sort by: ${name}`} className={cn("inline-flex h-11 items-center gap-1 rounded-lg px-2 text-ui text-muted-foreground outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ring", className)}>{name}<ChevronDown className="size-4.5" aria-hidden /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuRadioGroup value={view.sort.key} onValueChange={(key) => view.set({ sort: { key: key as SortKey, dir: "desc" } })}>
          {Object.entries(SORTS).map(([k, [label]]) => <DropdownMenuRadioItem key={k} value={k} closeOnClick>{label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const Waiting = () => (
  <div role="status" aria-label="Loading your posts" className="divide-y divide-line">
    {[75, 60, 70].map((w) => <div key={w} className="flex items-center gap-3 py-3"><span className="aspect-[4/5] w-11 rounded-lg bg-soft" /><span className="flex-1 space-y-2"><span className="block h-4 rounded bg-soft" style={{ width: w + "%" }} /><span className="block h-3.5 w-2/5 rounded bg-soft" /></span></div>)}
  </div>
);

type Shown = Pick<Props, "onOpen" | "older" | "fileName" | "view"> & { data: PeriodPosts };

function PostList({ data, onOpen, older, fileName, view }: Shown) {
  const total = data.posts.length, open = view.all || total <= FIRST, search = open && total > FIRST;
  const sort = view.sort.key, [, one, many] = SORTS[sort], needle = search ? view.q.trim().toLowerCase() : "";
  const rows = useMemo(() => {
    const of = (p: Post) => (sort === "date" ? +new Date(p.date) : p[sort] ?? -1);
    return data.posts.filter((p) => `${p.caption || ""} ${typeOf(p)}`.toLowerCase().includes(needle)).sort((a, b) => of(b) - of(a));
  }, [data, sort, needle]);
  const number = (p: Post) => { const v = p[sort === "date" ? "reach" : sort]; return v == null ? ["–", "no number"] : [sort === "engagement_on_reach" ? rate(v) : compact(v), v === 1 ? one : many]; };
  return (
    <Card className="rounded-2xl pb-2">
      <div className="flex items-center justify-between gap-2"><h2 className={title}>Your posts</h2><SortMenu view={view} className="-mr-2" /></div>
      {search && (
        <label className="relative my-2 flex items-center"><Search className="pointer-events-none absolute left-3.5 size-4.5 text-faint" aria-hidden /><input value={view.q} onChange={(e) => view.set({ q: e.target.value })} placeholder="Search your posts" aria-label="Search your posts" className={cn(field, "pl-10")} /></label>
      )}
      <ul className="divide-y divide-line">
        {(open ? rows : rows.slice(0, FIRST)).map((p) => {
          const [n, unit] = number(p);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => onOpen(p)} className="flex w-full items-center gap-3 rounded-lg py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Thumb src={p.thumb} kind={p.kind} />
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-lead font-medium leading-snug text-ink">{firstWords(p)}</span><span className="block text-ui text-muted-foreground">{typeOf(p)}, {dayName(p.date)}</span></span>
                <span className="shrink-0 text-right"><span className="block text-lead font-medium text-ink tnum">{n}</span><span className="block text-caption text-muted-foreground">{unit}</span></span>
              </button>
            </li>
          );
        })}
        {!rows.length && <li className="py-5 text-body text-muted-foreground">No post with “{view.q}”</li>}
      </ul>
      {open && data.note && <p className="border-t border-line py-3 text-caption text-muted-foreground">{data.note}</p>}
      {!open ? <button type="button" className={cn(btn.ghost, "w-full text-brand hover:text-brand-ink")} onClick={() => view.set({ all: true })}>{data.note ? `Show ${total} posts` : `Show all ${total} posts`}</button> : (
        <div className="flex flex-col items-start border-t border-line pt-1.5">
          <OlderPosts older={older} className={cn(btn.ghost, "-ml-3")} />
          <SaveList name={fileName} posts={rows} className="-ml-3" />
        </div>
      )}
    </Card>
  );
}

function PostTable({ data, onOpen, older, fileName, view }: Shown) {
  const roomy = useMedia("(min-width: 1400px)"); // below that only the numbers people ask for most; the others are in the post itself
  const num = (key: "reach" | "views" | "likes" | "comments" | "saves" | "shares") => ({ key, header: SORTS[key][0], align: "right" as const, sort: (p: Post) => p[key], cell: (p: Post) => compact(p[key]) });
  const key = view.sort.key, last = key === "likes" || key === "comments" || key === "shares" ? key : "saves"; // the number the list is sorted by is always there
  const rows = useMemo(() => [...data.posts].sort((a, b) => b.date.localeCompare(a.date)), [data]); // "Newest first" has no column of its own on a small screen
  return (
    <div>
      <DataTable
        className="rounded-2xl"
        title={<span className="text-title">Your posts</span>}
        rows={rows}
        rowKey={(p) => p.id}
        onRowClick={onOpen}
        sort={view.sort}
        onSort={({ key, dir }) => view.set({ sort: { key: key as SortKey, dir } })}
        query={view.q}
        onQuery={(q) => view.set({ q })}
        pageSize={10}
        search={(p) => `${p.caption || ""} ${typeOf(p)}`}
        searchPlaceholder="Search your posts"
        toolbar={roomy ? <><OlderPosts older={older} className={btn.ghost} /><SaveList name={fileName} posts={rows} /></> : <SortMenu view={view} />}
        columns={[
          { key: "post", header: "Post", className: "w-full", cell: (p) => (
            // The row opens the post; this button makes the same thing reachable by keyboard.
            <button type="button" className="flex items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Thumb src={p.thumb} kind={p.kind} className="w-8" />
              <span className="min-w-0"><span className="line-clamp-2 text-body font-medium leading-snug text-ink">{firstWords(p)}</span><span className="block text-caption text-muted-foreground">{typeOf(p)}{!roomy && `, ${shortDate(p.date)}`}</span></span>
            </button>) },
          ...(roomy ? [{ key: "date", header: "Day", sort: (p: Post) => p.date, cell: (p: Post) => <span className="whitespace-nowrap text-muted-foreground">{shortDate(p.date)}</span> }] : []),
          ...(roomy ? [num("reach"), num("views"), num("likes"), num("comments"), num("saves"), num("shares")] : [num("reach"), num("views"), num(last)]),
          { key: "engagement_on_reach", header: "Engagement on reach", align: "right", sort: (p) => p.engagement_on_reach, info: "Out of 100 people who saw it, how many reacted", cell: (p) => <span className="font-medium text-ink">{rate(p.engagement_on_reach)}</span> },
          ...(roomy ? [{ key: "open", header: <span className="sr-only">Instagram</span>, align: "right" as const, cell: (p: Post) => p.url && (
            <a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open on Instagram: ${firstWords(p)}`} onClick={(e) => e.stopPropagation()} className={btn.icon}><ExternalLink /></a>) }] : []),
        ]}
      />
      {!roomy && <div className="mt-1 flex flex-wrap items-center gap-x-2"><OlderPosts older={older} className={btn.ghost} /><SaveList name={fileName} posts={rows} /></div>}
      {data.note && <p className="mt-2.5 text-caption text-muted-foreground">{data.note}</p>}
    </div>
  );
}
