"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Camera, Mail, Plug, Users, Gauge, AlertTriangle } from "lucide-react";
import { call } from "@/lib/api";
import { useConnections, useInfluencerUsage, useInvite, useMe, useMembers } from "@/lib/v2";
import { IgAvatar } from "@/components/shell/account-bar";
import { btn, Card, field } from "@/components/ui/kit";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export default function Settings() {
  const me = useMe(), cons = useConnections(), members = useMembers(), usage = useInfluencerUsage();
  const invite = useInvite();
  const [email, setEmail] = useState(""), [role, setRole] = useState("member");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("connected")) setNote({ ok: true, text: `Connected @${q.get("connected")!.split(",").join(", @")}` });
    else if (q.get("error")) setNote({ ok: false, text: q.get("error")! });
  }, []);

  const connect = async () => {
    setBusy(true);
    try { const r = await call<{ url: string }>("/api/connect/instagram/start"); location.href = r.url; }
    catch (e) { toast((e as Error).message); setBusy(false); }
  };
  const ws = me.data?.workspace;

  return (
    <div>
      <header className="mb-7">
        <h1 className="text-[32px] font-semibold leading-[38px] text-ink">Settings</h1>
        <p className="mt-1.5 text-[14px] text-muted-foreground">{ws ? `${ws.name} · your role: ${ws.role}` : "Workspace, accounts and team"}</p>
      </header>

      {note && (
        <div className={cn("mb-5 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-[13px]", note.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red/20 bg-red-soft text-red-ink")}>
          {note.ok ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}{note.text}
        </div>
      )}

      <div className="grid grid-cols-12 gap-4">
        <Card title="Instagram accounts" className="col-span-12 xl:col-span-7" pad={false}>
          <ul className="divide-y divide-line">
            {(cons.data?.accounts || []).map((a) => (
              <li key={a.ig_user_id} className="flex items-center gap-3 px-5 py-3.5">
                <IgAvatar src={a.picture} name={a.username} className="size-9" />
                <div className="min-w-0 flex-1"><div className="font-medium text-ink">@{a.username}</div><div className="text-[12px] text-muted-foreground">{a.account_type || "Professional"} account · connected {a.connected_at ? new Date(a.connected_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}</div></div>
                <span className={cn("rounded-full px-2.5 py-1 text-[11.5px] font-medium", a.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-red-soft text-red-ink")}>{a.status === "active" ? "Active" : "Reconnect"}</span>
              </li>
            ))}
            {cons.isLoading && <li className="px-5 py-8 text-center text-[13px] text-muted-foreground">Loading accounts…</li>}
            {!cons.isLoading && !cons.data?.accounts.length && <li className="px-5 py-8 text-center text-[13px] text-muted-foreground"><Camera className="mx-auto mb-2 size-6 text-faint" />No Instagram account yet.</li>}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
            <p className="max-w-md text-[12.5px] text-muted-foreground">Pick the business portfolio that owns the account. Turn on Instagram → Settings → Messages → Connected tools for DMs.</p>
            <button type="button" className={btn.primary} onClick={connect} disabled={busy || cons.data?.ready === false}><Plug />{busy ? "Opening Meta…" : "Connect with Meta"}</button>
          </div>
        </Card>

        <Card title="Usage this month" className="col-span-12 md:col-span-6 xl:col-span-5">
          <div className="space-y-5">
            {usage.data ? (
              <div>
                <div className="flex items-baseline justify-between text-[13px]"><span className="flex items-center gap-2 text-ink-2"><Gauge className="size-4 text-red" />Creator lookups</span><span className="font-medium tnum">{usage.data.used} of {usage.data.limit}</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/[.06]"><span className="block h-full rounded-full bg-red" style={{ width: `${Math.min(100, (usage.data.used / usage.data.limit) * 100)}%` }} /></div>
                <p className="mt-1.5 text-[12px] text-muted-foreground">{usage.data.creators} creators in this workspace. Resets on the 1st (IST).</p>
              </div>
            ) : <p className="text-[13px] text-muted-foreground">Loading…</p>}
            <div className="rounded-xl bg-surface-2 p-3 text-[12.5px] text-ink-2">DMs: 90 an hour per account. Competitors: 10 per workspace. AI captions and ideas: 60 a day.</div>
          </div>
        </Card>

        <Card title="Team" aside={members.data ? `${members.data.members.length} member${members.data.members.length === 1 ? "" : "s"}` : ""} className="col-span-12" pad={false}>
          <ul className="divide-y divide-line">
            {(members.data?.members || []).map((x) => (
              <li key={x.user_id} className="flex items-center gap-3 px-5 py-3">
                {x.avatar ? <img src={x.avatar} alt="" className="size-8 rounded-full" /> : <span className="grid size-8 place-items-center rounded-full bg-surface-2 text-[12px] font-medium">{(x.name || x.email).slice(0, 1)}</span>}
                <div className="min-w-0 flex-1"><div className="truncate text-[13.5px] font-medium">{x.name || x.email}</div><div className="truncate text-[12px] text-muted-foreground">{x.email}</div></div>
                <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11.5px] font-medium capitalize text-ink-2">{x.role}</span>
              </li>
            ))}
            {(members.data?.invites || []).map((x) => (
              <li key={x.email} className="flex items-center gap-3 px-5 py-3 text-muted-foreground">
                <span className="grid size-8 place-items-center rounded-full border border-dashed border-line-strong"><Mail className="size-3.5" /></span>
                <div className="flex-1 text-[13px]">{x.email} <span className="text-[12px]">· invited</span></div>
                <span className="rounded-full border border-line px-2.5 py-1 text-[11.5px] capitalize">{x.role}</span>
              </li>
            ))}
            {members.isError && <li className="px-5 py-6 text-[13px] text-muted-foreground"><Users className="mb-2 size-5 text-faint" />Sign in with Google to manage the team.</li>}
          </ul>
          <form onSubmit={(e) => { e.preventDefault(); invite.mutate({ email, role }, { onSuccess: () => setEmail("") }); }} className="flex flex-col gap-2 border-t border-line px-5 py-4 sm:flex-row">
            <input type="email" required className={cn(field, "flex-1")} placeholder="teammate@company.in" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email to invite" />
            <select className={cn(field, "sm:w-36")} value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option></select>
            <button type="submit" className={btn.secondary} disabled={invite.isPending}>Invite</button>
          </form>
        </Card>
      </div>
    </div>
  );
}
