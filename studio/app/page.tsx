"use client";
/* Home: what needs you today. The most urgent thing on the one blue card, then at most four more, then one sentence about the results and the next posts.
   Without an Instagram account it is the setup list and nothing else. */
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CircleCheck, MessageCircle } from "lucide-react";
import { AttentionList, AttentionSkeleton } from "@/components/app/attention-list";
import { NotConnected } from "@/components/app/connect";
import { ConnectProblem, connectReturn, textButton } from "@/components/app/home/connect-help";
import { NextUp, nameOf, upcoming, whenOf } from "@/components/app/home/next-up";
import { ResultsCard } from "@/components/app/home/results-card";
import { useWide } from "@/components/app/home/use-wide";
import { AccessStep, FirstRun, SetupChecklist, SetupSkeleton, useSetup } from "@/components/app/setup-checklist";
import { PageSkeleton } from "@/components/shell/gate";
import { btn, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";
import { demoAttention, demoPlan } from "@/lib/demo";
import { istDay, moment } from "@/lib/format";
import { setAccount, setDemo, useAccount, useAccounts, useAttention, useCanEdit, useDemo, usePlan, type PlanItem } from "@/lib/v2";
import { cn } from "@/lib/utils";

/** Wide enough to know if anything was ever planned, and to name the next posts. */
const span = () => [istDay(Date.now() - 90 * 864e5), istDay(Date.now() + 90 * 864e5)] as const;
const today = () => new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date());

/** Nobody is waiting. Say so calmly and name what comes next. */
function Calm({ next, ready }: { next?: PlanItem; ready: boolean }) {
  const canEdit = useCanEdit();
  return (
    <section className="card-surface flex flex-wrap items-center gap-x-4 gap-y-4 rounded-2xl p-4 md:p-6">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-good/12 text-good"><CircleCheck className="size-6" aria-hidden /></span>
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">Nothing is waiting</h2>
        {ready && <p className="text-body text-muted-foreground [overflow-wrap:anywhere]">{next ? `Next post: ${whenOf(next)}. ${nameOf(next)}` : "No post is planned"}</p>}
      </div>
      {canEdit && <Link href="/planner/?new=1" className={btn.primary + " max-md:w-full"}><CalendarPlus aria-hidden />Plan a post</Link>}
    </section>
  );
}

function HomeView() {
  const demo = useDemo(), wide = useWide(), canEdit = useCanEdit(), params = useSearchParams();
  const { account, accounts } = useAccount(), list = useAccounts();
  const [back] = useState(connectReturn); // read once, then taken out of the address
  const att = useAttention(!demo), ig = demo ? undefined : account?.ig_user_id;
  const plan = usePlan(...span(), ig);
  const setup = useSetup(demo ? undefined : account, plan), qc = useQueryClient();
  const [past] = useState(() => (setup.over ? ig : undefined)); // this account was done with the first steps when the page opened

  // Back from Facebook: work with the account that was picked. On a phone step 2 opens by itself, but only while it is really left to do.
  const arriving = params.has("connected") || params.has("error"), loading = list.isPlaceholderData;
  const fresh = accounts.find((a) => back.names.includes(a.username))?.ig_user_id;
  const checking = arriving && !!back.names.length && (loading || (!!fresh && (ig !== fresh || setup.checking)));
  const access = !!fresh && !wide && setup.show && !setup.done.access && !setup.skipped;
  useEffect(() => { if (arriving && fresh && !loading) { setAccount(fresh); setDemo(false); } }, [arriving, fresh, loading]);
  useEffect(() => {
    if (!arriving || checking) return;
    window.history.replaceState(null, "", access ? "/?step=access" : "/");
    if (fresh && !access) toast(back.names.length > 1 ? `${back.names.length} accounts are connected` : `${back.names[0]} is connected`); // step 2 says it in its top row
  }, [arriving, checking, access, fresh, back]);

  if (checking && !wide) return <PageSkeleton />;
  if (!demo && !accounts.length) {
    if (loading) return <PageSkeleton />; // the last visit knew no account, this one may
    return canEdit ? <FirstRun setup={setup} error={back.error} /> : <NotConnected title="No Instagram account yet">What needs an answer, your results and your next posts show up here</NotConnected>;
  }
  if (!demo && account && (arriving ? access : params.get("step") === "access" && past !== ig && !wide && canEdit)) return <AccessStep setup={setup} account={account} />;

  const todo = demo ? demoAttention : att.data, items = demo ? demoPlan() : plan.data?.items;
  // An incomplete answer is never "nothing is waiting": a part of the list could not be read.
  const busy = !!todo?.items.length, partly = !!todo?.incomplete && !att.isError, calm = !!todo && !busy && !partly && !setup.show && !setup.checking;
  const left = busy || calm || partly || !todo || att.isError, plans = !(setup.show && !setup.done.plan); // without a single post, step 4 says it
  if (!demo && !todo && !items && att.isError && plan.isError) { // nothing answers: say it once, not three times
    return <div className="space-y-5"><PageHeader title="Today" sub={today()} /><ErrorNote what="this page" error={att.error} retrying={att.isFetching || plan.isFetching} onRetry={() => qc.refetchQueries({ type: "active" })} /></div>;
  }
  return (
    <div className="space-y-5">
      <PageHeader title="Today" sub={today()}>
        {canEdit && (
          <div className="hidden gap-2.5 md:flex">
            <Link href="/automations/?tab=rules&new=1" className={btn.secondary}><MessageCircle aria-hidden />New auto-reply</Link>
            {!calm && <Link href="/planner/?new=1" className={btn.secondary}><CalendarPlus aria-hidden />Plan a post</Link>}
          </div>
        )}
      </PageHeader>
      {back.error && <ConnectProblem text={back.error} from="home" />}
      {setup.checking && <SetupSkeleton />}
      {setup.show && account && <SetupChecklist setup={setup} account={account} quiet={busy} />}
      <div className={cn("grid grid-cols-1 gap-3 md:gap-5", left && "xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]")}>
        {left && (
          <div className="min-w-0 space-y-3">
            {!demo && att.isError && <ErrorNote what="what needs you" error={att.error} onRetry={() => att.refetch()} retrying={att.isFetching} bare={!!todo} />}
            {!demo && att.isError && todo && <p className="text-ui text-muted-foreground">Loaded at {moment(new Date(att.dataUpdatedAt).toISOString())}</p>}
            {partly && !busy && <ErrorNote what="everything" error={new Error("Something may be waiting that you do not see here.")} onRetry={() => att.refetch()} retrying={att.isFetching} />}
            {todo ? busy ? <AttentionList data={todo} /> : calm && <Calm next={upcoming(items || [])[0]} ready={!!items} /> : !att.isError && <AttentionSkeleton />}
            {partly && busy && <p className="flex flex-wrap items-center gap-x-2 px-1 text-ui text-muted-foreground">Flowingo could not check everything just now<button type="button" disabled={att.isFetching} onClick={() => att.refetch()} className={cn(textButton, "text-ui")}>{att.isFetching ? "Trying" : "Try again"}</button></p>}
          </div>
        )}
        <div className={cn("grid min-w-0 grid-cols-1 content-start gap-3 md:gap-5", plans && !left && "xl:grid-cols-2")}>
          <ResultsCard ig={ig} demo={demo} signedOut={account?.status !== "active"} />
          {plans && <NextUp items={items} q={plan} said={calm} />}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return <Suspense fallback={<PageSkeleton />}><HomeView /></Suspense>;
}
