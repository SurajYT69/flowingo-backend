"use client";
/* Planner: what goes out on which day, and which posts still need an OK. Phones and tablets see the days as a list, laptops a week with pictures. */
import { useEffect, useState } from "react";
import { AudioLines, CalendarDays, CheckCheck, ChevronLeft, ChevronRight, Download, MoreHorizontal, Plus, Send, Sparkles } from "lucide-react";
import { BrandVoiceDialog } from "@/components/app/brand-voice";
import { ConnectButton } from "@/components/app/connect";
import { textAsk } from "@/components/app/ask";
import { DayList } from "@/components/app/planner/day-list";
import { mayMarkPosted, OPEN, planApi, useOpenPosts, usePlacePost, useRefreshPlan } from "@/components/app/planner/data";
import { IdeasSheet } from "@/components/app/planner/ideas-sheet";
import { MonthGrid } from "@/components/app/planner/month-grid";
import { PostSheet } from "@/components/app/planner/post-sheet";
import { SendSheet } from "@/components/app/planner/send-sheet";
import { Stages } from "@/components/app/planner/stages";
import { useMedia } from "@/components/app/planner/use-media";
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
import { useAccount, useAttention, useCanEdit, useCanManage, useDemo, useFestivals, useHasClients, usePlan, type PlanItem, type PlanStatus } from "@/lib/v2";
import { cn } from "@/lib/utils";

type View = "week" | "month" | "stage";

