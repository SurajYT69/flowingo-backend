"use client";
/* Before any page draws: do we know who this is and which accounts they have?
   A failed answer is not "no accounts". It says so and offers Try again, instead of asking a connected customer to connect. */
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { MailQuestion } from "lucide-react";
import { ApiError } from "@/lib/api";
import { signOut } from "@/lib/session";
import { setAccount, useAccounts, useDemo, useMe, useSelectedIg } from "@/lib/v2";
import { btn, Empty, ErrorNote } from "@/components/ui/kit";
import { PageHeader } from "@/components/ui/page-header";
import { ALL_NAV_ITEMS } from "./nav";

export function PageSkeleton({ titled }: { titled?: boolean }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      {!titled && <div className="h-9 w-44 rounded-lg bg-soft" />}
      <div className="h-40 rounded-2xl bg-soft" />
      <div className="h-24 rounded-2xl bg-soft" />
      <div className="h-24 rounded-2xl bg-soft" />
    </div>
  );
}

export function Gate({ children }: { children: React.ReactNode }) {
  const demo = useDemo(), me = useMe(), accounts = useAccounts(), picked = useSelectedIg(), path = usePathname();
  // A to-do can belong to another account than the one on screen: its link says which (?ig=), and the app switches to it.
  useEffect(() => {
    const ig = new URLSearchParams(location.search).get("ig");
    if (ig && ig !== picked && accounts.data?.some((a) => a.ig_user_id === ig)) setAccount(ig);
    // Only when a page opens: afterwards the customer may switch accounts freely.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, accounts.data]);
  if (demo || path.startsWith("/more")) return children; // More holds the way out: settings, sample data, sign out
  const no = [me.error, accounts.error].find((e) => e instanceof ApiError && e.status === 403);
  if (no) {
    return (
      <Empty title="This Google account has no invite yet" icon={MailQuestion} action={<button type="button" className={btn.primary} onClick={signOut}>Sign in with another account</button>}>
        {(no as Error).message || "Ask the owner of the team to invite you, then sign in again."}
      </Empty>
    );
  }
  // The page itself cannot draw its title yet, so say here where they are.
  const title = <PageHeader title={path === "/" ? "Today" : ALL_NAV_ITEMS.find((i) => i.match(path))?.label || "Flowingo"} />;
  // Settings tells the same itself, beside the team and the way to sign out.
  if (accounts.isError && !accounts.data && path.startsWith("/settings")) return children;
  if (accounts.isError && !accounts.data) return <>{title}<ErrorNote what="your Instagram accounts" error={accounts.error} retrying={accounts.isFetching} onRetry={() => { me.refetch(); return accounts.refetch(); }} /></>;
  if (!accounts.data) return <>{title}<PageSkeleton titled /></>;
  return children;
}
