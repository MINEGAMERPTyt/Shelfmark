/*
  Shelfmark
  Settings: two-step login and passkeys.
*/

document.addEventListener("DOMContentLoaded", async () => {
  const client = window.shelfmarkSupabase;
  const security = window.ShelfmarkSecurity;
  const twoStep = document.getElementById("two-step");

  if (!client || !security || !twoStep) {
    return;
  }

  const byId = (id) => document.getElementById(id);

  function setMessage(element, text, type = "") {
    element.textContent = text;
    element.classList.remove("visible", "success", "error");
    element.classList.toggle("visible", Boolean(text));

    if (type) {
      element.classList.add(type);
    }
  }

  async function confirmAction(options) {
    return window.ShelfmarkUI?.confirm
      ? window.ShelfmarkUI.confirm(options)
      : window.confirm(options.message);
  }

  /* =========================================================
     TWO-STEP LOGIN
  ========================================================= */

  const status = byId("two-step-status");
  const startButton = byId("two-step-start");
  const stopButton = byId("two-step-stop");
  const setup = byId("two-step-setup");
  const code = byId("two-step-code");
  const message = byId("two-step-message");

  let activeFactor = null;
  let pendingFactor = null;

  async function refreshTwoStep() {
    const { data, error } = await client.auth.mfa.listFactors();

    if (error) {
      status.textContent = "Could not be checked. Reload the page to try again.";
      return;
    }

    activeFactor = data.totp[0] || null;
    status.textContent = activeFactor
      ? "On. You need a code from your app each time you log in with a password."
      : "Off. Add a code from an authenticator app, so a stolen password is not enough.";
    startButton.hidden = Boolean(activeFactor) || !setup.hidden;
    stopButton.hidden = !activeFactor;
  }

  startButton.addEventListener("click", async () => {
    startButton.disabled = true;
    setMessage(message, "");

    try {
      /* Setups that were started but never finished block a new one. */
      const { data: factors } = await client.auth.mfa.listFactors();

      for (const factor of factors?.all || []) {
        if (factor.factor_type === "totp" && factor.status === "unverified") {
          await client.auth.mfa.unenroll({ factorId: factor.id });
        }
      }

      const { data, error } = await client.auth.mfa.enroll({
        factorType: "totp",
        issuer: "Shelfmark",
      });

      if (error) {
        throw error;
      }

      pendingFactor = data.id;

      const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, "");

      byId("two-step-qr").src =
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      byId("two-step-secret").textContent = data.totp.secret;
      setup.hidden = false;
      startButton.hidden = true;
      code.value = "";
      code.focus();
    } catch (error) {
      console.error("Shelfmark two-step setup error:", error);
      setMessage(
        message,
        security.describeError(error) ||
          "Two-step login could not be set up. Please try again.",
        "error",
      );
    } finally {
      startButton.disabled = false;
    }
  });

  setup.addEventListener("submit", async (event) => {
    event.preventDefault();

    const value = code.value.replace(/\s/g, "");

    if (!/^\d{6}$/.test(value)) {
      setMessage(message, "Enter the 6-digit code from your app.", "error");
      code.focus();
      return;
    }

    const button = setup.querySelector('button[type="submit"]');
    button.disabled = true;

    const error = await security.verifyCode(value, pendingFactor);

    button.disabled = false;

    if (error) {
      setMessage(
        message,
        security.describeError(error) ||
          "The code could not be checked. Please try again.",
        "error",
      );
      code.select();
      return;
    }

    pendingFactor = null;
    setup.hidden = true;
    setMessage(message, "Two-step login is on.", "success");
    await refreshTwoStep();
  });

  byId("two-step-cancel").addEventListener("click", async () => {
    setup.hidden = true;
    setMessage(message, "");

    if (pendingFactor) {
      await client.auth.mfa.unenroll({ factorId: pendingFactor });
      pendingFactor = null;
    }

    await refreshTwoStep();
    startButton.focus();
  });

  stopButton.addEventListener("click", async () => {
    const confirmed = await confirmAction({
      title: "Turn off two-step login?",
      message: "Your password alone will be enough to log in.",
      confirmLabel: "Turn off",
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    stopButton.disabled = true;

    const { error } = await client.auth.mfa.unenroll({
      factorId: activeFactor.id,
    });

    stopButton.disabled = false;

    if (error) {
      console.error("Shelfmark two-step removal error:", error);
      setMessage(
        message,
        "Two-step login could not be turned off. Log out, log in again, then retry.",
        "error",
      );
      return;
    }

    await client.auth.refreshSession();
    setMessage(message, "Two-step login is off.", "success");
    await refreshTwoStep();
  });

  /* =========================================================
     PASSKEYS
  ========================================================= */

  const passkeys = byId("passkeys");
  const passkeyList = byId("passkey-list");
  const passkeyAdd = byId("passkey-add");
  const passkeyMessage = byId("passkey-message");
  const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

  async function refreshPasskeys() {
    const { data, error } = await client.auth.passkey.list();

    if (error) {
      setMessage(passkeyMessage, "Your passkeys could not be loaded.", "error");
      return;
    }

    passkeyList.replaceChildren(
      ...data.map((passkey) => {
        const item = document.createElement("li");
        const copy = document.createElement("span");
        const name = document.createElement("strong");
        const added = document.createElement("small");
        const remove = document.createElement("button");

        name.textContent = passkey.friendly_name || "Passkey";
        added.textContent = `Added ${dateFormat.format(new Date(passkey.created_at))}`;
        copy.append(name, added);
        remove.type = "button";
        remove.className = "settings-reset-button";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", `Remove ${name.textContent}`);
        remove.addEventListener("click", () => removePasskey(passkey.id));
        item.append(copy, remove);
        return item;
      }),
    );
  }

  async function removePasskey(passkeyId) {
    const confirmed = await confirmAction({
      title: "Remove this passkey?",
      message: "You will no longer be able to log in with it.",
      confirmLabel: "Remove",
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    const { error } = await client.auth.passkey.delete({ passkeyId });

    setMessage(
      passkeyMessage,
      error ? "The passkey could not be removed." : "Passkey removed.",
      error ? "error" : "success",
    );
    await refreshPasskeys();
  }

  passkeyAdd.addEventListener("click", async () => {
    passkeyAdd.disabled = true;
    setMessage(passkeyMessage, "");

    const { error } = await client.auth.registerPasskey();

    passkeyAdd.disabled = false;

    if (error) {
      if (!security.wasCancelled(error)) {
        console.error("Shelfmark passkey error:", error);
        setMessage(
          passkeyMessage,
          security.describeError(error) ||
            "The passkey could not be added. This device may already have one.",
          "error",
        );
      }

      return;
    }

    setMessage(passkeyMessage, "Passkey added.", "success");
    await refreshPasskeys();
  });

  const {
    data: { session },
  } = await client.auth.getSession();

  if (!session) {
    return;
  }

  await refreshTwoStep();

  if (await security.passkeysAvailable()) {
    passkeys.hidden = false;
    await refreshPasskeys();
  }
});
