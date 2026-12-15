"use client";

import { useReduce } from "@/components/motion/useReduce";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChartColumn,
  Eye,
  FileText,
  IndianRupee,
  Link,
  ListChecks,
  MapPin,
  MessageCircleOff,
  ShieldCheck,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";
import { CreatorCard } from "@/components/ui/CreatorCard";
import { compact, inr, type Creator } from "@/lib/format";
import sample from "@/data/sample-creators.json";

const C = sample as Creator[];

type Key = "brands" | "agencies" | "creators";
const TABS: { key: Key; label: string; line: string; points: [LucideIcon, string][] }[] = [
  {
    key: "brands",
    label: "Brands",
    line: "Find the right creators for your niche, city and budget, and know what you're paying for before you DM.",
    points: [
      [MapPin, "Search by niche, city and budget in plain words or Hinglish"],
      [ShieldCheck, "See a fake-follower risk band on every creator"],
      [IndianRupee, "Get a ₹ estimate per reel, built from real reel views"],
      [MessageCircleOff, "Flowingo never posts or messages on Instagram for you"],
    ],
  },
  {
    key: "agencies",
    label: "Agencies",
    line: "Run discovery and campaigns for every client from one desk, and send reports they can read in a minute.",
    points: [
      [ListChecks, "Build shortlists per client, per campaign"],
      [FileText, "Export a client-ready PDF report, CSV or Google Sheet"],
      [SquareKanban, "Track each creator from contacted to confirmed to posted"],
      [Link, "UTM links per creator, so every post is measurable"],
    ],
  },
  {
    key: "creators",
    label: "Creators",
    line: "Your public stats, read right. No forms, no pitch decks, no screenshots of your insights.",
    points: [
      [Eye, "Brands who add your handle see your real reach, not a guess"],
      [ChartColumn, "Switch to a Business or Creator account and your public stats can be read through the official API"],
      [MessageCircleOff, "Flowingo never posts or messages on Instagram for you"],
    ],
  },
];

