"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, ChevronLeft, ChevronRight, Columns3, Plus, Sparkles, Trash2, X } from "lucide-react";
import { AccountBar, SampleBadge } from "@/components/shell/account-bar";
import { addDays, isoDay, monthKey, startOfWeek, useAccount, useDemo, usePlan, usePlanMutations, usePlanSummary, type PlanItem, type PlanStatus } from "@/lib/v2";
import { demoPlan } from "@/lib/demo";
import { btn, field } from "@/components/ui/kit";
import { cn } from "@/lib/utils";
import { confirmAsk, textAsk } from "@/components/app/ask";
import { toast } from "@/components/ui/toast";

const COLS: { s: PlanStatus; l: string }[] = [{ s: "idea", l: "Ideas" }, { s: "draft", l: "Drafts" }, { s: "in_review", l: "In review" }, { s: "approved", l: "Approved" }, { s: "posted", l: "Posted" }];
const NEXT: Partial<Record<PlanStatus, PlanStatus>> = { idea: "draft", draft: "in_review", changes: "in_review", in_review: "approved", approved: "posted" };
const NEXT_LABEL: Partial<Record<PlanStatus, string>> = { idea: "Start a draft", draft: "Send for review", changes: "Send for review", in_review: "Approve", approved: "Mark posted" };
const TONE: Record<PlanStatus, string> = { idea: "bg-surface-2 text-muted-foreground", draft: "bg-surface-2 text-ink-2", in_review: "bg-amber-50 text-amber-800", changes: "bg-amber-50 text-amber-800", approved: "bg-emerald-50 text-emerald-700", posted: "bg-ink text-white", skipped: "bg-surface-2 text-faint" };
const FORMATS = ["reel", "carousel", "photo", "story"];

