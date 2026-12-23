"use client";
// Audits: every account checked so far, and one audit in full (/audits/?u=handle).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ChevronRight, ClipboardCheck, Download, Loader2, RotateCw, Trash2, UserRoundCheck } from "lucide-react";
import { confirmAsk, textAsk } from "@/components/app/ask";
import { PostPin } from "@/components/charts/time-chart";
import { IgAvatar } from "@/components/shell/account-bar";
import { Card, Empty, ErrorNote, btn, field } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";
import { Tip } from "@/components/ui/tooltip";
import { AREA, KIND, demoAudit, demoAudits, longDate, patternText, useAudit, useAuditMutations, useAuditRun, useAudits, type AuditAccount, type AuditDetail, type AuditPost, type AuditResult, type Impact } from "@/lib/clients";
import { ago, compact, shortDate } from "@/lib/format";
import { useDemo } from "@/lib/v2";
import { cn } from "@/lib/utils";

const times = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const Diff = ({ now, was, hero }: { now?: number | null; was?: number | null; hero?: boolean }) => {
  if (now == null || was == null) return null;
  const d = now - was;
  return <span className={cn("text-caption tnum", hero ? "text-white/75" : d > 0 ? "text-up" : d < 0 ? "text-down" : "text-muted-foreground")}>{d === 0 ? "No change" : `${d > 0 ? "Up" : "Down"} ${Math.abs(d)}`} since last</span>;
};

export function AuditsView() {
  const u = (useSearchParams().get("u") || "").replace(/^@/, "").toLowerCase();
  return u ? <One key={u} u={u} /> : <All />;
}

/* ---------- every account ---------- */
function All() {
  const demo = useDemo(), router = useRouter();
  const q = useAudits(!demo), m = useAuditMutations();
  const d = demo ? demoAudits() : q.data;
  const [h, setH] = useState("");
  const run = (handle: string) => m.run.mutate({ handle }, { onSuccess: (r) => router.push(`/audits/?u=${encodeURIComponent(r.username)}`) });
  const fresh = (d?.connected || []).filter((c) => !d!.accounts.some((a) => a.username === c));
  return (
    <div className="space-y-5">
      <PageHeader title="Audits">
        <form className="flex w-full items-center gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); if (h.trim()) run(h.trim()); }}>
          <input className={cn(field, "h-9 flex-1 sm:w-64")} placeholder="Handle, like chaiandcode" aria-label="Instagram handle to audit" value={h} onChange={(e) => setH(e.target.value)} disabled={demo || m.run.isPending} />
          <button type="submit" className={btn.primary} disabled={demo || m.run.isPending || !h.trim() || d?.left_today === 0}>{m.run.isPending ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}{m.run.isPending ? "Auditing…" : "Run audit"}</button>
        </form>
      </PageHeader>
      <p className="-mt-3 text-ui text-muted-foreground tnum" role="status">
        {m.run.isPending ? "Reading the whole account, up to half a minute" : d ? `Any Business or Creator account. ${d.left_today} of ${d.daily_limit} audits left today` : " "}
      </p>
      {!demo && q.error ? <ErrorNote error={q.error} /> : !d ? <Card><p className="py-10 text-center text-ui text-muted-foreground">Loading</p></Card> : !d.accounts.length ? (
        <Empty icon={ClipboardCheck} title="No audits yet" action={fresh.map((c) => <button key={c} type="button" className={btn.secondary} disabled={m.run.isPending} onClick={() => run(c)}>Audit @{c}</button>)}>
          An audit scores the profile, content and engagement, and lists what to fix with the source behind each point
        </Empty>
      ) : (
        <section className="card-surface overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1fr)_120px_120px_110px_120px_16px] gap-4 border-b border-line px-5 py-3 text-caption text-muted-foreground md:grid"><span>Account</span><span>Score</span><span>Followers</span><span>To fix</span><span>Last audit</span><span /></div>
          <ul className="divide-y divide-line">{d.accounts.map((a) => <Row key={a.username} a={a} />)}</ul>
        </section>
      )}
    </div>
  );
}

