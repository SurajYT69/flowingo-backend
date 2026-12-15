import { Marquee } from "@/components/ui/magic/Marquee";

const ITEMS = [
  "Fitness", "Food", "Skincare", "Street food", "Tech", "Fashion", "Gaming", "Home decor", "Travel", "Finance",
  "Parenting", "Jaipur", "Indore", "Kochi", "Surat", "Lucknow", "Tier-2 cities", "Hindi", "Tamil", "Hinglish",
];
const FILLS = ["bg-sun", "bg-mint", "bg-coral"] as const;

/** Slim band under the hero: the one allowed loop (DESIGN.md §6). */
export function NicheMarquee() {
  return (
    <section aria-label="Niches, cities and languages" className="py-6 sm:py-8">
      <div className="container-x flex items-center gap-6">
        <p className="hidden shrink-0 text-sm text-muted lg:block">Search across niches, cities and languages</p>
        <Marquee className="min-w-0 flex-1 [mask-image:linear-gradient(to_right,transparent,black_48px,black_calc(100%-48px),transparent)] motion-reduce:[mask-image:none]">
          {ITEMS.map((t, i) => (
            <span key={t} className={`chip ${FILLS[i % 3]}`}>
              {t}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}
