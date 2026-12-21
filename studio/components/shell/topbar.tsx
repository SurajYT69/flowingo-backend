"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  Keyboard,
  LogOut,
  Plus,
  Search,
  Shield,
  Square,
  X,
} from "lucide-react";
import { IgAvatar } from "./account-bar";
import { pageTitleForPath } from "./nav";
import { setPalette } from "./palette";
import { setShortcutsOpen } from "./shortcuts";
import { setAccount, setDemo, useAccount, useAttention, useDemo, useMe } from "@/lib/v2";
import { demoAttention } from "@/lib/demo";
import type { AttentionItem } from "@/lib/types";
import { Popover } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { btn } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

function SeverityShape({ severity }: { severity: AttentionItem["severity"] }) {
  if (severity === "bad") {
    return (
      <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-md bg-down/15 text-down">
        <Square className="size-3.5 fill-current" />
      </span>
    );
  }
  return (
    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-md bg-warn/15 text-warn">
      <AlertTriangle className="size-3.5" />
    </span>
  );
}

export function TopBar() {
  const path = usePathname();
  const router = useRouter();
  const demo = useDemo();
  const me = useMe();
  const { account, accounts } = useAccount();
  const attention = useAttention(!demo);
  const [acctOpenPath, setAcctOpenPath] = useState<string | null>(null);
  const acctOpen = acctOpenPath === path;

  const title = pageTitleForPath(path);
  const items = demo ? demoAttention.items : attention.data?.items || [];
  const badgeCount = items.reduce((sum, it) => sum + (it.count || 0), 0);
  const hasData = demo || (accounts.length > 0 && (account?.latest?.followers != null || account?.latest?.reach != null));

  const userName = me.data?.user?.name || "Owner";
  const userRole = me.data?.workspace?.role || me.data?.role || "owner";
  const wsName = me.data?.workspace?.name || "Workspace";

  const signOut = async () => {
    // fg_key is httponly: only the server can clear it.
    await fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
    document.cookie = "fg_at=; Path=/; Max-Age=0; SameSite=Lax";
    router.push("/login/");
  };

  return (
    <div className="sticky top-0 z-30 print:hidden">
      <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-card/95 px-4 backdrop-blur-md md:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href="/" className="shrink-0 md:hidden" aria-label="Flowingo home">
            <img src="/brand/flowingo-symbol-small.svg" alt="Flowingo" className="size-6" width={24} height={24} />
          </Link>
          {/* Phones: every page already has its own big heading right below, and the bar is full. */}
          <span className="hidden truncate md:inline font-display text-title font-semibold tracking-[-0.02em] text-ink">{title}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Account switcher */}
          <DropdownMenu open={acctOpen} onOpenChange={(v) => setAcctOpenPath(v ? path : null)}>
            <DropdownMenuTrigger
              aria-label="Switch Instagram account"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line-strong bg-card pl-1.5 pr-2.5 text-ui font-medium text-ink transition-colors hover:bg-soft md:h-9 md:min-h-0"
            >
              <IgAvatar src={demo ? null : account?.picture} name={demo ? "chaiandcode" : account?.username} />
              <span className="max-w-[110px] truncate sm:max-w-[160px]">
                {demo ? "@chaiandcode" : account ? `@${account.username}` : "No account"}
              </span>
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 p-1.5">
              <div className="px-2 pb-1 pt-1 text-caption text-muted-foreground">Connected accounts</div>
              {accounts.map((a) => (
                <DropdownMenuItem
                  key={a.ig_user_id}
                  onClick={() => {
                    setAccount(a.ig_user_id);
                    setDemo(false);
                    setAcctOpenPath(null);
                  }}
                  className="flex items-center gap-2.5 rounded-lg px-2 py-2"
                >
                  <IgAvatar src={a.picture} name={a.username} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">@{a.username}</span>
                    <span className="block text-caption text-muted-foreground tnum">
                      {a.latest?.followers != null ? `${a.latest.followers.toLocaleString("en-IN")} followers` : a.status}
                    </span>
                  </span>
                  {!demo && account?.ig_user_id === a.ig_user_id && <Check className="size-4 text-brand" />}
                </DropdownMenuItem>
              ))}
              {!accounts.length && (
                <div className="px-2 py-2 text-caption text-muted-foreground">No accounts connected yet.</div>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { setAcctOpenPath(null); router.push("/settings/"); }} className="gap-2 rounded-lg px-2 py-2">
                <Plus className="size-4" />
                Connect another account
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Ctrl+K command palette */}
          <button
            type="button"
            onClick={() => setPalette(true)}
            aria-label="Open command palette (Ctrl+K)"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-md border border-line-strong bg-card px-2.5 text-ui text-muted-foreground transition-colors hover:bg-soft hover:text-ink md:h-9 md:min-h-0 md:min-w-0"
          >
            <Search className="size-4" aria-hidden />
            <span className="hidden lg:inline">Search</span>
            <kbd className="hidden rounded border border-line bg-soft px-1.5 font-mono text-micro leading-[18px] text-muted-foreground md:inline">
              Ctrl K
            </kbd>
          </button>

          {/* Attention Bell */}
          <Popover
            align="end"
            className="w-[340px] max-w-[calc(100vw-24px)] p-0"
            trigger={
              <button
                type="button"
                aria-label={badgeCount ? `Attention: ${badgeCount} items` : "Attention"}
                className="relative inline-grid min-h-[44px] min-w-[44px] place-items-center rounded-md border border-line-strong bg-card text-ink-2 transition-colors hover:bg-soft hover:text-ink md:size-9 md:min-h-0 md:min-w-0"
              >
                <Bell className="size-4" />
                {badgeCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-warn px-1 font-mono text-micro font-semibold text-white tnum">
                    {badgeCount}
                  </span>
                )}
              </button>
            }
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="text-ui font-medium text-ink">Needs you</span>
              {badgeCount > 0 && <span className="font-mono text-caption text-muted-foreground tnum">{badgeCount}</span>}
            </div>
            {items.length > 0 ? (
              <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
                {items.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 px-4 py-3">
                    <SeverityShape severity={it.severity} />
                    <div className="min-w-0 flex-1">
                      <div className="text-ui font-medium leading-snug text-ink">{it.title}</div>
                      <div className="text-caption text-muted-foreground tnum">{it.count} {it.count === 1 ? "item" : "items"}</div>
                    </div>
                    <Link href={it.action.href} className={cn(btn.secondary, btn.sm, "shrink-0")}>
                      {it.action.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : hasData ? (
              <div className="flex items-center gap-2.5 px-4 py-5 text-ui text-ink-2">
                <CheckCircle2 className="size-4 shrink-0 text-ink-2" />
                <span>All clear</span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-4 py-4 text-ui text-muted-foreground">
                <span>No account data yet</span>
                <Link href="/settings/" className={cn(btn.secondary, btn.sm)}>Connect</Link>
              </div>
            )}
          </Popover>

          {/* Avatar menu */}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Account menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-line bg-card p-0.5 transition-colors hover:bg-soft md:size-9 md:min-h-0 md:min-w-0"
            >
              {me.data?.user?.avatar ? (
                <img src={me.data.user.avatar} alt={userName} className="size-7 rounded-full object-cover" />
              ) : (
                <span className="grid size-7 place-items-center rounded-full bg-soft text-caption font-medium text-ink">
                  {userName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 p-1.5">
              <div className="px-2 py-2">
                <div className="truncate text-ui font-medium text-ink">{userName}</div>
                <div className="truncate text-caption capitalize text-muted-foreground">{userRole}</div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push("/settings/")} className="justify-between rounded-lg px-2 py-2">
                <span className="truncate">{wsName}</span>
                <span className="text-caption text-muted-foreground">Settings</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setDemo(!demo)}
                className="justify-between rounded-lg px-2 py-2"
              >
                <span className="inline-flex items-center gap-2">
                  <FlaskConical className="size-4 text-muted-foreground" />
                  Sample data
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-micro font-medium", demo ? "bg-warn/15 text-warn" : "bg-soft text-muted-foreground")}>
                  {demo ? "On" : "Off"}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShortcutsOpen(true)} className="justify-between rounded-lg px-2 py-2">
                <span className="inline-flex items-center gap-2">
                  <Keyboard className="size-4 text-muted-foreground" />
                  Keyboard shortcuts
                </span>
                <kbd className="rounded border border-line bg-soft px-1.5 font-mono text-micro text-muted-foreground">?</kbd>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => { window.open("/ai-privacy", "_blank", "noopener,noreferrer"); }}
                className="gap-2 rounded-lg px-2 py-2"
              >
                <Shield className="size-4 text-muted-foreground" />
                Privacy and AI notice
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="gap-2 rounded-lg px-2 py-2 text-bad">
                <LogOut className="size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {demo && (
        <div className="flex h-8 items-center justify-center gap-3 border-b border-warn/25 bg-warn/10 px-4 text-caption font-medium text-warn">
          <span>Sample data.</span>
          <button
            type="button"
            onClick={() => setDemo(false)}
            className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-80"
          >
            Hide sample
            <X className="size-3" />
          </button>
        </div>
      )}
    </div>
  );
}
