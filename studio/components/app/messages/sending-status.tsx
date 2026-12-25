"use client";
/* Do messages go out? One sentence, then what went wrong in words, this hour, 30 days and the last messages one by one.
   Codes are folded away at the end, for support. */
import { ChevronDown, CircleCheck, CircleHelp, Clock3, TriangleAlert } from "lucide-react";
import { ConnectButton } from "@/components/app/connect";
import { SOFT_BAD, SOFT_WARN } from "@/components/app/messages/hooks";
import { kindOf, problemWords, whenWords, whyWords } from "@/components/app/messages/words";
import { ErrorNote, btn } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { demoHealth, demoLog, demoRules, demoRulesSummary } from "@/lib/demo";
import { compact, moment } from "@/lib/format";
import { useAccount, useDemo, useDmLog, useHealth, useRules, useRulesStatsSummary, type Health, type LogRow } from "@/lib/v2";
import { cn } from "@/lib/utils";

const access = (h?: Health) => h?.checks?.message_access ?? (h?.checks ? (h.checks.connected_tools_ok ? "unknown" : "blocked") : undefined);
export const useAccountHealth = () => {
  const demo = useDemo(), { account } = useAccount(), q = useHealth();
  const h = demo ? demoHealth[0] : q.data?.find((x) => x.ig_user_id === account?.ig_user_id);
  return { q, h, access: access(h) };
};
/** Messages that did not go out in the last 24 hours. The count of the server, or what the open problems of the day add up to. */
export const failedToday = (h?: Health) => h?.failed_24h ?? (h?.errors || []).filter((e) => !e.resolved && Date.now() - +new Date(e.last_at) < 864e5).reduce((n, e) => n + e.count, 0);

type State = { tone: "good" | "warn" | "bad" | "none"; title: string; text: string; fix?: "access" | "connect" };
/** Works, is slow, or is blocked. Never a score. */
function sendingState(h: Health): State {
  const busy = h.sent_last_hour >= h.hourly_cap * 0.8, open = (h.errors || []).filter((e) => !e.resolved);
  if (h.status !== "active" || h.checks?.token_active === false) return { tone: "bad", title: "Sending is blocked", text: "Instagram has signed Flowingo out. Connect the account again", fix: "connect" };
  if (h.paused_until) return { tone: "bad", title: `Sending is blocked until ${moment(h.paused_until)}`, text: "Instagram paused this account because of too many messages in a short time. It starts again by itself" };
  if (access(h) === "blocked") return { tone: "bad", title: "Sending is blocked", text: "Message access is off in the Instagram app. Turn it on and replies go out again", fix: "access" };
  // A few always wait: replies under a comment go out with the next round, every 5 minutes.
  if (h.queued >= 10 || busy || open.some((e) => kindOf(e) === "rate_limit")) return { tone: "warn", title: "Sending is slow", text: h.queued ? `${h.queued} ${h.queued === 1 ? "message waits" : "messages wait"} to go out. They go by themselves` : "This account is close to its limit for one hour" };
  if (access(h) === "unknown") return { tone: "none", title: "Not checked yet", text: "No message has gone out so far, so nobody knows if Instagram lets them through", fix: "access" };
  return { tone: "good", title: "Sending works", text: failedToday(h) ? `${failedToday(h)} did not go out in the last 24 hours` : "Nothing failed in the last 24 hours" };
}
const LOOK = { good: ["bg-good/10 text-good", CircleCheck], warn: [cn(SOFT_WARN, "text-warn"), Clock3], bad: [cn(SOFT_BAD, "text-bad"), TriangleAlert], none: ["bg-soft text-ink", CircleHelp] } as const;
function Mark({ tone }: { tone: State["tone"] }) { const Icon = LOOK[tone][1]; return <Icon aria-hidden className="mt-0.5 size-6 shrink-0" />; }
const KIND: Record<string, string> = { public_reply: "Reply under the comment", private_reply: "First message", dm: "Message", manual: "Typed answer" };

