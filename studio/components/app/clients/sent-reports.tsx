"use client";
/* Every report of this account that has a link, newest first, with its state in words. */
import { useState } from "react";
import { Copy, Download, ExternalLink, Link2, Link2Off, MoreHorizontal, Trash2 } from "lucide-react";
import { confirmAsk } from "@/components/app/ask";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { dayWord, longDate, monthName, openedWord, sentDay, type SavedReport, type useReportMutations } from "@/lib/clients";
import { copyLink } from "@/lib/pages";

/** "20 January", the day and its month stay on one line. */
export const short = (d: string) => longDate(d).replace(/ \d{4}$/, "").replace(" ", "\u00a0");
export const linkState = (x: SavedReport) => (x.state === "live" ? `The link works until ${short(x.expires_at)}` : x.state === "off" ? "You turned the link off" : `The link stopped on ${short(x.expires_at)}`);
export const sentLine = (x: SavedReport) => `Sent ${sentDay(x.created_at)}, ${openedWord(x.opens)}${x.opens && x.last_open_at ? `, last ${dayWord(x.last_open_at)}` : ""}`;

/** Turning a link off asks first: the client sees it at once. */
export async function turnOff(x: SavedReport, m: ReturnType<typeof useReportMutations>) {
  if (await confirmAsk({ title: `Turn off the ${monthName(x.month)} link?`, body: "Whoever has it reads that the report is no longer available. You can make a new link later.", confirm: "Turn off" })) m.revoke.mutate(x.id);
}

export function SentReports({ open, onClose, list, m, pdf, canEdit, demo }: { open: boolean; onClose: () => void; list: SavedReport[]; m: ReturnType<typeof useReportMutations>; pdf: (id: number) => Promise<unknown>; canEdit: boolean; demo: boolean }) {
  const [busy, setBusy] = useState<number | null>(null);
  const no = () => toast("This is sample data, so nothing changes");
  return (
    <Sheet open={open} onClose={onClose} title="Reports you sent" sub="Each link shows the numbers as they were on the day you made it">
      <ul className="-mt-2 divide-y divide-line">
        {list.map((x) => (
          <li key={x.id} className="flex items-start gap-2 py-3.5">
            <span className="min-w-0 flex-1">
              <span className="block text-lead font-medium text-ink">{monthName(x.month)}</span>
              <span className="block text-ui text-muted-foreground">{sentLine(x)}</span>
              <span className={x.state === "live" ? "block text-ui text-up" : "block text-ui text-muted-foreground"}>{linkState(x)}</span>
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger className={btn.icon} aria-label={`What to do with the ${monthName(x.month)} report`}><MoreHorizontal /></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-66">
                {x.url && <DropdownMenuItem onClick={() => (demo ? no() : copyLink(x.url!))}><Copy />Copy link</DropdownMenuItem>}
                {x.url && <DropdownMenuItem onClick={() => (demo ? no() : window.open(x.url!, "_blank", "noreferrer"))}><ExternalLink />Open it, counts as opened</DropdownMenuItem>}
                {!x.url && canEdit && <DropdownMenuItem onClick={() => (demo ? no() : m.renew.mutate({ id: x.id, days: 30 }))}><Link2 />Make a new link, 30 days</DropdownMenuItem>}
                <DropdownMenuItem disabled={busy != null} closeOnClick={false} onClick={async () => { if (demo) return no(); setBusy(x.id); await pdf(x.id); setBusy(null); }}><Download />{busy === x.id ? "Making the PDF" : "Download PDF"}</DropdownMenuItem>
                {canEdit && <DropdownMenuSeparator />}
                {canEdit && x.state === "live" && <DropdownMenuItem onClick={() => (demo ? no() : turnOff(x, m))}><Link2Off />Turn the link off</DropdownMenuItem>}
                {canEdit && <DropdownMenuItem variant="destructive" onClick={async () => { if (demo) return no(); if (await confirmAsk({ title: `Delete the ${monthName(x.month)} report?`, body: "The link stops working and the saved copy is gone. Your Instagram numbers stay." })) m.remove.mutate(x.id); }}><Trash2 />Delete</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
