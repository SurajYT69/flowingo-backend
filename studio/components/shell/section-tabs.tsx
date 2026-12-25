"use client";
/* The tabs of Results and Creators. Each tab is a page with its own address, so old links and the back button keep working. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const at = (...roots: string[]) => (p: string) => roots.some((r) => p === r || p.startsWith(r + "/"));
const RESULTS = [
  { href: "/analytics/", label: "Overview", match: at("/analytics") },
  { href: "/competitors/", label: "Competitors", match: at("/competitors") },
  { href: "/profile-check/", label: "Profile check", match: at("/profile-check") },
];
const CREATORS = [
  { href: "/discover/", label: "Find", match: at("/discover") },
  { href: "/lists/", label: "Saved", match: at("/lists", "/pipeline") },
  { href: "/campaigns/", label: "Campaigns", match: at("/campaigns") },
];

function SectionTabs({ items, label }: { items: typeof RESULTS; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="no-scrollbar -mt-5 mb-5 flex gap-6 overflow-x-auto shadow-[inset_0_-1px_0_var(--line)] md:-mt-4 md:mb-6">
      {items.map((t) => {
        const on = t.match(path);
        return (
          // The touch area reaches into the gap on the right: a short word like "Find" is only 31 px wide.
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className="group -mr-3.5 shrink-0 pr-3.5 outline-none">
            <span className={cn("flex h-12 items-center whitespace-nowrap text-body transition-colors group-focus-visible:text-ink group-focus-visible:underline", on ? "font-medium text-ink shadow-[inset_0_-2px_0_var(--ink)]" : "text-muted-foreground group-hover:text-ink")}>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
export const ResultsTabs = () => <SectionTabs items={RESULTS} label="Results" />;
export const CreatorsTabs = () => <SectionTabs items={CREATORS} label="Creators" />;
