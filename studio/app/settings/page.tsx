"use client";
/* Settings: the accounts and if they work, the team, and how you use Flowingo. Everything else is one tap further. */
import { useEffect, useState } from "react";
import { connectReturn } from "@/components/app/home/connect-help";
import { useWide } from "@/components/app/home/use-wide";
import { Accounts } from "@/components/app/settings/accounts";
import { Privacy, You } from "@/components/app/settings/privacy";
import { Team } from "@/components/app/settings/team";
import { Use } from "@/components/app/settings/use";
import { MobileBack } from "@/components/shell/mobile-bar";
import { PageHeader } from "@/components/ui/page-header";
import { setAccount, setDemo, useAccounts } from "@/lib/v2";

export default function Settings() {
  const wide = useWide(), accounts = useAccounts();
  const [back] = useState(connectReturn); // read once, then taken out of the address
  const fresh = !accounts.isPlaceholderData && back.names.length === 1 && accounts.data?.find((a) => a.username === back.names[0])?.ig_user_id;
  useEffect(() => {
    if (back.error || back.names.length) window.history.replaceState(null, "", "/settings/");
    if (back.names.length) setDemo(false); // whoever connects an account wants to see their own numbers now
  }, [back]);
  useEffect(() => { if (fresh) setAccount(fresh); }, [fresh]);
  return (
    <div>
      <MobileBack href="/more/" label="Settings" />
      <PageHeader title="Settings" className="max-md:sr-only" />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-6"><Accounts back={back} /><Team />{wide && <You />}</div>
        <div className="space-y-6"><Use /><Privacy /></div>
      </div>
    </div>
  );
}
