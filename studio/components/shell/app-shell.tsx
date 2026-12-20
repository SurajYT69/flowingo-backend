"use client";
import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { MobileBar } from "./mobile-bar";
import { CommandPalette } from "./palette";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toast";
import { Asker } from "@/components/app/ask";

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const bare = path.startsWith("/report") || path.startsWith("/login") || path.startsWith("/review"); // printable report, login and the public client review page have no app chrome
  const open = path.startsWith("/login") || path.startsWith("/review"); // no signed-in user here: skip the palette's data
  return (
    <Providers>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
        {bare ? <main id="main">{children}</main> : (
          <div className="grid min-h-dvh grid-cols-1 md:grid-cols-[232px_1fr]">
            <Sidebar />
            <main id="main" className="relative min-w-0">
              <MobileBar />
              <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[280px] glow" />
              <div className="relative mx-auto w-full max-w-[1280px] px-5 pb-28 pt-8 md:px-10 md:pt-10">{children}</div>
            </main>
          </div>
        )}
        {!open && <CommandPalette />}
        <Toaster />
        <Asker />
      </MotionConfig>
    </Providers>
  );
}
