"use client";
/* The connected Instagram accounts: does each one work, in words, and the fix beside it. The rest about an account is one tap further. */
import { useState } from "react";
import { ChevronRight, Ellipsis, Plus, Unplug } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { ConnectButton, useConnect } from "@/components/app/connect";
import { ConnectProblem, type connectReturn } from "@/components/app/home/connect-help";
import { accessOf, MessageAccessSteps, OpenInstagram } from "@/components/app/message-access";
import { useWide } from "@/components/app/home/use-wide";
import { IgAvatar } from "@/components/shell/account-bar";
import { Badge, type Tone } from "@/components/ui/badge";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { moment } from "@/lib/format";
import { useAccounts, useCanEdit, useCanManage, useConnections, useHealth, useTeamMutations, type Health } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { AddRow, Group, line, tap, Words } from "./group";

type Connected = NonNullable<ReturnType<typeof useConnections>["data"]>["accounts"][number];
interface State { text: string; tone: Tone; fix?: "connect" | "access"; why: string }

/** A long name breaks after a dot, not in the middle of a word. */
const Name = ({ of }: { of: string }) => of.split(/(?<=[._])/).map((part, i) => <span key={i} className="inline-block">{part}</span>);

/** One state per account, the one that hurts most. */
function stateOf(a: Connected, h?: Health): State {
  if (a.status !== "active") return { text: "Needs connecting again", tone: "bad", fix: "connect", why: "Instagram ended the connection. Log in with Facebook again and pick the same account. What is saved stays" };
  if (/webhooks:off/.test(a.scopes || "")) return { text: "New messages do not arrive", tone: "warn", fix: "connect", why: "Instagram does not tell Flowingo about new messages and comments. Connecting again repairs this" };
  if (h?.paused_until && +new Date(h.paused_until) > Date.now()) return { text: `Messages paused until ${moment(h.paused_until)}`, tone: "warn", why: "Instagram asked for a break. Auto-replies start again by themselves" };
  const access = accessOf(h);
  if (access === "blocked") return { text: "Message access is off", tone: "warn", fix: "access", why: "Instagram does not let Flowingo answer messages yet" };
  if (access === "unknown") return { text: "Message access not checked yet", tone: "muted", fix: "access", why: "Instagram has not told us yet if Flowingo may answer messages" };
  if (access === "ok") return { text: "Working", tone: "good", why: "Flowingo can read its numbers and answer its messages" };
  return { text: "Connected", tone: "neutral", why: "Flowingo can read its numbers" };
}
const INK: Partial<Record<Tone, string>> = { good: "text-good", warn: "text-warn", bad: "text-bad" };
const rank = (s: State) => ["bad", "warn"].indexOf(s.tone) + 1 || 3;

