"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, BarChart3, CalendarDays, MessageCircle, Swords } from "lucide-react";
import { Dashboard } from "./dashboard";

const ease = [0.22, 1, 0.36, 1] as const;

export function Nav() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300 ${solid ? "border-b border-black/[0.06] bg-[#fafafa]/85 backdrop-blur-xl" : "border-b border-transparent"}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 md:px-8">
        <a href="#top" className="shrink-0">
          <img src={solid ? "/brand/flowingo-horizontal.svg" : "/brand/flowingo-horizontal-on-dark.svg"} alt="Flowingo" className="h-7 w-auto" />
        </a>
        <nav className={`hidden gap-7 text-[14px] font-medium md:flex ${solid ? "text-neutral-600" : "text-white/80"}`}>
          {[["Tools", "#tools"], ["Setup", "#setup"], ["Pricing", "#pricing"], ["Questions", "#faq"]].map(([l, h]) => (
            <a key={h} href={h} className={`transition-colors ${solid ? "hover:text-ink" : "hover:text-white"}`}>{l}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <a href="https://flowingo-ten.vercel.app/login/" className={`hidden text-[14px] font-medium transition-colors sm:block ${solid ? "text-neutral-600 hover:text-ink" : "text-white/80 hover:text-white"}`}>Sign in</a>
          <a href="#beta" className={`rounded-full px-4 py-2 text-[14px] font-medium transition-[background-color,color,transform] active:scale-[0.97] ${solid ? "bg-red text-white hover:bg-[#c11524]" : "bg-white text-ink hover:bg-white/90"}`}>Join the beta</a>
        </div>
      </div>
    </header>
  );
}

function Pill() {
  return (
    <span className="relative mx-2 inline-flex h-[0.82em] w-[1.9em] translate-y-[0.06em] overflow-hidden rounded-full bg-[#14121f] align-middle shadow-[inset_0_1px_0_rgba(255,255,255,.15)]">
      <motion.span
        className="absolute left-1/2 top-[38%] h-[160%] w-[140%] -translate-x-1/2 rounded-[50%] border-t-[0.09em] border-[#ff4d5e] blur-[1px]"
        style={{ boxShadow: "0 -0.08em 0.5em rgba(255,77,94,.65)" }}
        animate={{ opacity: [0.75, 1, 0.75] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_95%,rgba(27,54,209,.55),transparent_70%)]" />
      <span className="absolute left-[18%] top-[22%] h-[0.12em] w-[0.12em] rounded-full bg-white/70" />
    </span>
  );
}

const features = [
  { icon: BarChart3, t: "Analytics", d: "Reach, saves and shares for every post, saved each night." },
  { icon: CalendarDays, t: "Planner", d: "Idea to approved, with captions in English or Hinglish." },
  { icon: Swords, t: "Competitors", d: "Alerts when a rival's reel takes off or a collab lands." },
  { icon: MessageCircle, t: "Comment to DM", d: "A keyword in a comment sends your link and saves the lead." },
];

export function Hero() {
  return (
    <section id="top" className="relative">
      <div className="absolute inset-x-0 top-0 h-[980px] bg-[linear-gradient(180deg,#9c9597_0%,#b45a62_32%,#9b1a26_58%,#2a0e14_86%,#14121f_100%)]" />
      <div className="absolute inset-x-0 top-0 h-[980px] bg-[radial-gradient(70%_45%_at_50%_10%,rgba(255,255,255,.28),transparent_70%)]" />
      <div className="absolute inset-x-0 top-0 h-[980px] opacity-[0.35] [background-image:radial-gradient(rgba(255,255,255,.22)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(180deg,#000_0%,transparent_70%)]" />

      <div className="relative mx-auto max-w-6xl px-5 pt-36 text-center md:px-8 md:pt-44">
        <motion.span initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}
          className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[13px] text-white/90 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />Invite-only beta · 5 tools, one login
        </motion.span>
        <motion.h1 initial={{ opacity: 0, y: 14, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.8, delay: 0.08, ease }}
          className="mx-auto mt-6 max-w-4xl font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] text-white sm:text-6xl md:text-[80px]">
          Run your Instagram <br className="hidden sm:block" /><Pill />like a business
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.18, ease }}
          className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-white/80 md:text-lg">
          Analytics, a content planner, competitor tracking, creator campaigns and comment-to-DM for Indian teams. On Meta's official API, with prices in ₹.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.26, ease }}
          className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a href="#beta" className="group inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-medium text-ink shadow-[0_10px_30px_-10px_rgba(0,0,0,.4)] transition-[transform,background-color] hover:bg-white/90 active:scale-[0.98]">
            Join the beta<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </a>
          <a href="#tools" className="inline-flex h-12 items-center rounded-xl border border-white/30 bg-white/10 px-6 text-[15px] font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20">
            See the five tools
          </a>
        </motion.div>
      </div>

      <motion.div initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.35, ease }}
        className="relative mx-auto mt-20 max-w-6xl px-3 md:mt-24 md:px-8">
        <div className="rounded-[28px] bg-white p-5 shadow-[0_40px_120px_-30px_rgba(20,18,31,.55)] ring-1 ring-black/[0.04] md:p-10">
          <h2 className="max-w-xl font-display text-[28px] font-semibold leading-[1.08] tracking-[-0.03em] md:text-[40px]">
            One workspace for your whole Instagram team
          </h2>
          <div className="mt-6 grid gap-4 md:mt-8 lg:grid-cols-[1fr_300px]">
            <div className="h-[440px] overflow-hidden rounded-2xl border border-black/[0.07] md:h-[520px]">
              <Dashboard />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {features.map(({ icon: Icon, t, d }, i) => (
                <motion.a key={t} href="#tools" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + i * 0.08, duration: 0.6, ease }}
                  className="group rounded-2xl border border-black/[0.07] bg-[#fafafa] p-4 transition-[transform,background-color,border-color] hover:-translate-y-0.5 hover:border-black/10 hover:bg-white">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-white ring-1 ring-black/[0.06] transition-colors group-hover:bg-red group-hover:text-white group-hover:ring-red">
                      <Icon className="h-4 w-4" strokeWidth={1.7} />
                    </span>
                    <span className="font-display text-[16px] font-semibold">{t}</span>
                  </div>
                  <p className="mt-2 text-[13.5px] leading-snug text-neutral-500">{d}</p>
                </motion.a>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
