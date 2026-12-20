"use client";
import { useRef, useState, forwardRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight, BarChart3, CalendarDays, Check, KeyRound, LogIn, MessageCircle, Search, Server, ShieldCheck,
  Swords, Trash2, Users, Ban, Binoculars, Sheet, Bot,
} from "lucide-react";
import { Marquee } from "@/components/ui/marquee";
import { NumberTicker } from "@/components/ui/number-ticker";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import { BorderBeam } from "@/components/ui/border-beam";
import { Timeline } from "@/components/ui/timeline";

const ease = [0.22, 1, 0.36, 1] as const;

function Heading({ eyebrow, title, sub, center = false }: { eyebrow?: string; title: React.ReactNode; sub?: React.ReactNode; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow && <div className="mb-4 text-[13px] font-medium text-red">{eyebrow}</div>}
      <h2 className="font-display text-[34px] font-semibold leading-[1.04] tracking-[-0.035em] text-ink md:text-[52px]">{title}</h2>
      {sub && <p className={`mt-4 text-base leading-relaxed text-neutral-500 md:text-lg ${center ? "mx-auto max-w-xl" : "max-w-xl"}`}>{sub}</p>}
    </div>
  );
}

/* ---------- works with + numbers ---------- */
const logos = [
  ["instagram", "Instagram"], ["meta", "Meta"], ["google-sheets", "Google Sheets"], ["youtube", "YouTube"], ["gemini", "Gemini"], ["claude", "Claude"],
];

