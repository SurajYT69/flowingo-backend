"use client";
/* Results, Competitors. Where do I stand, and what did the others do last week? Everything else waits behind "More numbers". */
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Plus, Users } from "lucide-react";
import { CompetitorDrawer } from "@/components/app/competitor-drawer";
import { ConnectButton } from "@/components/app/connect";
import { ResultsTabs } from "@/components/shell/section-tabs";
import { Fab } from "@/components/ui/bottom-actions";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";
import { demoBenchmark, demoCompetitors, demoOverview } from "@/lib/demo";
import { istDay } from "@/lib/format";
import { useAccount, useBenchmark, useCanEdit, useCanManage, useCompetitors, useDemo, useOverview, type Overview } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { AddAccount } from "./add-account";
import { CompareList, MetricSwitch } from "./compare-list";
import { LastWeek } from "./last-week";
import { MoreNumbers } from "./more-numbers";
import { METRICS, standing, usual, type Metric, type Row } from "./words";

const ORDER: Metric[] = ["er_median_pct", "followers", "posts_per_week", "views_median", "followers_7d"];
/** Your followers now minus 7 days ago, counted like the others: against the newest saved day that is at least a week old.
    (follower_change is something else: it counts who started to follow and leaves out who left.) No such day yet: no number. */
const gained = (o?: Overview) => {
  const ago = (n: number) => istDay(Date.now() - n * 864e5), [from, to] = [ago(10), ago(7)]; // up to three nights may be missing, a longer gap is not "7 days"
  const then = (o?.history || []).filter((x) => x.followers != null && x.date.slice(0, 10) >= from && x.date.slice(0, 10) <= to).pop();
  return o?.profile.followers_count != null && then ? o.profile.followers_count - then.followers! : null;
};

