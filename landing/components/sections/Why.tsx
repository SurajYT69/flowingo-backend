import { IndianRupee, MapPin, MessageSquareText, ShieldCheck } from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";

const POINTS = [
  {
    Icon: ShieldCheck,
    title: "Official Instagram API, never scraping",
    body: "All raw data comes from Meta's official Instagram Graph API, for Business and Creator accounts. The ₹ estimates, risk bands and niches are Flowingo's own calculations.",
  },
  {
    Icon: IndianRupee,
    title: "₹ estimates tuned to Indian rate cards",
    body: "A per-reel price range built from median reel views and Indian tier rates, then adjusted for niche, engagement, city and language.",
  },
  {
    Icon: MapPin,
    title: "Tier-2 and tier-3 cities count",
    body: "Creators outside the metros and in regional languages show up too, with city tier and language on every profile.",
  },
  {
    Icon: MessageSquareText,
    title: "Hinglish search",
    body: "Type it the way people actually type: “food bloggers Jaipur Hindi” or “fitness creators in Pune under ₹20k”.",
  },
];

export function Why() {
  return (
    <section id="why" aria-labelledby="why-title" className="section-y">
      <div className="container-x">
        <h2 id="why-title" className="max-w-[18ch] text-[clamp(32px,5vw,56px)] font-bold leading-[1.05] text-ink">
          Made for how India works with creators
        </h2>

        <div className="mt-12 grid gap-12 lg:mt-16 lg:grid-cols-[5fr_7fr] lg:gap-20">
          <div className="lg:self-start lg:sticky lg:top-28">
            <p className="font-display text-[clamp(28px,3.6vw,44px)] font-bold leading-[1.1] text-ink">
              Official data. Indian prices. Real cities.
            </p>
            <span className="mt-8 inline-block -rotate-3 rounded-[12px] bg-sun px-4 py-2 text-[15px] font-bold text-ink shadow-[var(--shadow-pop)]">
              No scraping. Ever.
            </span>
          </div>

          <Reveal>
            <ul className="divide-y divide-line border-y border-line">
              {POINTS.map(({ Icon, title, body }) => (
                <li key={title} className="flex gap-5 py-8">
                  <Icon aria-hidden size={24} strokeWidth={1.75} className="mt-1 shrink-0 text-violet" />
                  <div>
                    <h3 className="text-[22px] font-bold leading-snug text-ink">{title}</h3>
                    <p className="mt-2 max-w-[52ch] text-[17px] leading-relaxed text-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
