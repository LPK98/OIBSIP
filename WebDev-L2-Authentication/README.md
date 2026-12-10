# Secure Login – Login Authentication System

A responsive login, registration and protected dashboard built with **HTML5, CSS3 and vanilla JavaScript**.
The design follows a supplied reference: a white rounded panel on a charcoal background, a blue curved
section with a flat illustration of a person at a desk, the form on the right, and a phone preview that
overlaps the bottom-left corner on wide screens.

> OASIS INFOBYTE – Web Development & Designing Internship · **Level 2 · Task 4: Login Authentication System**

---

## Screenshots

| | Desktop (1440px) | Mobile (390px) |
|---|---|---|
| **Log in** | ![Log-in page, desktop](screenshots/login-desktop.png) | ![Log-in page, mobile](screenshots/login-mobile.png) |
| **Register** | ![Registration page, desktop](screenshots/register-desktop.png) | ![Registration page, mobile](screenshots/register-mobile.png) |
| **Dashboard** | ![Dashboard, desktop](screenshots/dashboard-desktop.png) | ![Dashboard, mobile](screenshots/dashboard-mobile.png) |

---

## Features

### Pages
| Page | File | What it does |
|---|---|---|
| **Log in** | `frontend/index.html` | Email and password, "Keep me signed in", forgot-password notice, link to registration |
| **Register** | `frontend/register.html` | Username, email, password and confirmation, with inline validation |
| **Dashboard** | `frontend/dashboard.html` | Protected page: welcome message, profile details, account status, log out |

### Authentication
- **Passwords are never stored.** Each password gets a random 16-byte salt and is hashed with
  **PBKDF2-SHA-256 (150,000 iterations)** through the Web Crypto API. Only the salt and hash are saved.
- Hashes are compared in constant time, and an unknown email takes as long to check as a wrong password.
- **Sessions:** without "Keep me signed in" the session lives in `sessionStorage` and ends when the browser
  closes. With it, the session is kept in `localStorage` for 30 days.
- **Protected route:** `dashboard.html` checks the session in `<head>`, before anything is drawn, and sends
  signed-out visitors to the log-in page. It checks again when the page comes back from the back/forward
  cache, and when you log out in another tab.
- **Throttling:** 5 failed attempts for one email lock that email for 30 seconds.
- Usernames and emails must be unique (usernames are compared case-insensitively).
- Signed-in visitors who open the log-in or registration page go straight to the dashboard.

### Validation rules
| Field | Rule |
|---|---|
| Username | 3–20 letters, numbers or underscores |
| Email | A valid address, such as `name@example.com` |
| Password | At least 8 characters, with at least one letter and one number |
| Confirm password | Must match the password |

Each field is checked when it loses focus and again on submit. Errors appear under the field and clear
while you type the fix. Log-in errors and notices appear in a message area above the button.

### Design
- Colours: primary blue `#0875D1`, accent green `#55C96B`, white, charcoal `#292929`, light grey input lines
- Typeface: Montserrat
- Underlined inputs with an icon and a floating label, a blue pill button with the green arrow badge,
  hover and focus states on every control
- The illustration (`frontend/assets/illustration.svg`) is drawn as an SVG, so it stays sharp at any size
- The phone preview is the real page in an iframe, rendered at 390px and scaled down. It is hidden from
  screen readers and can't be focused or clicked
- Responsive: the phone preview shows above 1040px, the two-column panel above 760px, and the stacked
  mobile layout (illustration on top, form below) at 760px and under
- Keyboard focus is always visible, and `prefers-reduced-motion` turns off animation

---

## Project structure

```
WebDev-L2-Authentication/
├── README.md
├── screenshots/
├── backend/               (empty – reserved for a server version)
└── frontend/
    ├── index.html         log-in page
    ├── register.html      registration page
    ├── dashboard.html     protected dashboard
    ├── css/style.css      all styles
    ├── js/
    │   ├── auth.js        account store, hashing, sessions, validation, form helpers
    │   ├── login.js       log-in page
    │   ├── register.js    registration page
    │   ├── dashboard.js   dashboard and log-out
    │   └── preview.js     scales the phone preview
    └── assets/
        ├── illustration.svg
        └── mark.svg       logo mark / favicon
```

---

## Running it

The Web Crypto API needs a secure context, so serve the folder from `localhost` and don't open the files
directly from disk:

```bash
cd WebDev-L2-Authentication/frontend
python -m http.server 5500
```

Then open <http://localhost:5500>. The VS Code **Live Server** extension also works.

---

## Limitations

Everything runs in the browser. Accounts are kept in `localStorage`, so they belong to one browser on one
device, and anyone with access to that browser can read or edit the stored data. Hashing protects the
passwords themselves, but it can't make a client-only system secure. A production version would move
registration, password checks and sessions to a server (with HTTP-only session cookies) in `backend/`.
Password reset needs an email service, so the "Forgot password?" link explains that instead of sending
an email.
