/* ==========================================================================
   Auth – client-side account store and session handling.

   Accounts are kept in localStorage. Passwords are never stored: each one is
   salted and run through PBKDF2-SHA-256 (Web Crypto) and only the derived
   hash is saved. A session lives in sessionStorage (ends when the browser
   closes) or, with "Keep me signed in", in localStorage for 30 days.

   This is a front-end demonstration of the flow. Anyone with access to the
   browser can read localStorage, so a production system must do this work
   on a server (see ../backend).
   ========================================================================== */

const Auth = (() => {
  const KEYS = {
    users: "auth.users",
    session: "auth.session",
    attempts: "auth.attempts",
  };

  const PBKDF2_ITERATIONS = 150000;
  const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;
  const MAX_ATTEMPTS = 5;
  const LOCK_MS = 30 * 1000;

  class AuthError extends Error {
    constructor(message, field = null) {
      super(message);
      this.field = field;
    }
  }

  /* ---------- storage helpers ---------- */

  const read = (store, key, fallback) => {
    try {
      const value = JSON.parse(store.getItem(key));
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };

  const write = (store, key, value) => store.setItem(key, JSON.stringify(value));

  const getUsers = () => read(localStorage, KEYS.users, []);
  const saveUsers = (users) => write(localStorage, KEYS.users, users);

  const normEmail = (email) => email.trim().toLowerCase();

  /* ---------- hashing ---------- */

  const toHex = (buffer) =>
    Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");

  const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)));

  function assertCrypto() {
    if (!window.crypto || !window.crypto.subtle) {
      throw new AuthError(
        "Secure password hashing isn't available here. Open the site from http://localhost or over https."
      );
    }
  }

  async function hashPassword(password, saltHex) {
    assertCrypto();
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
      key,
      256
    );
    return toHex(bits);
  }

  // constant-time comparison of two equal-length hex strings
  const safeEqual = (a, b) => {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  };

  const newId = () =>
    crypto.randomUUID ? crypto.randomUUID() : toHex(crypto.getRandomValues(new Uint8Array(16)));

  /* ---------- validation (shared by the forms) ---------- */

  const validate = {
    username(value) {
      const v = value.trim();
      if (!v) return "Enter a username.";
      if (!/^[A-Za-z0-9_]{3,20}$/.test(v)) return "Use 3–20 letters, numbers or underscores.";
      return "";
    },
    email(value) {
      const v = value.trim();
      if (!v) return "Enter your email address.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return "Enter an email like name@example.com.";
      return "";
    },
    newPassword(value) {
      if (!value) return "Create a password.";
      if (value.length < 8) return "Use at least 8 characters.";
      if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return "Include at least one letter and one number.";
      return "";
    },
    password(value) {
      return value ? "" : "Enter your password.";
    },
    confirm(value, original) {
      if (!value) return "Enter your password again.";
      return value === original ? "" : "Passwords don't match.";
    },
  };

  /* ---------- throttling of failed log-ins ---------- */

  const attemptsFor = (email) => read(localStorage, KEYS.attempts, {})[email] || { count: 0, until: 0 };

  function setAttempts(email, record) {
    const all = read(localStorage, KEYS.attempts, {});
    if (record) all[email] = record;
    else delete all[email];
    write(localStorage, KEYS.attempts, all);
  }

  /* ---------- public API ---------- */

  async function register({ username, email, password }) {
    const users = getUsers();
    const name = username.trim();
    const mail = normEmail(email);

    if (users.some((u) => u.username.toLowerCase() === name.toLowerCase())) {
      throw new AuthError("That username is taken. Try another one.", "username");
    }
    if (users.some((u) => u.email === mail)) {
      throw new AuthError("An account with this email already exists. Log in instead.", "email");
    }

    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await hashPassword(password, salt);

    users.push({
      id: newId(),
      username: name,
      email: mail,
      salt,
      hash,
      createdAt: Date.now(),
      lastLoginAt: null,
      loginCount: 0,
    });
    saveUsers(users);
    return mail;
  }

  async function login({ email, password, remember }) {
    const mail = normEmail(email);
    const record = attemptsFor(mail);

    if (record.until > Date.now()) {
      const seconds = Math.ceil((record.until - Date.now()) / 1000);
      throw new AuthError(`Too many failed attempts. Try again in ${seconds} seconds.`);
    }

    const users = getUsers();
    const user = users.find((u) => u.email === mail);
    // hash even when the account doesn't exist, so both cases take the same time
    const hash = await hashPassword(password, user ? user.salt : "00".repeat(16));

    if (!user || !safeEqual(hash, user.hash)) {
      const count = record.count + 1;
      setAttempts(mail, count >= MAX_ATTEMPTS ? { count: 0, until: Date.now() + LOCK_MS } : { count, until: 0 });
      throw new AuthError(
        count >= MAX_ATTEMPTS
          ? "Too many failed attempts. Try again in 30 seconds."
          : "Email or password is incorrect."
      );
    }

    setAttempts(mail, null);

    const previousLoginAt = user.lastLoginAt;
    user.lastLoginAt = Date.now();
    user.loginCount += 1;
    saveUsers(users);

    const session = {
      userId: user.id,
      remember: Boolean(remember),
      startedAt: Date.now(),
      expiresAt: remember ? Date.now() + REMEMBER_MS : null,
      previousLoginAt,
    };

    logout();
    write(remember ? localStorage : sessionStorage, KEYS.session, session);
    return user;
  }

  function current() {
    const session = read(sessionStorage, KEYS.session, null) || read(localStorage, KEYS.session, null);
    if (!session) return null;

    if (session.expiresAt && session.expiresAt < Date.now()) {
      logout();
      return null;
    }

    const user = getUsers().find((u) => u.id === session.userId);
    if (!user) {
      logout();
      return null;
    }
    return { session, user };
  }

  function logout() {
    sessionStorage.removeItem(KEYS.session);
    localStorage.removeItem(KEYS.session);
  }

  return { AuthError, validate, register, login, current, logout, KEYS, REMEMBER_MS };
})();

