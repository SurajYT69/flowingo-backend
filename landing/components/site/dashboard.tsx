"use client";
import { motion } from "motion/react";
import { BarChart3, CalendarDays, Home, MessageCircle, Search, Swords, ArrowUpRight, AtSign, Trophy } from "lucide-react";

const nav = [
  { icon: Home, label: "Home", on: true },
  { icon: BarChart3, label: "Analytics" },
  { icon: CalendarDays, label: "Planner", meta: "3" },
  { icon: Swords, label: "Competitors", dot: true },
  { icon: Search, label: "Creators" },
  { icon: MessageCircle, label: "Automations", meta: "5 live" },
];

const kpis = [
  { label: "Followers", value: "48,210", change: "+3.2%", up: true, d: "M0 20 C10 19 15 17 25 17 S40 14 50 13 S70 9 80 8 S95 5 100 4" },
  { label: "Reach, 30 days", value: "6.1L", change: "+18%", up: true, d: "M0 19 C10 18 18 20 28 15 S45 14 55 11 S72 12 82 7 S95 6 100 3" },
  { label: "Engagement", value: "4.8%", change: "+0.6 pt", up: true, d: "M0 16 C12 18 20 12 30 14 S48 9 58 12 S74 8 84 10 S96 6 100 7" },
  { label: "Profile visits", value: "9,840", change: "−4%", up: false, d: "M0 9 C10 7 18 12 28 10 S45 15 55 12 S70 17 82 14 S95 16 100 15" },
];

const line = "M0 112 C30 108 45 98 70 100 S110 92 135 88 S175 90 200 78 S245 74 270 70 S310 62 335 58 S380 60 405 46 S450 40 475 34 S505 26 520 22";

export function Dashboard({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex h-full w-full overflow-hidden bg-[#fafafa] text-ink tnum">
      {!compact && (
        <aside className="hidden w-48 shrink-0 flex-col gap-0.5 border-r border-black/[0.06] bg-white p-3 md:flex">
          <div className="mb-3 flex items-center gap-2 px-2 pt-1">
            <img src="/brand/flowingo-symbol.svg" alt="" className="h-5 w-5" />
            <span className="font-display text-[15px] font-semibold">Flowingo</span>
          </div>
          {nav.map(({ icon: Icon, label, on, meta, dot }) => (
            <div key={label} className={`flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] ${on ? "bg-red/[0.08] font-medium text-ink" : "text-neutral-600"}`}>
              <Icon className={`h-4 w-4 ${on ? "text-red" : ""}`} strokeWidth={1.6} />
              {label}
              {meta && <span className="ml-auto text-[11px] text-neutral-400">{meta}</span>}
              {dot && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-red" />}
            </div>
          ))}
          <div className="mt-auto rounded-xl border border-black/[0.06] p-3 text-[12px] text-neutral-500">
            <div className="mb-1 flex items-center gap-2 font-medium text-ink"><span className="h-5 w-5 rounded-full bg-[conic-gradient(from_200deg,#f58529,#dd2a7b,#8134af,#515bd4,#f58529)]" />@chaiandcode</div>
            Business account · Mumbai
          </div>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-3 md:p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-display text-lg font-semibold leading-tight">December 2026</div>
            <div className="text-[12px] text-neutral-500">Compared with November</div>
          </div>
          <div className="hidden rounded-lg bg-neutral-100 p-0.5 text-[12px] sm:flex">
            {["7d", "30d", "90d"].map((t) => (
              <span key={t} className={`rounded-md px-2.5 py-1 ${t === "30d" ? "bg-white font-medium shadow-sm" : "text-neutral-500"}`}>{t}</span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((k, i) => (
            <motion.div key={k.label} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 + i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-xl border border-black/[0.06] bg-white p-3">
              <div className="text-[12px] text-neutral-500">{k.label}</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-display text-[22px] font-semibold tracking-tight">{k.value}</span>
                <span className={`text-[12px] font-medium ${k.up ? "text-emerald-600" : "text-red"}`}>{k.change}</span>
              </div>
              <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-1 h-6 w-full"><path d={k.d} fill="none" stroke="#1b36d1" strokeWidth="1.6" vectorEffect="non-scaling-stroke" /></svg>
            </motion.div>
          ))}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[1.7fr_1fr]">
          <div className="rounded-xl border border-black/[0.06] bg-white p-4">
            <div className="flex items-baseline justify-between">
              <div className="text-[13px] font-medium">Reach and views</div>
              <div className="flex gap-3 text-[11px] text-neutral-500">
                <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 rounded bg-red" />This month</span>
                <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 rounded bg-neutral-400" />Last month</span>
              </div>
            </div>
            <div className="mt-1 flex gap-6">
              <div><div className="font-display text-xl font-semibold">6,12,480</div><div className="text-[12px] font-medium text-emerald-600">+18% reach</div></div>
              <div><div className="font-display text-xl font-semibold">14.2L</div><div className="text-[12px] font-medium text-emerald-600">+26% views</div></div>
            </div>
            <svg viewBox="0 0 520 150" preserveAspectRatio="none" className="mt-2 h-36 w-full">
              <defs><linearGradient id="dash-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#1b36d1" stopOpacity=".18" /><stop offset="1" stopColor="#1b36d1" stopOpacity="0" /></linearGradient></defs>
              <path d="M0 37.5H520M0 75H520M0 112.5H520" stroke="rgb(20 18 31 / .06)" />
              <path d={`${line} V150 H0 Z`} fill="url(#dash-g)" />
              <motion.path d={line} fill="none" stroke="#1b36d1" strokeWidth="2.2" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }} />
              <path d="M0 120 C40 118 60 112 90 114 S140 108 170 108 S220 104 250 100 S300 98 330 96 S380 92 410 90 S470 86 520 82" fill="none" stroke="rgb(20 18 31 / .3)" strokeWidth="1.4" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          <div className="rounded-xl border border-black/[0.06] bg-white p-4">
            <div className="flex items-baseline justify-between"><div className="text-[13px] font-medium">Competitors</div><span className="text-[11px] text-neutral-500">2 new</span></div>
            {[
              { icon: ArrowUpRight, t: "@rivalchai", s: "Reel at 3.4× their usual views", c: "bg-red/10 text-red" },
              { icon: AtSign, t: "@bluebrew.in", s: "Paid partnership with a creator", c: "bg-neutral-100 text-ink" },
              { icon: Trophy, t: "You lead on engagement", s: "4.8% against 2.1% on average", c: "bg-emerald-50 text-emerald-700" },
            ].map(({ icon: Icon, t, s, c }, i) => (
              <div key={t} className={`flex gap-3 py-2.5 ${i ? "border-t border-black/[0.06]" : "mt-1"}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${c}`}><Icon className="h-3.5 w-3.5" /></span>
                <div className="min-w-0"><div className="text-[13px] font-medium">{t}</div><div className="text-[12px] text-neutral-500">{s}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
