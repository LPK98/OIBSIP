(() => {
  const { setFieldError, showStatus, setBusy, bindLiveValidation, isPreview } = FormUI;
  const { validate } = Auth;

  const form = document.getElementById("login-form");
  const email = document.getElementById("login-email");
  const password = document.getElementById("login-password");
  const remember = document.getElementById("login-remember");
  const status = document.getElementById("login-status");
  const submit = form.querySelector(".btn");
  const forgot = document.getElementById("forgot-link");

  if (isPreview) return; // the phone preview is a picture of the page, not a second form

  // already signed in: go straight to the dashboard
  if (Auth.current()) {
    location.replace("dashboard.html");
    return;
  }

  // messages carried over from other pages
  const params = new URLSearchParams(location.search);
  if (params.has("registered")) {
    showStatus(status, "success", "Account created. Log in with your email and password.");
    email.value = params.get("registered") || "";
  } else if (params.has("signedout")) {
    showStatus(status, "success", "You've logged out.");
  } else if (params.has("expired")) {
    showStatus(status, "info", "Log in to view your dashboard.");
  }
  if (params.toString()) history.replaceState(null, "", location.pathname);

  bindLiveValidation(email, () => validate.email(email.value));
  bindLiveValidation(password, () => validate.password(password.value));

  forgot.addEventListener("click", (event) => {
    event.preventDefault();
    showStatus(
      status,
      "info",
      "Password reset needs an email service, which this version doesn't have. Create a new account to get back in."
    );
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showStatus(status, null, "");

    const errors = [
      [email, validate.email(email.value)],
      [password, validate.password(password.value)],
    ];
    errors.forEach(([input, message]) => setFieldError(input, message));

    const firstInvalid = errors.find(([, message]) => message);
    if (firstInvalid) {
      firstInvalid[0].focus();
      return;
    }

    setBusy(submit, true, "Logging in…");
    try {
      await Auth.login({ email: email.value, password: password.value, remember: remember.checked });
      location.replace("dashboard.html");
    } catch (error) {
      setBusy(submit, false);
      showStatus(status, "error", error.message);
      password.value = "";
      password.focus();
    }
  });
})();
