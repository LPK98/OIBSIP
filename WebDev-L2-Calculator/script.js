/* ==========================================================================
   NEXUS — Smart Calculator
   Vanilla JavaScript only: no libraries, and no dynamic code evaluation.

   Structure
   1. Calculation engine  – pure logic, no DOM access (testable on its own)
   2. Formatting helpers  – turn raw number strings into display text
   3. UI layer            – rendering, events, keyboard, history, theme
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Calculation engine
     ------------------------------------------------------------------------ */

  const MAX_INPUT_DIGITS = 15;   // 15 digits are always represented exactly by a double
  const RESULT_PRECISION = 15;   // significant digits kept in results (hides float noise)
  const EXPONENT_THRESHOLD = 1e16;

  const DIVIDE_BY_ZERO_MESSAGE = 'Cannot divide by 0';
  const OVERFLOW_MESSAGE = 'Result too large';

  /** Thrown for user-facing calculation errors (e.g. division by zero). */
  class CalculationError extends Error {}

  /* Explicit arithmetic functions, looked up by the operator symbol shown on the keypad. */
  const OPERATIONS = {
    '+': (a, b) => a + b,
    '−': (a, b) => a - b,
    '×': (a, b) => a * b,
    '÷': (a, b) => {
      if (b === 0) throw new CalculationError(DIVIDE_BY_ZERO_MESSAGE);
      return a / b;
    },
  };

  /**
   * Converts a raw floating-point result into a clean numeric string.
   * Rounding to 15 significant digits removes binary floating-point noise,
   * so 0.1 + 0.2 gives "0.3" instead of "0.30000000000000004".
   */
  function toResultString(value) {
    if (!Number.isFinite(value)) throw new CalculationError(OVERFLOW_MESSAGE);

    const rounded = Number.parseFloat(value.toPrecision(RESULT_PRECISION));
    if (rounded === 0) return '0'; // also turns -0 into 0
    if (Math.abs(rounded) >= EXPONENT_THRESHOLD) return rounded.toExponential();
    return String(rounded);
  }

  /** Normalises a typed operand, e.g. "12." -> "12" and "0.50" -> "0.5". */
  function normaliseOperand(operand) {
    return String(Number(operand));
  }

  /** Runs one binary operation on two operand strings and returns a result string. */
  function calculate(left, operator, right) {
    const operation = OPERATIONS[operator];
    if (!operation) throw new CalculationError('Unknown operator');
    return toResultString(operation(Number(left), Number(right)));
  }

  function countDigits(value) {
    return value.replace(/[^0-9]/g, '').length;
  }

  /**
   * Creates an immediate-execution calculator (like a standard handheld one):
   * each operator first resolves the pending operation, so 5 + 5 × 2 = 20.
   */
  function createCalculator() {
    let state;

    function reset() {
      state = {
        current: '0',          // operand being entered or the latest result
        previous: null,        // left-hand operand of the pending operation
        operator: null,        // pending operator symbol
        awaitingOperand: false,// an operator was chosen, no right operand typed yet
        replaceOnInput: false, // next digit starts a new number (current is a result)
        lastExpression: '',    // expression shown after "=" (e.g. "10 + 20 =")
        error: null,           // user-facing error message, if any
      };
    }

    function setError(message, expression) {
      state.current = '0';
      state.previous = null;
      state.operator = null;
      state.awaitingOperand = false;
      state.replaceOnInput = true;
      state.lastExpression = expression;
      state.error = message;
    }

    /** Begins a fresh number when the display currently shows a result. */
    function startNewOperandIfNeeded() {
      if (state.error) reset();
      if (!state.replaceOnInput) return;

      if (!state.operator) state.lastExpression = '';
      state.current = '0';
      state.replaceOnInput = false;
      state.awaitingOperand = false;
    }

    function inputDigit(digits) {
      if (!/^\d+$/.test(digits)) return;
      startNewOperandIfNeeded();

      for (const digit of digits) {
        if (state.current === '0') {
          state.current = digit;            // replace the leading zero
        } else if (countDigits(state.current) < MAX_INPUT_DIGITS) {
          state.current += digit;
        }
      }
    }

    function inputDecimal() {
      startNewOperandIfNeeded();
      if (!state.current.includes('.')) state.current += '.'; // one decimal point per number
    }

    function chooseOperator(operator) {
      if (state.error || !OPERATIONS[operator]) return;

      if (state.operator && state.awaitingOperand) {
        state.operator = operator;          // "5 + ×" just swaps the operator
        return;
      }

      if (state.operator) {
        // Chained operation: resolve the pending one first.
        const expression = `${formatNumber(state.previous)} ${state.operator} ${formatNumber(normaliseOperand(state.current))} =`;
        try {
          state.current = calculate(state.previous, state.operator, state.current);
        } catch (error) {
          if (!(error instanceof CalculationError)) throw error;
          setError(error.message, expression);
          return;
        }
        state.previous = state.current;
      } else {
        state.previous = normaliseOperand(state.current);
      }

      state.operator = operator;
      state.awaitingOperand = true;
      state.replaceOnInput = true;
    }

    /** Completes the pending operation. Returns { expression, result } or null. */
    function evaluate() {
      // Nothing to calculate, or a malformed "5 + =" with no right-hand operand.
      if (state.error || !state.operator || state.awaitingOperand) return null;

      const right = normaliseOperand(state.current);
      const expression = `${formatNumber(state.previous)} ${state.operator} ${formatNumber(right)}`;

      try {
        state.current = calculate(state.previous, state.operator, right);
      } catch (error) {
        if (!(error instanceof CalculationError)) throw error;
        setError(error.message, `${expression} =`);
        return null;
      }

      state.previous = null;
      state.operator = null;
      state.awaitingOperand = false;
      state.replaceOnInput = true;
      state.lastExpression = `${expression} =`;
      return { expression, result: state.current };
    }

    /** Converts the current value to a percentage (25 -> 0.25). */
    function percent() {
      if (state.error) return;
      state.current = toResultString(Number(state.current) / 100);
      state.awaitingOperand = false;
      state.replaceOnInput = true;
    }

    function backspace() {
      if (state.error) {
        reset();
        return;
      }
      if (state.replaceOnInput) return; // results and pending operators are not editable

      state.current = state.current.length > 1 ? state.current.slice(0, -1) : '0';
      if (state.current === '-' || state.current === '') state.current = '0';
    }

    /** Places a previous result on the display (as the right operand if one is pending). */
    function recall(result, expression) {
      if (state.error) reset();

      if (state.operator) {
        state.current = result;
        state.awaitingOperand = false;
      } else {
        state.current = result;
        state.previous = null;
        state.lastExpression = `${expression} =`;
      }
      state.replaceOnInput = true;
    }

    /** Text for the expression line above the result. */
    function getExpression() {
      if (!state.error && state.operator) {
        return `${formatNumber(state.previous)} ${state.operator}`;
      }
      return state.lastExpression;
    }

    function getDisplayValue() {
      return state.error || formatNumber(state.current);
    }

    reset();

    return {
      inputDigit,
      inputDecimal,
      chooseOperator,
      evaluate,
      percent,
      backspace,
      clear: reset,
      recall,
      getExpression,
      getDisplayValue,
      hasError: () => state.error !== null,
    };
  }

  /* ------------------------------------------------------------------------
     2. Formatting helpers
     ------------------------------------------------------------------------ */

  /**
   * Adds thousands separators while preserving what the user typed
   * ("1234.50" -> "1,234.50", "12." -> "12."). Works on the string, not on
   * a Number, so no precision is lost for long inputs.
   */
  function formatNumber(value) {
    if (value === null || value === undefined || value === '') return '';

    const [mantissa, exponent] = String(value).split('e');
    const isNegative = mantissa.startsWith('-');
    const unsigned = isNegative ? mantissa.slice(1) : mantissa;
    const [integerPart, decimalPart] = unsigned.split('.');

    let formatted = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (decimalPart !== undefined) formatted += `.${decimalPart}`;
    if (isNegative) formatted = `-${formatted}`;
    if (exponent !== undefined) formatted += `e${exponent}`;
    return formatted;
  }

  const engine = { createCalculator, formatNumber, calculate, toResultString };

  // Allow the engine to be unit-tested in Node without a browser.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }

  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------------------
     3. UI layer
     ------------------------------------------------------------------------ */

  const STORAGE_KEYS = { theme: 'nexus-theme', history: 'nexus-history' };
  const MAX_HISTORY_ENTRIES = 25;
  const MIN_RESULT_FONT_SIZE = 18;
  const RESULT_PATTERN = /^-?\d+(\.\d+)?(e[+-]\d+)?$/;

  /* Keyboard keys that map onto a keypad button's data-key attribute. */
  const KEY_ALIASES = {
    '=': 'Enter',
    Delete: 'Escape',
    Clear: 'Escape',
    ',': '.',
    x: '*',
    X: '*',
  };

  const elements = {
    root: document.documentElement,
    themeColorMeta: document.querySelector('meta[name="theme-color"]'),
    statusBadge: document.getElementById('status-badge'),
    statusText: document.getElementById('status-text'),
    themeToggle: document.getElementById('theme-toggle'),
    expression: document.getElementById('expression-display'),
    result: document.getElementById('main-display'),
    resultScroller: document.getElementById('result-scroller'),
    keypad: document.getElementById('keypad'),
    historyPanel: document.getElementById('history-panel'),
    historyToggle: document.getElementById('history-toggle'),
    historyCount: document.getElementById('history-count'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    clearHistory: document.getElementById('clear-history-btn'),
  };

  const calculator = createCalculator();
  const mobileQuery = window.matchMedia('(max-width: 767.98px)');
  const pressTimers = new Map();
  let historyEntries = [];
  let flashTimer = null;

  /* ---------- Safe localStorage access (may be blocked, e.g. private mode) ---------- */
  const storage = {
    read(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        /* Persistence is optional; ignore storage failures. */
      }
    },
  };

  /* ---------- Display rendering ---------- */

  /** Shrinks the result font so long numbers stay inside the display. */
  function fitResultText() {
    const { result, resultScroller } = elements;
    result.style.fontSize = '';

    const available = resultScroller.clientWidth;
    if (available === 0 || result.scrollWidth <= available) return;

    const baseSize = Number.parseFloat(window.getComputedStyle(result).fontSize);
    let size = Math.max(MIN_RESULT_FONT_SIZE, Math.floor((baseSize * available) / result.scrollWidth));
    result.style.fontSize = `${size}px`;

    while (result.scrollWidth > available && size > MIN_RESULT_FONT_SIZE) {
      size -= 1;
      result.style.fontSize = `${size}px`;
    }

    // If it still overflows at the minimum size, keep the latest digits visible.
    resultScroller.scrollLeft = resultScroller.scrollWidth;
  }

  function renderDisplay() {
    const hasError = calculator.hasError();

    elements.result.textContent = calculator.getDisplayValue();
    elements.result.classList.toggle('is-error', hasError);
    elements.expression.textContent = calculator.getExpression();
    elements.expression.title = elements.expression.textContent;

    elements.statusText.textContent = hasError ? 'ERROR' : 'READY';
    elements.statusBadge.classList.toggle('is-error', hasError);

    fitResultText();
  }

  /** Brief opacity dip on value changes (Stitch "value-transition"). */
  function flashResult() {
    elements.result.classList.add('is-updating');
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => elements.result.classList.remove('is-updating'), 40);
  }

  /* ---------- Keypad ---------- */

  function performKeyAction(button) {
    const { action, value } = button.dataset;

    switch (action) {
      case 'digit':
        calculator.inputDigit(value);
        flashResult();
        break;
      case 'decimal':
        calculator.inputDecimal();
        break;
      case 'operator':
        calculator.chooseOperator(value);
        break;
      case 'equals': {
        const entry = calculator.evaluate();
        if (entry) addHistoryEntry(entry);
        flashResult();
        break;
      }
      case 'percent':
        calculator.percent();
        flashResult();
        break;
      case 'delete':
        calculator.backspace();
        break;
      case 'clear':
        calculator.clear();
        flashResult();
        break;
      default:
        return;
    }

    renderDisplay();
  }

  /** Visual key-press feedback for keyboard input. */
  function showKeyPress(button) {
    button.classList.add('is-pressed');
    window.clearTimeout(pressTimers.get(button));
    pressTimers.set(button, window.setTimeout(() => button.classList.remove('is-pressed'), 120));
  }

  /**
   * Mouse/touch clicks should not leave focus on a button; otherwise a later
   * Enter press would re-activate that button instead of calculating.
   * Keyboard activation (event.detail === 0) keeps focus for accessibility.
   */
  function releasePointerFocus(event) {
    if (event.detail === 0) return;
    const button = event.target.closest('button');
    if (button) button.blur();
  }

  function handleKeypadClick(event) {
    const button = event.target.closest('.key');
    if (button && elements.keypad.contains(button)) performKeyAction(button);
  }

  function handleKeydown(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

    const key = KEY_ALIASES[event.key] || event.key;
    const button = elements.keypad.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (!button) return;

    // Let Enter activate a focused control outside the keypad (theme toggle, history, ...).
    if (key === 'Enter') {
      const active = document.activeElement;
      const isOtherControl = active && active !== document.body &&
        !elements.keypad.contains(active) && active.matches('button, a, [tabindex]');
      if (isOtherControl) return;
    }

    // Stop browser shortcuts such as "/" (quick find) or Enter re-clicking a focused key.
    event.preventDefault();
    showKeyPress(button);
    performKeyAction(button);
  }

  /* ---------- History ---------- */

  function isValidHistoryEntry(entry) {
    return entry !== null && typeof entry === 'object' &&
      typeof entry.expression === 'string' && entry.expression.length <= 200 &&
      typeof entry.result === 'string' && RESULT_PATTERN.test(entry.result);
  }

  function loadHistory() {
    try {
      const parsed = JSON.parse(storage.read(STORAGE_KEYS.history) || '[]');
      return Array.isArray(parsed) ? parsed.filter(isValidHistoryEntry).slice(0, MAX_HISTORY_ENTRIES) : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    storage.write(STORAGE_KEYS.history, JSON.stringify(historyEntries));
  }

  function createHistoryItem(entry, index) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const expression = document.createElement('span');
    const result = document.createElement('span');

    button.type = 'button';
    button.className = 'history-item';
    button.dataset.index = String(index);
    button.setAttribute('aria-label', `${entry.expression} equals ${formatNumber(entry.result)}. Recall result`);

    expression.className = 'history-item-expression';
    expression.textContent = `${entry.expression} =`;

    result.className = 'history-item-result';
    result.textContent = formatNumber(entry.result);

    button.append(expression, result);
    item.append(button);
    return item;
  }

  function renderHistory() {
    const isEmpty = historyEntries.length === 0;

    elements.historyCount.textContent = String(historyEntries.length);
    elements.historyList.hidden = isEmpty;
    elements.historyEmpty.hidden = !isEmpty;
    elements.clearHistory.disabled = isEmpty;
    elements.historyList.replaceChildren(...historyEntries.map(createHistoryItem));
  }

  function addHistoryEntry(entry) {
    historyEntries.unshift(entry);
    if (historyEntries.length > MAX_HISTORY_ENTRIES) historyEntries.length = MAX_HISTORY_ENTRIES;
    saveHistory();
    renderHistory();
    elements.historyList.scrollTop = 0;
  }

  function clearHistory() {
    historyEntries = [];
    saveHistory();
    renderHistory();
  }

  function handleHistoryClick(event) {
    const button = event.target.closest('.history-item');
    if (!button) return;

    const entry = historyEntries[Number(button.dataset.index)];
    if (!entry) return;

    calculator.recall(entry.result, entry.expression);
    flashResult();
    renderDisplay();
  }

  /* ---------- Collapsible history (mobile only) ---------- */

  function syncHistoryToggle() {
    const toggle = elements.historyToggle;

    if (mobileQuery.matches) {
      const isCollapsed = elements.historyPanel.classList.contains('is-collapsed');
      toggle.setAttribute('aria-expanded', String(!isCollapsed));
      toggle.removeAttribute('aria-disabled');
      toggle.tabIndex = 0;
    } else {
      // Desktop/tablet: the panel is always open, so the heading is not interactive.
      elements.historyPanel.classList.remove('is-collapsed');
      toggle.removeAttribute('aria-expanded');
      toggle.setAttribute('aria-disabled', 'true');
      toggle.tabIndex = -1;
    }
  }

  function toggleHistoryPanel() {
    if (!mobileQuery.matches) return;
    elements.historyPanel.classList.toggle('is-collapsed');
    syncHistoryToggle();
  }

  /* ---------- Theme ---------- */

  function applyTheme(theme) {
    const isDark = theme !== 'light';
    elements.root.dataset.theme = isDark ? 'dark' : 'light';
    elements.themeToggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    if (elements.themeColorMeta) elements.themeColorMeta.content = isDark ? '#080B12' : '#F8FAFC';
  }

  function toggleTheme() {
    const nextTheme = elements.root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    storage.write(STORAGE_KEYS.theme, nextTheme);
  }

  /* ---------- Initialisation ---------- */

  function init() {
    applyTheme(storage.read(STORAGE_KEYS.theme) === 'light' ? 'light' : 'dark');

    historyEntries = loadHistory();
    renderHistory();
    renderDisplay();
    syncHistoryToggle();

    elements.keypad.addEventListener('click', handleKeypadClick);
    elements.historyList.addEventListener('click', handleHistoryClick);
    elements.clearHistory.addEventListener('click', clearHistory);
    elements.historyToggle.addEventListener('click', toggleHistoryPanel);
    elements.themeToggle.addEventListener('click', toggleTheme);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('click', releasePointerFocus);
    mobileQuery.addEventListener('change', syncHistoryToggle);

    if ('ResizeObserver' in window) {
      new ResizeObserver(fitResultText).observe(elements.resultScroller);
    } else {
      window.addEventListener('resize', fitResultText);
    }

    // Fonts change text width once loaded, so refit the result.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitResultText);
  }

  init();
})();
