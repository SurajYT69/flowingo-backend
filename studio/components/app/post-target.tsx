"use client";
/* Which posts a comment rule answers on: posts you pick, any post, or the next one you publish. Used when a rule is made and when it is edited. */
import { useInfiniteQuery } from "@tanstack/react-query";
import { Check, CalendarClock, Images, MessageCircle, MousePointerClick, type LucideIcon } from "lucide-react";
import { call, img } from "@/lib/api";
import { btn } from "@/components/ui/kit";
import { cap, shortDate } from "@/lib/format";
import { useRules, type Rule } from "@/lib/v2";
import { cn } from "@/lib/utils";

export type Target = { mode: "pick" | "any" | "next"; ids: string[] };
export const targetOf = (r: Pick<Rule, "media_ids" | "next_post_since">): Target => ({ mode: r.next_post_since ? "next" : r.media_ids?.length ? "pick" : "any", ids: r.media_ids || [] });
export const targetBody = (t: Target) => ({ media_ids: t.mode === "pick" ? t.ids : null, next_post: t.mode === "next" });
export const targetProblem = (t: Target) => (t.mode === "pick" && !t.ids.length ? "Pick a post, or choose Any post" : null);
export const targetWords = (r: Pick<Rule, "media_ids" | "next_post_since">) => r.next_post_since ? "waiting for the next post" : r.media_ids?.length ? `${r.media_ids.length} post${r.media_ids.length === 1 ? "" : "s"}` : "any post";

interface PickPost { id: string; date: string | null; kind: string; caption: string; thumb: string | null }
interface PickPage { posts: PickPost[]; after: string | null; saved: boolean }
const MODES: { k: Target["mode"]; label: string; sub: string; icon: LucideIcon }[] = [
  { k: "pick", label: "Specific posts", sub: "Only the ones you pick", icon: MousePointerClick },
  { k: "any", label: "Any post", sub: "Old and new posts and reels", icon: Images },
  { k: "next", label: "Next post", sub: "The next one you publish", icon: CalendarClock },
];

export function PostTarget({ ig, value, onChange, ruleId, bare }: { ig?: string; value: Target; onChange: (t: Target) => void; ruleId?: number; bare?: boolean }) {
  return (
    <fieldset>
      <legend className={bare ? "sr-only" : "mb-2 text-ui text-ink-2"}>On which post?</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {MODES.map((m) => {
          const on = value.mode === m.k;
          return (
            <button key={m.k} type="button" aria-pressed={on} onClick={() => onChange({ ...value, mode: m.k })}
              className={cn("flex items-center gap-3 rounded-xl border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:items-start sm:gap-2", on ? "border-brand/40 bg-brand-soft" : "border-line bg-card hover:border-line-strong")}>
              <m.icon className={cn("size-4 shrink-0", on ? "text-brand" : "text-muted-foreground")} strokeWidth={1.75} aria-hidden />
              <span><span className={cn("block text-ui font-medium", on ? "text-brand-ink" : "text-ink")}>{m.label}</span><span className="block text-caption text-muted-foreground">{m.sub}</span></span>
            </button>
          );
        })}
      </div>
      {value.mode === "pick" && <Grid ig={ig} ids={value.ids} ruleId={ruleId} onChange={(ids) => onChange({ mode: "pick", ids })} />}
      {value.mode === "next" && <p className="mt-2 text-caption text-muted-foreground">The rule waits. When your next post or reel goes live, it is attached within a few minutes and answers only there</p>}
    </fieldset>
  );
}

function Grid({ ig, ids, ruleId, onChange }: { ig?: string; ids: string[]; ruleId?: number; onChange: (ids: string[]) => void }) {
  const rules = useRules().data || [];
  const q = useInfiniteQuery({
    queryKey: ["rule-posts", ig], enabled: !!ig, staleTime: 60_000, retry: false, initialPageParam: "",
    queryFn: ({ pageParam }) => call<PickPage>(`/api/automation/posts?ig=${ig}${pageParam ? `&after=${encodeURIComponent(pageParam)}` : ""}`),
    getNextPageParam: (p) => p.after || undefined,
  });
  const posts = q.data?.pages.flatMap((p) => p.posts) || [];
  const far = q.data ? ids.filter((x) => !posts.some((p) => p.id === x)).length : 0;
  const usedBy = (id: string) => rules.find((r) => r.id !== ruleId && r.enabled && r.media_ids?.includes(id))?.name;
  if (q.isError && !posts.length) return <p className="mt-3 text-ui text-bad">{(q.error as Error).message}</p>;
  if (q.data && !posts.length) return <p className="mt-3 text-ui text-muted-foreground">This account has no posts yet. Choose Next post to be ready for the first one</p>;
  return (
    <div className="mt-3">
      <div className="mb-2 flex min-h-5 items-center justify-between gap-3 text-caption text-muted-foreground">
        <span aria-live="polite">{ids.length ? `${ids.length} picked${far ? `, ${far} further back` : ""}` : "Tap a post to pick it"}</span>
        {ids.length > 0 && <button type="button" className="font-medium text-ink-2 hover:text-ink" onClick={() => onChange([])}>Clear</button>}
      </div>
      <div className="max-h-[340px] overflow-y-auto p-0.5">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {q.isLoading && Array.from({ length: 8 }, (_, i) => <span key={i} className="aspect-[4/5] rounded-lg bg-soft" />)}
          {posts.map((p) => {
            const on = ids.includes(p.id), other = usedBy(p.id);
            const what = `${cap(p.kind)}${p.date ? `, ${shortDate(p.date.slice(0, 10))}` : ""}`;
            return (
              <button key={p.id} type="button" aria-pressed={on} aria-label={`${what}: ${p.caption || "no caption"}${other ? `. Used by ${other}` : ""}`} title={[p.caption, other && `Used by ${other}`].filter(Boolean).join("\n")}
                onClick={() => onChange(on ? ids.filter((x) => x !== p.id) : [...ids, p.id])} className="group min-w-0 text-left outline-none">
                <span className={cn("relative block aspect-[4/5] overflow-hidden rounded-lg bg-soft transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-ring", on && "shadow-[0_0_0_2px_var(--brand)]")}>
                  {p.thumb && <img src={img(p.thumb) || undefined} alt="" className="size-full object-cover" loading="lazy" />}
                  {on && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-brand text-white"><Check className="size-3" strokeWidth={3} /></span>}
                  {other && <span className="absolute bottom-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-ink/70 text-white"><MessageCircle className="size-3" /></span>}
                </span>
                <span className="mt-1 block truncate text-caption text-ink-2">{p.caption || "No caption"}</span>
                <span className="block truncate text-micro text-muted-foreground">{what}</span>
              </button>
            );
          })}
        </div>
        {q.hasNextPage && <button type="button" className={cn(btn.secondary, btn.sm, "mt-3 w-full")} disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? "Loading" : "Show older posts"}</button>}
      </div>
      {q.isFetchNextPageError && <p className="mt-2 text-caption text-bad">{(q.error as Error).message}</p>}
      {posts.some((p) => usedBy(p.id)) && <p className="mt-2 flex items-center gap-1.5 text-caption text-muted-foreground"><MessageCircle className="size-3.5" aria-hidden />Another rule already answers on this post</p>}
    </div>
  );
}