export function CompetitorsView() {
  const demo = useDemo(), router = useRouter(), params = useSearchParams(), canEdit = useCanEdit(), canManage = useCanManage();
  const { account } = useAccount(), ig = demo ? undefined : account?.ig_user_id;
  const cs = useCompetitors(), bm = useBenchmark(ig);
  const [metric, setMetric] = useState<Metric>("er_median_pct"), [adding, setAdding] = useState(false), [open, setOpen] = useState<string | null>(null), [more, setMore] = useState(false);
  const own = useOverview(metric === "followers_7d" ? ig : undefined, 30); // the same answer Home and Overview use, so it is usually here already

  const add = () => (demo ? toast("This is sample data. Show your own numbers to add an account") : setAdding(true));
  useEffect(() => {
    const onNew = () => { if (canEdit && !demo) setAdding(true); };
    window.addEventListener("fg:new", onNew);
    return () => window.removeEventListener("fg:new", onNew);
  }, [canEdit, demo]);
  // With a long list the numbers open below the screen: go there, or the tap seems to do nothing.
  const showMore = () => {
    setMore(!more);
    if (!more) requestAnimationFrame(() => { const el = document.getElementById("more-numbers"); if (el && el.getBoundingClientRect().top > innerHeight - 160) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
  };
  const asked = params.get("add") === "1";
  const closeAdd = () => { setAdding(false); if (asked) router.replace("/competitors/"); };

  const list = demo ? demoCompetitors : cs.data?.competitors, bench = demo ? demoBenchmark : bm.data;
  const mine = bench?.rows.find((r) => r.own);
  const others: Row[] = (list || bench?.rows.filter((r) => !r.own) || []).map((c) => ({ ...bench?.rows.find((r) => r.username === c.username), ...c, own: false }));
  const rows: Row[] = mine ? [{ ...mine, picture: mine.picture || (demo ? null : account?.picture), followers_7d: gained(demo ? demoOverview(30) : own.data) }, ...others] : others;

  const loading = !demo && (cs.isLoading || bm.isLoading);
  const broken = demo || loading ? null : cs.isError ? { q: cs, what: rows.length ? "the whole list" : "the accounts you compare with" } : bm.isError ? { q: bm, what: "your own numbers" } : null;
  const empty = !loading && !broken && !others.length;
  const w = METRICS[metric], note = usual(bench?.benchmark, metric, !!mine), small = (mine?.followers ?? 1000) < 1000;
  const waiting = own.isLoading; // your own change is still on its way: no sentence that is about to flip

  return (
    <div>
      <PageHeader title="Results" className="md:min-h-11">{canEdit && others.length > 0 && <button type="button" className={cn(btn.primary, btn.sm, "hidden md:inline-flex")} onClick={add}><Plus />Add an account</button>}</PageHeader>
      <ResultsTabs />

      {broken && <ErrorNote bare={rows.length > 0} className={cn("rounded-2xl", rows.length > 0 && "mb-3")} what={broken.what} error={broken.q.error} retrying={broken.q.isFetching} onRetry={() => broken.q.refetch()} />}
      {loading ? <Skeleton /> : empty ? (
        <>
          <Empty className="rounded-2xl" title="See where you stand" icon={Users} action={canEdit && <button type="button" className={btn.primary} onClick={add}><Plus />Add an account</button>}>
            {canEdit ? "Add two or three accounts like yours to see who gets more followers, views and likes" : "Nobody in your team follows an account yet"}
          </Empty>
          {!demo && !account && <OwnMissing connect={canManage} />}
        </>
      ) : rows.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-x-5 gap-y-5 md:gap-y-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start">
            <section aria-labelledby="stand" className="min-w-0">
              {/* The switch comes first: under the sentence it would move with every change of its length. */}
              <div className="mb-4"><MetricSwitch value={metric} onChange={setMetric} metrics={ORDER} /></div>
              <h2 id="stand" className="text-title font-semibold tracking-[-0.02em] text-ink">{waiting ? <span role="status" aria-label="Loading" className="block h-6.5 w-72 max-w-full rounded bg-soft" /> : standing(rows, metric)}</h2>
              <p className="mb-3 mt-0.5 text-ui text-muted-foreground">{w.about}</p>
              <CompareList rows={rows} metric={metric} onOpen={demo ? undefined : setOpen} ownHref={demo ? undefined : "/analytics/"} />
              {own.isError && !own.data ? <ErrorNote bare className="mt-2" what="your own number" error={own.error} retrying={own.isFetching} onRetry={() => own.refetch()} />
                : mine && rows[0][metric] == null && !waiting && <p className="mt-3 text-ui text-ink-2">{w.missing}</p>}
              {others.some((r) => r[metric] == null) && <p className="mt-3 text-ui text-muted-foreground">{w.dash}</p>}
              {/* On phones this stands under More numbers, but a small account must always see why its number is so high. */}
              {note && <p className={cn("mt-3 text-ui text-muted-foreground", !(small && metric === "er_median_pct") && "max-md:hidden")}>{note}</p>}
              {!demo && !mine && !broken && <OwnMissing connect={!account && canManage} connected={!!account} />}
            </section>
            <div className="min-w-0 space-y-4">
              <LastWeek demo={demo} rows={rows} onOpen={demo ? undefined : setOpen} />
              <button type="button" aria-expanded={more} aria-controls="more-numbers" onClick={showMore} className="card-surface rounded-2xl flex min-h-17 w-full items-center gap-3 px-4 py-3.5 text-left outline-none transition-colors hover:bg-soft/50 focus-visible:ring-2 focus-visible:ring-ring md:px-5">
                <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">More numbers</span><span className="block text-ui text-muted-foreground">Share of likes and comments, posting times, what is usual</span></span>
                <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", more && "rotate-180")} aria-hidden />
              </button>
            </div>
          </div>
          {more && <MoreNumbers id="more-numbers" ig={ig} demo={demo} rows={rows} bench={bench?.benchmark} />}
        </>
      )}

      {canEdit && !loading && others.length > 0 && <Fab icon={Plus} onClick={add}>Add an account</Fab>}
      <AddAccount open={(adding || asked) && canEdit && !demo} onClose={closeAdd} ig={ig} used={others.length} limit={cs.data?.limit ?? 10} />
      <CompetitorDrawer u={open} picture={rows.find((r) => r.username === open)?.picture} onClose={() => setOpen(null)} />
    </div>
  );
}

/** Comparing others works without your own account. One line says what is missing. */
function OwnMissing({ connect, connected }: { connect: boolean; connected?: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 text-ui text-ink-2">
      <p className="min-w-0 flex-1 basis-60">{connected ? "Your own account is missing here: Instagram did not send its public numbers. Try again later" : "Your own account is missing here, because it is not connected yet"}</p>
      {connect && <ConnectButton kind="secondary" />}
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div><div className="flex h-12 gap-2 overflow-hidden py-0.5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-11 w-28 shrink-0 rounded-full bg-soft" />)}</div><div className="mt-4 h-6 w-72 max-w-full rounded bg-soft" /><div className="mt-2 h-5 w-96 max-w-full rounded bg-soft" />
        <div className="card-surface rounded-2xl mt-4 divide-y divide-line px-4 md:px-5">{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-3 py-4"><span className="size-10 shrink-0 rounded-full bg-soft" /><span className="h-5 flex-1 rounded bg-soft" /></div>)}</div></div>
      <div className="h-64 rounded-2xl bg-soft" />
    </div>
  );
}
