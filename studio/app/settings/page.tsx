"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, Copy, Gauge, Link2, Mail, Plug, Shield, Users } from "lucide-react";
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
  const [optHandle, setOptHandle] = useState("");
  const [optUrl, setOptUrl] = useState("");
  const [gross, setGross] = useState("10000");
  const [gstOn, setGstOn] = useState(false);
  const [tdsPct, setTdsPct] = useState("1");
  const [payout, setPayout] = useState<{ base_inr: number; tds_deducted_inr: number; gst_amount_inr: number; net_payable_inr: number } | null>(null);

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

  const makeOptin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await call<{ url: string }>("/api/influencers/opt-in/invites", { method: "POST", body: { expected_handle: optHandle.replace(/^@/, "") } });
      setOptUrl(r.url);
      toast("Creator opt-in link created");
    } catch (err) { toast((err as Error).message); }
  };

  const calcPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setPayout(await call("/api/influencers/invoice/calc", { method: "POST", body: { gross_inr: Number(gross), tds_pct: Number(tdsPct), gst_registered: gstOn } }));
    } catch (err) { toast((err as Error).message); }
  };

  const ws = me.data?.workspace;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[32px] font-semibold leading-[38px] text-ink">Settings</h1>
        <p className="mt-1.5 text-[14px] text-muted-foreground">{ws ? `${ws.name} · role: ${ws.role}` : "Workspace, accounts, creator opt-in, MCP, and team"}</p>
      </header>

      {note && (
        <div className={cn("flex items-center gap-2.5 rounded-xl border px-4 py-3 text-[13px]", note.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800")}>
          {note.ok ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}{note.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Instagram accounts" pad={false}>
          <ul className="divide-y divide-line">
            {(cons.data?.accounts || []).map((a) => (
              <li key={a.ig_user_id} className="flex items-center gap-3 px-5 py-3.5">
                <IgAvatar src={a.picture} name={a.username} className="size-9" />
                <div className="min-w-0 flex-1"><div className="font-medium text-ink">@{a.username}</div><div className="text-[12px] text-muted-foreground">{a.account_type || "Unified"} · connected {a.connected_at ? new Date(a.connected_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}</div></div>
                <span className={cn("rounded-full px-2.5 py-1 text-[11.5px] font-medium", a.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>{a.status === "active" ? "Active" : "Reconnect"}</span>
              </li>
            ))}
            {cons.isLoading && <li className="px-5 py-8 text-center text-[13px] text-muted-foreground">Loading accounts…</li>}
            {!cons.isLoading && !cons.data?.accounts.length && <li className="px-5 py-8 text-center text-[13px] text-muted-foreground"><Camera className="mx-auto mb-2 size-6 text-faint" />No Instagram account yet.</li>}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
            <p className="max-w-md text-[12.5px] text-muted-foreground">Pick the business portfolio that owns the account. Turn on Connected tools in Instagram for DMs.</p>
            <button type="button" className={btn.primary} onClick={connect} disabled={busy || cons.data?.ready === false}><Plug />{busy ? "Opening Meta…" : "Connect with Meta"}</button>
          </div>
        </Card>

        <Card title="Usage & limits">
          <div className="space-y-5">
            {usage.data ? (
              <div>
                <div className="flex items-baseline justify-between text-[13px]"><span className="flex items-center gap-2 text-ink-2"><Gauge className="size-4 text-brand" />Creator lookups</span><span className="font-medium tnum">{usage.data.used} of {usage.data.limit}</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/[.06]"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (usage.data.used / usage.data.limit) * 100)}%` }} /></div>
                <p className="mt-1.5 text-[12px] text-muted-foreground">{usage.data.creators} creators in this workspace. Resets on the 1st (IST).</p>
              </div>
            ) : <p className="text-[13px] text-muted-foreground">Loading…</p>}
            <div className="rounded-xl border border-line bg-background p-3.5 text-[12.5px] leading-relaxed text-ink-2">
              <b>DMs:</b> 500/hr per account (Meta limit 750/hr private replies). <b>Competitors:</b> 10 per workspace. <b>AI drafts:</b> 60/day. <b>MCP:</b> 106 OAuth 2.1 tools live.
            </div>
            <div className="flex flex-wrap gap-3 text-[12.5px]">
              <a href="/ai-privacy" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline"><Shield className="size-3.5" />AI & LLM Notice</a>
              <a href="/privacy" target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-ink hover:underline">Privacy policy</a>
              <a href="/data-deletion" target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-ink hover:underline">Data deletion</a>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Creator opt-in media kit link" aside="DPDP-aligned, read-only">
          <p className="mb-3 text-[13px] text-muted-foreground">Invite a creator to share verified audience demographics and Reel/Story reach via Meta Unified login. Revocable anytime.</p>
          <form onSubmit={makeOptin} className="flex gap-2">
            <input className={field} placeholder="@creatorhandle (optional)" value={optHandle} onChange={(e) => setOptHandle(e.target.value)} />
            <button type="submit" className={btn.primary}><Link2 className="size-4" />Create link</button>
          </form>
          {optUrl && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-brand/20 bg-brand-soft/60 px-3 py-2 text-[12.5px]">
              <span className="min-w-0 flex-1 truncate font-mono text-brand-ink">{optUrl}</span>
              <button type="button" className={btn.icon} aria-label="Copy link" onClick={() => { navigator.clipboard.writeText(optUrl); toast("Copied"); }}><Copy /></button>
            </div>
          )}
        </Card>

        <Card title="India creator payout calculator" aside="TDS u/s 194C + GST">
          <form onSubmit={calcPayout} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <label className="text-[11.5px] text-muted-foreground">Base fee (INR)<input className={cn(field, "mt-1")} value={gross} onChange={(e) => setGross(e.target.value)} /></label>
            <label className="text-[11.5px] text-muted-foreground">TDS (%)<select className={cn(field, "mt-1")} value={tdsPct} onChange={(e) => setTdsPct(e.target.value)}><option value="1">1% (Individual)</option><option value="2">2% (Company)</option><option value="0">0%</option></select></label>
            <div className="flex flex-col justify-end gap-1.5">
              <label className="flex items-center gap-2 text-[12px] text-ink-2"><input type="checkbox" checked={gstOn} onChange={(e) => setGstOn(e.target.checked)} />18% GST</label>
              <button type="submit" className={btn.secondary}>Calculate</button>
            </div>
          </form>
          {payout && (
            <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-line bg-background p-3 text-[12px] tnum">
              <div><div className="text-muted-foreground">TDS</div><div className="font-semibold">−₹{payout.tds_deducted_inr.toLocaleString("en-IN")}</div></div>
              <div><div className="text-muted-foreground">GST</div><div className="font-semibold">+₹{payout.gst_amount_inr.toLocaleString("en-IN")}</div></div>
              <div><div className="text-muted-foreground">Net payable</div><div className="font-semibold text-brand-ink">₹{payout.net_payable_inr.toLocaleString("en-IN")}</div></div>
            </div>
          )}
        </Card>
      </div>

      <Card title="Team" aside={members.data ? `${members.data.members.length} member${members.data.members.length === 1 ? "" : "s"}` : ""} pad={false}>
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
  );
}