export default function Planner() {
  const demo = useDemo();
  const { account } = useAccount();
  const ig = demo ? undefined : account?.ig_user_id;
  const [view, setView] = useState<"board" | "calendar">("board");
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const from = isoDay(startOfWeek(month)), to = isoDay(addDays(startOfWeek(new Date(month.getFullYear(), month.getMonth() + 1, 0)), 6));
  const plan = usePlan(from, to, ig);
  const sum = usePlanSummary(monthKey(month), ig);
  const m = usePlanMutations();
  const [open, setOpen] = useState<PlanItem | "new" | null>(null);
  const items = demo ? demoPlan() : plan.data?.items || [];
  useEffect(() => {
    if (!new URLSearchParams(location.search).get("new")) return;
    history.replaceState(null, "", "/planner/");
    const t = setTimeout(() => setOpen("new")); // after the first paint (Ctrl+K "Plan a new post")
    return () => clearTimeout(t);
  }, []);

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-[38px] text-ink">Planner</h1>
          <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted-foreground">Plan posts, get them approved, and see what went live.{demo && <SampleBadge />}</p>
        </div>
        <AccountBar>
          <button type="button" className={btn.secondary} disabled={demo || m.ideas.isPending} onClick={() => m.ideas.mutate({ ig, from: isoDay(addDays(new Date(), 1)), to: isoDay(addDays(new Date(), 14)), count: 6, save: true })}>
            <Sparkles className="text-brand" />{m.ideas.isPending ? "Thinking…" : "6 ideas with AI"}
          </button>
          <button type="button" className={btn.primary} onClick={() => setOpen("new")}><Plus />New post</button>
        </AccountBar>
      </header>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button type="button" className={btn.icon} aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></button>
          <div className="min-w-36 text-center font-display text-[18px] font-semibold">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</div>
          <button type="button" className={btn.icon} aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></button>
        </div>
        {!demo && sum.data && (
          <div className="flex flex-wrap gap-2 text-[12.5px]">
            {[["Planned", sum.data.planned], ["Posted", sum.data.posted], ["Missed", sum.data.missed], ["On plan", sum.data.adherence_pct != null ? sum.data.adherence_pct + "%" : "–"]].map(([l, v]) => (
              <span key={l as string} className="rounded-full border border-line bg-white px-3 py-1 shadow-xs"><span className="text-muted-foreground">{l}</span> <b className="font-medium tnum">{v}</b></span>
            ))}
          </div>
        )}
        <div className="flex rounded-full border border-line-strong bg-white p-0.5 text-[12.5px] shadow-xs">
          {([["board", "Board", Columns3], ["calendar", "Calendar", CalendarDays]] as const).map(([k, l, I]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={cn("relative flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium", view === k ? "text-white" : "text-muted-foreground")}>
              {view === k && <motion.span layoutId="pv" className="absolute inset-0 rounded-full bg-ink" />}<I className="relative size-3.5" /><span className="relative">{l}</span>
            </button>
          ))}
        </div>
      </div>

      {view === "board" ? (
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {COLS.map((c) => {
            const list = items.filter((x) => x.status === c.s || (c.s === "in_review" && x.status === "changes"));
            return (
              <div key={c.s} className="rounded-2xl bg-black/[.03] p-2">
                <div className="flex items-center justify-between px-2 pb-2 pt-1 text-[12.5px] font-medium text-ink-2">{c.l}<span className="font-mono text-[11px] text-muted-foreground">{list.length}</span></div>
                <div className="space-y-2">
                  {list.map((x) => (
                    <motion.button layout key={x.id} type="button" onClick={() => setOpen(x)}
                      className={cn("w-full rounded-xl border border-line bg-white p-3 text-left shadow-xs transition-[box-shadow,transform] hover:-translate-y-px hover:shadow-sm", x.status === "changes" && "shadow-[inset_3px_0_0_var(--warn)]", x.late && "ring-1 ring-rose-400/50")}>
                      <div className="flex items-center gap-1.5"><span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10.5px] font-medium capitalize text-ink-2">{x.format}</span>{x.late && <span className="text-[10.5px] font-medium text-rose-700">Late</span>}{x.status === "changes" && <span className="text-[10.5px] font-medium text-amber-800">Changes asked</span>}</div>
                      <div className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-snug text-ink">{x.title || x.hook || "Untitled"}</div>
                      <div className="mt-1.5 text-[11.5px] text-muted-foreground">{new Date(x.date + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}{x.time_ist && ` · ${x.time_ist}`}</div>
                    </motion.button>
                  ))}
                  {!list.length && <div className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-[12px] text-faint">Nothing here</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Calendar month={month} items={items} onOpen={setOpen} onNew={(d) => setOpen({ ...blank(), date: d })} />
      )}

      <AnimatePresence>{open && <Editor item={open === "new" ? blank() : open} isNew={open === "new" || !(open as PlanItem).id} ig={ig} demo={demo} onClose={() => setOpen(null)} m={m} />}</AnimatePresence>
    </div>
  );
}

const blank = (): PlanItem => ({ id: 0, ig_user_id: null, date: isoDay(addDays(new Date(), 1)), time_ist: "", format: "reel", status: "idea", title: "", pillar: "", occasion: "", hook: "", caption: "", hashtags: "", cta: "", brief: "", notes: "", assignee: "", permalink: null });

function Calendar({ month, items, onOpen, onNew }: { month: Date; items: PlanItem[]; onOpen: (x: PlanItem) => void; onNew: (d: string) => void }) {
  const start = startOfWeek(month);
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(start, i)), [start]);
  const today = isoDay(new Date());
  return (
    <div className="card-surface overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line text-[12px] text-muted-foreground">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-3 py-2">{d}</div>)}</div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const k = isoDay(d), inMonth = d.getMonth() === month.getMonth();
          const list = items.filter((x) => x.date === k);
          return (
            <div key={k} onClick={(e) => { if (e.target === e.currentTarget) onNew(k); }} className={cn("group min-h-28 cursor-pointer border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0 hover:bg-brand-soft/30", !inMonth && "bg-surface-2/50")}>
              <div className="flex items-center justify-between px-1">
                <span className={cn("grid size-6 place-items-center rounded-full text-[12px] tnum", k === today ? "bg-brand font-medium text-white" : inMonth ? "text-ink-2" : "text-faint")}>{d.getDate()}</span>
                <button type="button" aria-label={`Plan a post on ${k}`} onClick={() => onNew(k)} className="grid size-6 place-items-center rounded-md text-faint opacity-40 hover:bg-surface-2 hover:text-ink group-hover:opacity-100"><Plus className="size-3.5" /></button>
              </div>
              <div className="mt-1 space-y-1">
                {list.map((x) => (
                  <button key={x.id} type="button" onClick={() => onOpen(x)} className={cn("block w-full truncate rounded-md px-1.5 py-1 text-left text-[11.5px] font-medium", TONE[x.status])}>{x.title || x.format}</button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Editor({ item, isNew, ig, demo, onClose, m }: { item: PlanItem; isNew: boolean; ig?: string; demo: boolean; onClose: () => void; m: ReturnType<typeof usePlanMutations> }) {
  const [f, setF] = useState(item);
  const [hooks, setHooks] = useState<string[]>([]);
  const set = (k: keyof PlanItem) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    if (!f.title.trim() && !f.hook.trim()) { toast("Give it a title or a hook first"); return; }
    const body = { date: f.date, time_ist: f.time_ist, format: f.format, title: f.title, hook: f.hook, caption: f.caption, hashtags: f.hashtags, cta: f.cta, brief: f.brief, notes: f.notes };
    if (isNew) m.create.mutate({ ...body, ig }, { onSuccess: onClose }); else m.update.mutate({ id: f.id, ...body }, { onSuccess: onClose });
  };
  const next = NEXT[f.status];
  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px]" onClick={onClose} />
      <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-line bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2"><h2 className="font-display text-[18px] font-semibold">{isNew ? "New post" : "Edit post"}</h2>{!isNew && <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", TONE[f.status])}>{f.status.replace("_", " ")}</span>}</div>
          <button type="button" className={btn.icon} onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-3 gap-3">
            <label className="text-[12px] text-muted-foreground">Date<input type="date" className={cn(field, "mt-1")} value={f.date} onChange={set("date")} /></label>
            <label className="text-[12px] text-muted-foreground">Time (IST)<input type="time" className={cn(field, "mt-1")} value={f.time_ist} onChange={set("time_ist")} /></label>
            <label className="text-[12px] text-muted-foreground">Format<select className={cn(field, "mt-1 capitalize")} value={f.format} onChange={set("format")}>{FORMATS.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          {([["title", "Title", "5 chai hacks for winter"], ["hook", "Hook (first line)", ""], ["hashtags", "Hashtags (5 at most)", "#chai #winter"], ["cta", "Call to action", "Comment “recipe” for the full list"]] as const).map(([k, l, ph]) => (
            <label key={k} className="block text-[12px] text-muted-foreground">{l}<input className={cn(field, "mt-1")} placeholder={ph} value={f[k] as string} onChange={set(k)} /></label>
          ))}
          <label className="block text-[12px] text-muted-foreground">Caption<textarea rows={6} className={cn(field, "mt-1 h-auto py-2 leading-relaxed")} value={f.caption} onChange={set("caption")} /></label>
          <label className="block text-[12px] text-muted-foreground">Shot list / brief<textarea rows={3} className={cn(field, "mt-1 h-auto py-2")} value={f.brief} onChange={set("brief")} /></label>
          {!demo && (
            <div>
              <button type="button" className={cn(btn.secondary, "w-full")} disabled={m.write.isPending || !(f.title.trim() || f.hook.trim())}
                onClick={() => m.write.mutate({ ...(isNew ? {} : { item_id: f.id }), topic: f.title.trim() || f.hook.trim(), format: f.format, ig },
                  { onSuccess: (r) => { setHooks(r.draft.hooks || []); setF((cur) => ({ ...cur, hook: cur.hook || r.draft.hooks[0] || "", caption: cur.caption || r.draft.caption, hashtags: cur.hashtags || r.draft.hashtags, cta: cur.cta || r.draft.cta, brief: cur.brief || r.draft.brief })); } })}>
                <Sparkles className="text-brand" />{m.write.isPending ? "Writing… (about 10 s)" : f.title.trim() || f.hook.trim() ? "Fill empty fields with AI" : "Type a title to use AI"}
              </button>
              {hooks.length > 1 && (
                <div className="mt-3 space-y-1.5">
                  <div className="text-[12px] text-muted-foreground">Other hooks, tap one to use it</div>
                  {hooks.map((h) => <button key={h} type="button" onClick={() => setF({ ...f, hook: h })} className={cn("block w-full rounded-lg border px-3 py-2 text-left text-[12.5px]", f.hook === h ? "border-brand bg-brand-soft text-brand-ink" : "border-line hover:bg-surface-2")}>{h}</button>)}
                </div>
              )}
              <p className="mt-2 text-[11.5px] text-muted-foreground">AI fills only empty fields. Save to keep the result.</p>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-line px-5 py-4">
          {!isNew && !demo && <button type="button" className={btn.icon} aria-label="Delete" onClick={async () => { if (await confirmAsk({ title: "Delete this post?", body: "It leaves the plan, with its comments and history." })) m.remove.mutate(f.id, { onSuccess: onClose }); }}><Trash2 /></button>}
          {!isNew && !demo && f.status === "in_review" && <button type="button" className={btn.ghost} onClick={async () => { const note = await textAsk({ title: "Ask for changes", label: "What should change?", placeholder: "Shorter hook, add the price in the caption", confirm: "Send back" }); if (note) m.status.mutate({ id: f.id, status: "changes", note }, { onSuccess: onClose }); }}>Ask for changes</button>}
          <div className="ml-auto flex gap-2">
            {!isNew && !demo && next && <button type="button" className={btn.secondary} onClick={() => m.status.mutate({ id: f.id, status: next }, { onSuccess: (r) => setF((cur) => ({ ...cur, status: r?.status || next })) })}>{NEXT_LABEL[f.status]}</button>}
            <button type="button" className={btn.primary} disabled={demo || m.create.isPending || m.update.isPending} onClick={save}>{isNew ? "Add to plan" : "Save"}</button>
          </div>
        </div>
      </motion.aside>
    </>
  );
}