function Row({ a }: { a: AuditAccount }) {
  const l = a.last;
  return (
    <li>
      <Link href={`/audits/?u=${encodeURIComponent(a.username)}`} className="grid grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-x-4 gap-y-1 px-5 py-3.5 outline-none transition-colors hover:bg-soft/70 focus-visible:bg-soft md:grid-cols-[minmax(0,1fr)_120px_120px_110px_120px_16px]">
        <span className="flex min-w-0 items-center gap-3">
          <IgAvatar src={a.picture} name={a.username} className="size-8 shrink-0" />
          <span className="min-w-0"><span className="block truncate text-ui font-medium text-ink">@{a.username}</span><span className="block truncate text-caption text-muted-foreground">{a.client ? "Client" : "Not a client"}<span className="md:hidden">{l ? `, ${ago(l.at)}` : ""}</span></span></span>
        </span>
        <span className="text-right md:text-left"><span className="text-body font-medium text-ink tnum">{l?.score ?? "–"}</span><span className="block"><Diff now={l?.score} was={a.previous?.score} /></span></span>
        <span className="hidden text-ui text-ink-2 tnum md:block">{compact(l?.followers)}</span>
        <span className="hidden text-ui text-ink-2 tnum md:block">{l ? times(l.problems, "point") : "–"}</span>
        <span className="hidden text-ui text-muted-foreground md:block">{l ? ago(l.at) : "Not yet"}</span>
        <ChevronRight aria-hidden className="size-4 text-faint" />
      </Link>
    </li>
  );
}

/* ---------- one account ---------- */
const GROUPS: [Impact, string, string][] = [["high", "Fix first", "bg-warn"], ["medium", "Then", "border-[1.5px] border-warn"], ["opportunity", "Keep doing", "bg-brand"]];

function One({ u }: { u: string }) {
  const demo = useDemo(), router = useRouter(), m = useAuditMutations();
  const q = useAudit(u, !demo);
  const d: AuditDetail | undefined = demo ? demoAudit() : q.data;
  const [pick, setPick] = useState<number | null>(null);
  const old = useAuditRun(u, pick, !demo && pick !== d?.runs[0]?.id);
  const [pdf, setPdf] = useState(false);
  const back = <Link href="/audits/" className="-mt-1 mb-3 inline-flex h-8 items-center gap-1.5 text-ui text-muted-foreground outline-none hover:text-ink focus-visible:text-ink"><ArrowLeft className="size-4" />All audits</Link>;
  if (!d) return <div>{back}{q.error ? <ErrorNote error={q.error} /> : <Card><p className="py-16 text-center text-ui text-muted-foreground" role="status">Loading the audit</p></Card>}</div>;

  const idx = Math.max(0, d.runs.findIndex((x) => x.id === pick)), run = d.runs[idx], latest = idx === 0;
  const r: AuditResult | null = latest || demo ? d.result : old.data?.result ?? null;
  const loadingOld = !latest && !demo && old.isLoading;
  const again = () => m.run.mutate({ handle: u }, { onSuccess: (x) => { setPick(null); toast(`Audit done: ${x.score ?? "no"} score`); } });
  const editClient = async () => {
    const v = await textAsk({ title: d.client ? "Competitors to compare with" : `Save @${u} as a client`, body: "Every audit compares the account with up to four of these.", label: "Competitor handles, separated by spaces", placeholder: d.client?.competitors.join(" ") || "rivalchai bluebrew.in", confirm: "Save" });
    if (v) m.client.mutate({ u, competitors: v, notes: d.client?.notes });
  };
  return (
    <div>
      {back}
      <div className="space-y-5">
        <PageHeader title={`@${d.username}`} sub={run ? `${longDate(run.at)}, ${run.level === 2 ? "public data and private insights" : "public data only"}` : "Saved as a client, not audited yet"}
          more={demo ? undefined : [{ label: d.client ? "Competitors" : "Save as client", icon: UserRoundCheck, onClick: editClient },
            { label: "Remove", icon: Trash2, onClick: async () => { if (await confirmAsk({ title: `Remove @${u}?`, body: `This deletes ${times(d.runs.length, "saved audit")} of this account. It cannot be undone.`, confirm: "Remove" })) m.remove.mutate(u, { onSuccess: () => router.push("/audits/") }); } }]}>
          {d.runs.length > 1 && <select className={cn(field, "h-9 w-auto")} aria-label="Which audit" value={run?.id} onChange={(e) => setPick(Number(e.target.value))}>{d.runs.map((x) => <option key={x.id} value={x.id}>{longDate(x.at)}</option>)}</select>}
          <button type="button" className={btn.secondary} disabled={demo || m.run.isPending || d.left_today === 0} onClick={again}>{m.run.isPending ? <Loader2 className="animate-spin" /> : <RotateCw />}{m.run.isPending ? "Auditing…" : d.runs.length ? "Audit again" : "Run audit"}</button>
          <button type="button" className={btn.primary} disabled={!r || pdf} onClick={async () => { setPdf(true); try { const s = await import("@/lib/sheet"); await s.saveSheet(s.auditSheet(r!, d)); } catch (e) { toast("PDF failed: " + (e as Error).message); } setPdf(false); }}>{pdf ? <Loader2 className="animate-spin" /> : <Download />}PDF</button>
        </PageHeader>
        {!run ? <Empty icon={ClipboardCheck} title="Run the first audit">It reads the public profile and up to 1,000 posts</Empty>
          : loadingOld ? <Card><p className="py-16 text-center text-ui text-muted-foreground" role="status">Loading the audit</p></Card>
          : r ? <Full r={r} d={d} idx={idx} /> : <Short findings={latest ? d.latest_findings : old.data?.findings || []} d={d} idx={idx} />}
      </div>
    </div>
  );
}

