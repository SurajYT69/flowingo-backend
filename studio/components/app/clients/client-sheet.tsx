"use client";
/* One client: where to go for them. Every row switches to that account first, so the next screen is theirs. */
import Link from "next/link";
import { CalendarDays, ChartColumn, ChevronRight, FileText, MessageCircle, ScanSearch } from "lucide-react";
import { RowWords, rowCls } from "./pieces";
import { IgAvatar } from "@/components/shell/account-bar";
import { Sheet } from "@/components/ui/sheet";
import { dayWord, monthWord, openedWord, sentDay, type Client } from "@/lib/clients";
import { setAccount } from "@/lib/v2";

/** "2 posts, since Tuesday" */
export const waitingWord = (c: Client) => (c.waiting_posts.count ? `${c.waiting_posts.count} ${c.waiting_posts.count === 1 ? "post" : "posts"}${c.waiting_posts.since ? `, since ${dayWord(c.waiting_posts.since)}` : ""}` : "None");
/** "71, up 7" */
export const scoreWord = (c: Client) => {
  if (!c.score) return "Not checked yet";
  const d = c.score.previous == null ? 0 : c.score.score - c.score.previous;
  return `${c.score.score}${d ? `, ${d > 0 ? "up" : "down"} ${Math.abs(d)}` : ""}`;
};
/** Sent, but the link ran out before anybody opened it: this client has not seen the report. */
export const unseen = (c: Client) => c.report.state === "sent" && c.report.url === null && !c.report.opens;
/** "sent 21 Dec, opened 4 times" */
export const sentWord = (c: Client) => `sent${c.report.sent_at ? ` ${sentDay(c.report.sent_at)}` : ""}, ${unseen(c) ? "never opened, the link has stopped" : openedWord(c.report.opens)}`;
export const reportHref = (c: Client, month: string) => `/reports/?ig=${c.ig}&month=${month}`;

export function ClientSheet({ c, month, demo, onClose }: { c: Client | null; month: string; demo: boolean; onClose: () => void }) {
  const go = () => { if (c && !demo) setAccount(c.ig); };
  const rows = c ? [
    { href: reportHref(c, month), icon: FileText, title: "Monthly report", sub: c.report.state === "sent" ? `${monthWord(month)}: ${sentWord(c)}` : `${monthWord(month)} report not sent` },
    { href: "/planner/", icon: CalendarDays, title: "Planner", sub: c.waiting_posts.count ? `${waitingWord(c).replace(",", c.waiting_posts.count === 1 ? " waits for an OK," : " wait for an OK,")}` : "No post waits for an OK" },
    { href: `/audits/?u=${encodeURIComponent(c.username)}`, icon: ScanSearch, title: "Profile check", sub: c.score ? `Score ${scoreWord(c)}, checked ${dayWord(c.score.at)}` : "See what stops people from following" },
    { href: "/analytics/", icon: ChartColumn, title: "Results", sub: "Who saw them, and what helped" },
    { href: "/automations/", icon: MessageCircle, title: "Messages", sub: "People who wrote, and auto-replies" },
  ] : [];
  return (
    <Sheet open={!!c} onClose={onClose} title={c && <span className="flex items-center gap-3"><IgAvatar src={c.picture} name={c.name || c.username} className="size-11" /><span className="min-w-0"><span className="block truncate">{c.name || c.username}</span><span className="block truncate text-ui font-normal tracking-normal text-muted-foreground">@{c.username}</span></span></span>}>
      <ul className="-mt-3 divide-y divide-line">
        {rows.map((x) => <li key={x.title}><Link href={x.href} onClick={go} className={rowCls}><x.icon className="size-5.5 shrink-0 text-brand" strokeWidth={1.75} aria-hidden /><RowWords title={x.title} sub={x.sub} /><ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}
      </ul>
    </Sheet>
  );
}
