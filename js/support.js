(() => {
  const widget = document.querySelector(".support-widget");
  if (!widget) return;

  const toggle = widget.querySelector(".support-widget__toggle");
  const panel = widget.querySelector(".support-widget__panel");
  const close = widget.querySelector(".support-widget__close");
  const messages = widget.querySelector(".support-widget__messages");
  const status = widget.querySelector(".support-widget__status");
  const retry = widget.querySelector(".support-widget__retry");
  const form = widget.querySelector(".support-widget__form");
  const input = form.elements.question;
  const send = form.querySelector("button");
  const endpoint = "support/chat";

  let opener = toggle;
  let revision = 0;
  let ready = false;
  let busy = false;
  let draft = null;
  let lastView = null;

  function updateStatus(text = "", canRetry = false) {
    status.textContent = text;
    retry.hidden = !canRetry;
  }

  function setBusy(value) {
    busy = value;
    input.readOnly = value;
    send.setAttribute("aria-disabled", String(value || !ready));
  }

  function safeLink(url) {
    // The API returns only these storefront destinations. Keep persisted links local.
    return /^(?:contacts\.html#feedback-title|catalog\.html|order\.html|product\.html\?id=[a-z0-9-]+)$/.test(
      url,
    );
  }

  function appendMessage(text, visitor = false, links = []) {
    const bubble = document.createElement("div");
    bubble.className = "support-widget__message";
    bubble.classList.toggle("support-widget__message--visitor", visitor);
    const speaker = document.createElement("span");
    speaker.className = "sr-only";
    speaker.textContent = visitor ? "Вы: " : "Консультант: ";
    const content = document.createElement("span");
    content.textContent = text;
    bubble.append(speaker, content);
    const list = document.createElement("ul");
    list.className = "support-widget__links";
    for (const { url, label } of links) {
      if (!safeLink(url)) continue;
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = url;
      link.textContent = label;
      item.append(link);
      list.append(item);
    }
    if (list.childElementCount) bubble.append(list);
    messages.append(bubble);
  }

  function render(view, pending) {
    messages.replaceChildren();
    if (view) {
      appendMessage(view.greeting);
      for (const exchange of view.exchanges) {
        appendMessage(exchange.question, true);
        appendMessage(exchange.reply.text, false, exchange.reply.links);
      }
    }
    if (pending) appendMessage(pending, true);
    messages.scrollTop = messages.scrollHeight;
  }

  async function loadHistory() {
    if (busy) return;
    const requestRevision = revision;
    ready = false;
    setBusy(true);
    updateStatus("Загружаем переписку…");
    try {
      const view = await apiRequest(endpoint);
      if (requestRevision !== revision) return;
      lastView = view;
      if (draft && view.exchanges.some(({ id }) => id === draft.id)) {
        if (input.value.trim() === draft.question) input.value = "";
        draft = null;
      }
      render(view);
      ready = true;
      updateStatus();
    } catch (error) {
      if (requestRevision !== revision) return;
      updateStatus(error.message, true);
      toast(error.message, 'error');
    } finally {
      if (requestRevision === revision) setBusy(false);
    }
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      close.focus();
      loadHistory();
    } else {
      (opener || toggle).focus();
    }
  }

  async function sendQuestion() {
    if (busy || !ready) return;
    const question = input.value.trim();
    if (!question) return;
    const requestRevision = revision;
    if (draft?.question !== question) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const id = Array.from(bytes, (value) =>
        value.toString(16).padStart(2, "0"),
      ).join("");
      draft = { id, question };
    }
    setBusy(true);
    render(lastView, question);
    updateStatus("Готовим ответ…");
    try {
      const view = await apiRequest(endpoint, draft);
      if (requestRevision !== revision) return;
      lastView = view;
      draft = null;
      input.value = "";
      render(view);
      updateStatus();
    } catch (error) {
      if (requestRevision !== revision) return;
      render(lastView);
      updateStatus(error.message, true);
      toast(error.message, 'error');
    } finally {
      if (requestRevision === revision) setBusy(false);
    }
  }

  toggle.addEventListener("click", () => {
    if (panel.hidden) opener = toggle;
    setOpen(panel.hidden);
  });
  document.querySelectorAll("[data-open-support]").forEach((button) => {
    button.addEventListener("click", () => {
      opener = button;
      setOpen(true);
    });
  });
  close.addEventListener("click", () => setOpen(false));
  widget.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) setOpen(false);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendQuestion();
  });
  retry.addEventListener("click", () => {
    input.focus();
    if (ready) sendQuestion();
    else loadHistory();
  });
  document.addEventListener("freq:session-change", () => {
    revision++;
    ready = false;
    draft = lastView = null;
    input.value = "";
    render(null);
    updateStatus();
    setBusy(false);
    if (!panel.hidden) loadHistory();
  });
})();
