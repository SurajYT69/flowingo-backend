"use client";
import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { MobileBar } from "./mobile-bar";
import { TopBar } from "./topbar";
import { CommandPalette } from "./palette";
import { ShortcutsDialog } from "./shortcuts";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toast";
import { Asker } from "@/components/app/ask";

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const open = ["/login", "/review", "/client-report", "/creator-brief"].some((p) => path.startsWith(p)); // no signed-in user here: skip the palette's data
  const bare = open || path === "/report" || path.startsWith("/report/"); // printable report, login and the public client review page have no app chrome
  return (
    <Providers>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
        {bare ? <main id="main">{children}</main> : (
          <div className="grid min-h-dvh grid-cols-1 md:grid-cols-[auto_1fr]">
            <Sidebar />
            <div className="flex min-w-0 flex-col">
              <TopBar />
              <main id="main" className="relative min-w-0 flex-1">
                <div key={path} data-enter className="relative mx-auto w-full max-w-[1280px] px-4 pb-[calc(88px+env(safe-area-inset-bottom))] pt-6 md:px-8 md:pb-12 md:pt-8">
                  {children}
                </div>
              </main>
            </div>
            <MobileBar />
          </div>
        )}
        {!open && <CommandPalette />}
        {!open && <ShortcutsDialog />}
        <Toaster />
        <Asker />
      </MotionConfig>
    </Providers>
  );
}
