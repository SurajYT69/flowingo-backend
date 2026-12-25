"use client";
/* Other apps that can use the team's data, the privacy pages, and (on laptops, where there is no More page) the person who is signed in. */
import { useState } from "react";
import { ArrowUpRight, LogOut } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { CopyButton } from "@/components/app/share";
import { useWide } from "@/components/app/home/use-wide";
import { setShortcutsOpen } from "@/components/shell/shortcuts";
import { btn, ErrorNote } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { SwitchTrack } from "@/components/ui/switch";
import { signOut } from "@/lib/session";
import { setDemo, useCanManage, useDemo, useMcpTokens, useMe, useTeamMutations } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { Group, line, Row, tap, Words } from "./group";

const LINKS = [["How we use AI", "/ai-privacy"], ["Privacy policy", "/privacy"], ["Delete my data", "/data-deletion"]];

/** An app signs in more than once. It is still one app, and the first sign-in counts. */
function useApps() {
  const q = useMcpTokens(), apps = new Map<string, { id: string; name: string; since: string }>();
  for (const t of q.data || []) {
    const old = apps.get(t.client_id);
    if (!old || t.created_at < old.since) apps.set(t.client_id, { id: t.client_id, name: t.client_name || "Another app", since: t.created_at });
  }
  return { q, apps: [...apps.values()] };
}

function AppRows() {
  const { q, apps } = useApps(), team = useTeamMutations();
  if (q.isError && !q.data) return <ErrorNote bare what="the other apps" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} className="py-4" />;
  return apps.map((a) => (
    <div key={a.id} className={line}>
      <Words title={a.name} sub={`Can use this account since ${new Date(a.since).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}`} />
      <button type="button" aria-label={`Remove access for ${a.name}`} className={btn.secondary} onClick={async () => { if (await confirmAsk({ title: `Remove access for ${a.name}?`, body: "It has to sign in again before it can use Flowingo", confirm: "Remove access" })) team.revoke.mutate(a.id); }}>Remove</button>
    </div>
  ));
}

function OtherApps() {
  const { q, apps } = useApps(), wide = useWide(), [open, setOpen] = useState(false);
  const none = !apps.length;
  return (
    <>
      {wide && <AppRows />}
      {wide
        ? <Row title={none ? "Use Flowingo in Claude" : "Add another app"} sub={none ? "Ask about your numbers and plan posts from a chat" : undefined} onClick={() => setOpen(true)} />
        : <Row title="Other apps" sub={q.isLoading ? "Checking" : q.isError ? "Could not be loaded" : none ? "Use Flowingo in Claude" : apps.map((a) => a.name).join(", ")} onClick={() => setOpen(true)} />}
      <Sheet open={open} onClose={() => setOpen(false)} title="Other apps">
        {!wide && (!none || q.isError) && <div className="-mt-2 mb-6 divide-y divide-line border-b border-line"><AppRows /></div>}
        <h2 className="text-lead font-semibold tracking-[-0.012em] text-ink">Use Flowingo in Claude</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-body text-ink-2"><li>In Claude, open Settings, then Connectors</li><li>Choose “Add custom connector” and paste this address</li><li>Sign in with your Google account</li></ol>
        <p className="mt-4 rounded-xl bg-soft px-3.5 py-3 text-body text-ink [overflow-wrap:anywhere]">{location.origin}/mcp</p>
        <CopyButton text={location.origin + "/mcp"} label="Copy address" className="mt-3" />
      </Sheet>
    </>
  );
}

export function Privacy() {
  const canManage = useCanManage(), [open, setOpen] = useState(false);
  return (
    <Group title="Privacy and other apps">
      {canManage && <OtherApps />}
      <Row title="Privacy, AI and deleting data" onClick={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Privacy, AI and deleting data">
        <ul className="-mt-2 divide-y divide-line">{LINKS.map(([t, href]) => <li key={href}><a href={href} target="_blank" rel="noreferrer" className={cn(line, tap)}><Words title={t} /><ArrowUpRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></a></li>)}</ul>
      </Sheet>
    </Group>
  );
}

export function You() {
  const user = useMe().data?.user, demo = useDemo();
  return (
    <Group title="You">
      <div className={line}><Words title={user?.name || "Signed in"} sub={user?.email || undefined} /><button type="button" onClick={signOut} className={btn.secondary}><LogOut aria-hidden />Sign out</button></div>
      <button type="button" role="switch" aria-checked={demo} onClick={() => setDemo(!demo)} className={cn(line, tap)}><Words title="Sample data" sub="Look around with invented numbers" /><SwitchTrack on={demo} /></button>
      <Row title="Keyboard shortcuts" onClick={() => setShortcutsOpen(true)} />
    </Group>
  );
}
