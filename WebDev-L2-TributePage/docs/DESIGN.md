# Design architecture: Steve Jobs tribute page

This document holds the design decisions for the tribute page. Every later build stage follows it.
If code and this document disagree, update one of them on purpose. Do not let them drift.

---

## 1. Brief

| | |
|---|---|
| **Subject** | Steve Jobs (1955–2011), co-founder of Apple, NeXT founder and Pixar CEO |
| **Audience** | Internship reviewers and general visitors who know the name but not the details |
| **Primary job** | Tell his story accurately, show the work, and cite every fact, quotation and image |
| **Tone** | Cinematic and restrained, like a keynote stage. No hagiography and no invented quotes |

## 2. Concept: "connecting the dots"

The 2005 Stanford commencement address is the backbone of the page. In it, Jobs argued that you cannot connect the dots
of your life looking forward, only looking backwards. The page is built on that idea:

- **The memorable element** is the timeline. A thin gold thread draws downwards as the visitor scrolls and links one dated
  moment to the next. This is where all of the page's visual boldness goes.
- **Everything else stays quiet.** Each section puts one idea on a black stage: one photograph, one heading, one passage
  of text. There are no card grids, gradient washes or decorative icons.
- **Typography carries the personality.** Playfair Display at very large sizes does the work that imagery would do on
  a lesser page. Jobs credited a calligraphy class at Reed College with shaping the Mac's typography, so it fits that
  type is the main design material here. (This attribution comes from the Stanford speech and is checked in the
  sources stage.)

### What was revised after review against the brief

| First idea | Why it was rejected | Replacement |
|---|---|---|
| Gold uppercase eyebrow label above every heading ("CHAPTER ONE") | Generic template chrome that says nothing | No eyebrows. Section headings stand alone |
| Product grid of identical rounded cards | The SaaS card kit, and the wrong register for a tribute | A typographic list. Each product is a row with its year, name and one sourced line |
| Fade-and-slide-up animation on every section | Scattered motion reads as generated and costs performance | Only one motion system: the timeline thread. The hero gets a single, short reveal on load |
| Gold accent on one word of the hero headline | The commonest generated-headline tell | The name is set whole in white. Gold is kept for the thread, the active link and focus rings |
| Numbered markers (01 / 02 / 03) on every section | The sections are not a sequence | Numbers are used only where the content is a sequence: the three Stanford stories, which he numbered himself |

## 3. Design tokens

All tokens live at the top of `style.css` as CSS custom properties.

### Colour

| Token | Hex | Role |
|---|---|---|
| `--color-bg` | `#080808` | Page background (the stage) |
| `--color-surface` | `#151515` | Raised areas: open mobile menu, quote panels, footer |
| `--color-text` | `#FFFFFF` | Headings and body text |
| `--color-text-muted` | `#A1A1AA` | Dates, captions, credits, secondary copy |
| `--color-accent` | `#C8A96B` | Timeline thread, active navigation, focus rings, links |
| `--color-line` | `rgb(255 255 255 / 0.1)` | Hairlines between rows |

Contrast ratios (WCAG 2.2, computed):

| Foreground | on `#080808` | on `#151515` |
|---|---|---|
| White `#FFFFFF` | 20.03 : 1 | 18.26 : 1 |
| Muted `#A1A1AA` | 7.81 : 1 | 7.13 : 1 |
| Gold `#C8A96B` | 8.91 : 1 | 8.12 : 1 |

Every pairing passes AAA (7 : 1) for body text. Dark text on a gold button (`#080808` on `#C8A96B`) is 8.91 : 1.

### Type

| Role | Family | Weight | Notes |
|---|---|---|---|
| Display (hero name, section headings, pull quotes) | Playfair Display | 400, 400 italic | Tight tracking (-0.02em), line-height 1.05 |
| Body, navigation, captions | Inter | 400, 500, 600 | Line-height 1.65, measure capped at 65ch |

The scale follows the classic typographic scale from *The Elements of Typographic Style*:
14, 16, 18, 21, 24, 36, 48, 60 and 72 px. Display sizes above 72 px are fluid (`clamp()`).

