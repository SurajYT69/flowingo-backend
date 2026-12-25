"use client";
/* The team: who is in, and what each person can do, in words. Owners change and remove people, owners and admins invite. */
import { useState } from "react";
import { ChevronDown, ChevronRight, Mail, UserPlus } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { CopyButton, WhatsAppLink } from "@/components/app/share";
import { useWide } from "@/components/app/home/use-wide";
import { Avatar } from "@/components/ui/avatar";
import { btn, ErrorNote, field } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { useCanManage, useInvite, useMe, useMembers, useTeamMutations, type Member } from "@/lib/v2";
import { cn } from "@/lib/utils";
import { AddRow, Group, line, tap, Words } from "./group";

const ROLE: Record<string, { line: string; about: string }> = {
  owner: { line: "Owner, can do everything", about: "" },
  admin: { line: "Can manage and approve", about: "Connects accounts, approves posts and invites people" },
  member: { line: "Can write, not approve", about: "Plans posts, answers messages and makes auto-replies" },
  viewer: { line: "Can look, not change", about: "Sees everything and changes nothing. Good for a client" },
};
const can = (role: string) => ROLE[role]?.line || role;

function RolePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-ui font-medium text-ink-2">What can they do?</legend>
      <div className="space-y-2.5">
        {["member", "admin", "viewer"].map((r) => (
          <label key={r} className="relative flex min-h-19 cursor-pointer items-center gap-3.5 rounded-xl border border-line-strong px-4 py-3 transition-colors has-checked:border-brand has-checked:bg-brand-soft/60 has-focus-visible:ring-2 has-focus-visible:ring-ring">
            <input type="radio" name="role" value={r} checked={value === r} onChange={() => onChange(r)} className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-xl outline-none" />
            <span aria-hidden className="size-5.5 shrink-0 rounded-full border-2 border-line-strong bg-card peer-checked:border-[7px] peer-checked:border-brand" />
            <span className="min-w-0"><span className="block text-lead font-medium text-ink">{ROLE[r].line}</span><span className="block text-ui text-muted-foreground">{ROLE[r].about}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Flowingo sends no email, so the customer passes the invite on. */
function PassOn({ email }: { email: string }) {
  const address = location.origin;
  return (
    <div>
      <p className="text-body text-ink-2 [overflow-wrap:anywhere]">Flowingo does not send an email. Send them the link yourself. They sign in with Google as <span className="font-medium text-ink">{email}</span></p>
      <div className="mt-4 flex flex-wrap gap-2.5"><WhatsAppLink className="flex-1" text={`Hi, you can use Flowingo with me now. Open ${address} and sign in with Google as ${email}`} /><CopyButton text={address} className="h-13 md:h-12" /></div>
    </div>
  );
}

function InviteForm({ onDone }: { onDone: (email: string) => void }) {
  const invite = useInvite(), [email, setEmail] = useState(""), [role, setRole] = useState("member");
  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); invite.mutate({ email: email.trim(), role }, { onSuccess: () => onDone(email.trim().toLowerCase()) }); }}>
      <label className="block text-ui font-medium text-ink-2">Their Google email<input type="email" required autoFocus autoComplete="off" className={cn(field, "mt-1.5")} placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <RolePicker value={role} onChange={setRole} />
      <button type="submit" className={cn(btn.primary, "w-full")} disabled={invite.isPending}>{invite.isPending ? "Saving" : "Invite"}</button>
    </form>
  );
}

function MemberForm({ m, onClose }: { m: Member; onClose: () => void }) {
  const team = useTeamMutations(), [role, setRole] = useState(m.role), name = m.name || m.email;
  const remove = async () => {
    onClose();
    if (await confirmAsk({ title: `Remove ${name}?`, body: "They cannot open this team any more, starting now. Their past work stays.", confirm: "Remove" })) team.remove.mutate(m.user_id);
  };
  return (
    <div className="space-y-6">
      <RolePicker value={role} onChange={setRole} />
      <button type="button" className={cn(btn.primary, "w-full")} disabled={role === m.role || team.role.isPending} onClick={() => team.role.mutate({ uid: m.user_id, role }, { onSuccess: onClose })}>{team.role.isPending ? "Saving" : "Save"}</button>
      <button type="button" onClick={remove} className={cn(btn.ghost, "-ml-3 text-bad hover:bg-bad/8 hover:text-bad")}>Remove from the team</button>
    </div>
  );
}

