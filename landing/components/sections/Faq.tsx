import { Plus } from "lucide-react";

const QA = [
  {
    q: "Where does the data come from?",
    a: "From Meta's official Instagram Graph API. It covers Instagram Business and Creator accounts. There is no scraping.",
  },
  {
    q: "Can I see personal accounts?",
    a: "No. The API only shares public data from Business and Creator accounts, so personal accounts never appear.",
  },
  {
    q: "How is the ₹ estimate calculated?",
    a: "We start from a creator's median reel views and the rate for their follower tier, then adjust for niche, engagement, city tier and language. You see it as a per-reel range. It doesn't include usage rights or exclusivity.",
  },
  {
    q: "Is it free?",
    a: "Early access is invite-only through the waitlist. Pricing comes later, and you'll hear about it before anything changes.",
  },
  {
    q: "Does Flowingo post or message creators for me?",
    a: "No. Flowingo never posts, comments or sends DMs on Instagram. Outreach stays with you.",
  },
  {
    q: "I'm a creator. How do I get listed?",
    a: "There's no list to join. Switch your Instagram to a Business or Creator account, and when a brand adds your handle, Flowingo can read your public stats through the official API, so they see your real reach.",
  },
  {
    q: "Can I use it from Claude?",
    a: "Coming with early access: a Claude connector that lets you search creators and build shortlists right from a chat.",
  },
];

// Native <details>: keyboard and screen-reader support for free. Height animates only where
// ::details-content + interpolate-size exist; elsewhere it just opens.
const css = `
.faq-item summary { list-style: none; }
.faq-item summary::-webkit-details-marker { display: none; }
.faq-item[open] .faq-plus { transform: rotate(45deg); }
@media (prefers-reduced-motion: no-preference) {
  .faq-item { interpolate-size: allow-keywords; }
  .faq-plus { transition: transform 200ms var(--ease-out); }
  .faq-item::details-content {
    block-size: 0;
    overflow: clip;
    transition: block-size 300ms var(--ease-out), content-visibility 300ms allow-discrete;
  }
  .faq-item[open]::details-content { block-size: auto; }
}
`;

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="section-y">
      <style>{css}</style>
      <div className="container-x max-w-[880px]">
        <h2 id="faq-title" className="text-[clamp(32px,5vw,56px)] font-bold leading-[1.05] text-ink">
          Questions, answered
        </h2>
        <div className="mt-10 flex flex-col gap-3">
          {QA.map(({ q, a }) => (
            <details key={q} className="faq-item rounded-[16px] bg-white shadow-[var(--shadow-card)]">
              <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-[16px] px-5 py-4 text-[17px] font-bold text-ink sm:px-6">
                {q}
                <Plus aria-hidden size={22} strokeWidth={2} className="faq-plus shrink-0 text-violet" />
              </summary>
              <p className="max-w-[62ch] px-5 pb-5 text-[16px] leading-relaxed text-muted sm:px-6">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
