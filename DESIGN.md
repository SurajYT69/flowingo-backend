# Flowingo design system

This system applies to the new landing page (Next.js) and the React app that follows it. It replaces the old graphite/flamingo "casting desk" kit, which is retired; `web/` still uses it until that app is rebuilt.

**Personality:** playful, smart, friendly, fast. It is colourful without being childish. The colour stays confident and the motion stays crisp. Every number shown is a real number.
**Audience:** Indian brands, agencies and creators. Copy is in English for now.
**Feel reference:** a sticker book laid over a precise tool. The surface is playful and the data underneath is exact.

---

## 1. Colour: "Pop Candy"

### Base tokens
| Token | HEX | Role |
|---|---|---|
| `--lilac` | `#F3EEFF` | Page background |
| `--white` | `#FFFFFF` | Cards, inputs, raised surfaces |
| `--ink` | `#14121F` | Text, wordmark, dark sections |
| `--violet` | `#6B4EFF` | Brand: logo f, primary buttons, focus, links |
| `--violet-strong` | `#5A3FE6` | Violet *text* on lilac, button hover/pressed |
| `--sun` | `#FFD23F` | Accent: highlights, stickers, "selected" marks |
| `--mint` | `#3DDC97` | Accent: positive or low-risk states |
| `--coral` | `#FF6B6B` | Accent: attention, "check this" badges |
| `--muted` | `#5B5670` | Secondary text |
| `--muted-ink` | `#B9B4CC` | Secondary text on ink bands only |
| `--line` | `color-mix(in oklab, var(--ink) 10%, var(--lilac))` | Hairlines, card outlines |
| `--danger` | `#C2261B` | Form errors (text) |

### Verified contrast (WCAG)
| Pair | Ratio | Use |
|---|---|---|
| ink on lilac | 16.3 : 1 | all body text ✓ |
| muted on lilac / white | 6.1 / 7.0 : 1 | secondary text ✓ |
| white on violet | 5.05 : 1 | primary button label ✓ |
| violet on white | 5.05 : 1 | links on cards ✓ |
| violet on lilac | **4.44 : 1** | ✗ for body text. Use `--violet-strong` (5.6 : 1) |
| ink on sun / mint / coral | 12.8 / 10.5 / 6.7 : 1 | chip labels ✓ (always ink, never white) |
| muted-ink on ink | 9.21 : 1 | secondary text on ink bands ✓ |
| violet on ink | 3.66 : 1 | logo and large display only |
| danger on white | 5.9 : 1 | error text ✓ |

### Rules
- Lilac is the page and white is the raised surface. Ink fills full-bleed dark sections (footer, the "how it works" band).
- **Violet appears once per viewport as the action:** the one primary button, the logo, the focus ring. Spreading it everywhere kills the signal.
- Accents are **fills only** (chips, highlight bars, stickers, blobs). Text on them is always ink. Never use an accent as text colour.
- In data states (risk badges, errors, status), mint means positive and coral means attention, in every view. Never swap them there. §5 chips (niches, cities, estimate factors) may use sun/mint/coral fills with ink text as decoration.
- Theme the browser's own surfaces too: `::selection { background: var(--sun); color: var(--ink) }`, `caret-color: var(--violet)`, a scrollbar thumb in `--line`, and `accent-color: var(--violet)` on checkboxes and radios.

---

## 2. Type

Both faces come from the Adobe Fonts web project **"Flowingo"**, kit `icn5lzn`:
`<link rel="stylesheet" href="https://use.typekit.net/icn5lzn.css">` goes in `app/layout.tsx` `<head>`, with `preconnect` to `use.typekit.net` and `p.typekit.net`.
Before launch, cut the kit to **Gelica 300i, 600i, 900** and **Sofia Pro Soft 400, 500, 700**. It currently holds all 14 Gelica styles.

