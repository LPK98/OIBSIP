/* =========================================================================
   TaskFlow – script.js
   Vanilla JavaScript to-do application with LocalStorage persistence.

   The file is organised in layers so each part is easy to explain:
   1.  Constants & configuration
   2.  Application state
   3.  Date helpers            (pure functions, local dates as "YYYY-MM-DD")
   4.  Task rules & statistics (pure functions – no DOM access)
   5.  Storage layer           (LocalStorage with safe parsing and validation)
   6.  Task operations         (create / update / delete / complete – data only)
   7.  HTML templates          (turn data into markup, always escaping user text)
   8.  Rendering               (update the page from the current state)
   9.  Router                  (hash-based navigation, no page reloads)
   10. Dialogs, toasts and notifications
   11. Event handlers
   12. Initialisation

   Everything is wrapped in an IIFE so no variables leak into the global scope.
   ========================================================================= */
(function () {
  'use strict';

  /* =======================================================================
     1. CONSTANTS & CONFIGURATION
     ======================================================================= */
  const STORAGE_KEYS = {
    tasks: 'taskflow.tasks',
    settings: 'taskflow.settings',
    seeded: 'taskflow.seeded',              // set once sample data has been created
    corruptBackup: 'taskflow.tasks.corrupt-backup',
  };

  const PRIORITIES = ['High', 'Medium', 'Low'];
  const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 };
  const PRIORITY_TONE = { High: 'danger', Medium: 'warning', Low: 'success' };

  // Categories with their colour tone and icon (icons live in the SVG sprite in index.html).
  const CATEGORIES = [
    { name: 'Product Launch', tone: 'primary', icon: 'rocket' },
    { name: 'Design System', tone: 'info', icon: 'palette' },
    { name: 'Engineering', tone: 'success', icon: 'code' },
    { name: 'Marketing', tone: 'warning', icon: 'megaphone' },
  ];
  const CATEGORY_NAMES = CATEGORIES.map((category) => category.name);

  const LIMITS = { title: 100, description: 500, name: 40, email: 80 };

  const DEFAULT_SETTINGS = {
    name: 'Alex Morgan',
    email: 'alex@example.com',
    reminders: true,
    defaultPriority: 'Medium',
    sidebarCollapsed: false,  // icon-only sidebar on large screens
  };

  const DEFAULT_FILTERS = { status: 'all', priority: 'all', category: 'all', sort: 'due', search: '' };

  // Every route (URL hash) the app understands.
  // "list" routes share one view and differ only in which tasks they show.
  const ROUTES = {
    dashboard: { title: 'Dashboard', view: 'dashboard' },
    tasks: {
      title: 'My Tasks', view: 'list', scope: 'all',
      heading: 'All Tasks',
      subtitle: 'Organize, filter, and prioritize work across every project.',
    },
    today: {
      title: 'Today', view: 'list', scope: 'today',
      heading: "Today's Tasks",
      subtitle: '', // set dynamically to today's date
    },
    upcoming: {
      title: 'Upcoming', view: 'list', scope: 'upcoming',
      heading: 'Upcoming',
      subtitle: 'Active tasks scheduled after today, soonest first.',
    },
    completed: {
      title: 'Completed', view: 'list', scope: 'completed',
      heading: 'Completed',
      subtitle: 'Finished work. Uncheck or reopen a task to move it back to your active list.',
    },
    settings: { title: 'Settings', view: 'settings' },
  };

  const TOGGLE_ANIMATION_MS = 220;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =======================================================================
     2. APPLICATION STATE
     The single source of truth. The UI is always re-rendered from this.
     ======================================================================= */
  const state = {
    tasks: [],
    settings: { ...DEFAULT_SETTINGS },
    route: 'dashboard',
    filters: { ...DEFAULT_FILTERS },
    editingId: null,          // id of the task open in the modal (null = create mode)
    storageAvailable: true,
    storageErrorShown: false,
    renderedDay: '',          // used to re-render when the date changes at midnight
  };

  /* =======================================================================
     3. DATE HELPERS
     Due dates are stored as local "YYYY-MM-DD" strings. Strings in this
     format sort correctly, so they can be compared with < and >.
     We never use new Date("YYYY-MM-DD") because browsers parse that as UTC,
     which can shift the date by one day in some time zones.
     ======================================================================= */
  const pad = (number) => String(number).padStart(2, '0');

  function toISODate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function parseISODate(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  function isValidISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    // Round-trip check rejects impossible dates such as 2026-02-31.
    return toISODate(parseISODate(value)) === value;
  }

  function addDays(iso, days) {
    const date = parseISODate(iso);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  /** Friendly label: "Today", "Tomorrow", "Yesterday" or "Fri, Dec 12". */
  function formatDueLabel(iso, today = todayISO()) {
    if (iso === today) return 'Today';
    if (iso === addDays(today, 1)) return 'Tomorrow';
    if (iso === addDays(today, -1)) return 'Yesterday';
    const date = parseISODate(iso);
    const options = { weekday: 'short', month: 'short', day: 'numeric' };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
    return date.toLocaleDateString('en-US', options);
  }

  function formatLongDate(date) {
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  }

  function isValidTimestamp(value) {
    return typeof value === 'string' && !Number.isNaN(Date.parse(value));
  }

  /* =======================================================================
     4. TASK RULES & STATISTICS (pure functions)
     ======================================================================= */
  const isOverdue = (task, today) => !task.completed && task.due < today;
  const isDueToday = (task, today) => task.due === today;
  const isUpcoming = (task, today) => !task.completed && task.due > today;

  function computeStats(tasks, today) {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const total = tasks.length;
    const completed = tasks.filter((task) => task.completed).length;
    const activeCategories = new Set(tasks.filter((task) => !task.completed).map((task) => task.category));

    return {
      total,
      completed,
      pending: total - completed,
      upcoming: tasks.filter((task) => isUpcoming(task, today)).length,
      overdue: tasks.filter((task) => isOverdue(task, today)).length,
      dueToday: tasks.filter((task) => !task.completed && isDueToday(task, today)).length,
      todayAll: tasks.filter((task) => isDueToday(task, today)).length,
      createdThisWeek: tasks.filter((task) => Date.parse(task.createdAt) >= weekAgo).length,
      activeCategories: activeCategories.size,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
    };
  }

  /** Tasks that belong to a route before any user filters are applied. */
  function tasksInScope(tasks, scope, today) {
    switch (scope) {
      case 'today': return tasks.filter((task) => isDueToday(task, today));
      case 'upcoming': return tasks.filter((task) => isUpcoming(task, today));
      case 'completed': return tasks.filter((task) => task.completed);
      default: return tasks.slice();
    }
  }

  function matchesStatus(task, status, today) {
    switch (status) {
      case 'active': return !task.completed;
      case 'completed': return task.completed;
      case 'overdue': return isOverdue(task, today);
      default: return true;
    }
  }

  function matchesSearch(task, query) {
    if (!query) return true;
    const needle = query.toLowerCase();
    return task.title.toLowerCase().includes(needle) || task.description.toLowerCase().includes(needle);
  }

  const COMPARATORS = {
    due: (a, b) => a.due.localeCompare(b.due) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.createdAt.localeCompare(a.createdAt),
    priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.due.localeCompare(b.due),
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  };

  /** Sorts a copy of the list. Active tasks always come before completed ones. */
  function sortTasks(tasks, sortKey) {
    const compare = COMPARATORS[sortKey] || COMPARATORS.due;
    return tasks.slice().sort((a, b) => Number(a.completed) - Number(b.completed) || compare(a, b));
  }

  /** Applies scope + status + category + priority + search, then sorts. All filters combine. */
  function getVisibleTasks(routeKey, filters, today) {
    const route = ROUTES[routeKey];
    const useStatus = routeKey === 'tasks'; // status tabs exist only on "My Tasks"

    const result = tasksInScope(state.tasks, route.scope, today).filter((task) =>
      (!useStatus || matchesStatus(task, filters.status, today)) &&
      (filters.category === 'all' || task.category === filters.category) &&
      (filters.priority === 'all' || task.priority === filters.priority) &&
      matchesSearch(task, filters.search.trim())
    );
    return sortTasks(result, filters.sort);
  }

  function hasActiveFilters(routeKey) {
    const { status, category, priority, search } = state.filters;
    return (routeKey === 'tasks' && status !== 'all') || category !== 'all' || priority !== 'all' || search.trim() !== '';
  }

  /* =======================================================================
     5. STORAGE LAYER
     All LocalStorage access goes through these helpers, so a blocked or
     full storage never throws an uncaught error.
     ======================================================================= */
  const storage = {
    get(key) {
      try { return window.localStorage.getItem(key); } catch (error) { return null; }
    },
    set(key, value) {
      try { window.localStorage.setItem(key, value); return true; } catch (error) { return false; }
    },
    isAvailable() {
      try {
        const probe = '__taskflow_probe__';
        window.localStorage.setItem(probe, probe);
        window.localStorage.removeItem(probe);
        return true;
      } catch (error) {
        return false;
      }
    },
  };

  /** Creates an id that is not already in the `takenIds` set. */
  function createId(takenIds) {
    let id;
    do {
      id = window.crypto && typeof window.crypto.randomUUID === 'function'
        ? window.crypto.randomUUID()
        : `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    } while (takenIds.has(id));
    return id;
  }

  /**
   * Turns any stored value into a valid task, or returns null if it is unusable.
   * Missing or duplicate ids are replaced so every task id stays unique.
   */
  function sanitizeTask(raw, takenIds) {
    if (!raw || typeof raw !== 'object') return null;

    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, LIMITS.title) : '';
    if (!title) return null;

    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
    if (!id || takenIds.has(id)) id = createId(takenIds);
    takenIds.add(id);

    const now = new Date().toISOString();
    const completed = raw.completed === true;
    const due = isValidISODate(raw.due) ? raw.due : todayISO();

    return {
      id,
      title,
      description: typeof raw.description === 'string' ? raw.description.trim().slice(0, LIMITS.description) : '',
      priority: PRIORITIES.includes(raw.priority) ? raw.priority : 'Medium',
      category: CATEGORY_NAMES.includes(raw.category) ? raw.category : CATEGORY_NAMES[0],
      // Optional start date. Older saved tasks have none; an invalid or later-than-due start is dropped.
      start: isValidISODate(raw.start) && raw.start <= due ? raw.start : '',
      due,
      completed,
      createdAt: isValidTimestamp(raw.createdAt) ? raw.createdAt : now,
      updatedAt: isValidTimestamp(raw.updatedAt) ? raw.updatedAt : now,
      completedAt: completed ? (isValidTimestamp(raw.completedAt) ? raw.completedAt : now) : null,
    };
  }

  /** Realistic sample tasks with dates relative to today, created on first launch only. */
  function createSampleTasks() {
    const today = todayISO();
    const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    // A few samples also have a start date: { title: start offset in days from today }.
    const startOffsets = { 'Q4 roadmap alignment deck': -2, 'Accessibility contrast QA pass': 2, 'Prepare launch day support rota': 3 };

    // [title, description, priority, category, due offset in days, completed, created days ago]
    const samples = [
      ['Finalize Q4 design system audit', 'Verify colour contrast ratios and token consistency across the core flows.', 'High', 'Design System', 0, false, 6],
      ['Review API rate-limiting PR #418', 'Check the sliding-window middleware benchmarks before the staging deploy.', 'High', 'Engineering', 0, false, 2],
      ['Draft beta launch announcement email', 'Coordinate product screenshots and the onboarding link with the growth team.', 'Medium', 'Marketing', 0, false, 3],
      ['Sync with mobile team on gesture navigation', 'Confirm bottom bar safe-area spacing and swipe-to-complete thresholds.', 'Low', 'Product Launch', 0, true, 5],
      ['Submit SOC2 vendor access spreadsheet', 'Confirm all production read-only keys are rotated before the audit.', 'High', 'Engineering', -2, false, 9],
      ['Approve paid social creative variations', 'Review three product mockups for the LinkedIn campaign.', 'Medium', 'Marketing', -1, false, 7],
      ['Q4 roadmap alignment deck', 'Prepare the milestone timeline and engineering capacity slides.', 'High', 'Product Launch', 1, false, 4],
      ['Refactor auth token refresh flow', 'Replace the polling refresh with a silent refresh before the token expires.', 'Medium', 'Engineering', 2, false, 3],
      ['Publish changelog for v2.4 release', 'Summarize new features, fixes and known issues for customers.', 'Low', 'Marketing', 3, false, 1],
      ['Accessibility contrast QA pass', 'Run an automated and a manual contrast check on every screen.', 'Medium', 'Design System', 5, false, 2],
      ['Update keyboard shortcut cheatsheet', 'Document the new quick-create and filter shortcuts in workspace help.', 'Low', 'Design System', -3, true, 10],
      ['Prepare launch day support rota', 'Assign on-call owners for support, the status page and social channels.', 'Medium', 'Product Launch', 6, false, 0],
    ];

    const takenIds = new Set();
    return samples.map(([title, description, priority, category, dueOffset, completed, createdDaysAgo]) =>
      sanitizeTask({
        id: createId(takenIds),
        title,
        description,
        priority,
        category,
        start: title in startOffsets ? addDays(today, startOffsets[title]) : '',
        due: addDays(today, dueOffset),
        completed,
        createdAt: daysAgo(createdDaysAgo),
        updatedAt: daysAgo(createdDaysAgo),
        completedAt: completed ? daysAgo(0) : null,
      }, takenIds)
    );
  }

  /**
   * Reads tasks from LocalStorage.
   * - Nothing stored + first launch  -> sample tasks
   * - Nothing stored after first launch (e.g. user cleared everything) -> empty list
   * - Invalid JSON -> empty list, and the damaged text is backed up (never silently lost)
   */
  function loadTasks() {
    const raw = storage.get(STORAGE_KEYS.tasks);

    if (raw === null) {
      if (storage.get(STORAGE_KEYS.seeded) === null) {
        storage.set(STORAGE_KEYS.seeded, 'true');
        return { tasks: createSampleTasks(), seeded: true };
      }
      return { tasks: [] };
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Stored tasks are not an array.');
      const takenIds = new Set();
      const tasks = parsed.map((item) => sanitizeTask(item, takenIds)).filter(Boolean);
      const skipped = parsed.length - tasks.length;
      return {
        tasks,
        warning: skipped > 0 ? `${skipped} invalid saved task${skipped === 1 ? ' was' : 's were'} skipped.` : null,
      };
    } catch (error) {
      storage.set(STORAGE_KEYS.corruptBackup, raw);
      return {
        tasks: [],
        corrupted: true,
        warning: 'Saved tasks could not be read, so TaskFlow started with an empty list. A backup of the damaged data was kept.',
      };
    }
  }

  function saveTasks() {
    const saved = storage.set(STORAGE_KEYS.tasks, JSON.stringify(state.tasks));
    if (!saved) reportStorageError();
    return saved;
  }

  function loadSettings() {
    const raw = storage.get(STORAGE_KEYS.settings);
    if (raw === null) return { ...DEFAULT_SETTINGS };
    try {
      const parsed = JSON.parse(raw) || {};
      return {
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, LIMITS.name) : DEFAULT_SETTINGS.name,
        email: typeof parsed.email === 'string' ? parsed.email.trim().slice(0, LIMITS.email) : DEFAULT_SETTINGS.email,
        reminders: typeof parsed.reminders === 'boolean' ? parsed.reminders : DEFAULT_SETTINGS.reminders,
        defaultPriority: PRIORITIES.includes(parsed.defaultPriority) ? parsed.defaultPriority : DEFAULT_SETTINGS.defaultPriority,
        sidebarCollapsed: parsed.sidebarCollapsed === true,
      };
    } catch (error) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    const saved = storage.set(STORAGE_KEYS.settings, JSON.stringify(state.settings));
    if (!saved) reportStorageError();
    return saved;
  }

  function reportStorageError() {
    if (state.storageErrorShown) return;
    state.storageErrorShown = true;
    showToast('Changes could not be saved. Your browser is blocking or has filled LocalStorage.', 'error', 6000);
  }

  /* =======================================================================
     6. TASK OPERATIONS (data only – the caller saves and re-renders)
     ======================================================================= */
  const findTask = (id) => state.tasks.find((task) => task.id === id) || null;

  function addTask({ title, description, priority, category, start = '', due }) {
    const now = new Date().toISOString();
    const task = {
      id: createId(new Set(state.tasks.map((item) => item.id))),
      title,
      description,
      priority,
      category,
      start,
      due,
      completed: false,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    state.tasks.unshift(task);
    return task;
  }

  function updateTask(id, changes) {
    const task = findTask(id);
    if (!task) return null;
    Object.assign(task, changes, { updatedAt: new Date().toISOString() });
    return task;
  }

  function setTaskCompleted(id, completed) {
    const task = findTask(id);
    if (!task) return null;
    task.completed = completed;
    task.completedAt = completed ? new Date().toISOString() : null;
    task.updatedAt = new Date().toISOString();
    return task;
  }

  function removeTask(id) {
    const index = state.tasks.findIndex((task) => task.id === id);
    return index === -1 ? null : state.tasks.splice(index, 1)[0];
  }

  function removeCompletedTasks() {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter((task) => !task.completed);
    return before - state.tasks.length;
  }

  function removeAllTasks() {
    const count = state.tasks.length;
    state.tasks = [];
    return count;
  }

  /** Save + re-render. Called after every change so the UI and storage never drift apart. */
  function commit() {
    saveTasks();
    render();
  }

  /* =======================================================================
     7. HTML TEMPLATES
     User-entered text is always passed through escapeHTML() to prevent
     broken markup or script injection.
     ======================================================================= */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const icon = (name, className = '') =>
    `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  const categoryInfo = (name) => CATEGORIES.find((category) => category.name === name) || CATEGORIES[0];
  const categoryTone = (name) => categoryInfo(name).tone;
  const plural = (count, word, pluralWord = `${word}s`) => `${count} ${count === 1 ? word : pluralWord}`;

  /** Priority = tinted badge with a flag, so it never looks like a category tag. */
  function priorityBadgeHTML(priority) {
    return `<span class="pill priority-badge tone-${PRIORITY_TONE[priority]}" title="${priority} priority">
      ${icon('flag', 'icon--xs')}<span>${priority}</span>
    </span>`;
  }

  /** Category = neutral tag with the category's colour dot. */
  function categoryPillHTML(category) {
    return `<span class="tag" title="Category: ${escapeHTML(category)}"><span class="dot dot--${categoryTone(category)}" aria-hidden="true"></span><span>${escapeHTML(category)}</span></span>`;
  }

  function dueHTML(task, today) {
    const overdue = isOverdue(task, today);
    const stateClass = overdue ? 'is-overdue' : (!task.completed && isDueToday(task, today) ? 'is-today' : '');
    return `<span class="task-card__date ${stateClass}" title="Due ${escapeHTML(task.due)}">
      ${icon(overdue ? 'alert' : 'calendar')}<span class="sr-only">Due </span><time datetime="${task.due}">${formatDueLabel(task.due, today)}</time>
    </span>`;
  }

  /** Start date (optional field). Hidden once the task is completed. */
  function startHTML(task, today) {
    if (!task.start || task.completed) return '';
    const label = task.start > today ? 'Starts' : 'Started';
    return `<span class="task-card__date task-card__date--start" title="${label} ${escapeHTML(task.start)}">
      ${icon('clock')}<span>${label} <time datetime="${task.start}">${formatDueLabel(task.start, today)}</time></span>
    </span>`;
  }

  /**
   * One task card.
   * - default: horizontal card for task lists (checkbox | title + description | badges + dates | actions)
   * - stacked: compact dashboard layout (title + priority on top, date/category/actions underneath)
   */
  function taskCardHTML(task, { stacked = false, today }) {
    const overdue = isOverdue(task, today);
    const title = escapeHTML(task.title);
    const classes = ['task-card', stacked && 'task-card--stacked', task.completed && 'is-completed', overdue && 'is-overdue']
      .filter(Boolean).join(' ');

    const checkbox = `<input type="checkbox" class="check" ${task.completed ? 'checked' : ''}
      aria-label="${task.completed ? 'Mark as active' : 'Mark as completed'}: ${title}">`;

    const text = `<div class="task-card__text">
        <div class="task-card__title-row">
          <h3 class="task-card__title">${title}</h3>
          ${overdue ? '<span class="pill pill--overdue">Overdue</span>' : ''}
        </div>
        ${task.description ? `<p class="task-card__desc">${escapeHTML(task.description)}</p>` : ''}
      </div>`;

    const actions = `<div class="task-card__actions">
        ${task.completed ? `<button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-action="reopen" aria-label="Reopen task: ${title}" title="Reopen">${icon('reopen')}</button>` : ''}
        <button type="button" class="icon-btn icon-btn--ghost icon-btn--sm" data-action="edit" aria-label="Edit task: ${title}" title="Edit">${icon('pencil')}</button>
        <button type="button" class="icon-btn icon-btn--ghost icon-btn--sm icon-btn--danger" data-action="delete" aria-label="Delete task: ${title}" title="Delete">${icon('trash')}</button>
      </div>`;

    const attributes = `class="${classes}" data-id="${escapeHTML(task.id)}" data-priority="${task.priority}"`;

    if (stacked) {
      return `<article ${attributes}>
        <div class="task-card__head"><div class="task-card__main">${checkbox}${text}</div>${priorityBadgeHTML(task.priority)}</div>
        <div class="task-card__foot">
          <div class="task-card__meta">${dueHTML(task, today)}${categoryPillHTML(task.category)}</div>
          ${actions}
        </div>
      </article>`;
    }

    return `<article ${attributes}>
      ${checkbox}
      <div class="task-card__body">
        ${text}
        <div class="task-card__meta">
          ${categoryPillHTML(task.category)}
          ${priorityBadgeHTML(task.priority)}
          ${startHTML(task, today)}
          ${dueHTML(task, today)}
        </div>
      </div>
      ${actions}
    </article>`;
  }

  function upcomingItemHTML(task, today) {
    return `<button type="button" class="upcoming-item" data-action="edit" data-id="${escapeHTML(task.id)}" aria-label="Edit ${escapeHTML(task.title)}, due ${formatDueLabel(task.due, today)}, ${task.priority} priority">
      <span class="upcoming-item__day" aria-hidden="true">
        <span class="upcoming-item__dow">${parseISODate(task.due).toLocaleDateString('en-US', { weekday: 'short' })}</span>
        <span class="upcoming-item__num">${parseISODate(task.due).getDate()}</span>
      </span>
      <span class="upcoming-item__text">
        <span class="upcoming-item__title">${escapeHTML(task.title)}</span>
        <span class="upcoming-item__meta">
          <span>${formatDueLabel(task.due, today)}</span>
          ${categoryPillHTML(task.category)}
        </span>
      </span>
      <span class="dot dot--${task.priority.toLowerCase()}" title="${task.priority} priority" aria-hidden="true"></span>
    </button>`;
  }

  /** Dashboard project card: one per category, with that category's completion progress. */
  function projectCardHTML({ name, tone, icon: iconName }, tasks) {
    const inCategory = tasks.filter((task) => task.category === name);
    const done = inCategory.filter((task) => task.completed).length;
    const active = inCategory.length - done;
    const percent = inCategory.length === 0 ? 0 : Math.round((done / inCategory.length) * 100);
    const label = `${name}: ${done} of ${plural(inCategory.length, 'task')} completed, ${percent}%. Show these tasks.`;

    return `<button type="button" class="project-card" data-action="filter-category" data-category="${escapeHTML(name)}" aria-label="${escapeHTML(label)}">
      <span class="project-card__top">
        <span class="project-card__icon tone-${tone}" aria-hidden="true">${icon(iconName)}</span>
        <span class="project-card__count">${active} active</span>
      </span>
      <span class="project-card__name">${escapeHTML(name)}</span>
      <span class="project-card__progress">
        <span class="progress progress--sm" aria-hidden="true"><span class="progress__fill progress__fill--${tone}" style="width:${percent}%"></span></span>
        <span class="project-card__pct">${percent}%</span>
      </span>
      <span class="project-card__meta">${done} of ${plural(inCategory.length, 'task')} done</span>
    </button>`;
  }

  function emptyStateHTML({ iconName = 'inbox', title, text, actions = '', compact = false }) {
    return `<div class="card empty ${compact ? 'empty--compact' : ''}">
      <span class="empty__icon" aria-hidden="true">${icon(iconName)}</span>
      <p class="empty__title">${title}</p>
      <p class="empty__text">${text}</p>
      ${actions ? `<div class="empty__actions">${actions}</div>` : ''}
    </div>`;
  }

  const newTaskButtonHTML = (label = 'Create Task') =>
    `<button type="button" class="btn btn--primary btn--sm" data-action="new-task">${icon('plus')}${label}</button>`;
  const resetButtonHTML = () =>
    `<button type="button" class="btn btn--secondary btn--sm" data-action="reset-filters">${icon('filter-x')}Reset filters</button>`;

  function initialsOf(name) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'U';
    return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
  }

  /* =======================================================================
     8. RENDERING
     ======================================================================= */
  function render() {
    const today = todayISO();
    state.renderedDay = today;
    const stats = computeStats(state.tasks, today);

    renderShell(stats, today);
    const view = ROUTES[state.route].view;
    if (view === 'dashboard') renderDashboard(stats, today);
    if (view === 'list') renderTaskList(today);
    if (view === 'settings') renderSettingsSummary(stats);
    renderNotifications(today, stats);
  }

  /** Parts of the layout that are visible on every page (badges, sidebar, profile). */
  function renderShell(stats, today) {
    $$('[data-count="active"]').forEach((el) => { el.textContent = stats.pending; });
    $$('[data-count="today"]').forEach((el) => { el.textContent = stats.dueToday; });
    $$('[data-count="upcoming"]').forEach((el) => { el.textContent = stats.upcoming; });
    $$('[data-count="completed"]').forEach((el) => { el.textContent = stats.completed; });

    // Category navigation (active task count per category)
    const isListRoute = ROUTES[state.route].view === 'list';
    const categoryLinks = CATEGORIES.map(({ name, tone }) => {
      const count = state.tasks.filter((task) => task.category === name && !task.completed).length;
      const pressed = isListRoute && state.filters.category === name;
      return `<button type="button" class="nav__link" data-action="filter-category" data-category="${escapeHTML(name)}" aria-pressed="${pressed}" title="${escapeHTML(name)}">
        <span class="nav__label"><span class="nav__dot"><span class="dot dot--${tone}" aria-hidden="true"></span></span><span class="nav__text">${escapeHTML(name)}</span></span>
        <span class="category-nav__count" aria-label="${plural(count, 'active task')}">${count}</span>
      </button>`;
    }).join('');
    $$('[data-category-nav]').forEach((el) => { el.innerHTML = categoryLinks; });

    // Sidebar collapse (large screens) + every switch that mirrors a setting
    applySidebarState();
    $$('[data-setting="reminders"]').forEach((input) => { input.checked = state.settings.reminders; });
    $$('[data-setting="sidebarCollapsed"]').forEach((input) => { input.checked = state.settings.sidebarCollapsed; });

    // Profile
    const { name, email } = state.settings;
    $$('[data-user-name]').forEach((el) => { el.textContent = name; });
    $$('[data-user-email]').forEach((el) => { el.textContent = email || 'No email set'; });
    $$('[data-user-initials]').forEach((el) => { el.textContent = initialsOf(name); });

    // Today's date in the dashboard chip
    const todayLabel = $('[data-today-label]');
    todayLabel.textContent = formatLongDate(parseISODate(today));
    todayLabel.setAttribute('datetime', today);
  }

  function renderDashboard(stats, today) {
    // Greeting
    const hour = new Date().getHours();
    const partOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
    const firstName = state.settings.name.trim().split(/\s+/)[0];
    $('[data-greeting]').textContent = `Good ${partOfDay}, ${firstName}`;

    let subtitle = "Let's make today productive. Add your first task below.";
    if (stats.total > 0) {
      const parts = [];
      if (stats.dueToday > 0) parts.push(`${plural(stats.dueToday, 'task')} due today`);
      if (stats.overdue > 0) parts.push(`${stats.overdue} overdue`);
      subtitle = parts.length ? `You have ${parts.join(' and ')}.` : "You're all caught up for today. Let's keep it productive.";
    }
    $('[data-greeting-sub]').textContent = subtitle;

    // Statistic cards
    $('[data-stat="total"]').textContent = stats.total;
    $('[data-stat="completed"]').textContent = stats.completed;
    $('[data-stat="pending"]').textContent = stats.pending;
    $('[data-stat="overdue"]').textContent = stats.overdue;
    $('[data-stat-meta="total"]').textContent = `+${stats.createdThisWeek} this week`;
    $('[data-stat-meta="completed"]').textContent = `${stats.percent}% complete`;
    $('[data-stat-meta="pending"]').textContent = `${stats.dueToday} due today`;
    const overdueMeta = $('[data-stat-meta="overdue"]');
    overdueMeta.textContent = stats.overdue > 0 ? 'Needs review' : 'All clear';
    overdueMeta.className = `stat__meta ${stats.overdue > 0 ? 'text-danger' : 'text-success'}`;

    // Progress
    $('[data-progress-badge]').textContent = `${stats.completed} / ${stats.total}`;
    $('[data-progress-pct]').textContent = `${stats.percent}%`;
    $('[data-progress-bar]').setAttribute('aria-valuenow', String(stats.percent));
    $('[data-progress-fill]').style.width = `${stats.percent}%`;
    $('[data-progress-summary]').textContent = stats.total === 0
      ? 'No tasks yet. Create one to start tracking your progress.'
      : `${stats.completed} of ${plural(stats.total, 'task')} done, ${stats.pending} left across ${plural(stats.activeCategories, 'project', 'projects')}.`;

    // Projects (one card per category)
    $('[data-projects]').innerHTML = CATEGORIES.map((category) => projectCardHTML(category, state.tasks)).join('');

    // Today's tasks
    const todayTasks = sortTasks(state.tasks.filter((task) => isDueToday(task, today)), 'priority');
    $('[data-count="today-all"]').textContent = todayTasks.length;
    $('[data-dashboard-today]').innerHTML = todayTasks.length
      ? todayTasks.map((task) => taskCardHTML(task, { stacked: true, today })).join('')
      : emptyStateHTML({
        iconName: 'check-circle',
        title: 'Nothing due today',
        text: 'Use Quick Add above or create a detailed task to plan your day.',
        actions: newTaskButtonHTML('New Task'),
        compact: true,
      });

    // Upcoming (next 5 active tasks after today)
    const upcoming = sortTasks(state.tasks.filter((task) => isUpcoming(task, today)), 'due').slice(0, 5);
    $('[data-dashboard-upcoming]').innerHTML = upcoming.length
      ? upcoming.map((task) => upcomingItemHTML(task, today)).join('')
      : `<p class="notif__empty">No upcoming tasks scheduled.</p>`;
  }

  function renderTaskList(today) {
    const routeKey = state.route;
    const route = ROUTES[routeKey];
    const filters = state.filters;

    // Heading
    $('[data-list-title]').textContent = route.heading;
    $('[data-list-subtitle]').textContent = route.scope === 'today'
      ? `Tasks due ${formatLongDate(parseISODate(today))}.`
      : route.subtitle;

    // Controls reflect the current filter state
    $$('[data-search-input]').forEach((input) => { if (input.value !== filters.search) input.value = filters.search; });
    $('[data-filter="category"]').value = filters.category;
    $('[data-filter="priority"]').value = filters.priority;
    $('[data-filter="sort"]').value = filters.sort;
    $('[data-view="list"] [data-action="reset-filters"]').disabled = !hasActiveFilters(routeKey);

    const clearCompletedButton = $('[data-view="list"] [data-action="clear-completed"]');
    clearCompletedButton.hidden = route.scope !== 'completed';
    clearCompletedButton.disabled = !state.tasks.some((task) => task.completed);

    // Status tabs (My Tasks only). Counts use the whole list, like the Stitch design.
    const tabs = $('[data-status-tabs]');
    tabs.hidden = routeKey !== 'tasks';
    if (routeKey === 'tasks') {
      ['all', 'active', 'completed', 'overdue'].forEach((status) => {
        $(`[data-status-count="${status}"]`).textContent = state.tasks.filter((task) => matchesStatus(task, status, today)).length;
      });
      $$('[data-status]', tabs).forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.status === filters.status)));
    }

    // Task cards
    const visible = getVisibleTasks(routeKey, filters, today);
    $('[data-showing-label]').textContent = `Showing ${plural(visible.length, 'task')}`;
    $('[data-task-list]').innerHTML = visible.length
      ? visible.map((task) => taskCardHTML(task, { today })).join('')
      : listEmptyStateHTML(routeKey, today);
  }

  function listEmptyStateHTML(routeKey, today) {
    if (state.tasks.length === 0) {
      return emptyStateHTML({
        iconName: 'clipboard',
        title: 'No tasks yet',
        text: 'Create your first task to start organizing your work.',
        actions: newTaskButtonHTML('Create your first task'),
      });
    }
    if (hasActiveFilters(routeKey)) {
      return emptyStateHTML({
        iconName: 'search',
        title: 'No tasks match your filters',
        text: 'Try a different search term or clear the filters to see more tasks.',
        actions: resetButtonHTML(),
      });
    }
    const messages = {
      today: ['Nothing due today', 'Enjoy the free time, or plan something new for today.'],
      upcoming: ['No upcoming tasks', 'Tasks with a due date after today will appear here.'],
      completed: ['No completed tasks yet', 'Tick the checkbox on a task to mark it as done.'],
      tasks: ['No tasks here', 'Create a task to get started.'],
    };
    const [title, text] = messages[routeKey] || messages.tasks;
    const showCreate = routeKey !== 'completed';
    return emptyStateHTML({
      iconName: routeKey === 'completed' ? 'task-done' : 'inbox',
      title,
      text,
      actions: showCreate ? newTaskButtonHTML() : '',
    });
  }

  function renderSettingsSummary(stats) {
    $('[data-storage-summary]').textContent = `${plural(stats.total, 'task')} stored in this browser (${stats.completed} completed).`;
    $$('.settings-card [data-action="clear-completed"]').forEach((button) => { button.disabled = stats.completed === 0; });
    $$('.settings-card [data-action="clear-all"]').forEach((button) => { button.disabled = stats.total === 0; });
  }

  /** Fills the settings form from state. Only called when the page opens or after saving,
      so re-renders never overwrite what the user is typing. */
  function populateSettingsForm() {
    const form = $('[data-profile-form]');
    form.elements.name.value = state.settings.name;
    form.elements.email.value = state.settings.email;
    clearFormErrors(form);
    $$('[data-setting="reminders"]').forEach((input) => { input.checked = state.settings.reminders; });
    $$('[data-setting="sidebarCollapsed"]').forEach((input) => { input.checked = state.settings.sidebarCollapsed; });
    $('[data-setting="defaultPriority"]').value = state.settings.defaultPriority;
  }

  /** Applies the saved sidebar state. The collapsed rail only takes effect at ≥ 1024px (see style.css). */
  function applySidebarState() {
    const collapsed = state.settings.sidebarCollapsed;
    $('[data-app]').classList.toggle('is-collapsed', collapsed);
    const toggle = $('[data-action="toggle-sidebar"]');
    const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }

  /* =======================================================================
     9. ROUTER (hash based – #dashboard, #tasks, #today, ...)
     ======================================================================= */
  let focusMainOnRoute = true;

  function routeFromHash() {
    const key = window.location.hash.replace(/^#/, '');
    return Object.prototype.hasOwnProperty.call(ROUTES, key) ? key : 'dashboard';
  }

  function navigate(routeKey, { focus = true } = {}) {
    if (routeFromHash() === routeKey && window.location.hash) {
      handleRouteChange();
      return;
    }
    focusMainOnRoute = focus;
    window.location.hash = routeKey;
  }

  function handleRouteChange() {
    const previous = state.route;
    const routeKey = routeFromHash();
    const route = ROUTES[routeKey];
    state.route = routeKey;

    $$('.view').forEach((view) => {
      const isActive = view.dataset.view === route.view;
      const wasHidden = view.hidden;
      view.hidden = !isActive;
      if (isActive && (wasHidden || previous !== routeKey) && !prefersReducedMotion) {
        view.classList.remove('is-entering');
        void view.offsetWidth; // restart the CSS animation
        view.classList.add('is-entering');
      }
    });

    $$('[data-nav]').forEach((link) => {
      if (link.dataset.nav === routeKey) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    $('[data-page-title]').textContent = route.title;
    document.title = `${route.title} | TaskFlow`;

    if (routeKey === 'settings') populateSettingsForm();
    closeNotifications(false);
    closeProfileMenu(false);
    closeDrawer();
    render();

    if (previous !== routeKey) {
      window.scrollTo(0, 0);
      if (focusMainOnRoute) $('#main').focus({ preventScroll: true });
    }
    focusMainOnRoute = true;
  }

  /* =======================================================================
     10. DIALOGS, TOASTS & NOTIFICATIONS
     ======================================================================= */

  /** Closes a <dialog> when the user clicks its dimmed backdrop (not when dragging out of an input). */
  function closeOnBackdropClick(dialog, onClose) {
    let pressedOnBackdrop = false;
    dialog.addEventListener('pointerdown', (event) => { pressedOnBackdrop = event.target === dialog; });
    dialog.addEventListener('click', (event) => {
      if (pressedOnBackdrop && event.target === dialog) onClose();
      pressedOnBackdrop = false;
    });
  }

  /* ---- Toasts --------------------------------------------------------- */
  const TOAST_ICONS = { success: 'check-circle', error: 'error', info: 'info' };

  function showToast(message, type = 'success', duration = 3200) {
    const region = $('[data-toasts]');
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    if (type === 'error') toast.setAttribute('role', 'alert');
    toast.innerHTML = `${icon(TOAST_ICONS[type] || 'info', 'toast__icon')}
      <span class="toast__msg"></span>
      <button type="button" class="icon-btn" aria-label="Dismiss notification">${icon('x')}</button>`;
    toast.querySelector('.toast__msg').textContent = message;

    const dismiss = () => {
      if (toast.classList.contains('is-leaving')) return;
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), prefersReducedMotion ? 0 : 180);
    };
    toast.querySelector('button').addEventListener('click', dismiss);
    setTimeout(dismiss, duration);

    region.appendChild(toast);
    // Keep at most three toasts on screen.
    const toasts = $$('.toast:not(.is-leaving)', region);
    if (toasts.length > 3) toasts[0].remove();
  }

  /* ---- Confirmation dialog (returns a Promise<boolean>) ---------------- */
  const confirmDialog = $('#confirm-modal');
  let resolveConfirm = null;

  function confirmAction({ title, message, confirmLabel = 'Delete' }) {
    $('#confirm-title').textContent = title;
    $('#confirm-message').textContent = message;
    $('[data-confirm="ok"]', confirmDialog).textContent = confirmLabel;

    return new Promise((resolve) => {
      resolveConfirm = resolve;
      confirmDialog.showModal();
      $('[data-confirm="cancel"]', confirmDialog).focus(); // safest default for destructive actions
    });
  }

  function settleConfirm(result) {
    if (!resolveConfirm) return;
    const resolve = resolveConfirm;
    resolveConfirm = null;
    if (confirmDialog.open) confirmDialog.close();
    resolve(result);
  }

  /* ---- Add / edit task modal ------------------------------------------ */
  const taskModal = $('#task-modal');
  const taskForm = $('[data-task-form]');
  const TASK_FIELDS = ['title', 'description', 'start', 'due', 'category'];

  /** Selects a radio in a group (priority / category chips). */
  function checkRadio(name, value) {
    const radio = $$(`input[name="${name}"]`, taskForm).find((input) => input.value === value);
    if (radio) radio.checked = true;
  }

  /** Default values when creating a task from a specific page. */
  function presetForRoute() {
    const today = todayISO();
    return {
      due: state.route === 'upcoming' ? addDays(today, 1) : today,
      category: state.filters.category !== 'all' ? state.filters.category : CATEGORY_NAMES[0],
    };
  }

  function openTaskModal(taskId = null) {
    const task = taskId ? findTask(taskId) : null;
    if (taskId && !task) {
      showToast('That task no longer exists.', 'error');
      render();
      return;
    }

    closeNotifications(false);
    closeProfileMenu(false);
    state.editingId = task ? task.id : null;
    taskForm.reset();
    clearFormErrors(taskForm);

    const preset = presetForRoute();
    const fields = taskForm.elements;
    fields.title.value = task ? task.title : '';
    fields.description.value = task ? task.description : '';
    fields.start.value = task ? task.start : '';
    fields.due.value = task ? task.due : preset.due;
    checkRadio('category', task ? task.category : preset.category);
    checkRadio('priority', task ? task.priority : state.settings.defaultPriority);

    // New tasks cannot be scheduled in the past; existing tasks may keep their (possibly past) date.
    if (task) fields.due.removeAttribute('min');
    else fields.due.min = todayISO();

    $('#task-modal-title').textContent = task ? 'Edit Task' : 'Create New Task';
    $('[data-modal-subtitle]').textContent = task
      ? 'Update task details, priority level, schedule, or category.'
      : 'Add details, priority, and due date to schedule this task.';
    $('[data-modal-badge]').hidden = !task;
    $('[data-modal-submit]').textContent = task ? 'Save Changes' : 'Save Task';
    updateDescriptionCount();

    taskModal.showModal();
    fields.title.focus();
    if (task) fields.title.select();
  }

  function closeTaskModal() {
    if (taskModal.open) taskModal.close(); // the "close" event resets the form
  }

  function readTaskForm() {
    const fields = taskForm.elements;
    const checkedPriority = $('input[name="priority"]:checked', taskForm);
    const checkedCategory = $('input[name="category"]:checked', taskForm);
    return {
      title: fields.title.value.trim(),
      description: fields.description.value.trim(),
      priority: checkedPriority ? checkedPriority.value : '',
      start: fields.start.value,
      due: fields.due.value,
      category: checkedCategory ? checkedCategory.value : '',
    };
  }

  /** Returns an object of { fieldName: message } for every invalid field. */
  function validateTask(values, existingTask) {
    const errors = {};
    if (!values.title) errors.title = 'Please enter a task title.';
    else if (values.title.length > LIMITS.title) errors.title = `Title must be ${LIMITS.title} characters or fewer.`;

    if (values.description.length > LIMITS.description) {
      errors.description = `Description must be ${LIMITS.description} characters or fewer.`;
    }

    if (!values.due) errors.due = 'Please choose a due date.';
    else if (!isValidISODate(values.due)) errors.due = 'Please enter a valid date.';
    else if (values.due < todayISO() && (!existingTask || values.due !== existingTask.due)) {
      errors.due = 'Due date cannot be in the past.';
    }

    // Start date is optional, but when given it must be a real date on or before the due date.
    if (values.start) {
      if (!isValidISODate(values.start)) errors.start = 'Please enter a valid start date, or leave it empty.';
      else if (!errors.due && values.start > values.due) errors.start = 'Start date must be on or before the due date.';
    }

    if (!PRIORITIES.includes(values.priority)) errors.priority = 'Please choose a priority.';
    if (!CATEGORY_NAMES.includes(values.category)) errors.category = 'Please choose a category.';
    return errors;
  }

  /**
   * The element that owns a field's error message. For radio groups (category chips)
   * that is the surrounding fieldset, whose id matches "<id>-error".
   */
  function fieldTarget(form, name) {
    const element = form.elements[name];
    if (typeof RadioNodeList !== 'undefined' && element instanceof RadioNodeList) {
      return { errorOwner: document.getElementById(`task-${name}`), focusable: element[0] };
    }
    return { errorOwner: element, focusable: element };
  }

  function setFieldError(input, message) {
    const errorEl = document.getElementById(`${input.id}-error`);
    if (errorEl) errorEl.textContent = message || '';
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function clearFormErrors(form) {
    $$('[aria-invalid]', form).forEach((input) => setFieldError(input, ''));
  }

  function showFormErrors(form, fieldNames, errors) {
    let firstInvalid = null;
    fieldNames.forEach((name) => {
      const { errorOwner, focusable } = fieldTarget(form, name);
      if (!errorOwner) return;
      setFieldError(errorOwner, errors[name]);
      if (errors[name] && !firstInvalid) firstInvalid = focusable;
    });
    if (firstInvalid) firstInvalid.focus();
  }

  function handleTaskSubmit(event) {
    event.preventDefault();
    const existing = state.editingId ? findTask(state.editingId) : null;
    if (state.editingId && !existing) {
      showToast('That task was removed in the meantime.', 'error');
      closeTaskModal();
      render();
      return;
    }

    const values = readTaskForm();
    const errors = validateTask(values, existing);
    if (Object.keys(errors).length > 0) {
      showFormErrors(taskForm, TASK_FIELDS, errors);
      if (errors.priority) showToast(errors.priority, 'error');
      return;
    }

    if (existing) {
      updateTask(existing.id, values);
      showToast('Task updated successfully.');
    } else {
      const task = addTask(values);
      const dueLabel = formatDueLabel(task.due);
      showToast(`Task created, due ${['Today', 'Tomorrow'].includes(dueLabel) ? dueLabel.toLowerCase() : dueLabel}.`);
    }
    closeTaskModal();
    commit();
  }

  function updateDescriptionCount() {
    const length = taskForm.elements.description.value.length;
    $('[data-desc-count]').textContent = `${length} / ${LIMITS.description}`;
  }

  /* ---- Mobile navigation drawer --------------------------------------- */
  const drawer = $('#drawer');
  const openDrawer = () => { if (!drawer.open) drawer.showModal(); };
  function closeDrawer() { if (drawer.open) drawer.close(); }

  /* ---- Reminder (notification) panel ---------------------------------- */
  const notifButton = $('[data-action="toggle-notifications"]');
  const notifPanel = $('#notif-panel');

  function renderNotifications(today, stats) {
    const due = sortTasks(state.tasks.filter((task) => isOverdue(task, today) || (!task.completed && isDueToday(task, today))), 'due');
    $('[data-notif-dot]').hidden = !(state.settings.reminders && due.length > 0);
    notifButton.setAttribute('aria-label', `Notifications: ${plural(stats.overdue, 'overdue task')}, ${stats.dueToday} due today`);

    const items = due.slice(0, 8).map((task) => {
      const overdue = isOverdue(task, today);
      return `<button type="button" class="notif__item" data-action="edit" data-id="${escapeHTML(task.id)}">
        <span class="dot dot--${overdue ? 'danger' : 'primary'}" aria-hidden="true"></span>
        <span class="notif__item-text">
          <span class="notif__item-title">${escapeHTML(task.title)}</span>
          <span class="small ${overdue ? 'text-danger' : 'muted'}">${overdue ? `Overdue, was due ${formatDueLabel(task.due, today)}` : 'Due today'}, ${task.priority.toLowerCase()} priority</span>
        </span>
      </button>`;
    }).join('');

    notifPanel.innerHTML = `
      <div class="notif__head">
        <h2>Reminders</h2>
        <span class="pill pill--outline">${due.length}</span>
      </div>
      ${due.length
        ? `<div class="notif__list">${items}</div>`
        : `<p class="notif__empty">You're all caught up. Nothing is due today or overdue.</p>`}
      <p class="notif__foot">${state.settings.reminders
        ? 'Reminders appear only inside TaskFlow.'
        : 'In-app reminders are off. <a href="#settings" class="text-primary">Turn them on in Settings</a>.'}</p>`;
  }

  function toggleNotifications() {
    const willOpen = notifPanel.hidden;
    if (willOpen) closeProfileMenu(false); // only one popover at a time
    notifPanel.hidden = !willOpen;
    notifButton.setAttribute('aria-expanded', String(willOpen));
  }

  /* ---- Profile menu (avatar in the top bar) ---------------------------- */
  const profileButton = $('[data-action="toggle-profile-menu"]');
  const profilePanel = $('#profile-panel');

  function toggleProfileMenu() {
    const willOpen = profilePanel.hidden;
    if (willOpen) closeNotifications(false);
    profilePanel.hidden = !willOpen;
    profileButton.setAttribute('aria-expanded', String(willOpen));
  }

  function closeProfileMenu(returnFocus = false) {
    if (profilePanel.hidden) return;
    profilePanel.hidden = true;
    profileButton.setAttribute('aria-expanded', 'false');
    if (returnFocus) profileButton.focus();
  }

  /* ---- Sidebar collapse ------------------------------------------------ */
  function toggleSidebar() {
    state.settings.sidebarCollapsed = !state.settings.sidebarCollapsed;
    saveSettings();
    render();
  }

  function closeNotifications(returnFocus = false) {
    if (notifPanel.hidden) return;
    notifPanel.hidden = true;
    notifButton.setAttribute('aria-expanded', 'false');
    if (returnFocus) notifButton.focus();
  }

  /* =======================================================================
     11. EVENT HANDLERS
     ======================================================================= */
  function findCard(id) {
    return $$('.view:not([hidden]) .task-card').find((card) => card.dataset.id === id) || null;
  }

  /** Complete or reopen a task, with a short fade so the change is visible. */
  function toggleTaskCompletion(id, completed) {
    const task = setTaskCompleted(id, completed);
    if (!task) return;
    saveTasks();

    const card = findCard(id);
    if (card && !prefersReducedMotion) {
      card.classList.add('is-toggling');
      setTimeout(render, TOGGLE_ANIMATION_MS);
    } else {
      render();
    }
    showToast(completed ? `Completed "${task.title}".` : `Reopened "${task.title}".`, completed ? 'success' : 'info');
  }

  async function requestDelete(id) {
    const task = findTask(id);
    if (!task) return;
    const confirmed = await confirmAction({
      title: 'Delete this task?',
      message: `"${task.title}" will be permanently deleted. This cannot be undone.`,
      confirmLabel: 'Delete Task',
    });
    if (!confirmed) return;

    const card = findCard(id);
    removeTask(id);
    saveTasks();
    if (card && !prefersReducedMotion) {
      card.classList.add('is-removing');
      setTimeout(render, 200);
    } else {
      render();
    }
    showToast('Task deleted.');
  }

  async function requestClearCompleted() {
    const count = state.tasks.filter((task) => task.completed).length;
    if (count === 0) {
      showToast('There are no completed tasks to clear.', 'info');
      return;
    }
    const confirmed = await confirmAction({
      title: 'Clear completed tasks?',
      message: `${plural(count, 'completed task')} will be permanently deleted. Active tasks are not affected.`,
      confirmLabel: 'Clear Completed',
    });
    if (!confirmed) return;
    removeCompletedTasks();
    commit();
    showToast(`Cleared ${plural(count, 'completed task')}.`);
  }

  async function requestClearAll() {
    const count = state.tasks.length;
    if (count === 0) {
      showToast('There are no tasks to clear.', 'info');
      return;
    }
    const confirmed = await confirmAction({
      title: 'Delete all tasks?',
      message: `All ${plural(count, 'task')} will be permanently deleted from this browser. Your profile and preferences are kept.`,
      confirmLabel: 'Delete All',
    });
    if (!confirmed) return;
    removeAllTasks();
    commit();
    showToast(`Deleted ${plural(count, 'task')}.`);
  }

  function resetFilters() {
    state.filters = { ...DEFAULT_FILTERS, sort: state.filters.sort };
    render();
  }

  function handleCategoryFilter(category) {
    const isListRoute = ROUTES[state.route].view === 'list';
    // Clicking the active category again on a list page removes the filter.
    state.filters.category = isListRoute && state.filters.category === category ? 'all' : category;
    closeDrawer();
    if (isListRoute) render();
    else navigate('tasks');
  }

  function handleSearchInput(event) {
    state.filters.search = event.target.value;
    // Keep both search boxes (top bar + mobile page search) in sync.
    $$('[data-search-input]').forEach((input) => { if (input !== event.target) input.value = event.target.value; });
    if (ROUTES[state.route].view === 'list') render();
    else if (event.target.value.trim()) navigate('tasks', { focus: false }); // search from any page
  }

  function handleQuickAdd(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = $('#quick-add-input');
    const title = input.value.trim();

    if (!title) {
      form.classList.remove('is-invalid');
      void form.offsetWidth;
      form.classList.add('is-invalid');
      showToast('Type a task title first.', 'error');
      input.focus();
      return;
    }

    form.classList.remove('is-invalid');
    addTask({
      title: title.slice(0, LIMITS.title),
      description: '',
      priority: state.settings.defaultPriority,
      category: CATEGORY_NAMES[0],
      due: todayISO(),
    });
    input.value = '';
    commit();
    showToast('Task added for today.');
  }

  function handleProfileSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    const errors = {};

    if (!name) errors.name = 'Please enter a display name.';
    else if (name.length > LIMITS.name) errors.name = `Name must be ${LIMITS.name} characters or fewer.`;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Please enter a valid email address, or leave it empty.';

    showFormErrors(form, ['name', 'email'], errors);
    if (Object.keys(errors).length > 0) return;

    state.settings.name = name;
    state.settings.email = email;
    if (saveSettings()) showToast('Profile saved.');
    render();
  }

  function handleSettingChange(event) {
    const key = event.target.dataset.setting;
    if (key === 'reminders') {
      state.settings.reminders = event.target.checked;
      if (saveSettings()) showToast(`In-app reminders turned ${state.settings.reminders ? 'on' : 'off'}.`, 'info');
    }
    if (key === 'defaultPriority' && PRIORITIES.includes(event.target.value)) {
      state.settings.defaultPriority = event.target.value;
      if (saveSettings()) showToast(`Default priority set to ${state.settings.defaultPriority}.`, 'info');
    }
    if (key === 'sidebarCollapsed') {
      state.settings.sidebarCollapsed = event.target.checked;
      if (saveSettings()) showToast(`Compact sidebar turned ${state.settings.sidebarCollapsed ? 'on' : 'off'}.`, 'info');
    }
    render();
  }

  const isTypingTarget = (element) =>
    element instanceof HTMLElement && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));

  function handleGlobalKeydown(event) {
    if (event.key === 'Escape' && !notifPanel.hidden) {
      closeNotifications(true);
      return;
    }
    if (event.key === 'Escape' && !profilePanel.hidden) {
      closeProfileMenu(true);
      return;
    }
    // Shortcuts are ignored while typing, using modifier keys, or when a dialog is open.
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target) || document.querySelector('dialog[open]')) return;

    if (event.key === '/') {
      event.preventDefault();
      const visibleSearch = $$('[data-search-input]').find((input) => input.offsetParent !== null);
      if (visibleSearch) visibleSearch.focus();
      else navigate('tasks', { focus: false });
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      openTaskModal();
    }
  }

  function bindEvents() {
    // One delegated click handler for every [data-action] button in the app.
    document.addEventListener('click', (event) => {
      // Close the reminder panel when clicking anywhere outside it.
      if (!notifPanel.hidden && !event.target.closest('.notif')) closeNotifications(false);
      if (!profilePanel.hidden && !event.target.closest('.profile-menu')) closeProfileMenu(false);

      const trigger = event.target.closest('[data-action]');
      if (!trigger || trigger.disabled) return;
      const idHolder = trigger.closest('[data-id]');
      const id = idHolder ? idHolder.dataset.id : null;

      switch (trigger.dataset.action) {
        case 'new-task': openTaskModal(); break;
        case 'edit': closeNotifications(false); openTaskModal(id); break;
        case 'delete': requestDelete(id); break;
        case 'reopen': toggleTaskCompletion(id, false); break;
        case 'close-modal': closeTaskModal(); break;
        case 'open-drawer': openDrawer(); break;
        case 'close-drawer': closeDrawer(); break;
        case 'toggle-notifications': toggleNotifications(); break;
        case 'toggle-profile-menu': toggleProfileMenu(); break;
        case 'close-profile-menu': closeProfileMenu(false); break;
        case 'toggle-sidebar': toggleSidebar(); break;
        case 'filter-category': handleCategoryFilter(trigger.dataset.category); break;
        case 'reset-filters': resetFilters(); break;
        case 'clear-completed': requestClearCompleted(); break;
        case 'clear-all': requestClearAll(); break;
        default: break;
      }
    });

    // Completing / reopening via the checkbox
    document.addEventListener('change', (event) => {
      if (!event.target.matches('.task-card .check')) return;
      const card = event.target.closest('[data-id]');
      if (card) toggleTaskCompletion(card.dataset.id, event.target.checked);
    });

    // Search, filters, sorting, status tabs
    $$('[data-search-input]').forEach((input) => {
      input.addEventListener('input', handleSearchInput);
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && input.value) {
          event.stopPropagation();
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    });
    $$('[data-filter]').forEach((select) => {
      select.addEventListener('change', () => {
        state.filters[select.dataset.filter] = select.value;
        render();
      });
    });
    $('[data-status-tabs]').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-status]');
      if (!tab) return;
      state.filters.status = tab.dataset.status;
      render();
    });

    // Forms
    taskForm.addEventListener('submit', handleTaskSubmit);
    taskForm.addEventListener('input', (event) => {
      if (event.target.name === 'description') updateDescriptionCount();
      if (event.target.getAttribute('aria-invalid') === 'true') setFieldError(event.target, ''); // clear error while fixing it
      // Changing the due date can fix a "start after due" error, so clear it too.
      if (event.target.name === 'due') setFieldError(taskForm.elements.start, '');
    });
    taskForm.addEventListener('change', (event) => {
      if (event.target.name === 'category') setFieldError($('#task-category'), '');
    });
    $('[data-quick-add]').addEventListener('submit', handleQuickAdd);
    $('#quick-add-input').addEventListener('input', () => $('[data-quick-add]').classList.remove('is-invalid'));
    $('[data-profile-form]').addEventListener('submit', handleProfileSubmit);
    $('[data-profile-form]').addEventListener('input', (event) => {
      if (event.target.getAttribute('aria-invalid') === 'true') setFieldError(event.target, '');
    });
    $$('[data-setting]').forEach((control) => control.addEventListener('change', handleSettingChange));

    // Dialogs: Escape is handled natively by <dialog>; these add backdrop-click closing and cleanup.
    taskModal.addEventListener('close', () => {
      state.editingId = null;
      taskForm.reset();
      clearFormErrors(taskForm);
    });
    closeOnBackdropClick(taskModal, closeTaskModal);

    $('[data-confirm="ok"]', confirmDialog).addEventListener('click', () => settleConfirm(true));
    $('[data-confirm="cancel"]', confirmDialog).addEventListener('click', () => settleConfirm(false));
    confirmDialog.addEventListener('close', () => settleConfirm(false)); // Escape key
    closeOnBackdropClick(confirmDialog, () => settleConfirm(false));

    closeOnBackdropClick(drawer, closeDrawer);
    $$('[data-drawer-link]').forEach((link) => link.addEventListener('click', closeDrawer));

    // Navigation
    window.addEventListener('hashchange', handleRouteChange);
    document.addEventListener('keydown', handleGlobalKeydown);

    // Keep other open tabs in sync, and refresh "today" after midnight.
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEYS.tasks || event.key === STORAGE_KEYS.settings) {
        state.tasks = loadTasks().tasks;
        state.settings = loadSettings();
        render();
      }
    });
    const refreshIfNewDay = () => { if (todayISO() !== state.renderedDay) render(); };
    setInterval(refreshIfNewDay, 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
  }

  /* =======================================================================
     12. INITIALISATION
     ======================================================================= */
  function populateCategoryOptions() {
    const options = CATEGORY_NAMES.map((name) => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('');
    $('[data-filter="category"]').insertAdjacentHTML('beforeend', options);

    // Category chips in the task modal: real radio buttons styled as pills.
    $('[data-category-chips]').innerHTML = CATEGORIES.map(({ name, tone }) => `<label class="chip">
        <input type="radio" name="category" value="${escapeHTML(name)}">
        <span><span class="dot dot--${tone}" aria-hidden="true"></span>${escapeHTML(name)}</span>
      </label>`).join('');
  }

  function init() {
    populateCategoryOptions();

    state.storageAvailable = storage.isAvailable();
    state.storageErrorShown = !state.storageAvailable; // the start-up warning below covers it
    state.settings = loadSettings();
    const loaded = loadTasks();
    state.tasks = loaded.tasks;
    // Save the cleaned-up list (unique ids, valid fields). A corrupted value is
    // left untouched until the user makes a change, and is backed up either way.
    if (state.storageAvailable && !loaded.corrupted) saveTasks();

    bindEvents();
    focusMainOnRoute = false; // don't move focus on the very first render
    handleRouteChange();

    if (!state.storageAvailable) {
      showToast('LocalStorage is unavailable in this browser, so tasks will not be saved after you close the page.', 'error', 7000);
    } else if (loaded.warning) {
      showToast(loaded.warning, 'error', 7000);
    }

    // One in-app reminder on start-up (if enabled in Settings).
    const stats = computeStats(state.tasks, todayISO());
    if (state.settings.reminders && (stats.dueToday > 0 || stats.overdue > 0)) {
      const parts = [];
      if (stats.dueToday > 0) parts.push(`${plural(stats.dueToday, 'task')} due today`);
      if (stats.overdue > 0) parts.push(`${stats.overdue} overdue`);
      showToast(`Reminder: ${parts.join(' and ')}.`, 'info', 5000);
    }
  }

  init();
})();
