"use client";
import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { FlaskConical } from "lucide-react";
import { Sidebar } from "./sidebar";
import { MobileBar, MobileTop } from "./mobile-bar";
import { CommandPalette } from "./palette";
import { ShortcutsDialog } from "./shortcuts";
import { Gate, PageSkeleton } from "./gate";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toast";
import { Asker } from "@/components/app/ask";
import { ConnectAdvice } from "@/components/app/home/connect-help";
import { setDemo, useDemo } from "@/lib/v2";

function SampleNote() {
  if (!useDemo()) return null;
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-center gap-x-3 border-b border-warn/25 bg-warn/10 px-4 text-ui text-warn print:hidden">
      <span className="flex items-center gap-2"><FlaskConical className="size-4.5" aria-hidden />This is sample data</span>
      <button type="button" onClick={() => setDemo(false)} className="h-11 font-medium underline underline-offset-4 outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">Show my own</button>
    </div>
  );
}

const never = () => () => {};
/** The built page knows nothing about this browser (account, sample data, folded menu). Draw the frame first and the app one moment later, so the two never disagree. */
const useHydrated = () => useSyncExternalStore(never, () => true, () => false);

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const open = ["/login", "/review", "/client-report", "/creator-brief"].some((p) => path.startsWith(p)); // no signed-in user here: skip the palette's data
  const ready = useHydrated();
  const bare = open || path === "/report" || path.startsWith("/report/"); // printable report, login and the public client pages have no app chrome
  return (
    <Providers>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-ink focus:px-4 focus:py-3 focus:text-white">Skip to content</a>
        {bare ? <main id="main">{children}</main> : !ready ? (
          <div className="flex min-h-dvh"><div className="hidden w-23 shrink-0 border-r border-line bg-card/55 md:block lg:w-62" /><main id="main" className="mx-auto w-full max-w-[1280px] px-4 pt-16 md:px-6 md:pt-9 lg:px-10"><PageSkeleton /></main></div>
        ) : (
          <div className="flex min-h-dvh">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <SampleNote />
              <MobileTop />
              <main id="main" className="relative min-w-0 flex-1">
                {/* pb leaves room for the bottom bar and the floating button on phones */}
                <div key={path} data-enter className="relative mx-auto w-full max-w-[1280px] px-4 pb-[calc(168px+env(safe-area-inset-bottom))] pt-1 md:px-6 md:pb-14 md:pt-7 lg:px-10 lg:pt-9">
                  <Gate>{children}</Gate>
                </div>
              </main>
            </div>
            <MobileBar />
          </div>
        )}
        {!open && ready && <CommandPalette />}
        {!open && ready && <ShortcutsDialog />}
        {!open && ready && <ConnectAdvice />}
        <Toaster />
        <Asker />
      </MotionConfig>
    </Providers>
  );
}
