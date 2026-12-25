"use client";
/* A profile check: the score, then what to fix with a button on every point. The same page serves the tab under Results
   and any account at /audits/?u=name. About someone else's account it says "their" and offers what helps a person who cannot change the profile. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ClipboardCheck, Download, Ellipsis, Loader2, RotateCw, ScanSearch, Trash2, UserRoundCheck, Users } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { IgAvatar } from "@/components/shell/account-bar";
import { MobileTool } from "@/components/shell/mobile-bar";
import { ResultsTabs } from "@/components/shell/section-tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api";
import { demoAudit, longDate, useAudit, useAuditMutations, useAuditRun, useAudits, type AuditDetail } from "@/lib/clients";
import { plainError } from "@/lib/errors";
import { useCanEdit, useCanManage, useDemo, useHasClients } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { BioHelper } from "./bio-helper";
import { CompareWith } from "./compare-with";
import { Details } from "./details";
import { Back, checkError, leftWord, Reading } from "./new-check";
import { pointsOf, pointText } from "./points";
import { dayMonth, Result } from "./result";

export function ProfileCheck({ u, ig, own = false, results = false }: {
  u: string;
  /** The connected account behind this name, if there is one. */
  ig?: string;
  /** The reader's own account: "your bio". */
  own?: boolean;
  /** Stands under Results, not on a page of its own. */
  results?: boolean;
}) {
  const demo = useDemo(), router = useRouter(), canEdit = useCanEdit(), canManage = useCanManage(), clients = useHasClients();
  const m = useAuditMutations(), q = useAudit(u, !demo), d: AuditDetail | undefined = demo ? demoAudit() : q.data;
  const never = !demo && (d ? !d.runs.length : q.error instanceof ApiError && q.error.status === 404);
  const day = useAudits(never).data; // before the first check only this list knows how many are left today
  const [pick, setPick] = useState<number | null>(null), [all, setAll] = useState(false), [more, setMore] = useState(false), [bio, setBio] = useState(false), [rivals, setRivals] = useState(false), [pdf, setPdf] = useState(false);

  const idx = Math.max(0, d?.runs.findIndex((x) => x.id === pick) ?? 0), run = d?.runs[idx], latest = idx === 0;
  const old = useAuditRun(u, pick, !demo && !latest);
  const r = !d ? null : latest || demo ? d.result : old.data?.result ?? null;
  const left = d?.left_today ?? day?.left_today, busy = m.run.isPending, who = run ? r?.name || u : u;
  const back: [string, string] = clients ? ["/clients/", "Clients"] : own ? ["/profile-check/", "Profile check"] : ["/audits/?new=1", "Other accounts"];

  const show = (id: number | null) => { setPick(id); setAll(false); window.scrollTo({ top: 0 }); };
  const check = () => (demo ? toast("This is sample data. Show your own numbers to check a profile")
    : m.run.mutate({ handle: u }, { onSuccess: (x) => { show(null); toast(x.score == null ? "Check done" : `Check done. The score is ${x.score} of 100`); } }));
  const save = async () => {
    setPdf(true);
    // The PDF is read by the owner of the account: the same plain words, written to them.
    try { const s = await import("@/lib/sheet"), say = new Map(pointsOf(r!, true).map((p) => [p.key, p.send])); await s.saveSheet(s.auditSheet({ ...r!, findings: r!.findings.map((f) => ({ ...f, issue: say.get(f.key) || pointText(f.issue, true) })) }, d!)); }
    catch (e) { toast("The PDF did not work. " + plainError(e)); }
    setPdf(false);
  };
  const remove = async () => {
    const n = d!.runs.length;
    if (await confirmAsk({ title: `Remove ${u}?`, body: `This deletes ${n === 1 ? "the saved check" : `all ${n} saved checks`} of this account. It cannot be undone.`, confirm: "Remove" })) m.remove.mutate(u, { onSuccess: () => router.push(back[0]) });
  };

  const edit = canEdit && !demo;
  const menu = (d || never) && (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(btn.icon, "md:border md:border-line-strong md:bg-card md:shadow-xs")} aria-label="More for this check">{pdf ? <Loader2 className="animate-spin" /> : <Ellipsis />}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {d && <DropdownMenuItem disabled={!r || pdf} onClick={save}><Download />{pdf ? "Making the PDF" : "Save as PDF"}</DropdownMenuItem>}
        {d && edit && <DropdownMenuItem onClick={() => setRivals(true)}>{own || d.client ? <><Users />Accounts to compare with</> : <><UserRoundCheck />Save as a client</>}</DropdownMenuItem>}
        <DropdownMenuItem onClick={() => router.push("/audits/?new=1")}><ScanSearch />{canEdit ? "Check another account" : "Checks of other accounts"}</DropdownMenuItem>
        {d && !results && canManage && !demo && <DropdownMenuItem variant="destructive" onClick={remove}><Trash2 />Remove this account</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const again = canEdit && <button type="button" className={btn.secondary} disabled={busy || left === 0} onClick={check}>{busy ? <Loader2 className="animate-spin" /> : <RotateCw />}{busy ? "Checking" : "Check again"}</button>;
  const tools = menu && <div className="hidden items-center gap-3 md:flex">{run && canEdit && left != null && <span className="text-ui text-muted-foreground tnum">{leftWord(left)}</span>}{menu}{run && again}</div>;

  return (
    <div>
      {results ? <><PageHeader title="Results" className="md:min-h-11">{tools}</PageHeader><ResultsTabs />{menu && <MobileTool>{menu}</MobileTool>}</> : (
        <>
          <Back to={back}>{menu}</Back>
          <PageHeader title={<><IgAvatar src={r?.picture} name={u} className="size-10 shrink-0 md:size-12" /><span className="min-w-0 break-words">{who}</span></>} sub={run ? `Profile check of ${u}, ${dayMonth(run.at)}` : `Profile check of ${u}`}>{tools}</PageHeader>
        </>
      )}

      <div className="space-y-3 empty:hidden md:space-y-4 [&:not(:empty)]:mb-3 md:[&:not(:empty)]:mb-5">
        {busy && <Reading name={u} own={own} />}
        {m.run.isError && !busy && <div role="alert" className="card-surface rounded-2xl p-4 md:px-5"><p className="text-lead font-medium text-ink">The check did not work</p><p className="mt-0.5 text-body text-muted-foreground">{checkError(m.run.error, u)}</p></div>}
        {!demo && q.isError && !never && <ErrorNote bare={!!d} className="rounded-2xl" what={own ? "your profile check" : "this profile check"} error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} />}
        {run && !latest && <p className="card-surface rounded-2xl flex flex-col items-start justify-between gap-x-4 px-4 py-2 text-body text-ink-2 max-sm:pt-3.5 sm:flex-row sm:items-center md:px-5"><span>This is the check of {longDate(run.at)}</span><button type="button" className={cn(btn.ghost, "text-brand hover:text-brand-ink max-sm:-ml-3 sm:-mr-3")} onClick={() => show(null)}>Back to the newest</button></p>}
      </div>

      {never ? !busy && (
        <Empty className="rounded-2xl" title={own ? "See what stops people from following you" : `${u} is not checked yet`} icon={ClipboardCheck} action={canEdit && <button type="button" className={btn.primary} disabled={left === 0} onClick={check}>{own ? "Check my profile" : "Check this profile"}</button>}>
          {["You get a score and a short list of what to fix, most useful first", canEdit ? leftWord(left) : "Someone in your team who can write starts the check"].filter(Boolean).join(". ")}
        </Empty>
      ) : !d || !run ? !q.isError && <Skeleton />
        : !latest && !demo && old.isLoading ? <Skeleton />
        : !latest && !demo && old.isError ? <ErrorNote className="rounded-2xl" what="this older check" error={old.error} retrying={old.isFetching} onRetry={() => old.refetch()} />
        : <Result d={d} r={r} run={run} idx={idx} texts={latest ? d.latest_findings : old.data?.findings || []} own={own} ig={ig} canEdit={canEdit} all={all} onAll={() => setAll(!all)} onBio={() => setBio(true)} />}

      {d && run && !(!latest && !demo && !old.data) && (
        <>
          <button type="button" aria-expanded={more} aria-controls="more-numbers" onClick={() => setMore(!more)} className="card-surface rounded-2xl mt-3 flex min-h-17 w-full items-center gap-3 px-4 py-3.5 text-left outline-none transition-colors hover:bg-soft/50 focus-visible:ring-2 focus-visible:ring-ring md:mt-5 md:px-5">
            <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">More numbers</span><span className="block text-ui text-muted-foreground">Older checks, {own ? "you" : "this account"} beside others, the latest posts</span></span>
            <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform", more && "rotate-180")} aria-hidden />
          </button>
          {more && <Details id="more-numbers" d={d} r={r} run={run} own={own} onPick={(id) => show(id)} onCompare={edit ? () => setRivals(true) : undefined} />}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <p className="min-w-0 flex-1 basis-56 text-ui text-muted-foreground">Checked on {longDate(run.at)}, from what anyone can see on Instagram{run.level === 2 && `${own ? " and your private numbers" : " and their private numbers"}`}{canEdit && left != null && <span className="md:hidden">. {leftWord(left)}</span>}</p>
            <span className="md:hidden">{again}</span>
          </div>
        </>
      )}
      {r && <BioHelper open={bio} onClose={() => setBio(false)} r={r} own={own} />}
      {d && <CompareWith open={rivals} onClose={() => setRivals(false)} u={u} own={own} client={d.client} busy={m.client.isPending} onSave={(competitors) => m.client.mutate({ u, competitors, notes: d.client?.notes }, { onSuccess: () => setRivals(false) })} />}
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-3 md:gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
      <div className="h-24 rounded-2xl bg-soft md:h-52 xl:h-[430px]" />
      <div className="space-y-3"><div className="hidden h-6 w-64 rounded bg-soft md:block" />{[0, 1, 2].map((i) => <div key={i} className="h-36 rounded-xl bg-soft md:h-24" />)}</div>
    </div>
  );
}