export function Proof() {
  return (
    <section className="pt-24 md:pt-32">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <p className="text-center text-[14px] text-neutral-500">Built on Meta's official API. Works with the tools your team already uses</p>
        <div className="relative mt-8 [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
          <Marquee pauseOnHover className="[--duration:30s] [--gap:3.5rem]">
            {logos.map(([f, n]) => (
              <div key={f} className="flex items-center gap-3 px-2">
                <img src={`/logos/${f}.svg`} alt="" className="h-7 w-7 object-contain" />
                <span className="font-display text-xl font-semibold text-neutral-800">{n}</span>
              </div>
            ))}
          </Marquee>
        </div>
        <div className="mt-16 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-black/[0.07] bg-black/[0.07] md:grid-cols-4">
          {[
            [5, "", "tools in one workspace"],
            [300, "", "creator lookups a month per workspace"],
            [22, "", "niches tagged on every creator"],
            [12, " h", "between competitor refreshes"],
          ].map(([v, u, l]) => (
            <div key={l as string} className="bg-white p-6 md:p-8">
              <div className="font-display text-5xl font-semibold tracking-[-0.04em] text-ink md:text-6xl">
                <NumberTicker value={v as number} className="text-ink" />{u}
              </div>
              <div className="mt-2 text-[14px] text-neutral-500">{l}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- problem: five tools into one ---------- */
const Node = forwardRef<HTMLDivElement, { children: React.ReactNode; className?: string }>(({ children, className = "" }, ref) => (
  <div ref={ref} className={`z-10 flex items-center gap-2.5 rounded-xl border border-black/[0.07] bg-white px-3.5 py-2.5 shadow-[0_8px_24px_-12px_rgba(20,18,31,.25)] ${className}`}>{children}</div>
));
Node.displayName = "Node";

export function Problem() {
  const box = useRef<HTMLDivElement>(null);
  const hub = useRef<HTMLDivElement>(null);
  const team = useRef<HTMLDivElement>(null);
  const a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null), c = useRef<HTMLDivElement>(null), d = useRef<HTMLDivElement>(null), e = useRef<HTMLDivElement>(null);
  const sources = [
    { ref: a, icon: <img src="/logos/meta.svg" alt="" className="h-5 w-5" />, t: "Business Suite", s: "Insights" },
    { ref: b, icon: <Sheet className="h-5 w-5 text-emerald-600" />, t: "Spreadsheet", s: "Content plan" },
    { ref: c, icon: <Bot className="h-5 w-5 text-neutral-600" />, t: "DM bot", s: "Replies" },
    { ref: d, icon: <Users className="h-5 w-5 text-neutral-600" />, t: "Creator lists", s: "Influencers" },
    { ref: e, icon: <Binoculars className="h-5 w-5 text-neutral-600" />, t: "Rival checks", s: "By hand" },
  ];
  return (
    <section className="py-24 md:py-36">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:px-8 lg:grid-cols-[1fr_1.15fr]">
        <Heading eyebrow="The problem" title="Five logins for one Instagram account"
          sub={<>Insights in Meta Business Suite, the plan in a spreadsheet, replies in a DM bot, creators in a database and rivals in someone's notes. Flowingo reads them from one connection and shows them to the whole team.</>} />
        <div ref={box} className="relative flex h-[440px] items-center justify-between rounded-3xl border border-black/[0.06] bg-[radial-gradient(70%_60%_at_70%_50%,rgba(27,54,209,.07),transparent_70%),#fff] p-6 md:p-10">
          <div className="flex flex-col gap-3">
            {sources.map((s) => (
              <Node key={s.t} ref={s.ref}>{s.icon}<div><div className="text-[13px] font-medium leading-tight">{s.t}</div><div className="text-[11px] text-neutral-500">{s.s}</div></div></Node>
            ))}
          </div>
          <div ref={hub} className="z-10 grid h-20 w-20 place-items-center rounded-2xl bg-ink shadow-[0_20px_40px_-12px_rgba(27,54,209,.55)] ring-4 ring-white">
            <img src="/brand/flowingo-symbol.svg" alt="Flowingo" className="h-9 w-9 brightness-0 invert" />
          </div>
          <Node ref={team}><Users className="h-5 w-5 text-red" /><div><div className="text-[13px] font-medium leading-tight">Your team</div><div className="text-[11px] text-neutral-500">One login</div></div></Node>
          {sources.map((s, i) => (
            <AnimatedBeam key={s.t} containerRef={box} fromRef={s.ref} toRef={hub} curvature={(2 - i) * 30} duration={4} delay={i * 0.4} gradientStartColor="#1b36d1" gradientStopColor="#8f9df0" pathColor="#14121f" pathOpacity={0.08} />
          ))}
          <AnimatedBeam containerRef={box} fromRef={hub} toRef={team} duration={3} gradientStartColor="#1b36d1" gradientStopColor="#8f9df0" pathColor="#14121f" pathOpacity={0.08} />
        </div>
      </div>
    </section>
  );
}

/* ---------- the five tools (tabs) ---------- */
function Screen({ title, meta, children }: { title: string; meta: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-[0_30px_60px_-30px_rgba(20,18,31,.35)]">
      <div className="flex h-11 items-center gap-2 border-b border-black/[0.06] px-4 text-[13px]">
        <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><i className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><i className="h-2.5 w-2.5 rounded-full bg-neutral-200" /></span>
        <span className="ml-2 font-medium">{title}</span><span className="ml-auto text-neutral-500">{meta}</span>
      </div>
      <div className="p-5 tnum">{children}</div>
    </div>
  );
}
const Stat = ({ l, v, c }: { l: string; v: string; c?: string }) => (
  <div className="rounded-xl border border-black/[0.06] p-3"><div className="text-[12px] text-neutral-500">{l}</div><div className="font-display text-xl font-semibold">{v}</div>{c && <div className="text-[12px] font-medium text-emerald-600">{c}</div>}</div>
);
const Fmt = ({ children }: { children: React.ReactNode }) => <span className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-600">{children}</span>;

const tools = [
  {
    id: "analytics", icon: BarChart3, label: "Analytics", title: "Read your numbers",
    copy: "Reach, views, saves and shares for every post, saved each night so you can compare months. Best posting times in IST.",
    screen: (
      <Screen title="Analytics" meta="Last 30 days">
        <div className="grid grid-cols-3 gap-3"><Stat l="Reach" v="6,12,480" c="+18%" /><Stat l="Views" v="14.2L" c="+26%" /><Stat l="Saves" v="8,906" c="+9%" /></div>
        <div className="mt-5 flex h-28 items-end gap-1.5">{[38, 52, 44, 61, 35, 58, 72, 47, 96, 55, 42, 66, 50, 70].map((h, i) => (
          <motion.i key={i} initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ delay: i * 0.03, duration: 0.6, ease }} className={`flex-1 rounded-t-[5px] ${h === 96 ? "bg-red" : "bg-red/20"}`} />))}</div>
        <div className="mt-5 divide-y divide-black/[0.06] border-t border-black/[0.06] text-[13px]">
          {[["Reel", "5 chai hacks for winter", "9.8%"], ["Carousel", "Our 2026 in numbers", "7.1%"], ["Reel", "Behind the counter", "6.4%"]].map(([f, t, e]) => (
            <div key={t} className="flex items-center gap-3 py-2.5"><Fmt>{f}</Fmt><span>{t}</span><span className="ml-auto font-medium">{e}</span></div>))}
        </div>
      </Screen>
    ),
  },
  {
    id: "planner", icon: CalendarDays, label: "Planner", title: "Plan your posts",
    copy: "Posts move from idea to draft, review and approved. Gemini writes hooks and captions in English or Hinglish, and posted items tick off by themselves.",
    screen: (
      <Screen title="Planner" meta="December">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {[["Idea", [["Reel", "Poll for the next flavour", "Dec 22"], ["Story", "Office tour", "Dec 24"]]], ["Draft", [["Reel", "Chai or coffee", "Dec 19"]]], ["In review", [["Carousel", "Our 2026 in numbers", "Dec 18 · 2 comments"]]], ["Approved", [["Reel", "5 chai hacks for winter", "Dec 17 · 7 pm"], ["Reel", "Masala chai recipe", "Dec 20"]]]].map(([col, items]) => (
            <div key={col as string} className="rounded-xl bg-neutral-100/70 p-2">
              <div className="mb-2 px-1 text-[12px] font-medium text-neutral-600">{col as string}</div>
              {(items as string[][]).map(([f, t, d]) => (
                <div key={t} className={`mb-2 rounded-lg border border-black/[0.06] bg-white p-2.5 text-[12.5px] font-medium ${col === "In review" ? "shadow-[inset_3px_0_0_#1b36d1]" : ""}`}><Fmt>{f}</Fmt><div className="mt-1.5">{t}</div><div className="mt-1 text-[11px] font-normal text-neutral-500">{d}</div></div>
              ))}
            </div>
          ))}
        </div>
      </Screen>
    ),
  },
  {
    id: "competitors", icon: Swords, label: "Competitors", title: "Watch competitors",
    copy: "Track up to 10 accounts against your own. Flowingo flags a reel that takes off, a follower jump and every paid partnership.",
    screen: (
      <Screen title="Competitors" meta="Refreshed 2 h ago">
        <div className="flex items-center gap-3 rounded-xl border border-red/20 bg-red/[0.04] p-3 text-[13px]"><span className="grid h-7 w-7 place-items-center rounded-lg bg-red text-white">↑</span><div><div className="font-medium">@rivalchai's reel is taking off</div><div className="text-neutral-500">3.4× their usual views, posted yesterday</div></div></div>
        <div className="mt-4 text-[13px]">
          <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-2 pb-2 text-[12px] text-neutral-500"><span>Account</span><span>Engagement</span><span>Reel views</span><span>Posts a week</span></div>
          {[["@chaiandcode", "4.8%", "38k", "4.2", true], ["@rivalchai", "2.6%", "51k", "6.0"], ["@bluebrew.in", "1.9%", "22k", "3.1"], ["@kadakcafe", "2.2%", "17k", "2.5"]].map(([a, e, v, p, you]) => (
            <div key={a as string} className={`grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-2 border-t border-black/[0.06] py-2.5 ${you ? "font-medium" : ""}`}><span className="flex items-center gap-2">{you && <i className="h-1.5 w-1.5 rounded-full bg-red" />}{a}</span><span>{e}</span><span>{v}</span><span>{p}</span></div>
          ))}
        </div>
      </Screen>
    ),
  },
  {
    id: "creators", icon: Search, label: "Creators", title: "Book creators",
    copy: "Look up creators, see fake-follower risk and a ₹ estimate per reel, then track each deliverable and its cost per view.",
    screen: (
      <Screen title="Creators" meta="212 of 300 lookups left">
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-amber-200 to-rose-300 font-display font-semibold">AL</span><div><div className="font-medium">@anaya.lifts</div><div className="text-[12px] text-neutral-500">Fitness · Pune · Hinglish</div></div><span className="ml-auto rounded-lg bg-ink px-3 py-1.5 text-[12px] font-medium text-white">Add to shortlist</span></div>
        <div className="mt-4 grid grid-cols-3 gap-3"><Stat l="Followers" v="48.2k" /><Stat l="Engagement" v="4.1%" c="Tier typical 2.4%" /><Stat l="Per reel" v="₹15,000" /></div>
        <div className="mt-4 flex flex-wrap gap-2 text-[12px]"><span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">Low fake-follower risk</span><span className="rounded-full bg-neutral-100 px-2.5 py-1">6 brand collabs</span><span className="rounded-full bg-neutral-100 px-2.5 py-1">₹9,000 to ₹27,000</span></div>
      </Screen>
    ),
  },
  {
    id: "automations", icon: MessageCircle, label: "Comment to DM", title: "Answer comments",
    copy: "A keyword in a comment, a DM or a story reply sends your message, checks the follow and saves the lead. Only to people who wrote first.",
    screen: (
      <Screen title="Automations" meta="Live">
        <div className="relative space-y-2 pl-5 before:absolute before:bottom-4 before:left-[7px] before:top-4 before:w-px before:bg-black/[0.08]">
          {[["When someone comments", '"planner"'], ["Send a DM", "Thanks for the comment. Tap below for the link."], ["Check", "They follow @chaiandcode"], ["Then send", "The free Notion planner"]].map(([l, v], i) => (
            <div key={l} className="relative rounded-xl border border-black/[0.06] bg-white p-3 text-[13px]"><i className={`absolute -left-[17px] top-4 h-2 w-2 rounded-full ${i === 3 ? "bg-red" : "bg-neutral-300"}`} /><div className="text-[12px] text-neutral-500">{l}</div><div className="font-medium">{v}</div></div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3"><Stat l="DMs sent" v="1,284" c="+41%" /><Stat l="Leads" v="312" /><Stat l="New follows" v="906" /></div>
      </Screen>
    ),
  },
];

export function Tools() {
  const [on, setOn] = useState(0);
  const t = tools[on];
  return (
    <section id="tools" className="scroll-mt-20 bg-white py-24 md:py-36">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <Heading center eyebrow="The workspace" title={<>One workspace. <span className="text-neutral-400">Five jobs.</span></>} sub="Every tab is a tool you would otherwise pay for and log in to separately." />
        <div role="tablist" aria-label="Flowingo tools" className="mx-auto mt-10 flex max-w-3xl flex-wrap justify-center gap-1 rounded-2xl bg-neutral-100 p-1">
          {tools.map((x, i) => (
            <button key={x.id} role="tab" aria-selected={i === on} onClick={() => setOn(i)}
              className={`relative flex items-center gap-2 rounded-xl px-4 py-2.5 text-[14px] font-medium transition-colors ${i === on ? "text-ink" : "text-neutral-500 hover:text-ink"}`}>
              {i === on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-xl bg-white shadow-[0_1px_3px_rgba(0,0,0,.08)]" transition={{ type: "spring", bounce: 0.15, duration: 0.5 }} />}
              <x.icon className={`relative h-4 w-4 ${i === on ? "text-red" : ""}`} strokeWidth={1.7} /><span className="relative">{x.label}</span>
            </button>
          ))}
        </div>
        <div className="mt-12 grid items-center gap-10 lg:grid-cols-[1fr_1.5fr]">
          <AnimatePresence mode="wait">
            <motion.div key={t.id + "c"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease }}>
              <h3 className="font-display text-3xl font-semibold tracking-[-0.03em]">{t.title}</h3>
              <p className="mt-3 text-lg leading-relaxed text-neutral-500">{t.copy}</p>
              <a href="#beta" className="mt-6 inline-flex items-center gap-1.5 text-[15px] font-medium text-red">Join the beta to try it<ArrowRight className="h-4 w-4" /></a>
            </motion.div>
          </AnimatePresence>
          <div className="relative rounded-3xl bg-[radial-gradient(80%_70%_at_20%_0%,rgba(27,54,209,.10),transparent_70%),#f4f4f6] p-5 md:p-8">
            <AnimatePresence mode="wait">
              <motion.div key={t.id} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.98 }} transition={{ duration: 0.4, ease }}>
                {t.screen}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- setup timeline ---------- */
const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_24px_48px_-28px_rgba(20,18,31,.35)]">{children}</div>
);

export function Setup() {
  return (
    <section id="setup" className="scroll-mt-16">
      <Timeline
        heading="Set up Flowingo in 3 steps"
        description="From the Meta login to the first alert takes a few minutes. Nothing to install."
        data={[
          {
            title: "Connect",
            content: (
              <div className="max-w-xl">
                <p className="mb-5 text-lg text-neutral-600">Sign in with Facebook and choose the Instagram account. Insights start the same minute, and Flowingo never sees your password.</p>
                <Card>
                  <div className="mb-3 flex items-center gap-2.5"><img src="/logos/meta.svg" alt="" className="h-5 w-5" /><span className="font-medium">Connect with Meta</span></div>
                  {[["@chaiandcode", "Business account · 48.2k followers", true], ["@chaiandcode.studio", "Creator account · 3.1k followers", false]].map(([h, s, on]) => (
                    <div key={h as string} className={`mb-2 flex items-center gap-3 rounded-xl border p-3 ${on ? "border-red ring-1 ring-red" : "border-black/[0.07]"}`}>
                      <span className="h-8 w-8 rounded-full bg-[conic-gradient(from_200deg,#f58529,#dd2a7b,#8134af,#515bd4,#f58529)]" />
                      <div className="text-[13px]"><div className="font-medium">{h as string}</div><div className="text-neutral-500">{s as string}</div></div>
                      {on && <Check className="ml-auto h-4 w-4 text-red" />}
                    </div>
                  ))}
                  <div className="mt-3 flex items-center justify-between text-[12px] text-neutral-500">Reads insights, comments and messages. Never posts.<span className="rounded-lg bg-ink px-3 py-1.5 font-medium text-white">Connect</span></div>
                </Card>
              </div>
            ),
          },
          {
            title: "Set up",
            content: (
              <div className="max-w-xl">
                <p className="mb-5 text-lg text-neutral-600">Add up to 10 competitors, draft the month's posts and pick one of 8 DM templates.</p>
                <div className="grid grid-cols-2 gap-3">
                  {[["Send a link", "Comment a word, get the link", true], ["Price list", "Answer “price” with your rates"], ["Freebie by email", "Ask for an email, then send it"], ["Discount code", "Followers get the code"]].map(([t, s, on]) => (
                    <div key={t as string} className={`rounded-2xl border bg-white p-4 ${on ? "border-red ring-1 ring-red" : "border-black/[0.07]"}`}><div className="font-medium">{t as string}</div><div className="mt-1 text-[13px] text-neutral-500">{s as string}</div></div>
                  ))}
                </div>
              </div>
            ),
          },
          {
            title: "Grow",
            content: (
              <div className="max-w-xl">
                <p className="mb-5 text-lg text-neutral-600">Flowingo checks every hour and tells you what changed: a missed post, a rival's spike, new leads, and a monthly report.</p>
                <Card>
                  {[["!", "Planned reel not posted", "“Chai or coffee” was due yesterday", "bg-red/10 text-red"], ["↑", "@rivalchai's reel is taking off", "3.4× their usual views", "bg-neutral-100 text-ink"], ["+", "18 new leads", "From the “planner” comment rule", "bg-emerald-50 text-emerald-700"], ["₹", "December report is ready", "Reach, posts, competitors, campaigns", "bg-neutral-100 text-ink"]].map(([i, t, s, c], k) => (
                    <div key={t} className={`flex gap-3 py-2.5 ${k ? "border-t border-black/[0.06]" : ""}`}><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[13px] font-semibold ${c}`}>{i}</span><div className="text-[13px]"><div className="font-medium">{t}</div><div className="text-neutral-500">{s}</div></div></div>
                  ))}
                </Card>
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}

/* ---------- trust ---------- */
const trust = [
  { icon: LogIn, t: "Meta's own login", d: "You pick the account in Meta's window. Flowingo never sees your password." },
  { icon: Ban, t: "Never posts", d: "Nothing is published, edited or deleted on your profile." },
  { icon: MessageCircle, t: "Only people who wrote first", d: "DMs go only to people who commented or messaged first, within Instagram's hourly limits, for rules you switch on." },
  { icon: KeyRound, t: "Encrypted keys", d: "Access keys are encrypted before they are saved." },
  { icon: Server, t: "Hosted in Mumbai", d: "Your workspace is stored and processed in India." },
  { icon: Trash2, t: "Delete on request", d: "Ask and the workspace is deleted with its data." },
];

export function Trust() {
  return (
    <section className="bg-ink py-24 text-white md:py-36">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="max-w-2xl">
          <div className="mb-4 flex items-center gap-2 text-[13px] font-medium text-[#7f95ff]"><ShieldCheck className="h-4 w-4" />Your account</div>
          <h2 className="font-display text-[34px] font-semibold leading-[1.04] tracking-[-0.035em] md:text-[52px]">How Flowingo treats your account</h2>
          <p className="mt-4 max-w-xl text-lg text-white/60">Meta reviews what an app may read and send. Flowingo asks for the least it needs.</p>
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-3xl bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {trust.map(({ icon: Icon, t, d }) => (
            <div key={t} className="group bg-ink p-7 transition-colors hover:bg-[#1c1a28]">
              <Icon className="h-5 w-5 text-[#7f95ff]" strokeWidth={1.6} />
              <div className="mt-5 font-display text-xl font-semibold">{t}</div>
              <p className="mt-2 text-[15px] leading-relaxed text-white/60">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- pricing ---------- */
const plans = [
  { n: "Creator", w: "For one creator account", l: ["One Instagram account", "Analytics and post insights", "Planner with AI captions", "Comment-to-DM automations", "Competitor tracking"] },
  { n: "Brand", w: "For a brand and its team", f: true, l: ["Everything in Creator", "Team roles and post approvals", "Creator search, 300 lookups a month", "Campaigns with cost per view", "Outreach drafts in English or Hinglish"] },
  { n: "Agency", w: "For agencies with many clients", l: ["Everything in Brand", "A workspace for each client", "Clients as viewers who approve posts", "A monthly report per account"] },
];

export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-16 py-24 md:py-36">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <Heading center eyebrow="Pricing" title="Three plans, priced in ₹" sub="Prices come with the public launch. People in the beta hear them first." />
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {plans.map((p) => (
            <div key={p.n} className={`relative overflow-hidden rounded-3xl border p-7 ${p.f ? "border-red/30 bg-white shadow-[0_30px_80px_-40px_rgba(27,54,209,.5)]" : "border-black/[0.07] bg-white"}`}>
              {p.f && <BorderBeam size={120} duration={8} colorFrom="#1b36d1" colorTo="#8f9df0" />}
              <div className="flex items-center justify-between"><div className="font-display text-2xl font-semibold">{p.n}</div>{p.f && <span className="rounded-full bg-red/10 px-2.5 py-1 text-[12px] font-medium text-red">For most teams</span>}</div>
              <div className="mt-1 text-[14px] text-neutral-500">{p.w}</div>
              <div className="mt-6 font-display text-4xl font-semibold tracking-[-0.03em] text-neutral-400">Coming soon</div>
              <a href="#beta" className={`mt-6 flex h-11 items-center justify-center rounded-xl text-[15px] font-medium transition-colors ${p.f ? "bg-red text-white hover:bg-[#142aa8]" : "bg-neutral-100 text-ink hover:bg-neutral-200"}`}>Join the beta</a>
              <ul className="mt-6 space-y-3 border-t border-black/[0.06] pt-6 text-[15px]">
                {p.l.map((x) => <li key={x} className="flex gap-2.5"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${p.f ? "text-red" : "text-neutral-400"}`} />{x}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- faq ---------- */
const faqs = [
  ["What will Flowingo cost?", "Prices in ₹ are set before the public launch. People in the beta hear them first."],
  ["Which Instagram accounts work?", "Business and Creator accounts. Personal accounts are closed to Meta's API, so Flowingo cannot read them."],
  ["Does Flowingo post for me?", "No. It never publishes posts or reels. It sends DMs and comment replies only for automations you switch on."],
  ["Can automated DMs get my account blocked?", "Flowingo writes only to people who commented, messaged or replied first, stays under Instagram's hourly sending limits, and pauses itself when Instagram refuses messages."],
  ["Can my team and clients use it?", "Yes. Invite people as admin, member or viewer. Viewers read and comment; owners and admins approve posts."],
  ["Can a creator remove their data?", "Yes. A creator proves the account is theirs with a code in the bio, and every copy is deleted."],
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="scroll-mt-16 bg-white py-24 md:py-36">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 md:px-8 lg:grid-cols-[1fr_1.4fr]">
        <Heading eyebrow="Questions" title="Before you join" sub={<>Anything else? Ask it in the beta form below.</>} />
        <div className="divide-y divide-black/[0.07] border-y border-black/[0.07]">
          {faqs.map(([q, a], i) => (
            <div key={q}>
              <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-6 py-5 text-left font-display text-lg font-semibold tracking-[-0.01em] md:text-xl">
                {q}<span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border border-black/10 transition-transform duration-300 ${open === i ? "rotate-45 border-red bg-red text-white" : ""}`}>+</span>
              </button>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                    <p className="pb-5 pr-12 text-[16px] leading-relaxed text-neutral-500">{a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- close + footer ---------- */
export function Footer() {
  return (
    <footer id="beta" className="relative overflow-hidden bg-ink text-white">
      <div className="absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_70%_at_50%_0%,rgba(27,54,209,.45),transparent_70%)]" />
      <div className="relative mx-auto max-w-6xl px-5 pt-28 md:px-8 md:pt-36">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.04em] md:text-[64px]">Join the Flowingo beta</h2>
          <p className="mx-auto mt-4 max-w-md text-lg text-white/65">The beta is invite-only. Leave your work email and we write when your workspace is ready.</p>
          <form action="mailto:hello@flowingo.example" method="post" encType="text/plain" className="mx-auto mt-9 flex max-w-lg flex-col gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-2 backdrop-blur-md sm:flex-row">
            <label htmlFor="email" className="sr-only">Work email</label>
            <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@company.in" className="h-12 flex-1 rounded-xl bg-transparent px-4 text-[15px] text-white placeholder:text-white/40 focus:outline-none" />
            <label htmlFor="role" className="sr-only">You run Instagram for</label>
            <select id="role" name="role" required className="h-12 rounded-xl bg-white/10 px-3 text-[14px] text-white focus:outline-none [&>option]:text-ink">
              <option value="">I run Instagram for</option><option>A brand</option><option>Clients, as an agency</option><option>Myself, as a creator</option>
            </select>
            <button type="submit" className="h-12 rounded-xl bg-red px-6 text-[15px] font-medium text-white transition-[background-color,transform] hover:bg-[#142aa8] active:scale-[0.98]">Join the beta</button>
          </form>
        </div>
        <div className="mt-28 grid gap-10 border-t border-white/10 pt-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <img src="/brand/flowingo-horizontal-on-dark.svg" alt="Flowingo" className="h-7 w-auto" />
            <p className="mt-4 max-w-xs text-[15px] text-white/55">One login for your team's Instagram. Made in India.</p>
          </div>
          {[["Product", [["Tools", "#tools"], ["Setup", "#setup"], ["Pricing", "#pricing"]]], ["Help", [["Questions", "#faq"], ["Sign in", "https://flowingo-ten.vercel.app/login/"], ["Creator removal", "https://flowingo-ten.vercel.app/creator-removal"]]], ["Legal", [["Privacy", "https://flowingo-ten.vercel.app/privacy"], ["Terms", "https://flowingo-ten.vercel.app/terms"], ["Data deletion", "https://flowingo-ten.vercel.app/data-deletion"]]]].map(([h, links]) => (
            <div key={h as string}><div className="text-[13px] text-white/40">{h as string}</div><ul className="mt-4 space-y-3 text-[15px]">{(links as string[][]).map(([l, u]) => <li key={l}><a href={u} className="text-white/75 transition-colors hover:text-white">{l}</a></li>)}</ul></div>
          ))}
        </div>
        <div className="select-none pt-16 text-center font-display text-[22vw] font-semibold leading-[0.8] tracking-[-0.06em] text-white/[0.06] md:text-[240px]">flowingo</div>
        <div className="flex flex-col justify-between gap-2 border-t border-white/10 py-6 text-[13px] text-white/40 sm:flex-row">
          <span>© 2026 Flowingo</span><span>Product names and logos are trademarks of their owners</span>
        </div>
      </div>
    </footer>
  );
}
