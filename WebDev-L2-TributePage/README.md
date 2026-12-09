# Steve Jobs: A Tribute

A cinematic, single-page tribute to Steve Jobs (1955–2011), built with **HTML5, CSS3 and vanilla JavaScript**.
Every fact, quotation and photograph on the page is backed by a cited source.

> OASIS INFOBYTE – Web Development & Designing Internship · **Level 2 · Task 2: Tribute Page**

> **Status: stage 1 of 8 (project setup and design architecture).** The page shell, design system and accessible
> navigation are in place. The content sections are empty until their sources are verified (stage 2).
> See [Build stages](#build-stages).

---

## Concept

The page is built around an idea from Jobs's 2005 Stanford commencement address: you can only connect the dots of a life
by looking backwards. A gold thread draws down the timeline as you scroll and links each dated moment to the next.
The rest of the page stays quiet: one idea at a time, on a black stage.

The full design rationale is in [docs/DESIGN.md](docs/DESIGN.md).

## Design system

| Token | Value | Role |
|---|---|---|
| Background | `#080808` | The stage |
| Surface | `#151515` | Mobile menu, footer, panels |
| Text | `#FFFFFF` | Headings and body |
| Muted text | `#A1A1AA` | Dates, captions, credits |
| Accent | `#C8A96B` | Timeline thread, active link, focus ring |
| Display font | Playfair Display | Name, headings, quotations |
| Body font | Inter | Body text, navigation, captions |

The type scale follows the classic typographic scale (14, 16, 18, 21, 24, 36, 48, 60 and 72 px).
Display sizes are fluid, set with `clamp()`.

## What works now (stage 1)

- Semantic page shell: skip link, `header`, `nav`, `main`, seven labelled sections and a `footer`
- Fixed header that turns from transparent to blurred glass once the page scrolls
- Navigation:
  - Inline links on desktop (≥ 1024 px)
  - A full-screen menu on smaller screens, with a toggle that uses `aria-expanded` and `aria-controls`
  - Escape closes the menu and returns focus to the toggle
  - While the menu is open, the page behind it is `inert` and cannot scroll
  - Choosing a link closes the menu
  - Widening the window to desktop size closes the menu
- The link of the section in view is marked with `aria-current`, and gold underlines it
- Hero name reveal on load: a single, short animation
- Smooth scrolling, offset for the fixed header
- `prefers-reduced-motion` is respected: animation and smooth scrolling are turned off
- Visible gold focus rings for keyboard users
- Progressive enhancement: without JavaScript the navigation list is shown as plain links, and nothing is hidden

## Technologies

- **HTML5**: semantic landmarks, `aria-labelledby` sections, `<time>`
- **CSS3**: custom properties (design tokens), Flexbox, Grid, `clamp()`, `backdrop-filter`,
  `@media (scripting)` and `prefers-reduced-motion`
- **JavaScript (ES2020, vanilla)**: `IntersectionObserver`, `matchMedia`, `inert`, `requestAnimationFrame`.
  No frameworks or libraries
- **Google Fonts**: [Inter](https://fonts.google.com/specimen/Inter) and
  [Playfair Display](https://fonts.google.com/specimen/Playfair+Display), both under the SIL Open Font License

## Project structure

```text
WebDev-L2-TributePage/
├── index.html      # Page structure and content
├── style.css       # Design tokens, base, layout, components, sections, motion
├── script.js       # Header state, navigation, section tracking (timeline in stage 4)
├── docs/
│   └── DESIGN.md   # Design architecture and decisions
└── README.md
```

Later stages add `assets/images/` (photographs), `docs/SOURCES.md` (references) and `screenshots/`.

## How to run

No build step or installation is needed.

**Option 1: open the file directly.** Double-click `index.html`.

**Option 2: use a local server (recommended).**

```bash
# from inside the WebDev-L2-TributePage folder
python -m http.server 8000
# then visit http://localhost:8000
```

You can also use the **Live Server** extension in VS Code.

## Build stages

| Stage | Scope | Status |
|---|---|---|
| 1 | Project setup, design architecture, page shell, accessible navigation | Done |
| 2 | Research: verify facts, quotations and image licences. Add `docs/SOURCES.md` and images | Next |
| 3 | Hero and Life sections | |
| 4 | Timeline with the scroll-drawn thread | |
| 5 | Stanford 2005, Work and In his words | |
| 6 | Sources and image credits section | |
| 7 | Responsive, accessibility and performance testing. Screenshots | |
| 8 | Final README | |

## Content policy

- No invented facts. Every claim traces to a listed reference.
- No invented or unverifiable quotations. Quotes come only from checkable sources, such as Stanford University's
  transcript of the 2005 address.
- Images are used only under a clear free licence, and each is credited with its author, licence and source.
- This is an independent student project. It is not affiliated with or endorsed by Apple Inc.

## Internship information

| | |
|---|---|
| **Organisation** | OASIS INFOBYTE |
| **Programme** | Web Development & Designing Internship |
| **Level** | Level 2 |
| **Task** | Task 2: Tribute Page |