export function AudienceSwitcher() {
  const [active, setActive] = useState<Key>("brands");
  const reduce = useReduce();
  const listRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<Key, HTMLButtonElement | null>>({ brands: null, agencies: null, creators: null });

  // Clip-path duplicate technique (DESIGN.md §5): clip the ink copy of the tab list to the active tab.
  useLayoutEffect(() => {
    const list = listRef.current;
    const overlay = overlayRef.current;
    if (!list || !overlay) return;
    const place = () => {
      const tab = tabRefs.current[active];
      if (!tab) return;
      const right = list.offsetWidth - tab.offsetLeft - tab.offsetWidth;
      overlay.style.clipPath = `inset(${tab.offsetTop}px ${right}px ${list.offsetHeight - tab.offsetTop - tab.offsetHeight}px ${tab.offsetLeft}px round 999px)`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(list);
    return () => ro.disconnect();
  }, [active]);

  const onKey = (e: KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.key === active);
    const next =
      e.key === "ArrowRight" ? (i + 1) % TABS.length
      : e.key === "ArrowLeft" ? (i - 1 + TABS.length) % TABS.length
      : e.key === "Home" ? 0
      : e.key === "End" ? TABS.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(TABS[next].key);
    tabRefs.current[TABS[next].key]?.focus();
  };

  const pill = "flex min-h-11 items-center justify-center rounded-full px-5 text-[15px] font-bold";

  return (
    <section id="audience" className="section-y bg-lilac">
      <div className="container-x">
        <h2 className="max-w-[18ch] text-[clamp(32px,4vw,56px)] leading-[1.05] font-black tracking-[-0.025em]">
          Built for all three sides of a collab
        </h2>

        <div className="relative mt-8 inline-flex rounded-full bg-white p-1 shadow-[var(--shadow-card)]">
          <div
            ref={listRef}
            role="tablist"
            aria-label="Who is Flowingo for"
            className="relative flex transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.98]"
            onKeyDown={onKey}
          >
            {TABS.map((t) => (
              <button
                key={t.key}
                ref={(el) => {
                  tabRefs.current[t.key] = el;
                }}
                id={`audience-tab-${t.key}`}
                role="tab"
                type="button"
                aria-selected={t.key === active}
                aria-controls={t.key === active ? `audience-panel-${t.key}` : undefined}
                tabIndex={t.key === active ? 0 : -1}
                onClick={() => setActive(t.key)}
                className={`${pill} text-ink`}
              >
                {t.label}
              </button>
            ))}
            <div
              ref={overlayRef}
              aria-hidden
              className="pointer-events-none absolute inset-0 flex rounded-full bg-ink [transition:clip-path_300ms_var(--ease-out)] motion-reduce:transition-none"
            >
              {TABS.map((t) => (
                <span key={t.key} className={`${pill} text-white`}>
                  {t.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Every panel sits in one grid cell; invisible copies keep the box at the tallest panel's height, so swaps don't jump. */}
        <div className="relative mt-10 grid">
          {TABS.map((t) => (
            <div key={t.key} aria-hidden inert className={`${PANEL} invisible [grid-area:1/1]`}>
              <PanelBody k={t.key} />
            </div>
          ))}
          {/* panel swap can change height above the pinned How-it-works: re-measure pin positions */}
          <AnimatePresence mode="popLayout" initial={false} onExitComplete={() => ScrollTrigger.refresh()}>
            <motion.div
              key={active}
              id={`audience-panel-${active}`}
              role="tabpanel"
              aria-labelledby={`audience-tab-${active}`}
              className={`${PANEL} self-start [grid-area:1/1]`}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, filter: "blur(2px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0, transition: { duration: 0.15 } } : { opacity: 0, y: -8, filter: "blur(2px)", transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] } }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            >
              <PanelBody k={active} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const PANEL = "grid grid-cols-[minmax(0,1fr)] items-center gap-10 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]";

function PanelBody({ k }: { k: Key }) {
  const tab = TABS.find((t) => t.key === k)!;
  return (
    <>
      <div>
        <p className="max-w-[30ch] font-display text-[clamp(22px,2.4vw,28px)] leading-[1.2] font-bold tracking-[-0.01em]">
          {tab.line}
        </p>
        <ul className="mt-7 grid gap-4">
          {tab.points.map(([Icon, text]) => (
            <li key={text} className="flex items-start gap-3 text-[17px] leading-[1.5]">
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-violet-strong" strokeWidth={2} />
              {text}
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0">{k === "brands" ? <Shortlist /> : k === "agencies" ? <Pipeline /> : <Profile />}</div>
    </>
  );
}

function SampleLabel() {
  return <p className="mt-3 text-xs text-muted">Sample data, not real creators</p>;
}

function Shortlist() {
  return (
    <div>
      <p className="mb-3 text-sm font-bold">Shortlist · Pune fitness launch</p>
      <div className="grid gap-3">
        <CreatorCard c={C[0]} tone={0} />
        <CreatorCard c={C[1]} tone={1} className="sm:ml-6" />
        <CreatorCard c={C[2]} tone={2} className="sm:ml-12" />
      </div>
      <SampleLabel />
    </div>
  );
}

const STAGES = [
  { name: "Contacted", fill: "bg-lilac", handles: [C[3], C[4]] },
  { name: "Confirmed", fill: "bg-sun", handles: [C[5]] },
  { name: "Posted", fill: "bg-mint", handles: [C[6], C[7]] },
];

function Pipeline() {
  return (
    <div>
      <div className="rounded-[24px] bg-white p-5 shadow-[var(--shadow-card)]">
        <p className="text-sm font-bold">Client: Sample snacks brand · Diwali drop</p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {STAGES.map((s) => (
            <li key={s.name} className="rounded-[16px] bg-lilac/60 p-3">
              <p className="flex items-center justify-between text-[13px] font-bold">
                {s.name} <span className="tabular text-muted">{s.handles.length}</span>
              </p>
              <ul className="mt-2 grid gap-2">
                {s.handles.map((c) => (
                  <li key={c.handle} className={`truncate rounded-full px-2.5 py-1 text-[13px] font-medium text-ink ${s.fill === "bg-lilac" ? "bg-white" : s.fill}`}>
                    @{c.handle}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <p className="mt-4 truncate rounded-[12px] bg-lilac px-3 py-2 font-mono text-[12px] text-muted">
          ?utm_source=instagram&amp;utm_campaign=diwali_drop&amp;utm_content={C[7].handle}
        </p>
      </div>
      <SampleLabel />
    </div>
  );
}

function Profile() {
  const c = C[0];
  const chips: [string, string][] = [
    [`${compact(c.followers)} followers`, "bg-white"],
    [`${c.er}% ER`, "bg-sun"],
    [c.risk === "low" ? "Low risk" : "Check", c.risk === "low" ? "bg-mint" : "bg-coral"],
    [c.city, "bg-white"],
    [c.niche, "bg-white"],
    [c.lang, "bg-white"],
    [`${inr(c.costInr)} per reel, est.`, "bg-white"],
  ];
  return (
    <div>
      <div className="rounded-[24px] bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3.5">
          <div aria-hidden className="size-[52px] shrink-0 rounded-[16px] bg-sun" />
          <div className="min-w-0">
            <p className="truncate font-bold">@{c.handle}</p>
            <p className="text-[13px] text-muted">Instagram Creator account</p>
          </div>
        </div>
        <ul className="tabular mt-4 flex flex-wrap gap-2 rounded-[16px] bg-lilac p-3">
          {chips.map(([label, fill]) => (
            <li key={label} className={`chip ${fill}`}>
              {label}
            </li>
          ))}
        </ul>
      </div>
      <SampleLabel />
    </div>
  );
}
