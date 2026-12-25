"use client";
/* Instagram keeps messages closed to other apps until the owner opens them in the Instagram app. This explains the path, and Flowingo looks by itself if it is open.
   Used by the setup list on Home, by Messages when sending is blocked, and by Settings. */
import { useEffect } from "react";
import { ArrowUpRight, CircleCheck } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { btn } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { SwitchTrack } from "@/components/ui/switch";
import { call } from "@/lib/api";
import { useAccount, type Health } from "@/lib/v2";
import { cn } from "@/lib/utils";

const STEPS = ["Open Instagram, then Settings", "Messages and story replies, then Message controls", "Connected tools: turn on “Allow access to messages”"];

/** ok = Instagram lets us in, blocked = it does not, unknown = no sign yet. An older server only knows if a message was refused. */
export const accessOf = (h?: Health) => h?.checks?.message_access ?? (h?.checks ? (h.checks.connected_tools_ok ? "unknown" : "blocked") : undefined);

/** `watch` = the steps are on screen: our server looks at the switch every 5 seconds, less often after a while, and at once when the customer comes back from Instagram.
    `sure` = Instagram gave a clear answer. If it did not, only a real message can tell. */
export function useMessageAccess(ig?: string, watch = false) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["auto-health"], queryFn: () => call<Health[]>("/api/automation/health"), staleTime: 30_000, enabled: !!ig });
  const look = useQuery({
    queryKey: ["message-access", ig], queryFn: () => call<{ state: "ok" | "blocked" | "unknown"; sure: boolean }>("/api/automation/access?ig=" + ig), enabled: !!ig && watch,
    staleTime: 0, refetchOnWindowFocus: "always", refetchInterval: (x) => (x.state.data?.state === "ok" ? false : x.state.dataUpdateCount < 30 ? 5_000 : 30_000),
  });
  const known = accessOf(q.data?.find((x) => x.ig_user_id === ig)), seen = watch ? look.data?.state : undefined;
  useEffect(() => { if (seen && known && seen !== known) for (const key of ["auto-health", "attention"]) qc.invalidateQueries({ queryKey: [key] }); }, [seen, known, qc]);
  // Between two failed looks nothing is known either: it stays "cannot check" and does not flicker.
  const failed = !!look.error || (look.isPending && look.errorUpdateCount > 0);
  return { state: seen ?? known, sure: look.data?.sure ?? true, looking: watch && look.isLoading && !failed, loading: q.isLoading, failed: watch ? failed : !!q.error };
}

/** What the check says right now. */
function Verdict({ ig, username }: { ig?: string; username?: string }) {
  const { state, sure, looking, failed } = useMessageAccess(ig, true), ok = state === "ok", byHand = !sure && !ok && !failed;
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <h2 className="text-title font-semibold tracking-[-0.015em] text-ink">{byHand ? "Check that it works" : "Flowingo checks it by itself"}</h2>
      {!ok && (
        <p className="mt-1 text-body text-muted-foreground">
          {byHand ? <>Send “hi” to <span className="[overflow-wrap:anywhere]">{username ? "@" + username : "this account"}</span> from your private Instagram account, or ask a friend. You can use the same phone</>
            : "Turn it on, then come back here. You do not need to send a test message"}
        </p>
      )}
      {ok
        ? <p role="status" className="mt-3 flex items-center gap-2.5 rounded-xl bg-good/8 px-3.5 py-3 text-ui font-medium text-good"><CircleCheck className="size-5 shrink-0" aria-hidden />It is on. Flowingo can answer now</p>
        : <p role="status" className={cn("mt-3 flex items-center gap-3 rounded-xl px-3.5 py-3 text-ui", looking ? "bg-soft text-muted-foreground" : "bg-warn/6 text-warn")}><span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
          {failed ? "We cannot check it right now. Flowingo keeps trying" : looking ? "Looking at your Instagram" : byHand ? "Waiting for your “hi”" : "Still off in Instagram"}</p>}
    </div>
  );
}

/** The path in Instagram and the check. `wide` puts them side by side where there is room. Buttons go in as children, under the check. */
export function MessageAccessSteps({ ig, username, wide, className, children }: { ig?: string; username?: string; wide?: boolean; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("grid items-start gap-3", wide && "xl:grid-cols-2 xl:gap-4", className)}>
      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <ol className="divide-y divide-line px-4">
          {STEPS.map((s, i) => <li key={s} className="flex items-center gap-3.5 py-3.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-soft text-ui font-medium text-ink-2 tnum">{i + 1}</span><span className="text-body text-ink">{s}</span></li>)}
        </ol>
        <div className="border-t border-line bg-soft p-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3"><span className="text-ui text-ink">Allow access to messages</span><SwitchTrack on /></div>
          <p className="mt-2 text-center text-caption text-muted-foreground">It looks like this in Instagram</p>
        </div>
      </div>
      <div className="space-y-3.5">
        <Verdict ig={ig} username={username} />
        {children}
      </div>
    </div>
  );
}

export const OpenInstagram = ({ quiet, className }: { quiet?: boolean; className?: string }) => <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" className={cn(quiet ? cn(btn.secondary, btn.tall) : btn.primary, className)}>Open Instagram<ArrowUpRight aria-hidden /></a>;

export function MessageAccessSheet({ open, onClose, ig }: { open: boolean; onClose: () => void; ig?: string }) {
  const { account, accounts } = useAccount();
  const a = accounts.find((x) => x.ig_user_id === ig) || account;
  return (
    <Sheet open={open} onClose={onClose} title="Let Flowingo answer messages" sub="Instagram keeps this off until you turn it on" footer={<OpenInstagram className="flex-1" />}>
      {open && <MessageAccessSteps ig={a?.ig_user_id} username={a?.username} />}
    </Sheet>
  );
}