function Score({ d, idx, sections, todo, first }: { d: AuditDetail; idx: number; sections: [string, number][]; todo: number; first: number }) {
  const run = d.runs[idx];
  return (
    <section className="cobalt-hero grid gap-6 rounded-2xl p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="flex flex-col justify-between gap-5">
        <div><h2 className="text-ui text-white/75">Audit score</h2>
          <p className="mt-1 font-display text-[56px] font-medium leading-none tracking-[-0.03em] text-white tnum">{run.score ?? "–"}<span className="text-title text-white/60"> of 100</span></p>
          <p className="mt-2"><Diff hero now={run.score} was={d.runs[idx + 1]?.score} /></p></div>
        <p className="text-lead text-white">{todo ? `${times(todo, "thing")} to fix${first ? `, ${first === todo ? (todo === 1 ? "and it matters" : "all of them important") : `${first} of them important`}` : ""}` : "Nothing to fix right now"}</p>
      </div>
      <ul className="space-y-3 self-center">
        {sections.map(([k, v]) => (
          <li key={k} className="grid grid-cols-[108px_1fr_28px] items-center gap-3 text-ui">
            <span className="text-white/80">{AREA[k] || k}</span>
            <span aria-hidden className="h-2 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-white" style={{ width: `${v}%` }} /></span>
            <span className="text-right font-medium text-white tnum">{v}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
const scored = (s: Record<string, number | null>) => Object.entries(s).filter((x): x is [string, number] => x[1] != null);

function Full({ r, d, idx }: { r: AuditResult; d: AuditDetail; idx: number }) {
  const todo = r.findings.filter((f) => f.impact !== "opportunity"), run = d.runs[idx];
  const rivals = r.competitors.filter((c) => !c.error), wf = r.winning_formula;
  const best = (r.best_times_ist || []).filter((t) => t.posts > 1).slice(0, 3); // one post is luck, not a time
  const plan = Object.entries(r.profile_plan?.fields || {});
  return (
    <>
      <Score d={d} idx={idx} sections={scored(r.section_scores)} todo={todo.length} first={todo.filter((f) => f.impact === "high").length} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 lg:col-span-7">
          <Card title="Findings">
            {r.findings.length ? GROUPS.map(([imp, title, dot]) => {
              const fs = r.findings.filter((f) => f.impact === imp);
              return fs.length ? (
                <div key={imp} className="mt-5 first:mt-0">
                  <h3 className="mb-1 text-caption text-muted-foreground">{title}</h3>
                  <ul className="divide-y divide-line">{fs.map((f) => (
                    <li key={f.key} className="grid grid-cols-[8px_minmax(0,1fr)] gap-x-3 py-3">
                      <span aria-hidden className={cn("mt-1.5 size-2 rounded-full", dot)} />
                      <div><p className="break-words text-body text-ink">{f.issue}</p><p className="mt-0.5 text-caption text-muted-foreground">{AREA[f.area] || f.area}{f.basis && <>. {f.basis}</>}</p></div>
                    </li>))}</ul>
                </div>
              ) : null;
            }) : <p className="text-ui text-muted-foreground">Every check passed</p>}
          </Card>
          {r.posts?.length > 0 && <PostStrip posts={r.posts} line={r.engagement.benchmark_er_pct} basis={r.engagement.benchmark_basis} />}
          {rivals.length > 0 && (
            <Card title="Next to competitors" pad={false}>
              <div className="overflow-x-auto px-5 pb-3">
                <table className="w-full min-w-[480px] text-ui">
                  <thead><tr className="border-b border-line text-caption text-muted-foreground"><th className="py-2 text-left font-normal">Account</th>{["Followers", "Engagement", "Reel views", "Posts a week"].map((x) => <th key={x} className="py-2 text-right font-normal">{x}</th>)}</tr></thead>
                  <tbody>{[{ username: r.username, followers: run.followers, er_median_pct: r.engagement.er_median_pct, reel_views_median: run.views_median, posts_per_week: run.posts_per_week }, ...rivals].map((c, i) => (
                    <tr key={c.username} className={cn("border-b border-line last:border-0", !i && "font-medium text-ink")}><td className="py-2.5">@{c.username}</td><td className="py-2.5 text-right tnum">{compact(c.followers)}</td><td className="py-2.5 text-right tnum">{c.er_median_pct == null ? "–" : `${c.er_median_pct}%`}</td><td className="py-2.5 text-right tnum">{compact(c.reel_views_median)}</td><td className="py-2.5 text-right tnum">{c.posts_per_week ?? "–"}</td></tr>))}</tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-5 lg:col-span-5">
          {idx === 0 && <Moved d={d} />}
          <Card title="Profile">
            <dl className="space-y-3 text-ui">
              <Field k="Name" v={r.profile.name} n={`${r.profile.name_chars} characters`} />
              <Field k="Bio" v={r.profile.biography} n={`${r.profile.bio_chars} of 150 characters`} />
              <Field k="Link" v={r.profile.website} />
            </dl>
            {plan.length > 0 && <p className="mt-4 border-t border-line pt-3 text-caption text-muted-foreground">Planned change: {plan.map(([k, v]) => `${k === "biography" ? "bio" : k === "website" ? "link" : k} ${v.applied ? "is live" : "not live yet"}`).join(", ")}</p>}
          </Card>
          {(wf?.recipe?.length || best.length) ? (
            <Card title="What works for them">
              {!!wf?.recipe?.length && <><h3 className="text-caption text-muted-foreground">Best posts share</h3><ul className="mb-4 mt-1 space-y-1 text-ui text-ink">{wf.recipe.map((x) => <li key={x}>{patternText(x)}</li>)}</ul></>}
              {!!wf?.avoid?.length && <><h3 className="text-caption text-muted-foreground">Weakest posts share</h3><ul className="mb-4 mt-1 space-y-1 text-ui text-ink">{wf.avoid.map((x) => <li key={x}>{patternText(x)}</li>)}</ul></>}
              {best.length > 0 && <><h3 className="text-caption text-muted-foreground">Best times (IST)</h3><p className="mt-1 text-ui text-ink">{best.map((t) => `${t.weekday} ${t.block_ist.replace("-", " to ")} (${times(t.posts, "post")})`).join(", ")}</p></>}
            </Card>
          ) : null}
          {!!r.crossposts?.possible && <Card title="Check these views"><p className="text-ui text-ink-2">{r.crossposts.possible === 1 ? "One reel has" : `${r.crossposts.possible} reels have`} far more views per like than usual. Facebook views or ads can cause that. Ask the client for the reel&apos;s Insights before quoting the number</p></Card>}
        </div>
      </div>
    </>
  );
}

const Field = ({ k, v, n }: { k: string; v: string | null; n?: string }) => (
  <div><dt className="flex justify-between gap-3 text-caption text-muted-foreground"><span>{k}</span>{n && <span className="tnum">{n}</span>}</dt><dd className={cn("mt-0.5 whitespace-pre-line break-words", v ? "text-ink" : "text-muted-foreground")}>{v || "Empty"}</dd></div>
);

/** Only the summary of an older audit is kept: scores and the list of points. */
function Short({ findings, d, idx }: { findings: string[]; d: AuditDetail; idx: number }) {
  return (
    <>
      <Score d={d} idx={idx} sections={scored(d.runs[idx].sections)} todo={findings.length} first={0} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card title="Findings" className="lg:col-span-7">
          <ul className="divide-y divide-line">{findings.map((f) => <li key={f} className="py-3 text-body text-ink">{f}</li>)}</ul>
          <p className="mt-3 text-caption text-muted-foreground">Only the summary of this older audit was kept. Run it again for posts, sources and the PDF</p>
        </Card>
        <div className="lg:col-span-5">{idx === 0 && <Moved d={d} />}</div>
      </div>
    </>
  );
}

function Moved({ d }: { d: AuditDetail }) {
  const s = d.since_last;
  if (d.runs.length < 2) return <Card title="Month on month"><p className="text-ui text-muted-foreground">Audit again next month to see what changed</p></Card>;
  return (
    <Card title="Month on month">
      {s && (s.fixed.length > 0 || s.new.length > 0) && (
        <div className="mb-4 space-y-3 text-ui">
          {s.fixed.length > 0 && <div><h3 className="text-caption text-muted-foreground">Fixed since last time</h3><ul className="mt-1 space-y-1">{s.fixed.map((x) => <li key={x} className="text-good">{x}</li>)}</ul></div>}
          {s.new.length > 0 && <div><h3 className="text-caption text-muted-foreground">New</h3><ul className="mt-1 space-y-1">{s.new.map((x) => <li key={x} className="text-warn">{x}</li>)}</ul></div>}
        </div>
      )}
      <table className="w-full text-ui">
        <thead><tr className="border-b border-line text-caption text-muted-foreground"><th className="py-2 text-left font-normal">Audit</th><th className="py-2 text-right font-normal">Score</th><th className="py-2 text-right font-normal">Followers</th><th className="py-2 text-right font-normal">To fix</th></tr></thead>
        <tbody>{d.runs.slice(0, 6).map((r) => <tr key={r.id} className="border-b border-line last:border-0"><td className="py-2 text-ink">{shortDate(r.at)}</td><td className="py-2 text-right font-medium text-ink tnum">{r.score ?? "–"}</td><td className="py-2 text-right tnum">{compact(r.followers)}</td><td className="py-2 text-right tnum">{r.problems}</td></tr>)}</tbody>
      </table>
    </Card>
  );
}

/** The signature post tile, one per post, under a bar for its engagement. The line is the usual rate for accounts like this. */
function PostStrip({ posts, line, basis }: { posts: AuditPost[]; line: number | null; basis: string }) {
  const ps = [...posts].reverse(), top = Math.max(line || 0, ...ps.map((p) => p.er_pct || 0)) || 1;
  return (
    <Card title={`Last ${times(ps.length, "post")}`}>
      <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
        <div className="relative flex min-w-[520px] gap-1.5">
          {line != null && <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-ink/40" style={{ top: 112 - (line / top) * 104 }} />}
          {ps.map((p) => {
            const name = `${KIND[p.kind] || p.kind}, ${shortDate(p.date)}: ${p.er_pct == null ? "no engagement number" : `${p.er_pct}% engagement on followers`}`;
            const body = <><span className="flex h-28 items-end"><span className={cn("block w-full rounded-t-[3px]", (p.er_pct || 0) >= (line || 0) ? "bg-brand bg-(image:--cobalt-bar)" : "bg-ink/20")} style={{ height: Math.max(2, ((p.er_pct || 0) / top) * 104) }} /></span><PostPin thumb={p.thumb} kind={p.kind} className="mt-1.5 w-full" /></>;
            return (
              <Tip key={p.id} content={name}>
                {p.url ? <a href={p.url} target="_blank" rel="noreferrer" aria-label={name} className="min-w-0 flex-1 rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</a> : <span className="min-w-0 flex-1">{body}</span>}
              </Tip>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-caption text-muted-foreground">Bars show engagement on followers{line != null && `. The line is ${line}%, usual for ${basis}`}</p>
    </Card>
  );
}
