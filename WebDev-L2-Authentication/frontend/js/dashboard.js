(() => {
  const toLogin = () => location.replace("index.html?expired=1");

  const state = Auth.current();
  if (!state) {
    toLogin();
    return;
  }

  const { user, session } = state;

  const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" });
  const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  const set = (id, text) => {
    document.getElementById(id).textContent = text;
  };

  const firstVisit = !session.previousLoginAt;

  set("dash-greeting", firstVisit ? `Welcome, ${user.username}` : `Welcome back, ${user.username}`);
  set("dash-avatar", user.username.slice(0, 2).toUpperCase());
  set("dash-username", user.username);
  set("dash-email", user.email);
  set("dash-created", dateFmt.format(user.createdAt));
  set("dash-last", firstVisit ? "This is your first log-in" : dateTimeFmt.format(session.previousLoginAt));
  set(
    "dash-session",
    session.remember ? `Kept signed in until ${dateFmt.format(session.expiresAt)}` : "Ends when you close the browser"
  );
  set("dash-count", String(user.loginCount));

  document.documentElement.classList.remove("auth-pending");

  document.getElementById("logout").addEventListener("click", () => {
    Auth.logout();
    location.replace("index.html?signedout=1");
  });

  // pages restored from the back/forward cache, or a log-out in another tab
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !Auth.current()) toLogin();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === Auth.KEYS.session && !Auth.current()) toLogin();
  });
})();
