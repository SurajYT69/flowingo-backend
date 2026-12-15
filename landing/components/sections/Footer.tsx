import { LogoDraw } from "@/components/brand/LogoDraw";

const LINKS = [
  { label: "How it works", href: "#how" },
  { label: "FAQ", href: "#faq" },
  { label: "Join waitlist", href: "#waitlist" },
];

export function Footer() {
  return (
    <footer className="bg-ink pb-[calc(40px+env(safe-area-inset-bottom))] pt-16 text-[#B9B4CC]">
      <div className="container-x flex flex-col gap-10 md:flex-row md:items-end md:justify-between">
        <div>
          <LogoDraw tone="dark" draw={false} className="h-8 w-auto" />
          <p className="mt-4 text-[16px]">Instagram creator discovery for India.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  className="inline-flex min-h-11 items-center text-[15px] transition-colors duration-200 [@media(hover:hover)_and_(pointer:fine)]:hover:text-white"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="container-x mt-10 flex flex-col gap-2 border-t border-white/10 pt-6 text-[13px] sm:flex-row sm:justify-between">
        <p>© 2026 Flowingo</p>
        <p>Not affiliated with Instagram or Meta.</p>
      </div>
    </footer>
  );
}
