"use client";
/* Which posts an auto-reply on comments answers on: posts you pick, any post, or the next one you publish. The guide and "All settings" both use it. */
import { CalendarClock, Check, Images, MessageCircle, MousePointerClick, type LucideIcon } from "lucide-react";
import { whenWords } from "@/components/app/messages/words";
import { btn, ErrorNote } from "@/components/ui/kit";
import { Thumb } from "@/components/ui/thumb";
import { useRulePosts } from "@/lib/inbox";
import { cap, dayName, istDay } from "@/lib/format";
import { useRules, type Rule } from "@/lib/v2";
import { cn } from "@/lib/utils";

export type Target = { mode: "pick" | "any" | "next"; ids: string[] };
export const targetOf = (r: Pick<Rule, "media_ids" | "next_post_since">): Target => ({ mode: r.next_post_since ? "next" : r.media_ids?.length ? "pick" : "any", ids: r.media_ids || [] });
export const targetBody = (t: Target) => ({ media_ids: t.mode === "pick" ? t.ids : null, next_post: t.mode === "next" });
export const targetProblem = (t: Target) => (t.mode === "pick" && !t.ids.length ? "Pick a post, or choose Any post" : null);

const MODES: { k: Target["mode"]; label: string; sub: string; icon: LucideIcon }[] = [
  { k: "pick", label: "Posts I pick", sub: "Only there", icon: MousePointerClick },
  { k: "any", label: "Any post", sub: "Old and new ones", icon: Images },
  { k: "next", label: "My next post", sub: "The next one you publish", icon: CalendarClock },
];

export function PostTarget({ ig, value, onChange, ruleId, bare }: { ig?: string; value: Target; onChange: (t: Target) => void; ruleId?: number; bare?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className={bare ? "sr-only" : "mb-2 text-ui font-medium text-ink-2"}>On which post?</legend>
      <div className="grid grid-cols-3 gap-2">
        {MODES.map((m) => {
          const on = value.mode === m.k;
          return (
            <button key={m.k} type="button" aria-pressed={on} onClick={() => onChange({ ...value, mode: m.k })}
              className={cn("flex min-h-24 flex-col items-start gap-1.5 rounded-xl border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", on ? "border-brand/50 bg-brand-soft" : "border-line-strong bg-card hover:bg-soft")}>
              <m.icon className={cn("size-5 shrink-0", on ? "text-brand" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden />
              <span><span className={cn("block text-ui font-medium leading-tight", on ? "text-brand-ink" : "text-ink")}>{m.label}</span><span className="mt-0.5 block text-caption leading-snug text-muted-foreground">{m.sub}</span></span>
            </button>
          );
        })}
      </div>
      {value.mode === "pick" && <Grid ig={ig} ids={value.ids} ruleId={ruleId} long={bare} onChange={(ids) => onChange({ mode: "pick", ids })} />}
      {value.mode === "next" && <p className="mt-3 text-ui text-muted-foreground">It waits. When your next post or reel goes live, it starts there within a few minutes, and only there</p>}
    </fieldset>
  );
}

function Grid({ ig, ids, ruleId, long, onChange }: { ig?: string; ids: string[]; ruleId?: number; long?: boolean; onChange: (ids: string[]) => void }) {
  const rules = useRules().data || [];
  const q = useRulePosts(ig);
  const posts = q.data?.pages.flatMap((p) => p.posts) || [];
  const far = q.data ? ids.filter((x) => !posts.some((p) => p.id === x)).length : 0;
  const usedBy = (id: string) => rules.find((r) => r.id !== ruleId && r.enabled && r.media_ids?.includes(id));
  if (q.isError && !posts.length) return <ErrorNote bare className="mt-3" what="your posts" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />;
  if (q.data && !posts.length) return <p className="mt-3 text-ui text-muted-foreground">This account has no posts yet. Choose My next post to be ready for the first one</p>;
  return (
    <div className="mt-3">
      <div className="flex min-h-11 items-center justify-between gap-3 text-ui text-muted-foreground">
        <span aria-live="polite">{ids.length ? `${ids.length} picked${far ? `, ${far} further back` : ""}` : "Tap a post to pick it"}</span>
        {ids.length > 0 && <button type="button" className={cn(btn.ghost, "-mr-3")} onClick={() => onChange([])}>Clear</button>}
      </div>
      <div className={cn("p-0.5", !long && "max-h-[420px] overflow-y-auto")}>
        <div className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4">
          {q.isLoading && Array.from({ length: 8 }, (_, i) => <span key={i} className="aspect-[4/5] rounded-lg bg-soft" />)}
          {posts.map((p) => {
            const on = ids.includes(p.id), other = usedBy(p.id);
            const what = `${cap(p.kind.toLowerCase())}${p.date ? `, ${dayName(istDay(p.date))}` : ""}`;
            return (
              <button key={p.id} type="button" aria-pressed={on}
                onClick={() => onChange(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])} className="group min-w-0 text-left outline-none">
                <span className={cn("relative block rounded-lg transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-ring", on && "shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--brand)]")}>
                  <Thumb src={p.thumb} kind={p.kind} className="w-full" />
                  {on && <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-brand text-white"><Check aria-hidden className="size-4" strokeWidth={3} /></span>}
                  {other && <span className="absolute bottom-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-ink/75 text-white"><MessageCircle aria-hidden className="size-3.5" /></span>}
                </span>
                <span className="mt-1.5 block truncate text-caption text-ink">{p.caption || "No words"}</span>
                <span className="block truncate text-caption text-muted-foreground">{what}</span>
                {other && <span className="sr-only">. Another auto-reply answers here: {whenWords(other)}</span>}
              </button>
            );
          })}
        </div>
        {q.hasNextPage && <button type="button" className={cn(btn.secondary, "mt-3 w-full")} disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading" : "Show older posts"}</button>}
      </div>
      {q.isFetchNextPageError && <ErrorNote bare what="older posts" error={q.error} retrying={q.isFetchingNextPage} onRetry={() => q.fetchNextPage()} />}
      {posts.some((p) => usedBy(p.id)) && <p className="mt-2.5 flex items-center gap-2 text-ui text-muted-foreground"><MessageCircle className="size-4 shrink-0" aria-hidden />Another auto-reply already answers there</p>}
    </div>
  );
}
