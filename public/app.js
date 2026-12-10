// Vault live codes and the on-demand secret dialog. This file paints digits it
// is given and, when asked, fetches one seed at a time for the reveal modal.
(() => {
  const list = document.getElementById("vault-list");

  // ---------------------------------------------------------------- clipboard
  const status = document.getElementById("copy-status");
  const announce = (message) => {
    if (!status) return;
    status.textContent = "";
    requestAnimationFrame(() => {
      status.textContent = message;
    });
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Older browsers and plain http: fall back to a throwaway textarea.
    }
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    field.remove();
    return ok;
  };

  // ------------------------------------------------------------ secret reveal
  // The seed is fetched only when asked for, one entry at a time, and the
  // dialog body is wiped on close so the plaintext does not linger in the DOM.
  const dialog = document.getElementById("secret-dialog");
  const dialogTitle = document.getElementById("secret-dialog-title");
  const dialogSub = document.getElementById("secret-dialog-sub");
  const dialogBody = document.getElementById("secret-dialog-body");
  const dialogError = document.getElementById("secret-dialog-error");
  const dialogPage = document.getElementById("secret-dialog-page");

  const resetDialog = () => {
    if (dialogBody) dialogBody.textContent = "";
    if (dialogError) {
      dialogError.hidden = true;
      dialogError.textContent = "";
    }
  };

  const renderSecret = (data) => {
    if (!dialogBody) return;
    dialogBody.textContent = "";

    const field = document.createElement("label");
    field.className = "field";
    const caption = document.createElement("span");
    caption.textContent = "Secret (base32)";
    const input = document.createElement("textarea");
    input.rows = 2;
    input.className = "mono";
    input.readOnly = true;
    input.spellcheck = false;
    input.autocomplete = "off";
    input.value = data.secret;
    field.append(caption, input);

    const row = document.createElement("div");
    row.className = "row wrap";
    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.className = "btn btn-ghost";
    copyButton.textContent = "Salin secret";
    copyButton.addEventListener("click", async () => {
      // Display groups are cosmetic; the clipboard gets the bare base32.
      if (await copyText(data.secret.replace(/\s+/g, ""))) {
        announce("Secret disalin ke clipboard.");
        copyButton.textContent = "Tersalin!";
        setTimeout(() => {
          copyButton.textContent = "Salin secret";
        }, 1200);
      } else {
        announce("Secret tidak bisa disalin otomatis.");
        input.select();
      }
    });

    const copyUri = document.createElement("button");
    copyUri.type = "button";
    copyUri.className = "btn btn-ghost";
    copyUri.textContent = "Salin URI otpauth";
    copyUri.addEventListener("click", async () => {
      if (await copyText(data.otpauth)) {
        announce("URI otpauth disalin ke clipboard.");
        copyUri.textContent = "Tersalin!";
        setTimeout(() => {
          copyUri.textContent = "Salin URI otpauth";
        }, 1200);
      } else {
        announce("URI tidak bisa disalin otomatis.");
      }
    });

    row.append(copyButton, copyUri);
    const hint = document.createElement("small");
    hint.className = "hint";
    hint.textContent = "Spasi hanya untuk memudahkan membaca. Yang disalin selalu tanpa spasi.";

    dialogBody.append(field, row, hint);
  };

  const openSecret = async (id, name) => {
    if (!dialog || !dialogBody) return;
    resetDialog();
    if (dialogTitle) dialogTitle.textContent = name ? `Secret ${name}` : "Secret";
    if (dialogSub) dialogSub.textContent = "";
    if (dialogPage) dialogPage.setAttribute("href", `/entries/${encodeURIComponent(id)}/secret`);
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      window.location.href = `/entries/${encodeURIComponent(id)}/secret`;
      return;
    }
    dialogBody.textContent = "";
    const loading = document.createElement("p");
    loading.className = "muted small";
    loading.textContent = "Memuat…";
    dialogBody.append(loading);

    try {
      const response = await fetch(`/api/entries/${encodeURIComponent(id)}/secret`, {
        headers: { accept: "application/json" },
        credentials: "same-origin",
      });
      if (!response.ok) {
        const reason =
          response.status === 422
            ? "Secret kunci ini tidak bisa didekripsi dengan kunci enkripsi yang sedang dipakai."
            : "Secret tidak bisa dimuat. Coba lagi.";
        throw new Error(reason);
      }
      const data = await response.json();
      if (dialogSub) {
        dialogSub.textContent = `${data.algo} · ${data.digits} digit · ${data.period}s`;
      }
      renderSecret(data);
    } catch (error) {
      dialogBody.textContent = "";
      if (dialogError) {
        dialogError.hidden = false;
        dialogError.textContent =
          error instanceof Error ? error.message : "Secret tidak bisa dimuat. Coba lagi.";
      }
    }
  };

  if (dialog) {
    document.addEventListener("click", (event) => {
      const trigger = event.target.closest?.("[data-reveal]");
      if (trigger) {
        const menu = trigger.closest("details.entry-menu");
        if (menu) menu.open = false;
        openSecret(trigger.dataset.reveal, trigger.dataset.name);
        return;
      }
      if (event.target.closest?.("[data-secret-close]")) {
        dialog.close();
        return;
      }
      // A click on the backdrop lands on the dialog element itself.
      if (event.target === dialog) dialog.close();
    });

    dialog.addEventListener("close", resetDialog);
  }

  if (!list) {
    return;
  }

  const TICK_MS = 250;
  const MIN_SYNC_GAP_MS = 900;
  const rows = Array.from(list.querySelectorAll(".entry"));
  // Only the rows rendered for this page need live codes.
  const visibleIds = rows.map((row) => row.dataset.id).filter(Boolean);
  const state = new Map();
  let lastFetchMs = Date.now();
  let lastSyncMs = 0;
  let syncing = false;

  const formatCode = (code) => {
    if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
    if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
    return code;
  };

  const paint = (row, code, remaining, period) => {
    const digits = row.querySelector(".code-digits");
    const bar = row.querySelector(".timer-bar");
    const seconds = row.querySelector(".timer-seconds");
    const remainingSr = row.querySelector("[data-remaining-sr]");
    const copyButton = row.querySelector("[data-copy]");
    if (digits && code) digits.textContent = formatCode(code);
    // The accessible name carries the value too, so a re-read announces the
    // code that a click would actually copy.
    if (copyButton && code && row.dataset.name) {
      copyButton.setAttribute("aria-label", `Salin kode ${row.dataset.name}: ${formatCode(code)}`);
    }
    const ratio = period > 0 ? Math.max(0, Math.min(1, remaining / period)) : 0;
    if (bar) bar.style.width = `${ratio * 100}%`;
    const left = Math.max(0, Math.ceil(remaining));
    if (seconds) seconds.textContent = `${left}s`;
    // Static sr-only text, not a live region: a 250ms tick must stay silent.
    if (remainingSr) remainingSr.textContent = `Sisa ${left} detik`;
    // Colour-only expiry warning; thresholds match the server-rendered class.
    row.classList.toggle("is-warning", remaining > 2 && remaining <= 5);
    row.classList.toggle("is-critical", remaining <= 2);
    row.dataset.remaining = String(remaining);
  };

  for (const row of rows) {
    const id = row.dataset.id;
    const code = row.querySelector(".code-digits")?.textContent?.replace(/\s/g, "") ?? "";
    const period = Number(row.dataset.period || 30);
    const remaining = Number(row.dataset.remaining || 0);
    if (!id) continue;
    state.set(id, { code, remaining, period });
  }

  const sync = async () => {
    if (syncing || Date.now() - lastSyncMs < MIN_SYNC_GAP_MS) return;
    syncing = true;
    lastSyncMs = Date.now();
    try {
      const query = visibleIds.length > 0 ? `?ids=${encodeURIComponent(visibleIds.join(","))}` : "";
      const response = await fetch(`/api/codes${query}`, {
        headers: { accept: "application/json" },
        credentials: "same-origin",
      });
      if (!response.ok) return;
      const data = await response.json();
      lastFetchMs = Date.now();
      for (const item of data.items) {
        const id = String(item.id);
        state.set(id, { code: item.code, remaining: item.remaining, period: item.period });
        const row = rows.find((candidate) => candidate.dataset.id === id);
        if (row) paint(row, item.code, item.remaining, item.period);
      }
    } catch {
      // Offline or server restart: keep the last painted digits, retry next tick.
    } finally {
      syncing = false;
    }
  };

  const tick = () => {
    const elapsed = (Date.now() - lastFetchMs) / 1000;
    let rollover = false;
    for (const [id, item] of state) {
      const remaining = item.remaining - elapsed;
      if (remaining <= 0.1) rollover = true;
      const row = rows.find((candidate) => candidate.dataset.id === id);
      if (row) paint(row, item.code, Math.max(0, remaining), item.period);
    }
    if (rollover) sync();
  };

  setInterval(tick, TICK_MS);

  list.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    const digits = button.querySelector(".code-digits")?.textContent?.replace(/\s/g, "");
    if (!digits) return;

    if (!(await copyText(digits))) {
      // Last resort: leave the digits selected so a long press still works.
      const range = document.createRange();
      range.selectNodeContents(button);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      announce("Kode tidak bisa disalin otomatis.");
      return;
    }

    button.classList.add("copied");
    clearTimeout(button.copyTimer);
    button.copyTimer = setTimeout(() => button.classList.remove("copied"), 1200);
    announce("Kode disalin ke clipboard.");
  });

  // Progressive enhancement only: <details> still works without this script.
  // Escape closes an open row menu and hands focus back to its summary.
  list.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = event.target.closest?.("details.entry-menu[open]");
    if (!menu) return;
    menu.open = false;
    menu.querySelector("summary")?.focus();
  });

})();

// Destructive actions ask first.
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  const message = form.dataset.confirm;
  if (message && !window.confirm(message)) {
    event.preventDefault();
  }
});
