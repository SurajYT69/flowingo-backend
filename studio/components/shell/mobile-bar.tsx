"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Menu, Search, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NAV } from "./nav";
import { setPalette } from "./palette";
import { cn } from "@/lib/utils";

export function MobileBar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#FAFAFA]/85 backdrop-blur-md md:hidden print:hidden">
      <div className="flex h-14 items-center justify-between px-3 pl-5">
        <Link href="/" aria-label="Flowingo home" onClick={() => setOpen(false)}><Logo className="h-5 w-auto" /></Link>
        <div className="flex">
          <button type="button" className="grid size-11 place-items-center rounded-md" aria-label="Jump to" onClick={() => setPalette(true)}><Search className="size-5" /></button>
          <button type="button" className="grid size-11 place-items-center rounded-md" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-line px-3" aria-label="Main">
            <ul className="py-2">
              {NAV.flatMap((g) => g.items).map((it) => (
                <li key={it.href}>
                  <Link href={it.href} onClick={() => setOpen(false)} aria-current={it.match(path) ? "page" : undefined}
                    className={cn("flex h-11 items-center gap-3 rounded-md px-3 text-[15px]", it.match(path) ? "bg-white font-medium text-ink shadow-xs" : "text-ink-2")}>
                    <it.icon className="size-4" aria-hidden />{it.label}
                  </Link>
                </li>
              ))}
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
