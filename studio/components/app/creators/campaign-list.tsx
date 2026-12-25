"use client";
/* All campaigns, each with its state in words. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { ChevronRight, Flag, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { CreatorsTabs } from "@/components/shell/section-tabs";
import { Badge } from "@/components/ui/badge";
import { Fab } from "@/components/ui/bottom-actions";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { api } from "@/lib/api";
import { istDay } from "@/lib/format";
import { qk, useCampaigns } from "@/lib/queries";
import type { CampaignSummary } from "@/lib/types";
import { useCanEdit } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { exact, liveShort, liveWords, onDay } from "./campaign-words";
import { NewCampaign } from "./campaign-settings";

type Row = CampaignSummary & { starts?: string | null; ends?: string | null };
const days = (c: Row) => (c.starts && c.ends ? `${onDay(c.starts)} to ${onDay(c.ends)}` : c.starts ? `from ${onDay(c.starts)}` : c.ends ? `until ${onDay(c.ends)}` : "");
const LOOK_AT = 12;

export function CampaignList() {
  const sp = useSearchParams(), canEdit = useCanEdit(), q = useCampaigns();
  const [asked, setAsked] = useState(!!sp.get("new"));
  useEffect(() => { const on = () => setAsked(true); window.addEventListener("fg:new", on); return () => window.removeEventListener("fg:new", on); }, []);
  const list = [...(q.data || [])].sort((a, b) => b.id - a.id) as Row[];
  // Who is late, and how many posts were cancelled, is only in the full answer. Ask for the campaigns that still have posts to come; opening one of them is then instant.
  const open = list.filter((c) => c.posted < c.deliverables).slice(0, LOOK_AT);
  const full = new Map(useQueries({ queries: open.map((c) => ({ queryKey: qk.campaign(c.id), queryFn: () => api.campaign(c.id), staleTime: 60_000 })) }).map((r, i) => [open[i].id, r.data?.status]));
  const make = () => setAsked(true);
  return (
    <div>
      <PageHeader title="Creators" className="md:min-h-11">{canEdit && list.length > 0 && <button type="button" className={cn(btn.primary, btn.sm, "hidden md:inline-flex")} onClick={make}><Plus aria-hidden />New campaign</button>}</PageHeader>
      <CreatorsTabs />
      {q.isError && !q.data ? <ErrorNote what="your campaigns" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} /> : !q.data ? (
        <div role="status" aria-label="Loading your campaigns" className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">{[0, 1, 2].map((i) => <div key={i} className="flex min-h-22 flex-col justify-center gap-2"><div className="h-4 w-44 rounded bg-soft" /><div className="h-3.5 w-56 max-w-full rounded bg-soft" /></div>)}</div>
      ) : !list.length ? (
        <Empty icon={Flag} title="Plan a campaign with creators" action={canEdit && <button type="button" className={btn.primary} onClick={make}><Plus aria-hidden />New campaign</button>}>See who posts what and when, what it costs, and what it brought. Each creator gets their own page with the brief</Empty>
      ) : (
        <>
          {q.isError && <ErrorNote bare what="the newest state" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} className="mb-3" />}
          <ul className="card-surface divide-y divide-line rounded-2xl px-4 md:px-5">
            {list.map((c) => {
              const st = full.get(c.id), live = st?.posted ?? c.posted, n = st?.missed || 0, over = c.ends && c.ends.slice(0, 10) < istDay();
              const all = st ? st.planned + st.posted : c.posted === c.deliverables ? c.posted : 0; // 0: the total is not sure, so it is left out
              const words = st ? liveWords(live, all) : liveShort(c.posted, c.deliverables);
              return (
                <li key={c.id} className="relative flex min-h-22 items-center gap-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <Link href={`/campaigns/?id=${c.id}`} className="block truncate text-lead font-medium text-ink outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring">{c.name}</Link>
                    <p className="text-ui text-ink-2">{words}{n > 0 && <span className="text-bad md:hidden">, {n} {n === 1 ? "is" : "are"} late</span>}</p>
                    <p className="truncate text-ui text-muted-foreground">{[c.client && `For ${c.client}`, over ? `ended ${onDay(c.ends!)}` : days(c)].filter(Boolean).join(", ").replace(/^./, (x) => x.toUpperCase())}</p>
                  </div>
                  {n > 0 && <Badge tone="bad" className="hidden md:inline-flex">{n} {n === 1 ? "is" : "are"} late</Badge>}
                  <span className="hidden w-52 items-center gap-3 md:flex">{all > 0 && <span role="img" aria-label={words} className="h-2 flex-1 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-brand" style={{ width: `${(live / all) * 100}%` }} /></span>}</span>
                  <span className="hidden w-32 text-right text-ui text-ink-2 tnum lg:block">{c.budget != null ? `${exact(c.budget)} budget` : ""}</span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                </li>
              );
            })}
          </ul>
          {canEdit && <Fab icon={Plus} onClick={make}>New campaign</Fab>}
        </>
      )}
      {asked && canEdit && <NewCampaign onClose={() => setAsked(false)} />}
    </div>
  );
}
