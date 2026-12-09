# NEXUS – Smart Calculator

A premium, glassmorphism-styled calculator built with **HTML5, CSS3 and vanilla JavaScript**.
The interface is a faithful hand-written implementation of a Google Stitch design: a dark navy
glass workspace with an electric-blue / violet accent system, a live calculation history and a
light/dark theme switch.

> OASIS INFOBYTE – Web Development & Designing Internship · **Level 2 · Task 1: Calculator**

---

## Features

### Calculator
- Addition, subtraction, multiplication and division
- Decimal input (only one decimal point per number)
- Percentage (`25 %` → `0.25`)
- **AC** (all clear) and **⌫** (backspace)
- `00` key for fast entry of large numbers
- Immediate-execution chaining, like a handheld calculator: `5 + 5 × 2 = 20`
  (each operator resolves the pending operation; the expression line shows the running total, e.g. `10 ×`)
- Pressing two operators in a row replaces the first one (`5 + ×` → `5 ×`)
- Incomplete expressions such as `5 + =` are ignored instead of producing a wrong result
- Floating-point noise is removed (`0.1 + 0.2 = 0.3`, `1 ÷ 3 = 0.333333333333333`)
- Division by zero shows **“Cannot divide by 0”** and switches the status badge to **ERROR**;
  AC, Backspace or simply typing a new number recovers
- Numbers are formatted with thousands separators (`1,234,567.89`)
- Long values shrink to fit the display; extremely large results use exponent notation (`9.99999999999998e+29`)
- Input is limited to 15 digits so every typed number is represented exactly

### Calculation history
- Every completed calculation is saved with its expression and result
- Live calculation count badge
- Click (or press Enter on) any entry to recall its result. If an operation is pending,
  the recalled value becomes the next operand (`5 +` → recall `80` → `= 85`)
- **Clear history** button, plus an empty state when there is nothing saved
- Last 25 calculations are kept in `localStorage` and survive page reloads
- On mobile the history panel can be collapsed

### Keyboard support

| Key | Action |
|---|---|
| `0`–`9` | Digits |
| `+` `-` `*` `/` | Add, subtract, multiply, divide |
| `.` or `,` | Decimal point |
| `%` | Percentage |
| `Enter` or `=` | Calculate |
| `Backspace` | Delete last digit |
| `Escape` or `Delete` | Clear calculator |

Calculator keys suppress conflicting browser behaviour (for example `/` opening Quick Find in Firefox),
while shortcuts that use Ctrl, Alt or Cmd are left untouched. Pressed keys also animate the matching on-screen button.

### Interface
- Dark glassmorphism theme (`#080B12` background, `#111827` navy glass panels, backdrop blur)
- Light theme, toggled from the header and remembered between visits
- READY / ERROR status indicator
- Colour-coded keypad: dark glass numbers, blue operators, violet percentage, red AC / backspace,
  blue-to-violet gradient equals key
- Smooth hover, press and value-change animations (respects `prefers-reduced-motion`)
- Accessible: semantic landmarks, labelled buttons, visible focus rings, live regions for results

### Responsive layout

| Screen | Layout |
|---|---|
| Desktop (≥ 1024 px) | Two columns: calculator (7/12) and history (5/12) |
| Tablet (768–1023 px) | Single centred column, max 640 px wide |
| Mobile (< 768 px) | Compact single column, 56 px touch keys, collapsible history |

No horizontal scrolling down to 320 px wide screens.

---

## Technologies

- **HTML5**: semantic structure (`header`, `main`, `section`, `aside`, `output`, `ol`)
- **CSS3**: custom properties for design tokens and theming, Grid, Flexbox, `backdrop-filter`, media queries
- **JavaScript (ES2020, vanilla)**: no frameworks or libraries
- **Google Fonts**: [Inter](https://fonts.google.com/specimen/Inter) and
  [Spline Sans Mono](https://fonts.google.com/specimen/Spline+Sans+Mono)
- Icons: Material Symbols (outlined) paths embedded as inline SVG, so no icon font is downloaded

The calculator does **not** use `eval()`, `new Function()`, Tailwind, React, jQuery or any calculation library.
Every operation is an explicit JavaScript function.

---

## Project structure

```text
WebDev-L2-Calculator/
├── index.html      # Markup: header, display, keypad, history panel
├── style.css       # Design tokens, dark/light themes, components, responsive rules
├── script.js       # Calculation engine, formatting, UI rendering, events, history, theme
├── screenshots/    # Images used in this README
└── README.md
```

`script.js` is split into three parts:

1. **Calculation engine**: pure functions and state (`createCalculator`) with no DOM access
2. **Formatting helpers**: thousands separators that keep the user's typed digits intact
3. **UI layer**: rendering, event delegation, keyboard handling, history storage and theme switching

---

## How to run

No build step or installation is required.

**Option 1: open the file directly**

Double-click `index.html`, or open it in any modern browser (Chrome, Edge, Firefox, Safari).

**Option 2: use a local server (recommended)**

```bash
# from inside the WebDev-L2-Calculator folder
python -m http.server 8000
# then visit http://localhost:8000
```

or use the **Live Server** extension in VS Code.

> An internet connection is only needed for the Google Fonts. Without it the calculator still works and
> falls back to system fonts.

---

## Screenshots

### Desktop: dark theme
![NEXUS calculator, desktop dark theme](screenshots/desktop-dark.png)

### Desktop: light theme
![NEXUS calculator, desktop light theme](screenshots/desktop-light.png)

### Mobile
![NEXUS calculator on a mobile screen](screenshots/mobile-dark.png)

---

## Internship information

| | |
|---|---|
| **Organisation** | OASIS INFOBYTE |
| **Programme** | Web Development & Designing Internship |
| **Level** | Level 2 |
| **Task** | Task 1: Calculator |
| **Project** | NEXUS – Smart Calculator |