| Token | Size | Use |
|---|---|---|
| `--step--1` | 14 px | Credits, captions, small print |
| `--step-0` | 16 px | Navigation, UI text |
| `--step-1` | 18 px | Body text |
| `--step-2` | 21 px | Lead paragraphs |
| `--step-3` | 24 px | Sub-headings, timeline years |
| `--step-4` | 36 px | Small display |
| `--step-5` | 48 px | |
| `--step-6` | 60 px | |
| `--step-7` | 72 px | |
| `--text-h2` | 36 → 60 px (fluid) | Section headings |
| `--text-hero` | 60 → 176 px (fluid) | The name in the hero |

Typographic rules:

- No all-caps labels and no letter-spaced eyebrows.
- Text is set in sentence case.
- Quotations use real curly quotes (“ ” ‘ ’) and en dashes for ranges (1955–2011).
- Text is left-aligned. Only short pull quotes may be centred.

### Space and layout

| Token | Value |
|---|---|
| `--space-1 … --space-9` | 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4 and 6 rem |
| `--section-space` | `clamp(5rem, 3rem + 8vw, 10rem)`: vertical padding of each section |
| `--container` | 75rem (1200 px) maximum content width |
| `--gutter` | `clamp(1.25rem, 4vw, 3rem)`: inline page padding |
| `--measure` | 65ch: maximum width of running text |
| `--header-h` | 4rem: fixed header height, also used as `scroll-padding-top` |

### Motion

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Everything that enters |
| `--dur-fast` | 200 ms | Hover and focus states |
| `--dur-base` | 400 ms | Opening and closing the menu, header state |
| `--dur-slow` | 900 ms | Hero reveal |

Motion only ever animates `opacity` and `transform`, which the browser can composite cheaply. Under
`prefers-reduced-motion: reduce`, the thread is drawn in full straight away and all transitions are cut to near zero.

## 4. Page architecture

```text
┌──────────────────────────────────────────────────────────────┐
│ Skip link (visible on focus)                                  │
│ Header: wordmark ·········· Life  Timeline  Stanford …  [Menu]│  fixed, 64 px
├──────────────────────────────────────────────────────────────┤
│ HERO  #top                                                     │
│   Steve Jobs                           ┌──────────────┐        │
│   1955–2011                            │  portrait    │        │
│   one plain sentence on who he was     │  (7 cols)    │        │
│                                        └──────────────┘        │
├──────────────────────────────────────────────────────────────┤
│ LIFE  #life        heading · two-column prose · one photo     │
├──────────────────────────────────────────────────────────────┤
│ TIMELINE  #timeline                                           │
│   1955 ●  event, one or two sourced lines                     │
│        │  (the gold thread draws as you scroll)               │
│   1976 ●  event                                               │
│        │                                                      │
│   …                                                           │
├──────────────────────────────────────────────────────────────┤
│ STANFORD, 2005  #stanford   three numbered stories + quote    │
├──────────────────────────────────────────────────────────────┤
│ WORK  #work         typographic list: year · product · line   │
├──────────────────────────────────────────────────────────────┤
│ IN HIS WORDS  #words  verified quotations, each with source   │
├──────────────────────────────────────────────────────────────┤
│ SOURCES  #sources   references and image credits              │
├──────────────────────────────────────────────────────────────┤
│ Footer: project note · not affiliated with Apple Inc.         │
└──────────────────────────────────────────────────────────────┘
```

### Responsive behaviour

| Breakpoint | Layout |
|---|---|
| < 48em (768 px) | One column. Navigation collapses into a full-screen menu. The thread runs down the left edge |
| 48em – 64em | Two-column prose, wider imagery. Menu still collapsed |
| ≥ 64em (1024 px) | Navigation inline in the header. Hero name and portrait side by side. The timeline thread is centred and events alternate sides |
| ≥ 90em (1440 px) | Same layout, with more generous spacing. The content width is capped at 1200 px |

The layout is mobile-first (`min-width` queries) and works without horizontal scrolling down to 320 px.

## 5. Components

