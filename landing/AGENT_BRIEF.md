# Brief for section agents (Flowingo landing)

Read before writing code:
1. `../DESIGN.md`: the design system. It is the law: tokens, type, motion, do/don't.
2. `../landing-preview/palettes.html` (look at the Pop Candy section): the proven hero and card look.
3. Existing foundation, which you **must not edit**: `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `components/motion/*`, `components/ui/CreatorCard.tsx`, `lib/format.ts`, `data/sample-creators.json`. If you need a token or a change there, say so in your report.

## Stack
- Next.js 16 (App Router) and React 19.3, TypeScript strict. Tailwind v4: tokens are in `@theme`, so classes like `bg-lilac text-ink bg-violet text-violet-strong bg-sun bg-mint bg-coral text-muted font-display rounded-[16px] shadow-[var(--shadow-card)]` work.
- Helper classes in globals.css: `.btn .btn-primary .btn-secondary .chip .container-x .section-y .tabular`.
- `motion` (`import { motion } from "motion/react"`), `gsap` + `@gsap/react` (`useGSAP`), `ScrollTrigger` (already registered in `components/motion/SmoothScroll.tsx`; just import it), `three`, `@react-three/fiber`, `@react-three/drei`, `lucide-react`, `lottie-react`, `vanilla-tilt`, `clsx`.
- Shared helpers: `Reveal` (`@/components/motion/Reveal`) for clip-path reveals, `CreatorCard` (`@/components/ui/CreatorCard`, props `{ c, tone?, className? }`), `compact`, `inr`, the `Creator` type (`@/lib/format`), and sample data in `@/data/sample-creators.json`.
- Easing: CSS `var(--ease-out)` / `var(--ease-in-out)`; in JS use `[0.23, 1, 0.32, 1]` and `[0.77, 0, 0.175, 1]`.
- Packages may still be installing. If an import is missing, wait and retry; never install packages yourself (report the need).

## Contracts (named exports, exact)
| File | Export |
|---|---|
| `components/sections/Nav.tsx` | `Nav()`. Uses `<LogoDraw />` from `@/components/brand/LogoDraw` |
| `components/brand/LogoDraw.tsx` | `LogoDraw({ className?, tone?: "light" \| "dark" })`. Horizontal logo inline SVG (copy the paths from `public/brand/flowingo-horizontal.svg` / `-on-dark.svg`). The wave crossbar draws in once on load |
| `components/sections/Hero.tsx` | `Hero()`. Uses `<HeroVisual />` from `@/components/hero/HeroVisual` |
| `components/hero/HeroVisual.tsx` | `HeroVisual({ className? })` |
| `components/sections/NicheMarquee.tsx` | `NicheMarquee()` |
| `components/sections/AudienceSwitcher.tsx` | `AudienceSwitcher()`, `id="audience"` |
| `components/sections/HowItWorks.tsx` | `HowItWorks()`, `id="how"` |
| `components/sections/Features.tsx` | `Features()`, `id="features"` |
| `components/sections/LiveDemo.tsx` | `LiveDemo()`, `id="demo"` |
| `components/sections/Why.tsx` | `Why()`, `id="why"` |
| `components/sections/Faq.tsx` | `Faq()`, `id="faq"` |
| `components/sections/Waitlist.tsx` | `Waitlist()`, `id="waitlist"` |
| `components/sections/Footer.tsx` | `Footer()` |

Nav links: For brands / For agencies / For creators go to `#audience` (append `?for=brands|agencies|creators` is NOT needed; plain `#audience`), plus How it works `#how`, FAQ `#faq`, and the primary CTA "Join waitlist" to `#waitlist`.

## Product facts (the only claims allowed)
- Flowingo is an Instagram creator discovery and campaign tool for India, used by brands, agencies and creators. It is in early access with a **waitlist only**: no signup, pricing or login yet.
- Data comes from the **official Meta Instagram Graph API** (Business Discovery). There is no scraping. It covers Instagram **Business and Creator** accounts.
- **Search in plain words or Hinglish:** "fitness creators in Pune under ₹20k", "food bloggers Jaipur Hindi".
- Each creator shows: followers, engagement rate, reel views, posting rhythm, a **fake-follower risk band** (low / check), a **₹ cost estimate per reel** (range, from median reel views × tier rate, adjusted for niche, engagement, city tier and language), city tier, language, brand collabs, and niche (AI-tagged, editable).
- **Shortlists** export to a client-ready PDF report and CSV/Google Sheets.
- **Campaigns:** track posts, UTM links per creator, and a pipeline (contacted → confirmed → posted).
- **Claude connector:** search creators and build shortlists from a Claude chat (MCP).
- It never posts, comments or messages on Instagram for you.
- **Don't claim:** database size, customer counts, testimonials, logos of clients, prices, "AI-powered" hype, or uptime. Demo data must be labelled "Sample data, not real creators".
- Copy is English, short and warm. Buttons name the action ("Join the waitlist").

## Quality rules (from DESIGN.md, summarised)
- Each section gets one authored motion moment. Every animation has a reduced-motion path (`useReducedMotion` / `matchMedia`). Hover effects sit behind `(hover: hover) and (pointer: fine)`. Never use `transition: all`, never `scale(0)`, and use only transform/opacity/clip-path/filter.
- Accents are fills only, and text on them is ink. Violet text on lilac must use `text-violet-strong`.
- No eyebrow/kicker labels above headings. No gradient text. No same-size icon+title+text card grids. No emoji icons; use Lucide.
- Mobile at 360px: no horizontal scroll, tap targets ≥ 44px, inputs ≥ 16px.
- Semantic HTML with headings in order (one h1, in Hero), and accessible names on controls.

## Verify your files (don't run `next build` or `next dev`; other agents share the folder)
`npx tsc --noEmit -p .` (fix errors in YOUR files and ignore others' missing modules) and `npx eslint <your files>`.
Report back briefly: files written, what each moment does, anything you need from the foundation.