function Details({ a, state, onClose }: { a: Connected; state: State; onClose: () => void }) {
  const followers = useAccounts().data?.find((x) => x.ig_user_id === a.ig_user_id)?.latest?.followers;
  const canManage = useCanManage(), canEdit = useCanEdit(), team = useTeamMutations();
  const since = a.connected_at && new Date(a.connected_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const disconnect = async () => {
    onClose();
    if (await confirmAsk({ title: `Disconnect ${a.username}?`, body: "Its auto-replies stop and no new numbers are saved. What is saved so far stays. You can connect it again any time.", confirm: "Disconnect" })) team.disconnect.mutate(a.ig_user_id);
  };
  return (
    <div className="space-y-5">
      <div><Badge tone={state.tone} className="rounded-md">{state.text}</Badge><p className="mt-2 text-body text-ink-2">{state.why}</p></div>
      {state.fix === "connect" && canEdit && <ConnectButton from="settings" className="w-full">Connect again</ConnectButton>}
      {state.fix === "access" && canEdit && <MessageAccessSteps ig={a.ig_user_id} username={a.username} />}
      <dl className="divide-y divide-line border-y border-line text-body">
        {[["Followers", followers == null ? "–" : followers.toLocaleString("en-IN")], ["Connected since", since || "–"]].map(([k, v]) => <div key={k} className="flex min-h-13 items-center justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium text-ink tnum">{v}</dd></div>)}
      </dl>
      {canManage && <button type="button" onClick={disconnect} className={cn(btn.ghost, "-ml-3 text-bad hover:bg-bad/8 hover:text-bad")}><Unplug aria-hidden />Disconnect this account</button>}
    </div>
  );
}

export function Accounts({ back }: { back: ReturnType<typeof connectReturn> }) {
  const q = useConnections(), health = useHealth(), wide = useWide(), canEdit = useCanEdit();
  const { start, busy } = useConnect("settings");
  const [at, setAt] = useState<{ ig?: string; open: boolean }>({ open: false });
  const rows = (q.data?.accounts || []).map((a) => ({ a, state: stateOf(a, health.data?.find((h) => h.ig_user_id === a.ig_user_id)) })).sort((x, y) => rank(x.state) - rank(y.state));
  const cur = rows.find((r) => r.a.ig_user_id === at.ig), added = rows.find((r) => back.names.includes(r.a.username));
  const open = (ig: string) => setAt({ ig, open: true }), close = () => setAt({ ...at, open: false });
  return (
    <div className="space-y-5">
      {back.error && <ConnectProblem text={back.error} from="settings" />}
      {added && (
        <section role="status" className="rounded-2xl bg-good/10 p-4 md:p-5">
          <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">{back.names.length > 1 ? `${back.names.length} accounts are connected` : `${added.a.username} is connected`}</h2>
          <p className="mt-1 text-body text-ink-2">{added.state.fix === "access" ? "One step is left: let Flowingo answer its messages" : added.state.why}</p>
          {added.state.fix === "access" && canEdit && <button type="button" onClick={() => open(added.a.ig_user_id)} className={cn(btn.primary, "mt-3 max-md:w-full")}>Show me how</button>}
        </section>
      )}
      <Group title="Instagram accounts">
        {q.isError && <ErrorNote bare what="your Instagram accounts" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} className="py-4" />}
        {q.isLoading && [0, 1].map((i) => <div key={i} role="status" aria-label="Loading your accounts" className={line}><span className="size-11 rounded-full bg-soft" /><span className="h-5 w-40 rounded-md bg-soft" /></div>)}
        {rows.map(({ a, state }) => wide ? (
          <div key={a.ig_user_id} className={line}>
            <IgAvatar src={a.picture} name={a.username} className="size-10" />
            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="max-w-full truncate text-lead font-medium text-ink">{a.username}</span>
              {health.isLoading ? <span className="h-7 w-20 rounded-md bg-soft" /> : <Badge tone={state.tone} className="rounded-md">{state.text}</Badge>}
            </span>
            {state.fix && canEdit && <button type="button" onClick={() => open(a.ig_user_id)} className={btn.secondary}>{state.fix === "connect" ? "Connect again" : state.tone === "muted" ? "Check it" : "Show me how"}</button>}
            <button type="button" onClick={() => open(a.ig_user_id)} aria-label={`More about ${a.username}`} className={cn(btn.icon, "-mr-2.5")}><Ellipsis /></button>
          </div>
        ) : (
          <button key={a.ig_user_id} type="button" onClick={() => open(a.ig_user_id)} className={cn(line, tap)}>
            <IgAvatar src={a.picture} name={a.username} className="size-11" />
            <Words title={<Name of={a.username} />} sub={health.isLoading ? "Checking" : state.text} tone={health.isLoading ? undefined : INK[state.tone]} />
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ))}
        {q.data && !rows.length && (canEdit
          ? <Empty bare title="Connect Instagram to start" action={<ConnectButton from="settings" />}>Then you see its results, answer its messages and plan its posts here</Empty>
          : <p className="py-6 text-body text-muted-foreground">No account is connected yet. Ask the owner of your team to connect one</p>)}
        {rows.length > 0 && canEdit && <AddRow icon={Plus} onClick={start} disabled={busy || q.data?.ready === false}>{busy ? "Opening Facebook" : "Connect another account"}</AddRow>}
        <Sheet open={at.open && !!cur} onClose={close} title={cur?.a.username} sub={cur?.a.name} footer={cur?.state.fix === "access" && canEdit && <OpenInstagram className="flex-1" />}>
          {cur && <Details a={cur.a} state={cur.state} onClose={close} />}
        </Sheet>
      </Group>
    </div>
  );
}
