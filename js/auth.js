document.addEventListener("DOMContentLoaded", () => {
  /* =========================================================
     SUPABASE
  ========================================================= */

  const supabaseClient = window.shelfmarkSupabase;

  if (!supabaseClient) {
    console.error(
      "Shelfmark Auth: Supabase client was not found. Make sure supabase.js loads before auth.js.",
    );

    return;
  }

  /* =========================================================
     STATE
  ========================================================= */

  let currentUser = null;
  let currentProfile = null;

  /* Loaded only on the pages with account forms. */
  const security = window.ShelfmarkSecurity;

  /* =========================================================
     ELEMENTS
  ========================================================= */

  const userOnlyElements = document.querySelectorAll('[data-auth="user"]');

  const guestOnlyElements = document.querySelectorAll('[data-auth="guest"]');

  const userNameElements = document.querySelectorAll("[data-user-name]");

  const logoutButtons = document.querySelectorAll(
    '[data-auth-action="logout"]',
  );

  /* =========================================================
     DISABLE NATIVE BROWSER VALIDATION

     Shelfmark handles validation itself so that we can show
     our own messages instead of browser popups such as:
     "Please fill out this field."
  ========================================================= */

  document.querySelectorAll(".auth-form, .settings-form").forEach((form) => {
    form.noValidate = true;
  });

  /* =========================================================
     MESSAGE HELPERS
  ========================================================= */

  function setMessage(element, message, type = "") {
    if (!element) {
      return;
    }

    element.textContent = message;

    element.classList.remove("visible", "success", "error");

    if (!message) {
      return;
    }

    element.classList.add("visible");

    if (type) {
      element.classList.add(type);
    }
  }

  /* =========================================================
     CUSTOM VALIDATION
  ========================================================= */

  function clearFieldErrors(form) {
    if (!form) {
      return;
    }

    form.querySelectorAll(".is-invalid").forEach((input) => {
      input.classList.remove("is-invalid");
      input.removeAttribute("aria-invalid");
    });
  }

  function markFieldInvalid(input) {
    if (!input) {
      return;
    }

    input.classList.add("is-invalid");
    input.setAttribute("aria-invalid", "true");
  }

  function focusInvalidField(input) {
    if (!input) {
      return;
    }

    markFieldInvalid(input);
    input.focus();
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /* =========================================================
     BUTTON LOADING
  ========================================================= */

  function setButtonLoading(button, loading, loadingText = "") {
    if (!button) {
      return;
    }

    if (loading) {
      /*
        Only save the original text once.
      */
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent.trim();
      }

      button.textContent = loadingText;
      button.disabled = true;

      return;
    }

    button.textContent = button.dataset.originalText || button.textContent;

    button.disabled = false;
  }

  /* =========================================================
     DISPLAY NAME
  ========================================================= */

  function getDisplayName(user, profile) {
    return (
      profile?.username ||
      user?.user_metadata?.username ||
      user?.email?.split("@")[0] ||
      "Account"
    );
  }

  /* =========================================================
     PROFILE
  ========================================================= */

  async function getProfile(userId) {
    if (!userId) {
      return null;
    }

    const { data, error } = await supabaseClient
      .from("profiles")
      .select("id, username, avatar_path, created_at, updated_at")
      .eq("id", userId)
      .limit(1);

    if (error) {
      console.warn("Shelfmark Auth: Could not load profile:", error);

      return null;
    }

    return data?.[0] || null;
  }

  /* =========================================================
     AUTH UI
  ========================================================= */

  function updateAuthVisibility(user) {
    const signedIn = Boolean(user);

    userOnlyElements.forEach((element) => {
      element.hidden = !signedIn;
    });

    guestOnlyElements.forEach((element) => {
      element.hidden = signedIn;
    });
  }

  function updateUserNames(user, profile) {
    if (!user) {
      return;
    }

    const displayName = getDisplayName(user, profile);

    userNameElements.forEach((element) => {
      element.textContent = displayName;
    });
  }

  /* =========================================================
     PROFILE PAGE
  ========================================================= */

  function populateProfilePage(user, profile) {
    if (!user) {
      return;
    }

    const usernameElement = document.getElementById("profile-username");

    const emailElement = document.getElementById("profile-email");

    const createdElement = document.getElementById("profile-created-at");

    if (usernameElement) {
      usernameElement.textContent = getDisplayName(user, profile);
    }

    if (emailElement) {
      emailElement.textContent = user.email || "N/D";
    }

    if (createdElement) {
      const createdAt = profile?.created_at || user.created_at;

      if (createdAt) {
        createdElement.textContent = new Intl.DateTimeFormat("en-GB", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        }).format(new Date(createdAt));
      } else {
        createdElement.textContent = "N/D";
      }
    }
  }

  /* =========================================================
     SETTINGS PAGE
  ========================================================= */

  function populateSettingsPage(user, profile) {
    if (!user) {
      return;
    }

    const usernameInput = document.getElementById("settings-username");

    const emailInput = document.getElementById("settings-email");

    if (usernameInput) {
      usernameInput.value = getDisplayName(user, profile);
    }

    if (emailInput) {
      emailInput.value = user.email || "";
    }
  }

  /* =========================================================
     SAFE REDIRECT
  ========================================================= */

  function getNextPage(defaultPage = "collection.html") {
    const params = new URLSearchParams(window.location.search);

    const next = params.get("next");

    if (!next) {
      return defaultPage;
    }

    /*
      Only allow local Shelfmark pages. Netlify shortens
      their addresses, so settings.html can also be settings.

      This prevents something like:

      login.html?next=https://malicious-site.com
    */
    if (/^(?!login\b|register\b)[a-zA-Z0-9_-]+(?:\.html)?(?:\?.*)?$/.test(next)) {
      return next;
    }

    return defaultPage;
  }

  function getCurrentPage() {
    const fileName = window.location.pathname.split("/").pop() || "index.html";

    return `${fileName}${window.location.search}`;
  }

  /* =========================================================
     PAGE PROTECTION
  ========================================================= */

  /*
    True when the password was accepted but the account also needs a code
    from an authenticator app.
  */
  async function isWaitingForCode() {
    const { data, error } =
      await supabaseClient.auth.mfa.getAuthenticatorAssuranceLevel();

    return (
      !error && data?.nextLevel === "aal2" && data.currentLevel !== "aal2"
    );
  }

  function handlePageProtection(user) {
    const requiresAuth = document.body.dataset.requireAuth === "true";

    const guestOnly = document.body.dataset.guestOnly === "true";

    /*
      Protected page but no user:
      send them to login.
    */
    if (requiresAuth && !user) {
      const next = encodeURIComponent(getCurrentPage());

      window.location.replace(`login.html?next=${next}`);

      return false;
    }

    /*
      Login / register page but user is
      already authenticated.
    */
    if (guestOnly && user) {
      window.location.replace(getNextPage("collection.html"));

      return false;
    }

    return true;
  }

  /* =========================================================
     REFRESH AUTH STATE
  ========================================================= */

  async function refreshAuthState() {
    const {
      data: { user },
      error,
    } = await supabaseClient.auth.getUser();

    if (error) {
      console.warn("Shelfmark Auth: Could not retrieve user:", error);
    }

    currentUser = user || null;

    if (currentUser && (await isWaitingForCode())) {
      currentUser = null;
      showCodeStep();
    }

    /*
      Update navbar / page visibility immediately.
    */
    updateAuthVisibility(currentUser);

    if (!handlePageProtection(currentUser)) {
      return;
    }

    if (!currentUser) {
      currentProfile = null;

      return;
    }

    currentProfile = await getProfile(currentUser.id);

    updateUserNames(currentUser, currentProfile);

    populateProfilePage(currentUser, currentProfile);

    populateSettingsPage(currentUser, currentProfile);
  }

  /* =========================================================
     REGISTER
  ========================================================= */

  const registerForm = document.getElementById("register-form");

  const registerCaptcha = security?.mountCaptcha(registerForm);

  /* The card on the shelf carries the name being typed. */
  const registerShelfName = document.getElementById("register-shelf-name");
  const registerUsername = document.getElementById("register-username");

  registerUsername?.addEventListener("input", () => {
    const name = registerUsername.value.trim();

    registerShelfName.textContent = name ? `${name}’s shelf` : "Your shelf";
  });

  const passwordMeter = document.getElementById("password-meter");

  function updatePasswordMeter() {
    if (!passwordMeter) {
      return;
    }

    const password = document.getElementById("register-password").value;
    const { level, text } = security.ratePassword(password);

    passwordMeter.dataset.level = password ? String(level) : "";
    document.getElementById("password-meter-text").textContent = text;
  }

  document
    .getElementById("register-password")
    ?.addEventListener("input", updatePasswordMeter);

  /* =========================================================
     CONFIRMATION EMAIL
  ========================================================= */

  const RESEND_WAIT_SECONDS = 60;

  function getConfirmationUrl() {
    return new URL("login.html?confirmed=1", window.location.href).href;
  }

  async function resendConfirmation(email, captcha) {
    try {
      const { error } = await supabaseClient.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: getConfirmationUrl(),
          captchaToken: await captcha.getToken(),
        },
      });

      return error;
    } catch (error) {
      return error;
    } finally {
      captcha.reset();
    }
  }

  function startResendCountdown(button) {
    let seconds = RESEND_WAIT_SECONDS;

    function tick() {
      button.disabled = seconds > 0;
      button.textContent =
        seconds > 0 ? `Send again in ${seconds}s` : "Send the email again";

      if (seconds > 0) {
        seconds -= 1;
        window.setTimeout(tick, 1000);
      }
    }

    tick();
  }

  const resendForm = document.getElementById("resend-form");
  let resendCaptcha = null;
  let registeredEmail = "";

  function showConfirmationStep(email) {
    registeredEmail = email;
    resendCaptcha ||= security.mountCaptcha(resendForm);
    document.getElementById("register-start").hidden = true;
    document.getElementById("register-done").hidden = false;
    document.getElementById("register-sent-email").textContent = email;
    startResendCountdown(resendForm.querySelector('button[type="submit"]'));
    document.getElementById("register-done-title").focus();
  }

  resendForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = resendForm.querySelector('button[type="submit"]');
    const message = document.getElementById("resend-message");

    button.disabled = true;

    const error = await resendConfirmation(registeredEmail, resendCaptcha);

    if (error) {
      console.error("Shelfmark confirmation email error:", error);
      setMessage(
        message,
        security.describeError(error) ||
          "The email could not be sent. Please try again later.",
        "error",
      );
      button.disabled = false;
      return;
    }

    setMessage(message, "Sent. It can take a few minutes to arrive.", "success");
    startResendCountdown(button);
  });

  document.getElementById("register-restart")?.addEventListener("click", () => {
    document.getElementById("register-done").hidden = true;
    document.getElementById("register-start").hidden = false;
    document.getElementById("register-email").focus();
  });

  registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const usernameInput = document.getElementById("register-username");

    const emailInput = document.getElementById("register-email");

    const passwordInput = document.getElementById("register-password");

    const message = document.getElementById("auth-message");

    const submitButton = registerForm.querySelector('button[type="submit"]');

    const username = usernameInput?.value.trim() || "";

    const email = emailInput?.value.trim() || "";

    const password = passwordInput?.value || "";


    setMessage(message, "");
    clearFieldErrors(registerForm);

    /* =====================================================
         USERNAME
      ===================================================== */

    if (!username) {
      setMessage(message, "Enter a username.", "error");

      focusInvalidField(usernameInput);

      return;
    }

    if (username.length < 2) {
      setMessage(
        message,
        "Username must contain at least 2 characters.",
        "error",
      );

      focusInvalidField(usernameInput);

      return;
    }

    /* =====================================================
         EMAIL
      ===================================================== */

    if (!email) {
      setMessage(message, "Enter your email address.", "error");

      focusInvalidField(emailInput);

      return;
    }

    if (!isValidEmail(email)) {
      setMessage(message, "Enter a valid email address.", "error");

      focusInvalidField(emailInput);

      return;
    }

    /* =====================================================
         PASSWORD
      ===================================================== */

    if (!password) {
      setMessage(message, "Enter a password.", "error");

      focusInvalidField(passwordInput);

      return;
    }

    if (password.length < 8) {
      setMessage(
        message,
        "Password must contain at least 8 characters.",
        "error",
      );

      focusInvalidField(passwordInput);

      return;
    }

    /* =====================================================
         CREATE ACCOUNT
      ===================================================== */

    setButtonLoading(submitButton, true, "Creating account…");

    try {
      if (await security.isBreachedPassword(password)) {
        setMessage(message, security.BREACHED_MESSAGE, "error");
        focusInvalidField(passwordInput);
        return;
      }

      const captchaToken = await registerCaptcha.getToken();

      const redirectUrl = getConfirmationUrl();

      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,

        options: {
          data: {
            username,
          },

          emailRedirectTo: redirectUrl,
          captchaToken,
        },
      });

      if (error) {
        throw error;
      }

      /*
          If email confirmation has been disabled,
          Supabase may create a session immediately.
        */
      if (data.session) {
        window.location.href = "collection.html";

        return;
      }

      registerForm.reset();
      updatePasswordMeter();
      showConfirmationStep(email);
    } catch (error) {
      console.error("Shelfmark registration error:", error);

      const sharedMessage = security.describeError(error);

      if (sharedMessage) {
        setMessage(message, sharedMessage, "error");
        return;
      }

      /*
          Convert common Supabase messages into
          messages that match Shelfmark.
        */
      const errorMessage = error?.message?.toLowerCase() || "";

      if (
        errorMessage.includes("already registered") ||
        errorMessage.includes("already exists") ||
        errorMessage.includes("user already registered")
      ) {
        setMessage(
          message,
          "An account already exists with this email address.",
          "error",
        );

        focusInvalidField(emailInput);

        return;
      }

      if (errorMessage.includes("email") && errorMessage.includes("invalid")) {
        setMessage(message, "Enter a valid email address.", "error");

        focusInvalidField(emailInput);

        return;
      }

      if (errorMessage.includes("password")) {
        setMessage(
          message,
          error.message || "This password cannot be used.",
          "error",
        );

        focusInvalidField(passwordInput);

        return;
      }

      setMessage(
        message,
        "Your account could not be created. Please try again.",
        "error",
      );
    } finally {
      registerCaptcha.reset();
      setButtonLoading(submitButton, false);
    }
  });

  /* =========================================================
     LOGIN
  ========================================================= */

  const loginForm = document.getElementById("login-form");

  if (loginForm) {
    const params = new URLSearchParams(window.location.search);

    if (params.get("confirmed") === "1") {
      setMessage(
        document.getElementById("auth-message"),
        "Email confirmed. You can now log in.",
        "success",
      );
    }
  }

  const loginCaptcha = security?.mountCaptcha(loginForm);
  const loginResend = document.getElementById("login-resend");

  loginResend?.addEventListener("click", async () => {
    const message = document.getElementById("auth-message");

    loginResend.disabled = true;

    const error = await resendConfirmation(
      document.getElementById("login-email").value.trim(),
      loginCaptcha,
    );

    loginResend.disabled = false;
    loginResend.hidden = !error;
    setMessage(
      message,
      error
        ? security.describeError(error) ||
            "The email could not be sent. Please try again later."
        : "Confirmation email sent. Check your inbox and spam folder.",
      error ? "error" : "success",
    );
  });

  /* ---------- Two-step login ---------- */

  const codeForm = document.getElementById("code-form");
  const codeInput = document.getElementById("login-code");

  function showCodeStep() {
    if (!codeForm || !codeForm.hidden) {
      return;
    }

    document.getElementById("login-start").hidden = true;
    codeForm.hidden = false;
    codeInput.focus();
  }

  codeForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const message = document.getElementById("code-message");
    const button = codeForm.querySelector('button[type="submit"]');
    const code = codeInput.value.replace(/\s/g, "");

    setMessage(message, "");

    if (!/^\d{6}$/.test(code)) {
      setMessage(message, "Enter the 6-digit code from your app.", "error");
      focusInvalidField(codeInput);
      return;
    }

    setButtonLoading(button, true, "Checking…");

    const error = await security.verifyCode(code);

    if (error) {
      console.error("Shelfmark two-step login error:", error);
      setButtonLoading(button, false);
      setMessage(
        message,
        security.describeError(error) ||
          "The code could not be checked. Please try again.",
        "error",
      );
      focusInvalidField(codeInput);
      codeInput.select();
      return;
    }

    window.location.href = getNextPage("collection.html");
  });

  document.getElementById("code-cancel")?.addEventListener("click", async () => {
    await supabaseClient.auth.signOut({ scope: "local" });
    window.location.reload();
  });

  /* ---------- Passkeys ---------- */

  const passkeyButton = document.getElementById("login-passkey");

  if (passkeyButton) {
    security.passkeysAvailable().then((available) => {
      document.getElementById("login-passkey-option").hidden = !available;
    });
  }

  passkeyButton?.addEventListener("click", async () => {
    const message = document.getElementById("auth-message");

    setMessage(message, "");
    setButtonLoading(passkeyButton, true, "Waiting for your passkey…");

    try {
      const { error } = await supabaseClient.auth.signInWithPasskey({
        options: { captchaToken: await loginCaptcha.getToken() },
      });

      if (error) {
        throw error;
      }

      if (await isWaitingForCode()) {
        showCodeStep();
        return;
      }

      window.location.href = getNextPage("collection.html");
    } catch (error) {
      if (!security.wasCancelled(error)) {
        console.error("Shelfmark passkey login error:", error);
        setMessage(
          message,
          security.describeError(error) ||
            "That passkey did not work. Log in with your password instead.",
          "error",
        );
      }
    } finally {
      loginCaptcha.reset();
      setButtonLoading(passkeyButton, false);
    }
  });

  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const emailInput = document.getElementById("login-email");

    const passwordInput = document.getElementById("login-password");

    const message = document.getElementById("auth-message");

    const submitButton = loginForm.querySelector('button[type="submit"]');

    const email = emailInput?.value.trim() || "";

    const password = passwordInput?.value || "";

    setMessage(message, "");
    clearFieldErrors(loginForm);

    /* =====================================================
         EMAIL
      ===================================================== */

    if (!email) {
      setMessage(message, "Enter your email address.", "error");

      focusInvalidField(emailInput);

      return;
    }

    if (!isValidEmail(email)) {
      setMessage(message, "Enter a valid email address.", "error");

      focusInvalidField(emailInput);

      return;
    }

    /* =====================================================
         PASSWORD
      ===================================================== */

    if (!password) {
      setMessage(message, "Enter your password.", "error");

      focusInvalidField(passwordInput);

      return;
    }

    /* =====================================================
         LOG IN
      ===================================================== */

    setButtonLoading(submitButton, true, "Logging in…");

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken: await loginCaptcha.getToken() },
      });

      if (error) {
        throw error;
      }

      if (!data.user) {
        throw new Error("The account could not be loaded.");
      }

      if (await isWaitingForCode()) {
        showCodeStep();
        return;
      }

      window.location.href = getNextPage("collection.html");
    } catch (error) {
      console.error("Shelfmark login error:", error);

      const sharedMessage = security.describeError(error);

      if (sharedMessage) {
        setMessage(message, sharedMessage, "error");
        return;
      }

      const errorMessage = error?.message?.toLowerCase() || "";

      if (errorMessage.includes("email not confirmed")) {
        setMessage(
          message,
          "Confirm your email address before logging in.",
          "error",
        );
        loginResend.hidden = false;

        focusInvalidField(emailInput);

        return;
      }

      /*
          Don't tell the user whether the email
          or password specifically was incorrect.
        */
      setMessage(message, "Incorrect email or password.", "error");

      markFieldInvalid(emailInput);
      focusInvalidField(passwordInput);
    } finally {
      loginCaptcha.reset();
      setButtonLoading(submitButton, false);
    }
  });

  /* =========================================================
     LOG OUT
  ========================================================= */

  logoutButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;

      const { error } = await supabaseClient.auth.signOut({
        scope: "local",
      });

      if (error) {
        console.error("Shelfmark logout error:", error);

        button.disabled = false;

        return;
      }

      window.location.href = "index.html";
    });
  });

  /* =========================================================
     UPDATE USERNAME
  ========================================================= */

  const usernameSettingsForm = document.getElementById(
    "username-settings-form",
  );

  usernameSettingsForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUser) {
      return;
    }

    const usernameInput = document.getElementById("settings-username");

    const message = document.getElementById("settings-profile-message");

    const submitButton = usernameSettingsForm.querySelector(
      'button[type="submit"]',
    );

    const username = usernameInput?.value.trim() || "";

    setMessage(message, "");

    clearFieldErrors(usernameSettingsForm);

    /* =====================================================
         USERNAME VALIDATION
      ===================================================== */

    if (!username) {
      setMessage(message, "Enter a username.", "error");

      focusInvalidField(usernameInput);

      return;
    }

    if (username.length < 2) {
      setMessage(
        message,
        "Username must contain at least 2 characters.",
        "error",
      );

      focusInvalidField(usernameInput);

      return;
    }

    /* =====================================================
         SAVE USERNAME
      ===================================================== */

    setButtonLoading(submitButton, true, "Saving…");

    try {
      const { error: profileError } = await supabaseClient
        .from("profiles")
        .update({
          username,
        })
        .eq("id", currentUser.id);

      if (profileError) {
        throw profileError;
      }

      /*
          Keep Supabase Auth metadata in sync
          with the profiles table.
        */
      const { error: authError } = await supabaseClient.auth.updateUser({
        data: {
          username,
        },
      });

      if (authError) {
        console.warn(
          "Username was updated in profiles but Auth metadata could not be updated:",
          authError,
        );
      }

      currentProfile = {
        ...currentProfile,
        username,
      };

      /*
          Also update our local user object's metadata
          so the UI remains consistent immediately.
        */
      currentUser = {
        ...currentUser,

        user_metadata: {
          ...currentUser.user_metadata,
          username,
        },
      };

      updateUserNames(currentUser, currentProfile);

      setMessage(message, "Username updated.", "success");
    } catch (error) {
      console.error("Shelfmark username update error:", error);

      setMessage(
        message,
        "Username could not be updated. Please try again.",
        "error",
      );
    } finally {
      setButtonLoading(submitButton, false);
    }
  });

  /* =========================================================
     CHANGE PASSWORD
  ========================================================= */

  const passwordSettingsForm = document.getElementById(
    "password-settings-form",
  );

  const passwordCaptcha = security?.mountCaptcha(passwordSettingsForm);

  passwordSettingsForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const currentInput = document.getElementById("settings-current-password");

    const passwordInput = document.getElementById("settings-password");

    const confirmInput = document.getElementById("settings-confirm-password");

    const message = document.getElementById("settings-password-message");

    const submitButton = passwordSettingsForm.querySelector(
      'button[type="submit"]',
    );

    const password = passwordInput?.value || "";

    const confirmPassword = confirmInput?.value || "";

    setMessage(message, "");

    clearFieldErrors(passwordSettingsForm);

    /* =====================================================
         PASSWORD VALIDATION
      ===================================================== */

    if (!currentInput.value) {
      setMessage(message, "Enter your current password.", "error");
      focusInvalidField(currentInput);
      return;
    }

    if (!password) {
      setMessage(message, "Enter a new password.", "error");

      focusInvalidField(passwordInput);

      return;
    }

    if (password.length < 8) {
      setMessage(
        message,
        "Password must contain at least 8 characters.",
        "error",
      );

      focusInvalidField(passwordInput);

      return;
    }

    if (!confirmPassword) {
      setMessage(message, "Confirm your new password.", "error");

      focusInvalidField(confirmInput);

      return;
    }

    if (password !== confirmPassword) {
      setMessage(message, "The passwords do not match.", "error");

      markFieldInvalid(passwordInput);

      focusInvalidField(confirmInput);

      return;
    }

    /* =====================================================
         CHANGE PASSWORD
      ===================================================== */

    setButtonLoading(submitButton, true, "Updating…");

    try {
      const currentError = await security.checkCurrentPassword(
        currentUser.email,
        currentInput.value,
        await passwordCaptcha.getToken(),
      );

      if (currentError) {
        setMessage(
          message,
          security.describeError(currentError) ||
            "Your current password is incorrect.",
          "error",
        );
        focusInvalidField(currentInput);
        return;
      }

      if (await security.isBreachedPassword(password)) {
        setMessage(message, security.BREACHED_MESSAGE, "error");
        focusInvalidField(passwordInput);
        return;
      }

      const { error } = await supabaseClient.auth.updateUser({
        password,
      });

      if (error) {
        throw error;
      }

      passwordSettingsForm.reset();

      clearFieldErrors(passwordSettingsForm);

      setMessage(message, "Password updated.", "success");
    } catch (error) {
      console.error("Shelfmark password update error:", error);

      const sharedMessage = security.describeError(error);

      if (sharedMessage) {
        setMessage(message, sharedMessage, "error");
        return;
      }

      const errorMessage = error?.message?.toLowerCase() || "";

      if (errorMessage.includes("password")) {
        setMessage(
          message,
          error.message || "This password cannot be used.",
          "error",
        );

        focusInvalidField(passwordInput);

        return;
      }

      setMessage(
        message,
        "Password could not be updated. Please try again.",
        "error",
      );
    } finally {
      passwordCaptcha.reset();
      setButtonLoading(submitButton, false);
    }
  });

  /* =========================================================
     CLEAR FIELD ERRORS WHILE TYPING

     Once the user starts correcting an invalid field,
     remove its red validation state.
  ========================================================= */

  document
    .querySelectorAll(".auth-form input, .settings-form input")
    .forEach((input) => {
      input.addEventListener("input", () => {
        input.classList.remove("is-invalid");

        input.removeAttribute("aria-invalid");
      });
    });

  /* =========================================================
     AUTH STATE CHANGES
  ========================================================= */

  supabaseClient.auth.onAuthStateChange(() => {
    /*
        Do the heavier async work outside of
        Supabase's auth callback.
      */
    window.setTimeout(() => {
      refreshAuthState();
    }, 0);
  });

  /* =========================================================
     INITIALIZE
  ========================================================= */

  refreshAuthState();
});
