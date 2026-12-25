"use client";
/* The profile check of any account: /audits/?u=name shows one, /audits/?new=1 asks for a name. Without either, people land where their checks are. */
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ProfileCheck } from "@/components/app/profile-check/check";
import { Back, CheckedBefore, CheckForm } from "@/components/app/profile-check/new-check";
import { PageSkeleton } from "@/components/shell/gate";
import { PageHeader } from "@/components/ui/page-header";
import { useAccount, useCanEdit, useHasClients, useMe } from "@/lib/v2";

export function AuditsView() {
  const q = useSearchParams(), u = (q.get("u") || "").replace(/^@/, "").toLowerCase();
  const { accounts } = useAccount(), clients = useHasClients(), ig = accounts.find((a) => a.username === u)?.ig_user_id;
  if (u) return <ProfileCheck key={u} u={u} ig={ig} own={!!ig && !clients} />; // a brand with one account: the connected one is their own
  return q.get("new") === "1" ? <AnyAccount /> : <Elsewhere />;
}

function Elsewhere() {
  const router = useRouter(), me = useMe(), clients = useHasClients(), known = !me.isLoading;
  useEffect(() => { if (known) router.replace(clients ? "/clients/" : "/profile-check/"); }, [known, clients, router]);
  return <PageSkeleton />;
}

function AnyAccount() {
  const clients = useHasClients(), canEdit = useCanEdit();
  return (
    <div>
      <Back to={clients ? ["/clients/", "Clients"] : ["/profile-check/", "Profile check"]} />
      {canEdit ? <><PageHeader title="Check an account" sub="A score and what to fix, before you pitch to a new client or to learn from others" /><CheckForm /></>
        : <PageHeader title="Checks of other accounts" sub="You can read them. Someone in your team who can write starts a new one" />}
      <CheckedBefore />
    </div>
  );
}
