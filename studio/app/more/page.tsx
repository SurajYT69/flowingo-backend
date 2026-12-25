"use client";
/* The phone's fifth place: everything that is not daily. On a laptop all of this stands in the side menu. */
import Link from "next/link";
import { ChevronRight, FlaskConical, LogOut, Search } from "lucide-react";
import { OTHER, SETTINGS } from "@/components/shell/nav";
import { setPalette } from "@/components/shell/palette";
import { PageHeader } from "@/components/ui/page-header";
import { monthWord, useClients } from "@/lib/clients";
import { compact } from "@/lib/format";
import { useBio } from "@/lib/pages";
import { signOut } from "@/lib/session";
import { setDemo, useAccount, useDemo, useHasClients, useMe } from "@/lib/v2";

const row = "flex min-h-17 w-full items-center gap-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring";
const Words = ({ title, sub }: { title: string; sub?: string }) => <span className="min-w-0 flex-1"><span className="block text-lead font-medium text-ink">{title}</span>{sub && <span className="block truncate text-ui text-muted-foreground">{sub}</span>}</span>;

export default function More() {
  const clients = useHasClients(), demo = useDemo(), me = useMe(), { account } = useAccount();
  const list = useClients(clients && !demo).data, visits = useBio(account?.ig_user_id, 30, !demo).data?.stats?.views;
  const unsent = list?.clients.filter((c) => c.report.state !== "sent").length;
  // A number that is worth a tap replaces the plain description. Nothing to say: the description stays.
  const now: Record<string, string | undefined> = {
    clients: list && unsent ? `${unsent} ${monthWord(list.month)} ${unsent === 1 ? "report" : "reports"} to send` : undefined,
    bio: visits ? `${compact(visits)} ${visits === 1 ? "visit" : "visits"} in 30 days` : undefined,
  };
  return (
    <div>
      <PageHeader title="More" />
      <ul className="card-surface divide-y divide-line px-4">
        {OTHER.filter((i) => clients || !i.clients).map((it) => (
          <li key={it.key}><Link href={it.href} className={row}><it.icon className="size-6 text-brand" strokeWidth={1.75} aria-hidden /><Words title={it.label} sub={now[it.key] || it.about} /><ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link></li>
        ))}
      </ul>
      <ul className="card-surface mt-4 divide-y divide-line px-4">
        <li><Link href={SETTINGS.href} className={row}><SETTINGS.icon className="size-6 text-muted-foreground" strokeWidth={1.75} aria-hidden /><Words title={SETTINGS.label} sub={SETTINGS.about} /><ChevronRight className="size-5 text-muted-foreground" aria-hidden /></Link></li>
        <li><button type="button" className={row} onClick={() => setPalette(true)}><Search className="size-6 text-muted-foreground" strokeWidth={1.75} aria-hidden /><Words title="Search" sub="A creator, a list or a page" /></button></li>
        <li><button type="button" className={row} onClick={() => setDemo(!demo)}><FlaskConical className="size-6 text-muted-foreground" strokeWidth={1.75} aria-hidden /><Words title={demo ? "Show my own numbers" : "Sample data"} sub={demo ? "Sample data is on" : "Look around with invented numbers"} /></button></li>
        <li><button type="button" className={row} onClick={signOut}><LogOut className="size-6 text-muted-foreground" strokeWidth={1.75} aria-hidden /><Words title="Sign out" sub={me.data?.user?.email} /></button></li>
      </ul>
    </div>
  );
}
