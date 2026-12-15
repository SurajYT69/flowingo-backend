"use client";

import { useReduce } from "@/components/motion/useReduce";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import { HeroVisual } from "@/components/hero/HeroVisual";
import { CreatorCard } from "@/components/ui/CreatorCard";
import type { Creator } from "@/lib/format";
import sample from "@/data/sample-creators.json";

const QUERY = "fitness creators in Pune under ₹20k";
const CARDS = (sample as Creator[]).slice(0, 3);
const STAGGER = [0, 0.06, 0.11]; // non-uniform on purpose (DESIGN.md §6, moment 1)
const POP = { type: "spring", duration: 0.5, bounce: 0.25 } as const;

/** Types the query once: 400ms pause, then ~38ms per character. */
function useTyped(skip: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (skip) return;
    let id: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      id = setInterval(() => {
        setN((v) => {
          if (v + 1 >= QUERY.length && id) clearInterval(id);
          return Math.min(v + 1, QUERY.length);
        });
      }, 38);
    }, 400);
    return () => {
      clearTimeout(start);
      if (id) clearInterval(id);
    };
  }, [skip]);
  return skip ? QUERY : QUERY.slice(0, n);
}

export function Hero() {
  const reduce = useReduce();
  const typed = useTyped(reduce);
  const done = typed.length === QUERY.length;

  return (
    <section className="relative overflow-hidden bg-lilac pt-24 pb-[clamp(48px,8vw,112px)]">
      <div className="container-x grid grid-cols-[minmax(0,1fr)] items-center gap-[clamp(32px,5vw,64px)] min-[900px]:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        <div>
          <h1 className="text-[clamp(40px,5vw,74px)] leading-[0.98] font-black tracking-[-0.03em] [text-wrap:normal]">
            Find creators
            <br />
            your brand will{" "}
            <span className="relative z-0 whitespace-nowrap before:absolute before:inset-x-[-0.08em] before:bottom-[0.06em] before:-z-10 before:h-[0.38em] before:-rotate-[1.5deg] before:rounded-[0.2em] before:bg-sun before:content-['']">
              actually
            </span>{" "}
            <em className="font-semibold tracking-[-0.02em] text-violet-strong italic">love.</em>
          </h1>
          <p className="mt-6 max-w-[46ch] text-[clamp(17px,1.4vw,20px)] leading-[1.55] text-muted">
            Search Instagram creators across India in plain words: niche, city, budget. Real reach,
            fake-follower checks and ₹&nbsp;estimates, all in one place.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#waitlist" className="btn btn-primary">
              Join the waitlist
            </a>
            <a href="#how" className="btn btn-secondary">
              See how it works
            </a>
          </div>
          <p className="mt-5 text-[13px] text-muted">Early access · Official Instagram API · No scraping</p>
        </div>

        <div className="relative">
          <div className="relative ml-auto aspect-square w-[96%] max-w-[600px]">
            <HeroVisual className="h-full w-full" />
          </div>

          {/* Demo overlaps the visual's lower-left. In flow, so its space is reserved (no CLS). */}
          <figure className="relative z-10 -mt-[22%] w-full max-w-[420px]" aria-label="Sample search demo">
            <a
              href="#demo"
              className="flex items-center gap-3 rounded-[18px] bg-white px-[18px] py-4 text-[17px] shadow-[var(--shadow-pop)]"
            >
              <Search aria-hidden className="size-[22px] shrink-0 text-violet" strokeWidth={2.2} />
              <span className="sr-only">Try a search: {QUERY}</span>
              <span aria-hidden className="min-h-[1.3em] flex-1 truncate">
                {typed}
                {!done && (
                  <span className="ml-0.5 inline-block h-[1.1em] w-0.5 bg-violet align-[-0.15em]" />
                )}
              </span>
            </a>

            <div className="mt-4 grid gap-3">
              {CARDS.map((c, i) => (
                <motion.div
                  key={c.handle}
                  className={i === 1 ? "sm:ml-7" : undefined}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.95 }}
                  animate={done ? { opacity: 1, y: 0, scale: 1 } : undefined}
                  transition={reduce ? { duration: 0.2 } : { ...POP, delay: STAGGER[i] }}
                >
                  <CreatorCard c={c} tone={i} />
                </motion.div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <figcaption className="text-xs text-muted">Sample data, not real creators</figcaption>
              <motion.p
                aria-hidden
                className="rounded-[12px] bg-sun px-3.5 py-2 font-display text-[17px] font-bold whitespace-nowrap text-ink italic shadow-[var(--shadow-pop)]"
                style={{ rotate: 4 }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: -10, rotate: 10 }}
                animate={done ? { opacity: 1, scale: 1, y: 0, rotate: 4 } : undefined}
                transition={reduce ? { duration: 0.2, delay: 0.1 } : { ...POP, delay: 0.32 }}
              >
                3 sample matches
              </motion.p>
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}