type Open = { kind: "invite" } | { kind: "member"; m: Member } | { kind: "invited"; email: string; fresh?: boolean };

export function Team() {
  const q = useMembers(), wide = useWide(), canManage = useCanManage(), team = useTeamMutations(), ws = useMe().data?.workspace?.name;
  const [at, setAt] = useState<Open | null>(null), [open, setOpen] = useState(false);
  const show = (o: Open) => { setAt(o); setOpen(true); }, close = () => setOpen(false);
  const title = at?.kind === "invite" ? "Invite someone" : at?.kind === "member" ? at.m.name || at.m.email : at?.fresh ? "Invite saved" : at?.email;
  return (
    <Group title="Team" aside={ws}>
      {q.isError && <ErrorNote bare what="your team" error={q.error} onRetry={() => q.refetch()} retrying={q.isFetching} className="py-4" />}
      {q.isLoading && [0, 1].map((i) => <div key={i} role="status" aria-label="Loading your team" className={line}><span className="size-10 rounded-full bg-soft" /><span className="h-5 w-40 rounded-md bg-soft" /></div>)}
      {q.data?.members.map((m) => {
        const name = m.name || m.email, change = q.data.role === "owner" && m.role !== "owner" && m.user_id !== q.data.me;
        const pic = <span aria-hidden className="flex"><Avatar name={name} src={m.avatar} size={40} className="bg-brand-soft text-ui text-brand-ink ring-0" /></span>;
        if (wide) {
          return (
            <div key={m.user_id} className={line}>
              {pic}<Words title={name} sub={m.name ? m.email : undefined} />
              {change
                ? <button type="button" onClick={() => show({ kind: "member", m })} aria-label={`${name}: ${can(m.role)}. Change`} className={cn(btn.secondary, "rounded-full text-ui font-normal text-ink-2")}>{can(m.role)}<ChevronDown aria-hidden /></button>
                : <span className="shrink-0 px-4 text-ui text-ink-2">{m.role === "owner" ? "Owner" : can(m.role)}</span>}
            </div>
          );
        }
        return change
          ? <button key={m.user_id} type="button" onClick={() => show({ kind: "member", m })} className={cn(line, tap)}>{pic}<Words title={name} sub={can(m.role)} /><ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></button>
          : <div key={m.user_id} className={line}>{pic}<Words title={name} sub={can(m.role)} /></div>;
      })}
      {q.data?.invites.map((i) => {
        const inner = <><span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border border-dashed border-line-strong text-muted-foreground"><Mail className="size-4.5" /></span><Words title={i.email} sub={`Invited. ${can(i.role)}`} /></>;
        return canManage
          ? <button key={i.email} type="button" onClick={() => show({ kind: "invited", email: i.email })} className={cn(line, tap)}>{inner}<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></button>
          : <div key={i.email} className={line}>{inner}</div>;
      })}
      {canManage && q.data && <AddRow icon={UserPlus} onClick={() => show({ kind: "invite" })}>Invite someone</AddRow>}
      <Sheet open={open} onClose={close} title={title} sub={at?.kind === "member" && at.m.name ? at.m.email : undefined}>
        {at?.kind === "invite" && <InviteForm onDone={(email) => setAt({ kind: "invited", email, fresh: true })} />}
        {at?.kind === "member" && <MemberForm key={at.m.user_id} m={at.m} onClose={close} />}
        {at?.kind === "invited" && <>
          <PassOn email={at.email} />
          <button type="button" onClick={() => team.cancel.mutate(at.email, { onSuccess: close })} disabled={team.cancel.isPending} className={cn(btn.ghost, "-ml-3 mt-5 text-bad hover:bg-bad/8 hover:text-bad")}>Cancel this invite</button>
        </>}
      </Sheet>
    </Group>
  );
}
