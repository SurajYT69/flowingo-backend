"use client";
/* Planner: what goes out on which day, and which posts still need an OK. Phones and tablets see the days as a list, laptops a week with pictures.
   The view, the dates and the filter stand in one row in every view and stay where they are. */
import { useEffect, useState } from "react";
import { AudioLines, CalendarDays, CheckCheck, ChevronLeft, ChevronRight, Download, MoreHorizontal, Plus, Send, Sparkles } from "lucide-react";
import { BrandVoiceDialog } from "@/components/app/brand-voice";
import { ConnectButton } from "@/components/app/connect";
import { textAsk } from "@/components/app/ask";
import { ActsContext, WhoseContext, type Acts } from "@/components/app/planner/context";
import { DayDialog, MoveDialog } from "@/components/app/planner/day-dialogs";
import { DayList } from "@/components/app/planner/day-list";
import { mayMarkPosted, OPEN, planApi, useOpenPosts, usePlacePost, useRefreshPlan, wordsOf, type Words } from "@/components/app/planner/data";
import { DragGhost } from "@/components/app/planner/drag";
import { FilterMenu, FilterNote, filterCount, fits, NO_FILTER, SCOPES, type Scope } from "@/components/app/planner/filter";
import { IdeasSheet } from "@/components/app/planner/ideas-sheet";
import { MiniMonth } from "@/components/app/planner/mini-month";
import { MonthGrid } from "@/components/app/planner/month-grid";
import { PostSheet } from "@/components/app/planner/post-sheet";
import { ProfileGrid } from "@/components/app/planner/profile-grid";
import { useRemembered } from "@/components/app/planner/remember";
import { SendSheet } from "@/components/app/planner/send-sheet";
import { Stages } from "@/components/app/planner/stages";
import { useMedia } from "@/components/app/planner/use-media";
import { useCopyPost, useMoveDay } from "@/components/app/planner/use-moves";
import { usePanel } from "@/components/app/planner/use-panel";
import { WeekGrid } from "@/components/app/planner/week-grid";
import { daysFrom, mayMove, monday, monthStart, monthWords, openFestivals, plusDays, SOFT, storyOf, weekWords, wordOf } from "@/components/app/planner/words";
import { MobileTool } from "@/components/shell/mobile-bar";
import { Fab } from "@/components/ui/bottom-actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { Segment } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { demoPlan } from "@/lib/demo";
import { plainError } from "@/lib/errors";
import { dayName, istDay } from "@/lib/format";
import { useAccount, useAttention, useCanEdit, useCanManage, useDemo, useFestivals, useHasClients, usePlan, type IgAccount, type PlanItem, type PlanStatus } from "@/lib/v2";
import { cn } from "@/lib/utils";

const VIEWS = ["week", "month", "stage", "profile"] as const;
type View = (typeof VIEWS)[number];

