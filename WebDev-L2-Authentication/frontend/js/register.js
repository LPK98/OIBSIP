(() => {
  const { setFieldError, showStatus, setBusy, bindLiveValidation, isPreview } = FormUI;
  const { validate, AuthError } = Auth;

  const form = document.getElementById("register-form");
  const username = document.getElementById("reg-username");
  const email = document.getElementById("reg-email");
  const password = document.getElementById("reg-password");
  const confirm = document.getElementById("reg-confirm");
  const status = document.getElementById("register-status");
  const submit = form.querySelector(".btn");

  if (isPreview) return;

  if (Auth.current()) {
    location.replace("dashboard.html");
    return;
  }

  const checks = new Map([
    [username, () => validate.username(username.value)],
    [email, () => validate.email(email.value)],
    [password, () => validate.newPassword(password.value)],
    [confirm, () => validate.confirm(confirm.value, password.value)],
  ]);

  checks.forEach((check, input) => bindLiveValidation(input, check));

  // keep the confirmation in step when the password changes after it
  password.addEventListener("input", () => {
    if (confirm.value) setFieldError(confirm, checks.get(confirm)());
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showStatus(status, null, "");

    let firstInvalid = null;
    checks.forEach((check, input) => {
      const message = check();
      setFieldError(input, message);
      if (message && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    setBusy(submit, true, "Creating account…");
    try {
      const savedEmail = await Auth.register({
        username: username.value,
        email: email.value,
        password: password.value,
      });
      location.replace(`index.html?registered=${encodeURIComponent(savedEmail)}`);
    } catch (error) {
      setBusy(submit, false);
      if (error instanceof AuthError && error.field) {
        const input = error.field === "username" ? username : email;
        setFieldError(input, error.message);
        input.focus();
      } else {
        showStatus(status, "error", error.message);
      }
    }
  });
})();
