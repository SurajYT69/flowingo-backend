"use client";

import { useRef, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Check, ChevronRight, FileText, Link2, Search } from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";
import { compact, inr, type Creator } from "@/lib/format";
import sample from "@/data/sample-creators.json";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Pin only where scroll-scrubbing makes sense; everything else gets stacked static steps. */
const PIN = "(min-width: 900px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";
const INOUT = "power3.inOut"; // = cubic-bezier(0.77, 0, 0.175, 1), --ease-in-out
const MUTED = "#B9B4CC"; // 9.2:1 on ink

const rows = (sample as Creator[]).slice(0, 3); // Pune fitness: two low-risk, one "check"
const QUERY = "fitness creators in Pune under ₹20k";
const UTM = "flowingo.in/?utm_source=ig&utm_campaign=pune-fitness";

const STEPS = [
  { title: "Search", body: "Type what you need in plain words or Hinglish." },
  { title: "Shortlist", body: "Compare reach, fake-follower risk and ₹ estimates, then share a client-ready report." },
  { title: "Campaign", body: "Track posts, UTM links and the pipeline from contacted to posted." },
];

type Step = 1 | 2 | 3;

/** One device panel; `step` sets the static state. The pinned version starts at 1 and GSAP morphs it. */
function DevicePanel({ step }: { step: Step }) {
  const s2 = step >= 2;
  const s3 = step === 3;
  const layerA: CSSProperties = s3 ? { opacity: 0, transform: "translateY(-24px)" } : {};
  const layerB: CSSProperties = s3 ? {} : { opacity: 0, transform: "translateY(24px)" };

  return (
    <div
      aria-hidden="true"
      className="grid rounded-[24px] bg-white p-5 text-ink shadow-[var(--shadow-pop)] [grid-template-areas:'s'] sm:p-6"
    >
      {/* Layer A: search → shortlist */}
      <div data-a className="flex flex-col gap-3 [grid-area:s]" style={layerA}>
        <div
          data-search
          className="flex items-center gap-3 rounded-[18px] px-4 py-3 shadow-[0_0_0_1px_var(--color-line)]"
          style={s2 ? { opacity: 0.5 } : undefined}
        >
          <Search size={20} strokeWidth={2} className="shrink-0 text-violet" />
          <span className="truncate text-[15px]">{QUERY}</span>
        </div>
        <ul className="flex flex-col gap-2">
          {rows.map((c, i) => (
            <li
              key={c.handle}
              data-row3={i === 2 ? "" : undefined}
              className="flex items-center gap-3 rounded-[12px] px-3 py-2.5 shadow-[0_0_0_1px_var(--color-line)]"
              style={i === 2 && s2 ? { opacity: 0.4 } : undefined}
            >
              <span className="relative grid size-6 shrink-0 place-items-center rounded-[7px] shadow-[inset_0_0_0_2px_var(--color-line)]">
                {i < 2 && (
                  <span
                    data-tick
                    className="absolute inset-0 grid place-items-center rounded-[7px] bg-sun"
                    style={s2 ? undefined : { opacity: 0, transform: "scale(0.95)" }}
                  >
                    <Check size={16} strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold">@{c.handle}</span>
                <span className="tabular block text-[12px] text-muted">
                  {c.city} · {compact(c.followers)} · {c.er}% ER
                </span>
              </span>
              <span className="tabular text-right text-[14px] font-bold whitespace-nowrap">{inr(c.costInr)}</span>
              <span
                className={`size-2.5 shrink-0 rounded-full ${c.risk === "low" ? "bg-mint" : "bg-coral"}`}
                title={c.risk === "low" ? "Low risk" : "Check"}
              />
            </li>
          ))}
        </ul>
        <div
          data-short
          className="mt-1 flex items-center justify-between gap-3 rounded-[12px] bg-lilac px-3 py-2.5"
          style={s2 ? undefined : { clipPath: "inset(0 0 100% 0)" }}
        >
          <span className="text-[14px] font-bold">Shortlist · 2 creators</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium">
            <FileText size={14} strokeWidth={2} /> Client report.pdf
          </span>
        </div>
      </div>

      {/* Layer B: campaign */}
      <div data-b className="flex flex-col justify-center gap-4 [grid-area:s]" style={layerB}>
        <p className="text-[13px] text-muted">Campaign · Pune fitness launch</p>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-sun font-bold">
            {rows[0].handle[0].toUpperCase()}
          </span>
          <span className="truncate text-[15px] font-bold">@{rows[0].handle}</span>
        </div>
        <div className="relative overflow-hidden rounded-full shadow-[inset_0_0_0_1px_var(--color-line)]">
          <span
            data-fill
            className="absolute inset-0 rounded-full bg-mint"
            style={{ clipPath: s3 ? "inset(0 0% 0 0 round 999px)" : "inset(0 100% 0 0 round 999px)" }}
          />
          <span className="relative flex items-center justify-between px-4 py-2.5 text-[13px] font-medium">
            Contacted <ChevronRight size={14} /> Confirmed <ChevronRight size={14} /> Posted
          </span>
        </div>
        <span
          data-utm
          className="inline-flex items-start gap-2 self-start rounded-[12px] bg-lilac px-3 py-2 text-[13px] font-medium break-all"
          style={s3 ? undefined : { clipPath: "inset(0 100% 0 0)" }}
        >
          <Link2 size={14} strokeWidth={2} className="mt-0.5 shrink-0" />
          {UTM}
        </span>
      </div>
    </div>
  );
}

const SampleNote = () => (
  <p className="mt-3 text-[13px]" style={{ color: MUTED }}>
    Sample data, not real creators
  </p>
);

const Heading = () => (
  <h2 className="font-display text-[clamp(32px,4vw,56px)] leading-[1.05] font-black tracking-[-0.025em] text-white">
    From search to a live campaign
  </h2>
);

export function HowItWorks() {
  const pinRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(PIN, () => {
        const q = gsap.utils.selector(pinRef);
        const steps = q("[data-step]");
        const tl = gsap.timeline({
          defaults: { ease: INOUT },
          scrollTrigger: { trigger: pinRef.current, start: "top top", end: "+=250%", pin: true, scrub: true },
        });

        tl.fromTo(q("[data-progress]"), { scaleY: 0 }, { scaleY: 1, ease: "none", duration: 5 }, 0)
          // 1 → 2: tick two rows into a shortlist
          .to(steps[0], { opacity: 0.4, duration: 0.5 }, 1)
          .to(steps[1], { opacity: 1, duration: 0.5 }, 1)
          .to(q("[data-search]"), { opacity: 0.5, duration: 0.6 }, 1)
          .to(q("[data-tick]"), { opacity: 1, scale: 1, duration: 0.4, stagger: 0.15 }, 1.1)
          .to(q("[data-row3]"), { opacity: 0.4, duration: 0.5 }, 1.3)
          .to(q("[data-short]"), { clipPath: "inset(0 0 0% 0)", duration: 0.6 }, 1.5)
          // 2 → 3: shortlist hands over to the campaign pipeline
          .to(steps[1], { opacity: 0.4, duration: 0.5 }, 3)
          .to(steps[2], { opacity: 1, duration: 0.5 }, 3)
          .to(q("[data-a]"), { opacity: 0, y: -24, duration: 0.6 }, 3)
          .to(q("[data-b]"), { opacity: 1, y: 0, duration: 0.6 }, 3.2)
          .to(q("[data-fill]"), { clipPath: "inset(0 66% 0 0 round 999px)", duration: 0.3 }, 3.6)
          .to(q("[data-fill]"), { clipPath: "inset(0 33% 0 0 round 999px)", duration: 0.3 }, 3.95)
          .to(q("[data-fill]"), { clipPath: "inset(0 0% 0 0 round 999px)", duration: 0.3 }, 4.3)
          .to(q("[data-utm]"), { clipPath: "inset(0 0% 0 0)", duration: 0.6 }, 4.3)
          .set({}, {}, 5); // short hold on the final state before unpinning
      });

      // Typekit swaps fonts after first layout; re-measure pin distances once they land.
      document.fonts.ready.then(() => ScrollTrigger.refresh());
      return () => mm.revert();
    },
    { scope: pinRef },
  );

  return (
    <section id="how" className="bg-ink text-white">
      <style>{`.how-pin{display:none}@media ${PIN}{.how-pin{display:flex}.how-stack{display:none}}`}</style>

      {/* Desktop: pinned, scrubbed */}
      <div ref={pinRef} className="how-pin min-h-dvh items-center py-16 min-[900px]:pt-[132px]">
        <div className="container-x">
          <Heading />
          <div className="mt-12 grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-16">
            <div className="relative pl-8">
              <span className="absolute top-1 bottom-1 left-0 w-[3px] rounded-full bg-white/15" />
              <span
                data-progress
                className="absolute top-1 bottom-1 left-0 w-[3px] origin-top rounded-full bg-violet"
                style={{ transform: "scaleY(0)" }}
              />
              <ol className="flex flex-col gap-10">
              {STEPS.map((s, i) => (
                <li key={s.title} data-step style={i ? { opacity: 0.4 } : undefined}>
                  <span className="tabular text-[14px] font-bold text-lilac">0{i + 1}</span>
                  <h3 className="mt-1 text-[28px] leading-[1.15] font-bold tracking-[-0.01em]">{s.title}</h3>
                  <p className="mt-2 max-w-[40ch] text-[18px] leading-[1.55]" style={{ color: MUTED }}>
                    {s.body}
                  </p>
                </li>
              ))}
              </ol>
            </div>
            <div>
              <DevicePanel step={1} />
              <SampleNote />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / touch / reduced motion: stacked static steps */}
      <div className="how-stack section-y container-x">
        <Heading />
        <ol className="mt-10 flex flex-col gap-14">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="tabular text-[14px] font-bold text-lilac">0{i + 1}</span>
              <h3 className="mt-1 text-[24px] leading-[1.15] font-bold tracking-[-0.01em]">{s.title}</h3>
              <p className="mt-2 mb-6 max-w-[60ch] text-[17px] leading-[1.55]" style={{ color: MUTED }}>
                {s.body}
              </p>
              <Reveal>
                <DevicePanel step={(i + 1) as Step} />
              </Reveal>
              <SampleNote />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