/* ==========================================================================
   Form helpers shared by the login and registration pages
   ========================================================================== */

const FormUI = (() => {
  const ICONS = {
    error:
      '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.8a8.2 8.2 0 1 0 0 16.4A8.2 8.2 0 0 0 10 1.8Zm-.9 4.4h1.8v5.2H9.1V6.2Zm.9 8.4a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z"/></svg>',
    success:
      '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.8a8.2 8.2 0 1 0 0 16.4A8.2 8.2 0 0 0 10 1.8Zm-1.2 11.6L5.4 10l1.3-1.3 2.1 2.1 4.5-4.5 1.3 1.3-5.8 5.8Z"/></svg>',
    info:
      '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.8a8.2 8.2 0 1 0 0 16.4A8.2 8.2 0 0 0 10 1.8Zm.9 12.6H9.1V9h1.8v5.4ZM10 7.6a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z"/></svg>',
  };

  function setFieldError(input, message) {
    const field = input.closest(".field");
    const slot = field.querySelector(".field-error");
    field.classList.toggle("is-invalid", Boolean(message));
    input.setAttribute("aria-invalid", message ? "true" : "false");
    slot.textContent = message;
  }

  function showStatus(el, tone, message) {
    if (!message) {
      el.classList.remove("is-visible");
      el.innerHTML = "";
      return;
    }
    el.dataset.tone = tone;
    el.innerHTML = ICONS[tone];
    const text = document.createElement("span");
    text.textContent = message;
    el.append(text);
    el.classList.add("is-visible");
  }

  function setBusy(button, busy, busyLabel) {
    const label = button.querySelector(".btn-text");
    if (!button.dataset.label) button.dataset.label = label.textContent;
    button.disabled = busy;
    label.textContent = busy ? busyLabel : button.dataset.label;
  }

  // validate a field when it loses focus, and clear its error while typing
  function bindLiveValidation(input, check) {
    input.addEventListener("blur", () => {
      if (input.value) setFieldError(input, check());
    });
    input.addEventListener("input", () => {
      if (input.closest(".field").classList.contains("is-invalid")) setFieldError(input, check());
    });
  }

  const isPreview = document.documentElement.classList.contains("preview");

  return { setFieldError, showStatus, setBusy, bindLiveValidation, isPreview };
})();
