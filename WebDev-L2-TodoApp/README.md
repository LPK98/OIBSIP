# TaskFlow – Premium To-Do Dashboard

A responsive, light-theme to-do and productivity dashboard built with **HTML5, CSS3 and vanilla JavaScript**.
It is a clean SaaS workspace: a collapsible sidebar, an indigo "today" banner with overall progress,
statistic cards, project progress cards, horizontal task cards with priority and category badges, and a
mobile layout with a bottom navigation bar and a bottom-sheet task editor.

> OASIS INFOBYTE – Web Development & Designing Internship · **Level 2 · Task 3: To-Do Web App**

---

## Screenshots

| Desktop (1440px) | Mobile (390px) |
|---|---|
| ![TaskFlow desktop dashboard](screenshots/desktop.png) | ![TaskFlow mobile dashboard](screenshots/mobile.png) |

---

## Features

### Task management
- Create tasks with a **title**, **description**, **priority** (Low / Medium / High), optional **start date**,
  **due date** and **category** (chosen from colour-coded chips)
- Edit any task in the same modal (create and edit modes)
- Delete tasks after a **confirmation dialog**
- Mark tasks as completed with a checkbox, and reopen them (uncheck, or use the reopen button)
- **Quick Add** on the dashboard creates a task due today with one line of text
- Categories: Product Launch, Design System, Engineering, Marketing (each with its own colour)

### Pages (single-page navigation, no reloads)
| Page | What it shows |
|---|---|
| **Dashboard** | Greeting banner with completion progress, statistics, one progress card per project (category), today's tasks, next 5 upcoming tasks, quick add |
| **My Tasks** | All tasks with status tabs (All / Active / Completed / Overdue) and live counts |
| **Today** | Tasks due today |
| **Upcoming** | Active tasks due after today |
| **Completed** | Finished tasks, with a "Clear completed" action |
| **Settings** | Profile, preferences and data management |

Navigation uses the URL hash (`#tasks`, `#today`, …), so the browser **Back** button works and a refresh keeps
you on the same page.

### Search, filtering and sorting
- Search by **title or description** (top-bar search on desktop, in-page search on mobile)
- Filter by **status**: all, active, completed, overdue
- Filter by **priority** and by **category** (also from the sidebar category list)
- Sort by **due date**, **priority** (High → Low) or **recently added**
- All filters work together. Active tasks are always listed before completed ones.
- A **Reset filters** button is enabled whenever a filter is active

### Statistics (calculated live from your data)
- Total, completed, pending and overdue tasks
- Completion percentage with a progress bar
- Tasks due today, tasks created this week, number of active categories
- Everything updates immediately after every create, edit, complete or delete

### Saving data (LocalStorage)
- Tasks and settings are saved automatically and restored after a refresh
- Realistic sample tasks are created on the **first launch only**. Existing data is never overwritten, and
  clearing all tasks does not bring the samples back.
- Invalid or damaged stored data is handled safely:
  - Unreadable JSON → the app starts with an empty list, shows an error message and keeps a backup copy
    (`taskflow.tasks.corrupt-backup`)
  - Invalid tasks are skipped, missing fields get safe defaults, and **duplicate ids are replaced** so every
    id is unique
- If LocalStorage is blocked or full, the app keeps working and shows a warning
- Changes made in another open tab are picked up automatically

### Settings
- Display name and email (shown in the sidebar and profile menu; email is display-only)
- **In-app reminders**: a reminder when the app opens and a red dot on the bell when tasks are due today or
  overdue. Reminders are shown only inside the page; nothing is sent anywhere.
- Default priority for new tasks (used by the New Task form and Quick Add)
- **Compact sidebar**: icon-only sidebar on large screens (also toggled with the panel button in the sidebar)
- Clear completed tasks / clear all tasks, both with confirmation

### User experience and accessibility
- Add/Edit modal with inline validation messages (required title, valid due date, no past due dates for new
  tasks, length limits). It closes with the ✕ button, Cancel, the **Escape** key or a click outside.
