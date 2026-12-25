"use client";
/* Results, Profile check: your own account. Without a connected account any business account can still be checked by its name. */
import { ClipboardCheck } from "lucide-react";
import { NotConnected } from "@/components/app/connect";
import { ProfileCheck } from "@/components/app/profile-check/check";
import { CheckedBefore, CheckForm } from "@/components/app/profile-check/new-check";
import { ResultsTabs } from "@/components/shell/section-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { useAccount, useCanEdit, useDemo } from "@/lib/v2";

export function OwnCheck() {
  const demo = useDemo(), { account } = useAccount(), canEdit = useCanEdit();
  if (demo) return <ProfileCheck key="demo" u="chaiandcode" own results />;
  if (account) return <ProfileCheck key={account.username} u={account.username} ig={account.ig_user_id} own results />;
  return (
    <div>
      <PageHeader title="Results" className="md:min-h-11" /><ResultsTabs />
      <NotConnected title="Connect Instagram to check your profile" icon={ClipboardCheck}>You get a score and a short list of what to fix, most useful first</NotConnected>
      {canEdit && <section aria-labelledby="any" className="mt-7"><h2 id="any" className="mb-3 text-title font-semibold tracking-[-0.015em] text-ink">Or check an account by its name</h2><CheckForm /></section>}
      <CheckedBefore quiet />
    </div>
  );
}