export function SendingStatus({ open, onClose, onFix }: { open: boolean; onClose: () => void; onFix: () => void }) {
  return <Sheet open={open} onClose={onClose} wide title="Sending status" sub="Do your messages go out?">{open && <Body onFix={onFix} />}</Sheet>;
}

function Body({ onFix }: { onFix: () => void }) {
  const demo = useDemo(), { account } = useAccount(), ig = demo ? undefined : account?.ig_user_id;
  const { q, h } = useAccountHealth(), log = useDmLog(), rules = useRules();
  const sum = useRulesStatsSummary(ig, 30), s = demo ? demoRulesSummary : sum.data;
  const names = new Map((demo ? demoRules : rules.data || []).map((r) => [r.id, whenWords(r)]));
  // The log holds every account of the team. Rows without an account come from older copies of the server.
  const mine = (r: LogRow & { ig_user_id?: string }) => !r.ig_user_id || r.ig_user_id === account?.ig_user_id;
  const sent = demo ? demoLog() : log.data?.filter(mine);
  const st = h && sendingState(h), problems = h?.errors || [];
  const gone = s?.removed_rules, h2 = "text-title font-semibold tracking-[-0.015em] text-ink";
  return (
    <div className="space-y-7">
      {!st ? (q.isError ? <ErrorNote what="your sending status" error={q.error} retrying={q.isFetching} onRetry={() => q.refetch()} /> : q.data ? <p className="text-body text-ink-2">There is no status for this account yet</p> : <div role="status" aria-label="Loading" className="h-24 rounded-2xl bg-soft" />) : (
        <div className={cn("flex items-start gap-3 rounded-2xl p-4", LOOK[st.tone][0])}>
          <Mark tone={st.tone} />
          <div className="min-w-0 flex-1">
            <p className="text-title font-semibold tracking-[-0.015em]">{st.title}</p>
            <p className="mt-0.5 text-body text-ink-2">{st.text}</p>
            {st.fix === "access" && <button type="button" className={cn(btn.secondary, "mt-3")} onClick={onFix}>Show me how</button>}
            {st.fix === "connect" && <ConnectButton from="settings" kind="secondary" className="mt-3">Connect again</ConnectButton>}
          </div>
        </div>
      )}

      {problems.length > 0 && (
        <section>
          <h3 className={h2}>What went wrong in 7 days</h3>
          <ul className="mt-1 divide-y divide-line">
            {problems.slice(0, 5).map((e) => { const [what, todo] = problemWords(e); return (
              <li key={`${e.code}-${e.subcode}`} className="flex gap-3 py-3.5">
                {e.resolved ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-good" /> : <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warn" />}
                <div className="min-w-0 flex-1">
                  <p className="text-body font-medium text-ink">{what}{e.count > 1 && `, ${e.count} times`}</p>
                  <p className="mt-0.5 text-ui text-muted-foreground">{e.resolved ? "Fixed since then" : todo}. Last time {moment(e.last_at)}</p>
                </div>
              </li>
            ); })}
          </ul>
        </section>
      )}

      {h && (
        <section>
          <h3 className={h2}>This hour</h3>
          <p className="mt-1 text-body text-ink-2"><span className="font-medium text-ink tnum">{h.sent_last_hour}</span> of {h.hourly_cap} first messages to people who commented, <span className="tnum">{h.queued}</span> waiting to go out</p>
          <span aria-hidden className="mt-2.5 block h-2 overflow-hidden rounded-full bg-soft"><span className={cn("block h-full rounded-full", h.sent_last_hour >= h.hourly_cap * 0.8 ? "bg-warn" : "bg-brand")} style={{ width: `${Math.min(100, (h.sent_last_hour / Math.max(1, h.hourly_cap)) * 100)}%` }} /></span>
          <p className="mt-2 text-ui text-muted-foreground">Flowingo stops at {h.hourly_cap}, below Instagram&apos;s own limit. The rest waits and goes out by itself. Answers to a tap or a message do not count</p>
        </section>
      )}

      <section>
        <h3 className={h2}>Last 30 days</h3>
        {s ? (
          <>
            <dl className="mt-1 divide-y divide-line text-body">
              {([["Messages", s.total_messages], ["Replies under comments", s.total_public_replies], ["Contacts", s.total_leads]] as const).map(([l, v]) => <div key={l} className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-ink-2">{l}</dt><dd className="font-medium text-ink tnum">{compact(v)}</dd></div>)}
            </dl>
            {!!gone && gone.messages > 0 && <p className="text-ui text-muted-foreground">{compact(gone.messages)} of the messages came from auto-replies you deleted</p>}
          </>
        ) : sum.isError ? <ErrorNote bare what="these numbers" error={sum.error} retrying={sum.isFetching} onRetry={() => sum.refetch()} /> : <div role="status" aria-label="Loading" className="mt-3 h-14 rounded-xl bg-soft" />}
      </section>

      <section>
        <h3 className={h2}>Last messages</h3>
        {!sent ? (log.isError ? <ErrorNote bare what="the last messages" error={log.error} retrying={log.isFetching} onRetry={() => log.refetch()} /> : <div role="status" aria-label="Loading" className="mt-3 h-40 rounded-xl bg-soft" />)
          : !sent.length ? <p className="mt-1 text-ui text-muted-foreground">{log.data?.length ? `None of your team's last ${log.data.length} messages came from this account` : "Messages that go out show up here"}</p>
          : (
            <ul className="mt-1 divide-y divide-line">
              {sent.slice(0, 60).map((r) => (
                <li key={r.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-medium text-ink">{r.recipient_username ? "@" + r.recipient_username : "Someone"}</p>
                    <p className="text-ui text-muted-foreground">{KIND[r.kind] || "Message"}{r.kind !== "manual" && (names.has(r.automation_id || 0) ? ` when ${names.get(r.automation_id || 0)!.replace(/^Someone/, "someone")}` : " from an auto-reply you deleted")}</p>
                    {(r.text || r.status !== "sent") && <p className="mt-0.5 line-clamp-2 text-ui text-ink-2">{r.status === "failed" || r.status === "skipped" ? whyWords(r.reason) : r.text}</p>}
                  </div>
                  <p className="shrink-0 text-right text-ui"><span className={cn("block font-medium", r.status === "failed" ? "text-bad" : r.status === "sent" ? "text-good" : r.status === "skipped" ? "text-muted-foreground" : "text-warn")}>{r.status === "sent" ? "Sent" : r.status === "failed" ? "Did not go out" : r.status === "skipped" ? "Called off" : "Waiting"}</span><span className="block text-caption text-muted-foreground tnum">{moment(r.at)}</span></p>
                </li>
              ))}
            </ul>
          )}
      </section>

      {h && (
        <details className="group border-t border-line pt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-ui font-medium text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">Technical detail for support<ChevronDown aria-hidden className="size-4.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary>
          <div className="space-y-2 pb-2 text-caption leading-relaxed text-muted-foreground">
            <p>Account {h.username}, {h.ig_user_id}. Access {access(h) || "not known"}, messages permission {String(h.checks?.has_messages_scope ?? "not known")}, comments permission {String(h.checks?.has_comments_scope ?? "not known")}, conversation routing {h.checks?.routing_ok === false ? "another app" : "ok"}</p>
            {problems.map((e) => <p key={`${e.code}-${e.subcode}`}>Code {e.code}{e.subcode ? `/${e.subcode}` : ""}, {e.count} times, last {new Date(e.last_at).toISOString()}. {e.reason} {e.fix}</p>)}
            {(h.checks?.warnings || []).map((w) => <p key={w}>{w}</p>)}
          </div>
        </details>
      )}
    </div>
  );
}