export function PlannerView() {
  const demo = useDemo(), { account } = useAccount(), canEdit = useCanEdit(), manager = useCanManage(), clients = useHasClients(), refresh = useRefreshPlan(), place = usePlacePost();
  const ig = demo ? undefined : account?.ig_user_id, edit = canEdit && !demo;
  const wide = useMedia("(min-width: 1280px)"), phone = useMedia("(max-width: 767px)"); // under 1280 px seven columns cut every title
  const today = istDay();
  const [want, setView] = useState<View>("week"), view = want === "stage" && !wide ? "month" : want;
  const [day, setDay] = useState(today); // any day of the week or month on screen
  const week = view === "week", first = monthStart(day), last = plusDays(monthStart(day, 1), -1);
  const from = week ? monday(day) : view === "month" && wide ? monday(first) : first;
  const to = week ? plusDays(from, 6) : view === "month" && wide ? plusDays(monday(last), 6) : last;
  const begin = week ? from : first, end = week ? to : last; // without the days of other months that fill up the grid
  const days = daysFrom(from, to), now = today >= begin && today <= end;

  const q = usePlan(from, to, ig), open = useOpenPosts(ig, !demo), fest = useFestivals().data || [];
  const items = demo ? demoPlan().filter((x) => x.date >= from && x.date <= to) : q.data?.items;
  const unsent = demo ? demoPlan().filter((x) => OPEN.includes(x.status)) : open.data || [], waiting = unsent.filter((x) => x.status === "in_review").length;
  const since = useAttention(!demo).data?.items.find((i) => i.kind === "plan_stuck" && i.ig === ig)?.text;
  const loading = !demo && !q.data && !q.isError;
  const p = usePanel(), kind = p.open ? p.panel?.kind : undefined;

  const plan = (date?: string, occasion?: string) => p.show({ kind: "new", preset: { date: date || (begin > today ? begin : undefined), occasion } });
  const see = (x: PlanItem) => p.show({ kind: "post", id: x.id });
  const step = (n: number) => setDay(week ? plusDays(day, 7 * n) : monthStart(day, n));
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
  /** Which days: phones have it beside the title, everybody else beside the view. */
  const dates = (
    <div className="flex items-center max-md:-mr-2">
      <button type="button" className={btn.icon} aria-label={week ? "Week before" : "Month before"} onClick={() => step(-1)}><ChevronLeft /></button>
      <span aria-live="polite" className="whitespace-nowrap text-ui font-medium text-ink-2 tnum md:min-w-44 md:text-center md:text-body md:text-ink">{label(phone)}</span>
      <button type="button" className={btn.icon} aria-label={week ? "Week after" : "Month after"} onClick={() => step(1)}><ChevronRight /></button>
    </div>
  );
  const back = !now && <button type="button" className={cn(phone ? btn.secondary : btn.ghost, "max-md:ml-auto")} onClick={() => setDay(today)}>Today</button>;
  const more = (
    <DropdownMenuContent align="end" className="w-72">
      {canEdit && !wide && <DropdownMenuItem onClick={() => p.show({ kind: "send" })}><Send />Send for approval</DropdownMenuItem>}
      {edit && <DropdownMenuItem onClick={() => p.show({ kind: "ideas" })}><Sparkles />Give me ideas</DropdownMenuItem>}
      {edit && ig && <DropdownMenuItem onClick={check}><CheckCheck />Check Instagram now</DropdownMenuItem>}
      {!demo && <DropdownMenuItem render={<a href={"/api/planner/export.csv?" + new URLSearchParams({ month: day.slice(0, 7), ...(ig ? { ig } : {}) })} download />}><Download />Download as a spreadsheet</DropdownMenuItem>}
      <DropdownMenuItem onClick={() => p.show({ kind: "voice" })}><AudioLines />How my brand talks</DropdownMenuItem>
    </DropdownMenuContent>
  );
  const story = items ? storyOf(items.filter((x) => x.date >= begin && x.date <= end)) : loading && <span aria-hidden className="inline-block h-4 w-48 rounded bg-soft align-middle" />;
  const nothing = items && (week ? !items.some((x) => x.status !== "skipped") : view === "month" && !wide && !items.length), start = nothing && end >= today; // an empty week has its own main button
  const ahead = week && now && items && edit ? openFestivals(fest, [...items, ...unsent]).find((f) => f.date > to && f.date <= plusDays(today, 10)) : undefined;

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title="Planner" className="items-center" sub={!phone && story}>
        {phone && dates}
        {canEdit && wide && <button type="button" className={btn.secondary} onClick={() => p.show({ kind: "send" })}><Send />Send for approval</button>}
        <DropdownMenu><DropdownMenuTrigger aria-label="Ideas and more" className={cn(btn.secondary, "w-11 px-0 max-md:hidden")}><MoreHorizontal /></DropdownMenuTrigger>{more}</DropdownMenu>
        {canEdit && !start && <button type="button" className={cn(btn.primary, "max-md:hidden")} onClick={() => plan()}><Plus />New post</button>}
      </PageHeader>
      <MobileTool><DropdownMenu><DropdownMenuTrigger aria-label="Ideas and more" className={cn(btn.icon, "-mr-2 text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring")}><MoreHorizontal /></DropdownMenuTrigger>{more}</DropdownMenu></MobileTool>

      {/* The view stands here in every view: a switch that goes away when it is used cannot be undone. */}
      <div className="flex items-center gap-x-3 gap-y-2 max-md:flex-wrap md:gap-x-4">
        <Segment label="View" value={view} onChange={setView} items={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }, ...(wide ? [{ value: "stage" as const, label: "By stage" }] : [])]} />
        {!phone && dates}
        {back}
        {phone && story && <p className={cn("min-w-0 text-balance text-ui text-muted-foreground", now ? "flex-1" : "basis-full")}>{story}</p>}
      </div>

      {waiting > 0 && (
        <div className={cn("flex items-center justify-between gap-3 rounded-2xl py-3 pl-4 pr-3 max-md:gap-2 md:pl-5 md:pr-4", SOFT.warn)}>
          <div className="min-w-0"><p className="text-lead font-medium text-warn">{waiting === 1 ? "1 post waits for an OK" : `${waiting} posts wait for an OK`}</p>{since && <p className="text-ui text-ink-2">{since}</p>}</div>
          {canEdit && <button type="button" className={btn.secondary} onClick={() => p.show({ kind: "send" })}>Send again</button>}
        </div>
      )}
      {!demo && !account && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-ui text-muted-foreground"><p>Flowingo checks which posts went out once your Instagram is connected</p>{canEdit && <ConnectButton kind="secondary" />}</div>
      )}
      {!demo && q.isError && <ErrorNote what="your plan" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} bare={!!q.data} />}

      {loading ? (
        <div role="status" aria-label="Loading" className={cn("grid gap-3", wide && "grid-cols-7")}>{days.slice(0, 7).map((d) => <div key={d} className={cn("rounded-2xl bg-soft", wide ? "h-130" : "h-19")} />)}</div>
      ) : !items ? null : nothing ? (
        <>
          <Empty icon={CalendarDays} title={now ? `Nothing planned this ${week ? "week" : "month"}` : `Nothing ${start ? "" : "was "}planned for ${label(true).replace(/ /g, "\xa0")}`} action={start && canEdit && <><button type="button" className={btn.primary} onClick={() => plan()}>Plan a post</button>{edit && <button type="button" className={cn(btn.secondary, btn.tall)} onClick={() => p.show({ kind: "ideas" })}>Give me ideas</button>}</>}>
            {start && "Write down what goes out and when. " + (clients ? "Your client can say OK with one tap." : "Home tells you when a post did not go out.")}
          </Empty>
          <DayList days={days} items={items} fests={fest} onOpen={see} onPlan={canEdit ? plan : undefined} />
        </>
      ) : view === "stage" ? <Stages items={items.filter((x) => x.status !== "skipped")} manager={manager} onOpen={see} onMove={edit ? move : undefined} />
        : view === "month" && wide ? <MonthGrid days={days} month={day.slice(0, 7)} items={items} fests={fest} onOpen={see} onPlan={canEdit ? plan : undefined} onDay={(d) => { setDay(d); setView("week"); }} />
        : wide ? <WeekGrid days={days} items={items} fests={fest} onOpen={see} onPlan={canEdit ? plan : undefined} />
        : <DayList days={days} items={week ? items.filter((x) => x.status !== "skipped") : items} fests={fest} onOpen={see} onPlan={canEdit ? plan : undefined} gaps={week} />}

      {ahead && (
        <div className="flex items-center justify-between gap-3 border-t border-line pt-4 text-ui text-muted-foreground">
          <p>Coming up: <span className="font-medium text-ink">{ahead.name}</span>, {dayName(ahead.date)}. Nothing planned</p>
          <button type="button" onClick={() => plan(ahead.date, ahead.name)} className={cn(btn.ghost, "text-brand hover:text-brand")}>Plan a post</button>
        </div>
      )}
      {canEdit && !start && <Fab icon={Plus} onClick={() => plan()}>New post</Fab>}

      {p.panel?.kind === "new" && canEdit && <PostSheet key={p.n} open={kind === "new"} preset={p.panel.preset} items={[]} fests={fest} ig={ig} demo={demo} canEdit={canEdit} onClose={p.close} onSend={(id) => p.swap({ kind: "send", id })} onSaved={(x) => { setDay(x.date); p.close(); }} />}
      {p.panel?.kind === "post" && <PostSheet key={p.n} open={kind === "post"} id={p.panel.id} items={[...(items || []), ...unsent]} fests={fest} ig={ig} demo={demo} canEdit={canEdit} onClose={p.close} onSend={(id) => p.swap({ kind: "send", id })} onSaved={p.close} />}
      {p.panel?.kind === "send" && canEdit && <SendSheet key={p.n} open={kind === "send"} id={p.panel.id} account={account} sample={demo ? unsent : undefined} onClose={p.close} onNew={() => p.swap({ kind: "new", preset: {} })} />}
      {p.panel?.kind === "ideas" && edit && <IdeasSheet key={p.n} open={kind === "ideas"} ig={ig} onClose={p.close} onAdded={(d) => { setDay(d); p.close(); }} />}
      {kind === "voice" && <BrandVoiceDialog ig={ig} demo={demo} onClose={p.close} />}
    </div>
  );
}