export function PlannerView() {
  const demo = useDemo(), { account, accounts } = useAccount(), canEdit = useCanEdit(), manager = useCanManage(), clients = useHasClients(), refresh = useRefreshPlan(), place = usePlacePost();
  const [scope, setScope] = useRemembered<Scope>("scope", ["this", "all"], "this"), several = !demo && accounts.length > 1, all = several && scope === "all";
  const own = demo ? undefined : account?.ig_user_id, ig = all ? undefined : own; // `ig`: whose posts are read. A new post always belongs to one account, `own` unless another is picked
  const edit = canEdit && !demo;
  const wide = useMedia("(min-width: 1280px)"), phone = useMedia("(max-width: 767px)"); // under 1280 px seven columns cut every title
  const today = istDay();
  const [want, setView] = useRemembered<View>("view", VIEWS, "week"), view = want === "stage" && !wide ? "month" : want;
  const [picked, setDay] = useState(today); // any day of the week or month on screen
  const [filter, setFilter] = useState(NO_FILTER), on = filterCount(filter);
  const week = view === "week", profile = view === "profile", small = view === "month" && !wide;
  const day = profile && picked < today ? today : picked; // the profile only looks ahead
  const first = monthStart(day), last = plusDays(monthStart(day, 1), -1);
  const from = week ? monday(day) : profile ? plusDays(today, -3) : view === "month" && wide ? monday(first) : first;
  const to = week ? plusDays(from, 6) : view === "month" && wide ? plusDays(monday(last), 6) : last;
  const begin = week ? from : profile && first < today ? today : first, end = week ? to : last; // without the days of other months that fill up the grid
  const days = daysFrom(from, to), now = today >= begin && today <= end;
  const step = (n: number) => setDay((d) => { // reads the newest day: a post held over an arrow turns page after page
    if (week) return plusDays(d, 7 * n);
    const to = monthStart(profile && d < today ? today : d, n);
    return to === monthStart(today) ? today : to;
  });

  const q = usePlan(from, to, ig), open = useOpenPosts(ig, !demo), fest = useFestivals().data || [];
  const items = demo ? demoPlan().filter((x) => x.date >= from && x.date <= to) : q.data?.items;
  const seen = on ? items?.filter((x) => fits(x, filter)) : items, bare = items ? openFestivals(fest, items) : [];
  const inside = (x: PlanItem) => x.date >= begin && x.date <= end && (view === "month" || x.status !== "skipped") && !(profile && x.format === "story"); // what this view would show without the filter
  const unsent = demo ? demoPlan().filter((x) => OPEN.includes(x.status)) : open.data || [], waiting = unsent.filter((x) => x.status === "in_review").length;
  const since = useAttention(!demo).data?.items.find((i) => i.kind === "plan_stuck" && i.ig === ig)?.text;
  const loading = !demo && !q.data && !q.isError;
  const p = usePanel(), kind = p.open ? p.panel?.kind : undefined;

  const plan = (date?: string, occasion?: string) => p.show({ kind: "new", preset: { date: date || (small && day >= today ? day : begin > today ? begin : undefined), occasion } });
  const see = (x: PlanItem) => p.show({ kind: "post", id: x.id });

  /* Moving and copying. Dragging drops straight on a day, everything else asks for the day first. */
  const moveDay = useMoveDay(), copyPost = useCopyPost();
  const [moving, setMoving] = useState<{ x: PlanItem; copy: boolean; n: number; open: boolean } | null>(null), [full, setFull] = useState<{ day: string; open: boolean } | null>(null);
  const askDay = (x: PlanItem, copy = false) => setMoving((m) => ({ x, copy, n: (m?.n || 0) + 1, open: true }));
  const copy = async (x: PlanItem, w: Words = wordsOf(x)) => {
    const made = await copyPost(x, w);
    if (!made) return;
    if (p.open) p.close(); // first its day, then its words
    askDay(made, true);
  };
  const shut = () => setFull((d) => d && { ...d, open: false });
  const acts: Acts | null = edit ? { onMove: (x) => { shut(); askDay(x); }, onCopy: (x) => { shut(); copy(x); }, onDrop: (x, d) => { moveDay(x, d); }, onStep: step } : null;
  const pickDay = (d: string) => {
    if (!moving) return;
    setMoving({ ...moving, open: false });
    moveDay(moving.x, d);
    if (moving.copy) { setDay(d); p.show({ kind: "post", id: moving.x.id }); } else if (p.open) p.close();
  };
  useEffect(() => {
    const onNew = () => { if (canEdit && !p.open) plan(); }; // the N key
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  });

  const move = async (x: PlanItem, status: PlanStatus) => {
    const why = status === "changes" ? await textAsk({ title: "Ask for a change", label: "What should change?", confirm: "Send" }) : undefined;
    if (why === null || (status === "posted" && !await mayMarkPosted(x))) return;
    place({ ...x, status });
    try {
      refresh(await planApi.status(x.id, status, why));
      const back = () => { planApi.status(x.id, x.status).then(refresh, (e) => toast(plainError(e))); };
      toast(`Moved to ${wordOf(status)}`, x.status !== "changes" && mayMove(manager, status, x.status) ? { undo: back } : {});
    } catch (e) { place(x); toast(plainError(e)); }
  };
  const check = async () => {
    try {
      const r = (await planApi.match(ig)).matched, n = typeof r === "number" ? r : Object.values(r).reduce((a, b) => a + b, 0);
      refresh();
      toast(n ? `${n} ${n === 1 ? "post is" : "posts are"} on Instagram and marked as posted` : "Nothing new found. A new post can take 6 hours to show up, and stories cannot be checked");
    } catch (e) { toast(plainError(e)); }
  };

  const label = (short?: boolean) => (week ? weekWords(from, to, short) : monthWords(day));
  const arrow = (n: 1 | -1, Icon: typeof ChevronLeft) => <button type="button" data-step={n} className={btn.icon} disabled={n < 0 && profile && now} aria-label={(week ? "Week " : "Month ") + (n < 0 ? "before" : "after")} onClick={() => step(n)}><Icon /></button>;
  /** Which days: phones have it beside the title, everybody else beside the view. */
  const dates = (
    <div className="flex items-center max-md:-mr-2">
      {arrow(-1, ChevronLeft)}
      <span aria-live="polite" className="min-w-31 whitespace-nowrap text-center text-ui font-medium text-ink-2 tnum md:text-body md:text-ink xl:min-w-50">{label(!wide)}</span>
      {arrow(1, ChevronRight)}
    </div>
  );
  const back = !now && <button type="button" className={cn(btn.ghost, "max-md:-my-2.5 max-md:-mr-3 max-md:ml-auto max-md:text-brand")} onClick={() => setDay(today)}>Today</button>;
  const more = (
    <DropdownMenuContent align="end" className="w-72">
      {canEdit && !wide && <DropdownMenuItem onClick={() => p.show({ kind: "send" })}><Send />Send for approval</DropdownMenuItem>}
      {edit && <DropdownMenuItem onClick={() => p.show({ kind: "ideas" })}><Sparkles />Give me ideas</DropdownMenuItem>}
      {edit && own && <DropdownMenuItem onClick={check}><CheckCheck />Check Instagram now</DropdownMenuItem>}
      {!demo && <DropdownMenuItem render={<a href={"/api/planner/export.csv?" + new URLSearchParams({ month: day.slice(0, 7), ...(ig ? { ig } : {}) })} download />}><Download />Download as a spreadsheet</DropdownMenuItem>}
      <DropdownMenuItem onClick={() => p.show({ kind: "voice" })}><AudioLines />How my brand talks</DropdownMenuItem>
    </DropdownMenuContent>
  );
  const story = items ? storyOf(items.filter(inside)) : loading && <span aria-hidden className="inline-block h-4 w-48 rounded bg-soft align-middle" />;
  const nothing = !!items && !profile && !items.some(inside), start = nothing && end >= today, blank = nothing && week && !wide; // on a phone an empty week has its own main button
  const total = items?.filter(inside).length || 0, shown = seen?.filter(inside).length || 0;
  const hidden = (d: string) => (items && seen ? items.filter((x) => x.date === d && inside(x)).length - seen.filter((x) => x.date === d && inside(x)).length : 0);
  const newPost = canEdit ? plan : undefined;
  /** Whose posts go out for approval: the post's own account, else the one with the most to answer. */
  const senders = all ? accounts.filter((a) => unsent.some((x) => x.ig_user_id === a.ig_user_id)) : undefined;
  const sender = (id?: number) => {
    const post = id && [...(items || []), ...unsent].find((x) => x.id === id), n = (a: IgAccount) => unsent.filter((x) => x.ig_user_id === a.ig_user_id && x.status === "in_review").length;
    return (post && accounts.find((a) => a.ig_user_id === post.ig_user_id)) || (senders?.length ? [...senders].sort((a, b) => n(b) - n(a))[0] : account);
  };
  const waits = senders?.map((a) => ({ name: a.username, n: unsent.filter((x) => x.ig_user_id === a.ig_user_id && x.status === "in_review").length })).filter((a) => a.n) || [];
  const waitsFor = waits.slice(0, 3).map((a) => `${a.n} for ${a.name}`).join(", ") + (waits.length > 3 ? ` and ${waits.length - 3} more accounts` : "");
  const why = "Write down what goes out and when. " + (clients ? "Your client can say OK with one tap." : "Home tells you when a post did not go out.");
  const ahead = week && now && items && edit ? openFestivals(fest, [...items, ...unsent]).find((f) => f.date > to && f.date <= plusDays(today, 10)) : undefined;

  return (
    <WhoseContext.Provider value={all ? accounts : null}><ActsContext.Provider value={acts}>
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Planner" className="items-center" sub={!phone && (story || <br />)}>
        {phone && dates}
        {several && wide && <Segment label="Accounts" value={scope} onChange={setScope} items={SCOPES} className="mr-1" />}
        {canEdit && wide && <button type="button" className={btn.secondary} onClick={() => p.show({ kind: "send" })}><Send />Send for approval</button>}
        <DropdownMenu><DropdownMenuTrigger aria-label="Ideas and more" className={cn(btn.secondary, "w-11 px-0 max-md:hidden")}><MoreHorizontal /></DropdownMenuTrigger>{more}</DropdownMenu>
        {canEdit && <button type="button" className={cn(btn.primary, "max-md:hidden")} onClick={() => plan()}><Plus />New post</button>}
      </PageHeader>
      <MobileTool><DropdownMenu><DropdownMenuTrigger aria-label="Ideas and more" className={cn(btn.icon, "-mr-2 text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring")}><MoreHorizontal /></DropdownMenuTrigger>{more}</DropdownMenu></MobileTool>

      {/* The view stands here in every view: a switch that goes away when it is used cannot be undone. */}
      <div className="flex items-center gap-x-2 gap-y-3 max-md:flex-wrap xl:gap-x-4">
        <Segment label="View" value={view} onChange={setView} items={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }, ...(wide ? [{ value: "stage" as const, label: "By stage" }] : []), { value: "profile", label: "Profile" }]} />
        {!phone && dates}
        {!phone && back}
        <FilterMenu value={filter} onChange={setFilter} scope={several && !wide ? scope : undefined} onScope={setScope} small={!wide} />
        {phone && (story || back) && <div className="flex basis-full items-center gap-3">{story && <p className="min-w-0 text-ui text-muted-foreground">{all && "All accounts. "}{story}</p>}{back}</div>}
      </div>

      {waiting > 0 && (
        <div className={cn("flex items-center justify-between gap-3 rounded-2xl py-3 pl-4 pr-3 max-md:gap-2 md:pl-5 md:pr-4", SOFT.warn)}>
          <div className="min-w-0"><p className="text-lead font-medium text-warn">{waiting === 1 ? "1 post waits for an OK" : `${waiting} posts wait for an OK`}</p>{(since || waitsFor) && <p className="text-ui text-ink-2">{since || waitsFor}</p>}</div>
          {canEdit && <button type="button" className={btn.secondary} onClick={() => p.show({ kind: "send" })}>Send again</button>}
        </div>
      )}
      {!demo && !account && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-ui text-muted-foreground"><p>Flowingo checks which posts went out once your Instagram is connected</p>{canEdit && <ConnectButton kind="secondary" />}</div>
      )}
      {!demo && q.isError && <ErrorNote what="your plan" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} bare={!!q.data} />}

      {/* One lasting box: only the first look rises in, switching the view or turning a page is instant. */}
      <div className="space-y-4 md:space-y-5">
        {on > 0 && total > 0 && <FilterNote shown={shown} all={total} onClear={() => setFilter(NO_FILTER)} />}
        {start && !blank && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-card p-4 shadow-[0_0_0_1px_var(--line),var(--shadow-xs)] md:px-5">
            <div className="min-w-0"><h2 className="text-lead font-semibold tracking-[-0.012em] text-ink">Nothing planned {now ? `this ${week ? "week" : "month"}` : `for ${label(true)}`}</h2>{canEdit && <p className="text-ui text-muted-foreground">{why}</p>}</div>
            {edit && <button type="button" className={btn.secondary} onClick={() => p.show({ kind: "ideas" })}><Sparkles />Give me ideas</button>}
          </div>
        )}
        {loading ? (
          <div role="status" aria-label="Loading" className={cn("grid gap-3", wide && "grid-cols-7")}>{days.slice(0, 7).map((d) => <div key={d} className={cn("rounded-2xl bg-soft", wide ? "h-130" : "h-19")} />)}</div>
        ) : !items || !seen ? null : blank ? (
          <>
            <Empty icon={CalendarDays} title={now ? "Nothing planned this week" : `Nothing ${start ? "" : "was "}planned for ${label(true).replace(/ /g, "\xa0")}`} action={start && canEdit && <><button type="button" className={cn(btn.primary, "md:hidden")} onClick={() => plan()}>Plan a post</button>{edit && <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => p.show({ kind: "ideas" })}>Give me ideas</button>}</>}>
              {start && canEdit && why}
            </Empty>
            <DayList days={days} items={items} fests={fest} open={bare} onOpen={see} onPlan={newPost} gaps />
          </>
        ) : profile ? <ProfileGrid items={seen} until={end} account={account} accounts={all ? accounts : undefined} demo={demo} wide={wide} onOpen={see} onPlan={canEdit ? () => plan() : undefined} />
          : view === "stage" ? <Stages items={seen.filter((x) => x.status !== "skipped")} manager={manager} onOpen={see} onMove={edit ? move : undefined} />
          : small ? (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-8">
              <div className="rounded-2xl bg-card p-3 shadow-[0_0_0_1px_var(--line),var(--shadow-xs)]"><MiniMonth month={day} value={day} items={seen} fests={fest} onPick={setDay} /></div>
              <DayList days={[day]} items={seen} fests={fest} open={bare} onOpen={see} onPlan={newPost} gaps hidden={hidden} />
            </div>
          ) : view === "month" ? <MonthGrid days={days} month={day.slice(0, 7)} items={seen} fests={fest} onOpen={see} onPlan={newPost} onDay={(d) => setFull({ day: d, open: true })} />
          : wide ? <WeekGrid days={days} items={seen} fests={fest} open={bare} onOpen={see} onPlan={newPost} />
          : <DayList days={days} items={seen.filter((x) => x.status !== "skipped")} fests={fest} open={bare} onOpen={see} onPlan={newPost} gaps hidden={hidden} />}
      </div>

      {ahead && (
        <div className="flex items-center justify-between gap-3 border-t border-line pt-4 text-ui text-muted-foreground">
          <p>Coming up: <span className="font-medium text-ink">{ahead.name}</span>, {dayName(ahead.date)}. Nothing planned</p>
          <button type="button" onClick={() => plan(ahead.date, ahead.name)} className={cn(btn.ghost, "text-brand hover:text-brand")}>Plan a post</button>
        </div>
      )}
      {canEdit && !(start && blank) && <Fab icon={Plus} onClick={() => plan()}>New post</Fab>}

      {p.panel?.kind === "new" && canEdit && <PostSheet key={p.n} open={kind === "new"} preset={p.panel.preset} items={[]} fests={fest} ig={own} accounts={all ? accounts : undefined} demo={demo} canEdit={canEdit} onClose={p.close} onSend={(id) => p.swap({ kind: "send", id })} onSaved={(x) => { setDay(x.date); p.close(); }} />}
      {p.panel?.kind === "post" && <PostSheet key={p.n} open={kind === "post"} id={p.panel.id} items={[...(items || []), ...unsent]} fests={fest} ig={own} demo={demo} canEdit={canEdit} onMove={(x) => askDay(x)} onCopy={copy} onClose={p.close} onSend={(id) => p.swap({ kind: "send", id })} onSaved={p.close} />}
      {p.panel?.kind === "send" && canEdit && <SendSheet key={p.n} open={kind === "send"} id={p.panel.id} account={sender(p.panel.id)} accounts={p.panel.id ? undefined : senders} sample={demo ? unsent : undefined} onClose={p.close} onNew={() => p.swap({ kind: "new", preset: {} })} />}
      {p.panel?.kind === "ideas" && edit && <IdeasSheet key={p.n} open={kind === "ideas"} ig={own} name={all ? account?.username : undefined} onClose={p.close} onAdded={(d) => { setDay(d); p.close(); }} />}
      {kind === "voice" && <BrandVoiceDialog ig={own} demo={demo} onClose={p.close} />}
      {full && <DayDialog open={full.open} day={full.day} items={seen || []} hidden={hidden(full.day)} onOpen={(x) => { setFull({ ...full, open: false }); see(x); }} onPlan={canEdit ? (d) => { setFull({ ...full, open: false }); plan(d); } : undefined} onClose={() => setFull({ ...full, open: false })} />}
      {moving && <MoveDialog key={"move" + moving.n} open={moving.open} x={moving.x} copy={moving.copy} fests={fest} onPick={pickDay} onClose={() => setMoving({ ...moving, open: false })} />}
      <DragGhost />
    </div>
    </ActsContext.Provider></WhoseContext.Provider>
  );
}