| Component | File / selector | Behaviour |
|---|---|---|
| Skip link | `.skip-link` | Hidden until focused, then jumps to `#main` |
| Header | `.site-header` | Transparent over the hero. Gains a solid background and a hairline once the page scrolls (`[data-scrolled]`) |
| Navigation | `.site-nav` | Inline at ≥ 64em. Below that it is a full-screen panel opened by `.nav-toggle` |
| Menu toggle | `.nav-toggle` | `aria-expanded` and `aria-controls`. Escape closes the menu and returns focus to the toggle. While it is open, `main` and the footer are `inert` |
| Active link | `.site-nav a[aria-current]` | Set by an `IntersectionObserver` as sections enter the middle of the viewport |
| Timeline *(stage 4)* | `.timeline` | Ordered list (`<ol>`). The thread's `scaleY` follows scroll progress |
| Figure *(stage 3)* | `.figure` | `<figure>` with `<figcaption>`. The credit line links to the image's licence |

### Progressive enhancement

- Without JavaScript, all content and the navigation list are visible. CSS `@media (scripting: enabled)` decides whether
  the mobile menu is collapsed, so there is no flash of hidden content and no inline script.
- Smooth scrolling is applied in CSS, and only under `prefers-reduced-motion: no-preference`.

## 6. Content and sourcing policy

1. **No invented facts.** Every date, title and claim on the page must trace to a reference listed in
   `docs/SOURCES.md` (written in stage 2).
2. **No invented or paraphrased quotations.** A quotation appears only if it can be checked against a primary or reliable
   source, such as the Stanford University transcript of the 2005 address. Widely shared quotes that cannot be traced
   are left out.
3. **Images** come only from sources with a clear free licence (for example Wikimedia Commons, CC BY, CC BY-SA or
   public domain). Each one has its author, licence and source URL recorded, and is credited on the page.
4. **No impersonation.** The page does not use Apple logos or trademarks as decoration, and it says that it is not
   affiliated with Apple Inc.

## 7. File architecture

```text
WebDev-L2-TributePage/
├── index.html          # Semantic structure and content
├── style.css           # Tokens, base, layout, components, sections, motion
├── script.js           # Navigation, header state, active section, timeline (later)
├── assets/
│   └── images/         # Optimised local photographs (stage 2)
├── docs/
│   ├── DESIGN.md       # This document
│   └── SOURCES.md      # Fact, quote and image references (stage 2)
├── screenshots/        # Review screenshots used in the README (stage 7)
└── README.md
```

### CSS order (`style.css`)

1. Design tokens
2. Reset
3. Base elements and typography
4. Layout primitives (`.container`, `.section`, `.prose`)
5. Utilities (`.visually-hidden`, `.skip-link`)
6. Components (header, navigation, toggle, footer)
7. Sections (hero, life, timeline, stanford, work, words, sources), added stage by stage
8. Motion and reduced-motion overrides

Class names follow a light BEM style (`.block__element--modifier`). JavaScript hooks use `data-*` attributes, never
styling classes, so markup can be restyled without breaking behaviour.

### JavaScript (`script.js`)

The script is a single strict-mode IIFE with no dependencies. It is split into independent modules, each with an
`init` function that exits quietly if its markup is missing:

1. `initHeader()`: scrolled state, updated through `requestAnimationFrame`
2. `initNavigation()`: mobile menu toggle, Escape key, `inert`, closing on resize to desktop
3. `initSectionTracking()`: sets `aria-current` on the active navigation link
4. `initTimeline()` *(stage 4)*: thread progress and reaching each dot

## 8. Build stages

| Stage | Scope | Status |
|---|---|---|
| 1 | Project setup, design architecture, tokens, page shell, accessible navigation | Done |
| 2 | Research: verify facts, quotations and image licences. Write `docs/SOURCES.md` and add optimised images | Next |
| 3 | Hero and Life sections with real content and photography | |
| 4 | Timeline with the scroll-drawn thread | |
| 5 | Stanford 2005, Work and In his words sections | |
| 6 | Sources and credits section, footer | |
| 7 | Responsive, accessibility and performance testing at 320, 768, 1024 and 1440 px. Screenshots | |
| 8 | Final README | |
