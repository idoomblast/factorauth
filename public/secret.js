// Copy buttons on the standalone secret page. The inputs are readonly, so the
// only job here is clipboard + feedback.
(() => {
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

  document.addEventListener("click", async (event) => {
    const button = event.target.closest?.("[data-copy-from]");
    if (!button) return;
    const source = document.getElementById(button.dataset.copyFrom);
    if (!source) return;
    const value = button.dataset.copyStrip === "1" ? source.value.replace(/\s+/g, "") : source.value;
    const original = button.textContent;

    if (await copyText(value)) {
      announce("Disalin ke clipboard.");
      button.textContent = "Tersalin!";
      setTimeout(() => {
        button.textContent = original;
      }, 1200);
      return;
    }
    announce("Tidak bisa menyalin otomatis. Pilih teksnya lalu salin manual.");
    source.select();
  });
})();
