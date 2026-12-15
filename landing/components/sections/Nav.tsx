"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import clsx from "clsx";
import { LogoDraw } from "@/components/brand/LogoDraw";

const LINKS = [
  { label: "Who it's for", href: "#audience" },
  { label: "How it works", href: "#how" },
  { label: "FAQ", href: "#faq" },
];

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the sheet if the viewport grows past the desktop breakpoint.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Lock page scroll while the sheet is open.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, [open]);

  // While open: Escape closes, Tab cycles between the toggle and the sheet's links.
  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    const toggle = toggleRef.current;
    if (!sheet || !toggle) return;
    const items = () => [toggle, ...Array.from(sheet.querySelectorAll<HTMLElement>(FOCUSABLE))];
    items()[1]?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.focus();
        return;
      }
      if (e.key !== "Tab") return;
      const list = items();
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !list.includes(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const solid = scrolled || open;
  const close = () => setOpen(false);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-[calc(env(safe-area-inset-top)+12px)] focus:z-[60] focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:font-bold focus:text-white"
      >
        Skip to content
      </a>

      <header
        className={clsx(
          "sticky top-0 z-50 border-b pt-[env(safe-area-inset-top)] [transition:background-color_200ms_ease,border-color_200ms_ease]",
          solid
            ? "border-line bg-lilac/90 backdrop-blur-[10px]"
            : "border-transparent bg-transparent",
        )}
      >
        <nav aria-label="Main" className="container-x flex h-[68px] items-center justify-between gap-6">
          <a href="#main" aria-label="Flowingo home" className="flex min-h-11 items-center" onClick={close}>
            <LogoDraw className="h-7 w-auto" />
          </a>

          <ul className="hidden items-center gap-7 min-[900px]:flex">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  className="text-[15px] font-medium text-muted transition-colors duration-200 [@media(hover:hover)_and_(pointer:fine)]:hover:text-ink"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2">
            <a href="#waitlist" className="btn btn-primary hidden min-[900px]:inline-flex">
              Join waitlist
            </a>
            <button
              ref={toggleRef}
              type="button"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((v) => !v)}
              className="grid size-11 place-items-center rounded-full text-ink active:scale-[0.97] [transition:transform_160ms_var(--ease-out)] min-[900px]:hidden"
            >
              {open ? <X size={24} strokeWidth={2} /> : <Menu size={24} strokeWidth={2} />}
            </button>
          </div>
        </nav>
      </header>

      {/* Scrim */}
      <div
        aria-hidden
        onClick={close}
        className={clsx(
          "fixed inset-0 z-30 bg-ink/30 min-[900px]:hidden",
          open
            ? "opacity-100 [transition:opacity_400ms_var(--ease-drawer)]"
            : "pointer-events-none opacity-0 [transition:opacity_250ms_var(--ease-out)]",
        )}
      />

      {/* Top sheet: sits under the header (z-40 < z-50) and slides down from above. */}
      <div
        id="mobile-menu"
        ref={sheetRef}
        className={clsx(
          "fixed inset-x-0 top-0 z-40 rounded-b-[24px] bg-lilac pb-8 pt-[calc(env(safe-area-inset-top)+68px)] shadow-[var(--shadow-pop)] min-[900px]:hidden motion-reduce:!transition-none",
          open
            ? "visible translate-y-0 [transition:transform_400ms_var(--ease-drawer),visibility_0s]"
            : "invisible -translate-y-full [transition:transform_250ms_var(--ease-out),visibility_0s_250ms]",
        )}
      >
        <ul className="container-x flex flex-col pt-4">
          {LINKS.map((l) => (
            <li key={l.label}>
              <a
                href={l.href}
                onClick={close}
                className="flex min-h-14 items-center font-display text-[28px] font-bold leading-tight text-ink"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="container-x pt-6">
          <a href="#waitlist" onClick={close} className="btn btn-primary w-full">
            Join the waitlist
          </a>
        </div>
      </div>
    </>
  );
}
