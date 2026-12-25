"use client";
/* Whose account am I in? Always top left, on phone, tablet and laptop. Opens the list of connected accounts. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ChevronsUpDown, Plus } from "lucide-react";
import { IgAvatar } from "./account-bar";
import { useConnect } from "@/components/app/connect";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { setAccount, setDemo, useAccount, useAccounts, useAttention, useCanEdit, useDemo } from "@/lib/v2";
import { cn } from "@/lib/utils";

const people = (n?: number | null) => (n == null ? null : `${n.toLocaleString("en-IN")} ${n === 1 ? "follower" : "followers"}`);

export function AccountSwitch({ look }: { look: "card" | "line" | "rail" }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const demo = useDemo();
  const { account, accounts } = useAccount(), all = useAccounts();
  const waiting = useAttention(!demo).data?.waiting;
  const { start, busy } = useConnect(accounts.length ? "settings" : "home"), canEdit = useCanEdit(); // people who may only look cannot connect
  const name = demo ? "chaiandcode" : account?.username;
  // "No account yet" is a fact about the customer. Say it only when the list really came back empty.
  const none = all.data ? "No account yet" : "Your account";
  const under = demo ? "Sample data" : account ? people(account.latest?.followers) || "Connected" : all.data ? "Connect Instagram" : all.isError ? "Did not load" : " ";
  const pic = <IgAvatar src={demo ? null : account?.picture} name={name} className={look === "line" ? "size-8" : look === "card" ? "size-9" : "size-11"} />;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger aria-label={look === "rail" ? (name ? `Account ${name}. Switch account` : "Connect or switch account") : undefined}
        className={cn("text-left text-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
          look === "card" && "mb-3 flex h-15 w-full items-center gap-2.5 rounded-xl border border-line-strong bg-card px-3 hover:bg-soft",
          look === "line" && "-ml-1 flex h-11 min-w-0 items-center gap-2 rounded-lg pl-1 pr-2 hover:bg-soft",
          look === "rail" && "grid size-14 place-items-center rounded-2xl hover:bg-soft")}>
        {pic}
        {look === "line" && <><span className="min-w-0 truncate text-body font-medium">{name || none}</span><span className="sr-only">. Switch account</span><ChevronDown className="size-4.5 shrink-0 text-muted-foreground" aria-hidden /></>}
        {look === "card" && <><span className="min-w-0 flex-1"><span className="block truncate text-body font-medium leading-5">{name || none}</span><span className="block truncate text-caption text-muted-foreground tnum">{under}</span></span><span className="sr-only">. Switch account</span><ChevronsUpDown className="size-4.5 shrink-0 text-muted-foreground" aria-hidden /></>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {accounts.map((a) => {
          const on = !demo && account?.ig_user_id === a.ig_user_id, n = waiting?.[a.ig_user_id];
          return (
            <DropdownMenuItem key={a.ig_user_id} onClick={() => { setAccount(a.ig_user_id); setDemo(false); }} className="min-h-14">
              <IgAvatar src={a.picture} name={a.username} className="size-9" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-ink">{a.username}</span>
                <span className="block truncate text-caption text-muted-foreground tnum">{a.status !== "active" ? "Needs connecting again" : n ? `${n} waiting for an answer` : people(a.latest?.followers) || "Connected"}</span>
              </span>
              {on && <Check className="size-5 text-brand" />}
            </DropdownMenuItem>
          );
        })}
        {!!accounts.length && <DropdownMenuSeparator />}
        {(all.data || demo) && canEdit && <DropdownMenuItem disabled={busy} closeOnClick={!!accounts.length} onClick={start}><Plus />{busy ? "Opening Facebook" : accounts.length ? "Connect another account" : "Connect Instagram"}</DropdownMenuItem>}
        {demo
          ? <DropdownMenuItem onClick={() => setDemo(false)}>Stop showing sample data</DropdownMenuItem>
          : (accounts.length > 0 || all.isError || !canEdit) && <DropdownMenuItem onClick={() => router.push("/settings/")}>Accounts and team</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
