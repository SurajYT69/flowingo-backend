"use client";
/* Everyone who left a phone or email: in a chat with an auto-reply, or in the form of the link page. */
import { Download, Globe, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { who } from "@/components/app/messages/chat";
import { Avatar } from "@/components/ui/avatar";
import { btn, ErrorNote } from "@/components/ui/kit";
import { img } from "@/lib/api";
import { dayName, istDay } from "@/lib/format";
import { useDmLeads, useDropLead, type Chat } from "@/lib/inbox";
import { demoLeads, useBioLeads } from "@/lib/pages";
import { useAccount, useCanEdit, useDemo } from "@/lib/v2";
import { cn } from "@/lib/utils";

interface Contact { key: string; id?: number; email: string | null; phone: string | null; at: string; chat?: Chat; page?: boolean }
const day = (at: string) => { const d = dayName(istDay(at), true); return /^(To|Yester)day$/.test(d) ? d.toLowerCase() : d; };

/** `chats` = the chats of this filter. A contact without one is older than the inbox, or its chat was erased. */
export function useContacts(chats: Chat[], on: boolean) {
  const demo = useDemo(), ig = useAccount().account?.ig_user_id;
  const dm = useDmLeads(ig, on && !demo), page = useBioLeads(ig, on && !demo);
  const leads = demo ? [{ id: 1, username: "riya.cooks", user_id: null, email: "riya@example.com", phone: null, captured_at: chats[0]?.last_at || new Date().toISOString() }] : dm.data || [];
  const rows: Contact[] = leads.map((l) => ({ key: "m" + l.id, id: l.id, email: l.email, phone: l.phone, at: l.captured_at, chat: chats.find((c) => (l.user_id ? c.user_id === l.user_id : !!l.username && c.username === l.username)) }));
  for (const c of chats) if (!rows.some((r) => r.chat?.user_id === c.user_id)) rows.push({ key: "c" + c.user_id, email: null, phone: null, at: c.last_at, chat: c });
  for (const l of demo ? demoLeads : page.data || []) rows.push({ key: "p" + l.id, id: l.id, email: l.email, phone: l.phone, at: l.captured_at, page: true });
  rows.sort((a, b) => +new Date(b.at) - +new Date(a.at));
  const failed = !demo && [dm, page].find((x) => x.isError && !x.data);
  return { rows, failed: failed || null, loading: on && !demo && (dm.isLoading || page.isLoading) };
}

export function Contacts({ contacts: { rows, failed, loading }, current, onOpen, find }: { contacts: ReturnType<typeof useContacts>; current: string | null; onOpen: (id: string) => void; find: string }) {
  const demo = useDemo(), canEdit = useCanEdit(), { accounts } = useAccount(), drop = useDropLead();
  const s = find.trim().toLowerCase();
  const show = s ? rows.filter((r) => [r.email, r.phone, r.chat?.name, r.chat?.username].some((x) => x?.toLowerCase().includes(s))) : rows;
  if (loading) return <div role="status" aria-label="Loading" className="space-y-3 py-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-soft" />)}</div>;
  return (
    <>
      {failed && <ErrorNote bare what="all your contacts" error={failed.error} retrying={failed.isFetching} onRetry={() => failed.refetch()} />}
      {!show.length && !failed && <div className="py-8 text-center"><p className="text-lead font-medium text-ink">{s ? "Nobody found" : "No contacts yet"}</p><p className="mx-auto mt-1 max-w-[34ch] text-ui text-muted-foreground">{s ? "Try a name, a phone number or an email" : "People who leave a phone or email in a chat or in your Link in bio show up here"}</p></div>}
      <ul className="divide-y divide-line lg:divide-y-0">
        {show.map((r) => {
          const on = !!r.chat && r.chat.user_id === current, name = r.chat ? who(r.chat) : r.email || r.phone || "Contact";
          return (
            <li key={r.key} className={cn("relative flex items-center gap-3 py-4 lg:rounded-xl lg:px-3 lg:py-3.5", on ? "lg:bg-brand-soft" : r.chat && "lg:hover:bg-soft/60")}>
              {r.page ? <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink lg:size-11"><Globe className="size-5" strokeWidth={1.75} /></span> : <Avatar src={img(r.chat?.picture)} name={name} size={48} className="bg-brand-soft text-caption text-brand-ink ring-0 lg:size-11!" />}
              <div className="min-w-0 flex-1">
                {r.chat ? <button type="button" aria-current={on || undefined} onClick={() => onOpen(r.chat!.user_id)} className="block max-w-full truncate text-left text-lead font-medium text-ink outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:shadow-[0_0_0_2px_var(--ring)]">{name}</button> : null}
                {[r.phone, r.email].filter((x): x is string => !!x).map((x) => <a key={x} href={(x.includes("@") ? "mailto:" : "tel:") + x} className={cn("hit relative z-10 block w-fit max-w-full truncate text-brand-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring", r.chat ? "text-ui" : "text-lead font-medium")}>{x}</a>)}
                <p className="text-ui text-muted-foreground">{r.page ? "From your Link in bio" : "In a chat"}, {day(r.at)}</p>
              </div>
              {canEdit && !demo && r.id != null && <button type="button" aria-label={`Delete the contact ${name}`} disabled={drop.isPending} className={cn(btn.icon, "relative z-10 -mr-2")} onClick={async () => { if (await confirmAsk({ title: "Delete this contact?", body: `${[r.phone, r.email].filter(Boolean).join(", ")} is removed from Flowingo. Do this when somebody asks for it`, confirm: "Delete" })) drop.mutate(r.id!); }}><Trash2 /></button>}
            </li>
          );
        })}
      </ul>
      {!demo && rows.length > 0 && (
        <div className="border-t border-line pt-4 lg:mt-2">
          <a href="/api/automation/leads.csv" download className={cn(btn.secondary, "w-full")}><Download />Download as a spreadsheet</a>
          {accounts.length > 1 && <p className="mt-2 text-center text-caption text-muted-foreground">The file holds the contacts of all your accounts</p>}
        </div>
      )}
    </>
  );
}