| Role | Family | Weight | Size (clamp) | Line-height | Tracking |
|---|---|---|---|---|---|
| Display (hero h1) | `gelica` | 900 | `clamp(44px, 6vw, 88px)` | 0.98 | -0.03em |
| Display accent word | `gelica` | 600 italic | inherits | | -0.02em |
| H2 section | `gelica` | 900 | `clamp(32px, 4vw, 56px)` | 1.05 | -0.025em |
| H3 card/feature | `gelica` | 700 | `22–28px` | 1.15 | -0.01em |
| Body large | `sofia-pro-soft` | 400 | `clamp(17px, 1.4vw, 20px)` | 1.55 | 0 |
| Body | `sofia-pro-soft` | 400 | 16px | 1.6 | 0 |
| UI / labels / buttons | `sofia-pro-soft` | 500–700 | 14–16px | 1.3 | 0 |
| Numbers (₹, counts, ER) | `sofia-pro-soft` | 700 | any | | `font-variant-numeric: tabular-nums` |

- Fallbacks: `gelica, Georgia, serif` and `"sofia-pro-soft", system-ui, sans-serif`. Set `font-display: swap` (the kit's default). To avoid a layout shift, size-adjust the fallback in the next step of the build (see §8).
- Headings use `text-wrap: balance` and body uses `text-wrap: pretty`. Body measure is 60–70ch.
- Hierarchy comes from Gelica's weight contrast (900 vs 300/600 italic), not from colour. No gradient text.
- No eyebrows or kickers above headings. The heading carries itself.
- ₹ is set in Sofia Pro Soft, which has the glyph. Write `₹&nbsp;12,500` with a non-breaking space so the ₹ never wraps away from its number.

---

## 3. Space, shape, depth

- **Spacing scale (px):** 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Use tight spacing inside groups and generous spacing between sections. Leave more room above a heading than below it.
- **Section padding:** `clamp(64px, 10vw, 128px)` vertical. Max content width 1200px, gutters `clamp(16px, 4vw, 48px)`.
- **Radii:** 12px inputs/small cards, 16px cards, 24px panels and frames, 999px only for buttons and chips.
- **Elevation:** declare it once, as either a hairline or a shadow, never both at full strength.
  - `--shadow-card: 0 0 0 1px var(--line), 0 14px 30px -18px rgb(20 18 31 / .35)`
  - `--shadow-pop: 0 18px 40px -20px rgb(20 18 31 / .45)` for floating search, stickers and the hero demo
  - `--shadow-violet: 0 10px 22px -10px rgb(107 78 255 / .6)` for the primary button only
- **Stickers:** tilted accent tiles (`rotate(-4deg … 4deg)`) carrying a short Gelica italic line. Use at most one per section; this is the signature playful device.
- **Blobs:** solid accent circles behind demos at 50–60% opacity, cropped by the section edge. No gradients, glass or grain.

---

## 4. Logo

The logo kit is in `logo/final/`. Rules are in `logo/final/GUIDELINES.md`.
- Header: `flowingo-horizontal.svg`, 28–32px tall. Dark sections use `flowingo-horizontal-on-dark.svg`.
- Favicon and PWA come from `logo/final/web/`. Paste `head-snippet.html` into the layout metadata.
- The wave always rises to the right. Never put the f in accent colours, and never retype the wordmark in a font.

---

## 5. Components

### Button
| Variant | Style |
|---|---|
| Primary | violet fill, white 700 label, `--shadow-violet`, radius 999, padding 14×24 (lg 16×28) |
| Secondary | transparent, ink label, `inset 0 0 0 2px var(--line)` |
| Text link | `--violet-strong`, underline offset 0.2em, thickness 1.5px |

- `:active` → `transform: scale(0.97)`, 160ms `--ease-out`.
- Hover (fine pointers only) → background `--violet-strong`, lift `translateY(-1px)`, 200ms `ease`.
- Focus → `outline: 3px solid var(--violet); outline-offset: 3px` (ink outline on violet surfaces).
- Disabled → 45% opacity, `cursor: not-allowed`, no hover lift. Loading → the label crossfades to a spinner with `filter: blur(2px)` during the swap and the width stays fixed.

### Chip / tag
Accent fill, ink label 500 at 13px, padding 6×12, radius 999. Use it for niches, cities and budgets. A selected chip gets an ink 2px ring.

### Search bar (hero + demo)
White, radius 18, `--shadow-pop`, a 22px Lucide `Search` icon in violet, 17px text. No `kbd` hint (the hero box is a link to the demo, not a real input). Placeholder text is a real example query ("fitness creators in Pune under ₹20k") at `--muted`.

### Creator card
White, radius 16, `--shadow-card`. Layout: avatar tile (52px, radius 16, accent fill) · handle (700) + city · niche (`--muted`) · stats row (followers, ER, tabular) · price block on the right (Gelica 700 `₹`, "per reel, est." at 12px) · risk badge (mint = low, coral = check).
Every demo card carries a visible "Sample data" label. Never show a real creator without consent.

### Audience switcher (Brands / Agencies / Creators)
A segmented control. Animate the active pill with the **clip-path duplicate technique** (§6), not by sliding a background div, so the label colour flips cleanly.

### Waitlist form
Fields: email (or IG handle) and a role select (Brand / Agency / Creator). Labels sit visible above the fields, not as placeholders. Inputs are 16px or larger so iOS doesn't zoom. Errors go below the field in `--danger` text naming the fix ("Enter an email like name@brand.in"). The success state replaces the form inline, with a single sticker.

### Third-party components
Magic UI and React Bits pieces are copied in and **restyled to these tokens**. Strip their default gradients, shine borders, glows and beams. Each one keeps its motion only if that motion follows §6.

### Nav
Sticky, lilac at 90% + `backdrop-filter: blur(10px)` once scrolled (a purposeful effect: it keeps text readable over content). Logo left, three audience links, primary "Join waitlist" right. On mobile, links collapse into a sheet.

---

## 6. Motion

**Principle:** motion explains the product or answers the user. Nothing moves "because it looks cool" on something seen often. A landing page is seen once, so the hero earns delight; controls stay crisp.

### Tokens
```css
--ease-out:    cubic-bezier(0.23, 1, 0.32, 1);    /* enters, presses, most UI */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);   /* on-screen movement, morphs */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);    /* mobile nav sheet */
--spring-pop:  { type: "spring", duration: 0.5, bounce: 0.25 }   /* Motion: stickers, card pop (playful, rare) */
--spring-ui:   { type: "spring", duration: 0.35, bounce: 0.1 }   /* Motion: switcher, layout shifts */
```
Never use `ease-in` on UI. Never use `transition: all`. Never animate from `scale(0)`: start at `scale(0.95)` + `opacity: 0`.

### Durations
| Element | Duration |
|---|---|
| Button press | 120–160ms |
| Hover colour/lift | 200ms `ease` |
| Chips, tooltips, small popovers | 150–200ms |
| Mobile nav sheet | 400ms `--ease-drawer` |
| Section reveals | 500–700ms `--ease-out` (marketing, allowed to be longer) |
| Exit | always faster than the matching enter (e.g. 250 → 180ms) |

### The authored moments (one per section)
1. **Hero:** the search bar types a real query (≈38ms per character). Three creator cards then pop in with `--spring-pop`, staggered 0 / 60 / 110ms (non-uniform), and the "3 matches" sticker lands last with a 4° tilt. This one moment explains the product.
2. **Logo wave:** on first load, the f's crossbar draws in (GSAP DrawSVG, i.e. `stroke-dashoffset`) over 700ms `--ease-out`. It plays once and never loops.
3. **How it works (search → shortlist → campaign):** GSAP ScrollTrigger pins the band; each step's illustration morphs into the next with `--ease-in-out`, scrubbed to scroll. Use the ink section.
4. **3D hero object (React Three Fiber):** a slow-floating stack of creator cards follows the pointer through a spring (`useSpring`, stiffness 100, damping 12). It is decorative, so the ceiling is subtle rotation (max 8°).
5. **Feature reveals:** images and panels reveal with `clip-path: inset(0 0 100% 0) → inset(0)` when they enter the viewport (`once: true`, margin -100px). Each section gets a different moment; never use one identical fade-up on every block.

### Interaction rules
- Pressables scale to 0.97 on `:active`; the scale lives on the element, not a wrapper. Exception: a clip-path tab bar scales its whole tablist (0.98) so the active overlay copy moves with it.
- Hover effects go behind `@media (hover: hover) and (pointer: fine)`.
- Popovers and selects open from their trigger (`transform-origin` at the trigger). Only modals stay centred.
- Use CSS transitions, not keyframes, for anything that can retrigger fast (switcher, chips, toasts), so it stays interruptible.
- Animate only `transform`, `opacity`, `clip-path` and `filter` (blur ≤ 8px). Never animate width, height, top/left or padding.
- One exception: native `<details>` accordions may animate `block-size` via `interpolate-size: allow-keywords` and `::details-content` (reduced motion: no animation). It is the only height animation allowed.
- Smooth scroll uses **Locomotive Scroll v5** (Lenis inside), synced to GSAP ScrollTrigger on one rAF. Its `data-scroll-speed` gives light parallax to blobs and stickers only, never to text. Touch devices keep native scroll, and so does reduced motion.
- **Card tilt:** Vanilla-Tilt on feature cards only, max 6°, glare off, `(hover: hover) and (pointer: fine)` only, and off on reduced motion.
- **Niche marquee:** the one allowed loop besides the 3D float. It is linear, about a 40s cycle, pauses on hover and focus, and becomes a static wrapped row on reduced motion.
- Toasts (if any) use Sonner defaults at bottom-centre.

### Reduced motion
`prefers-reduced-motion: reduce` means fewer and gentler animations, not none. The query shows fully typed, cards fade in (opacity only, 200ms), the ScrollTrigger pin turns into stacked static steps, the 3D hero is replaced by its static poster image, smooth scroll is off, the marquee is static, tilt is off, and Lottie icons show their final frame.

---

## 7. Imagery and icons

- **Icons:** Lucide for every UI icon, 1.75–2px stroke, 20/24px, coloured ink or violet. No emoji as icons.
- **Lottie:** only for the 3 feature illustrations (search, risk check, ₹ estimate). Each is licence-checked (LottieFiles free licence or our own), recoloured to the palette, under 40 KB, played once on view, and shows its final frame on reduced motion.
- **3D hero:** creator cards and stickers in the palette, soft matte material, a lilac environment. Serve a pre-rendered poster (AVIF/WebP) to low-end devices (`navigator.hardwareConcurrency <= 4` or `deviceMemory <= 4`) and on reduced motion.
- **Photos:** none of real creators without consent. Product UI screenshots come from the actual app. Generated illustrative imagery, if used, follows the palette and is labelled as illustrative where it could be mistaken for real data.

---

## 8. Quality floor (check before shipping a section)

- Contrast meets the §1 table, with violet text on lilac always `--violet-strong`.
- Focus is visible on every control, the tab order is logical, the form has labels and errors are announced (`aria-live="polite"`).
- Mobile works at 360px: no horizontal scroll, tap targets ≥ 44px, inputs ≥ 16px, `100dvh` not `100vh`, and safe-area insets on the sticky nav.
- Layout shift: reserve space for the hero demo and 3D canvas, and match the Gelica/Sofia fallback metrics so the font swap doesn't jump. Target CLS < 0.05.
- Performance: lazy-load the R3F canvas below LCP. The hero headline is real HTML text and is the LCP element. JS for animations is split per section.
- Copy is in the product's language. Buttons name their action ("Join the waitlist", not "Submit"). No fake testimonials, logos or counts.

## 9. Don't
- No gradients on text or buttons, glassmorphism as decoration, neon glows, or hard offset "brutalist" shadows.
- No same-size icon + heading + text card grids as page structure.
- No accent colours as text, no white text on sun/mint/coral.
- No looping animations except the 3D float and the niche marquee. No bounce on functional controls.
- No custom cursors. Glass or blur is allowed only on the sticky nav.
- No flamingo imagery; the owner rejected that reference.
