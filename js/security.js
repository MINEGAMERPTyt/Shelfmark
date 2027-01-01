/*
  Shelfmark
  Account security: CAPTCHA, breached-password check, passkeys and
  two-step login. Loads after supabase.js on the account pages.
*/

(() => {
  const client = window.shelfmarkSupabase;
  const config = window.ShelfmarkConfig;

  if (!client || !config) {
    return;
  }

  /* =========================================================
     CAPTCHA (Cloudflare Turnstile)

     Does nothing until TURNSTILE_SITE_KEY is filled in, so the
     site keeps working before CAPTCHA is enabled in Supabase.
  ========================================================= */

  const TURNSTILE_URL =
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const CAPTCHA_WAIT_MS = 60000;

  let turnstileLoading = null;

  function loadTurnstile() {
    turnstileLoading ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = TURNSTILE_URL;
      script.onload = () => resolve(window.turnstile);
      script.onerror = () => {
        turnstileLoading = null;
        script.remove();
        reject(new Error("Turnstile could not load."));
      };
      document.head.append(script);
    });

    return turnstileLoading;
  }

  function captchaError() {
    const error = new Error("The security check was not completed.");
    error.code = "captcha_failed";
    return error;
  }

  function mountCaptcha(form) {
    if (!config.turnstileSiteKey || !form) {
      return { getToken: async () => undefined, reset() {} };
    }

    const holder = document.createElement("div");
    holder.className = "auth-captcha";
    form.querySelector('button[type="submit"]').before(holder);

    let widget = null;
    let token = "";
    let waiting = [];

    function settle(error) {
      waiting.forEach(({ resolve, reject }) =>
        error ? reject(error) : resolve(token),
      );
      waiting = [];
    }

    async function render() {
      try {
        const turnstile = await loadTurnstile();

        widget ??= turnstile.render(holder, {
          sitekey: config.turnstileSiteKey,
          theme: "dark",
          size: "flexible",
          callback: (value) => {
            token = value;
            settle();
          },
          "expired-callback": () => {
            token = "";
          },
          "error-callback": () => {
            token = "";
            settle(captchaError());
          },
        });
      } catch {
        settle(captchaError());
      }
    }

    render();

    return {
      /* Each token works once: call reset() after every request. */
      getToken() {
        if (token) {
          return Promise.resolve(token);
        }

        return new Promise((resolve, reject) => {
          waiting.push({ resolve, reject });
          window.setTimeout(() => reject(captchaError()), CAPTCHA_WAIT_MS);

          if (widget === null) {
            render();
          }
        });
      },

      reset() {
        token = "";

        if (widget !== null) {
          window.turnstile.reset(widget);
        }
      },
    };
  }

  /* =========================================================
     BREACHED PASSWORDS

     Have I Been Pwned receives only the first 5 characters of the
     password's SHA-1 hash, never the password or the full hash.
     If the service cannot be reached, the password is allowed.
  ========================================================= */

  async function isBreachedPassword(password) {
    try {
      const bytes = await crypto.subtle.digest(
        "SHA-1",
        new TextEncoder().encode(password),
      );
      const hash = [...new Uint8Array(bytes)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
      const response = await fetch(
        `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`,
        { signal: AbortSignal.timeout(4000), referrerPolicy: "no-referrer" },
      );

      if (!response.ok) {
        return false;
      }

      const ending = hash.slice(5);

      return (await response.text())
        .split("\n")
        .some((line) => line.split(":")[0] === ending);
    } catch {
      return false;
    }
  }

  /* =========================================================
     CURRENT PASSWORD

     Checked in a separate, unsaved session so the real one keeps
     its two-step login level.
  ========================================================= */

  async function checkCurrentPassword(email, password, captchaToken) {
    const checker = window.supabase.createClient(config.url, config.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "shelfmark-password-check",
      },
    });
    const { error } = await checker.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    });

    if (!error) {
      await checker.auth.signOut({ scope: "local" });
    }

    return error;
  }

  /* =========================================================
     TWO-STEP LOGIN
  ========================================================= */

  async function needsCode() {
    const { data, error } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();

    return (
      !error && data?.nextLevel === "aal2" && data.currentLevel !== "aal2"
    );
  }

  async function verifyCode(code, factorId) {
    let id = factorId;

    if (!id) {
      const { data, error } = await client.auth.mfa.listFactors();

      if (error) {
        return error;
      }

      id = data.totp[0]?.id;
    }

    const { error } = await client.auth.mfa.challengeAndVerify({
      factorId: id,
      code,
    });

    return error;
  }

  /* =========================================================
     PASSKEYS
     Shown only when the browser and the Supabase project allow them.
  ========================================================= */

  async function passkeysAvailable() {
    if (!window.PublicKeyCredential || !client.auth.signInWithPasskey) {
      return false;
    }

    try {
      const response = await fetch(`${config.url}/auth/v1/settings`, {
        headers: { apikey: config.key },
      });

      return (await response.json()).passkeys_enabled === true;
    } catch {
      return false;
    }
  }

  function wasCancelled(error) {
    return /NotAllowed|Abort/i.test(
      `${error?.name} ${error?.cause?.name} ${error?.code} ${error?.message}`,
    );
  }

  /* Messages shared by every account form. */
  function describeError(error) {
    const code = error?.code || "";

    if (code === "captcha_failed") {
      return "The security check did not finish. If you use an ad blocker, allow challenges.cloudflare.com, then try again.";
    }

    if (error?.status === 429 || code.startsWith("over_")) {
      return "Too many attempts. Wait a few minutes, then try again.";
    }

    if (code.startsWith("mfa_")) {
      return "That code did not work. Enter the newest one from your app.";
    }

    return "";
  }

  /* =========================================================
     PASSWORD FIELDS
  ========================================================= */

  document.querySelectorAll('input[type="password"]').forEach((input) => {
    const wrapper = document.createElement("div");
    const button = document.createElement("button");

    wrapper.className = "password-field";
    button.type = "button";
    button.className = "password-toggle";
    button.textContent = "Show";
    button.setAttribute("aria-label", "Show password");
    input.before(wrapper);
    wrapper.append(input, button);

    button.addEventListener("click", () => {
      const show = input.type === "password";

      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });

  function ratePassword(password) {
    if (password.length < 8) {
      return { level: 0, text: "Use at least 8 characters." };
    }

    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((kind) =>
      kind.test(password),
    ).length;
    const unique = new Set(password).size;

    if (unique < 5) {
      return { level: 1, text: "Weak. Avoid repeating the same characters." };
    }

    if (password.length >= 16 || (password.length >= 12 && kinds >= 3)) {
      return { level: 3, text: "Strong." };
    }

    return { level: 2, text: "Fair. A longer one is safer." };
  }

  window.ShelfmarkSecurity = {
    mountCaptcha,
    isBreachedPassword,
    checkCurrentPassword,
    needsCode,
    verifyCode,
    passkeysAvailable,
    wasCancelled,
    describeError,
    ratePassword,
    BREACHED_MESSAGE:
      "This password has appeared in a data breach elsewhere. Choose a different one.",
  };
})();