- Success, info and error toast notifications
- Task completion and deletion animations; `prefers-reduced-motion` is respected
- Empty states for every list, including "no results" with a reset button
- Reminder panel (bell icon) listing overdue tasks and tasks due today
- Profile menu (avatar in the top bar) with a link to settings and a reminders switch
- Semantic HTML, labelled controls, `aria-current` navigation, live regions for messages
- Clear focus indicators and full keyboard support:

| Key | Action |
|---|---|
| `N` | New task |
| `/` | Focus search |
| `Esc` | Close modal / menu / reminder panel, or clear the search box |
| `Tab` / `Enter` / `Space` | Move between and use all controls |

### Responsive design
| Width | Layout |
|---|---|
| ≥ 1280px | Full sidebar (collapsible), task badges beside the text, Today's tasks and Coming up side by side |
| 1024 – 1279px | Full sidebar (collapsible), sections stacked, task badges below the text |
| 768 – 1023px | Icon-rail sidebar with tooltips, 2 × 2 statistics and projects |
| < 768px | Menu drawer + bottom navigation, swipeable project cards, task editor as a bottom sheet |
| < 640px | Single column, in-page search, all status tabs visible, touch-sized buttons |

Tested at 1440, 1280, 1024, 900, 768, 767, 640, 390, 375 and 320px with no horizontal scrolling.

---

## Technologies used

- **HTML5**: semantic layout and native `<dialog>` elements for the modal, confirmation and mobile drawer
- **CSS3**: custom properties (design tokens), Flexbox, Grid, media queries, transitions and keyframe animations
- **Vanilla JavaScript (ES2020)**: no frameworks or build tools
- **LocalStorage**: data persistence
- **Lucide icons**: embedded as an inline SVG sprite (no icon CDN needed)
- **Google Fonts**: Plus Jakarta Sans for the whole interface; system fonts are used if offline

### Design system

| Token | Value | Token | Value |
|---|---|---|---|
| Background | `#F5F6FC` | Text primary | `#192338` |
| Sidebar / Card | `#FFFFFF` | Text secondary | `#71809B` |
| Primary accent | `#625CF6` | Border | `#E7EAF2` |
| Secondary accent | `#817CFB` | Success | `#10B981` |
| Deep indigo (banner, sheet header) | `#4F48E2` | Warning | `#F59E0B` |
| Primary soft | `#EFEEFE` | Danger | `#EF4444` |

The indigo banner and the task-sheet header are the only large coloured surfaces. Everything else uses white
cards, hairline borders and soft shadows. Category tags are neutral with a colour dot, and priority badges are
tinted with a flag icon, so the two never look alike. Status colours are used for dots and fills; text on
tinted badges uses darker versions of them so it stays readable.

---

## Project structure

```
WebDev-L2-TodoApp/
├── index.html      # Page structure: sidebar, views, modal, dialogs, icon sprite
├── style.css       # Design tokens, components and responsive rules
├── script.js       # State, storage, task logic, rendering, routing and events
├── README.md
└── screenshots/
    ├── desktop.png
    └── mobile.png
```

`script.js` is organised in clearly commented sections:

1. Constants and configuration
2. Application state
3. Date helpers
4. Task rules and statistics (pure functions)
5. Storage layer (safe LocalStorage access and validation)
6. Task operations (create / update / complete / delete)
7. HTML templates (user text is always escaped)
8. Rendering
9. Router (hash-based navigation)
10. Dialogs, toasts and notifications
11. Event handlers
12. Initialisation

---

## Installation and running

No installation or build step is needed.

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd OIBSIP/WebDev-L2-TodoApp
   ```
2. Open `index.html` in a modern browser (Chrome, Edge, Firefox or Safari). Double-clicking the file works.

Optionally, serve the folder locally:
```bash
python -m http.server 8000
# then visit http://localhost:8000
```

To reset the app to its first-launch state, clear the site's LocalStorage in the browser's developer tools.

---

## Future improvements

- Custom user-defined categories and colours (categories are currently fixed)
- Due times and real browser notifications (Notification API) for reminders
- Drag-and-drop task reordering and a calendar view
- Subtasks / checklists inside a task
- Undo for delete actions
- Import / export tasks as JSON
- Optional cloud sync with user accounts

---

## Author

Developed as part of the **Oasis Infobyte Web Development & Designing Internship**.
