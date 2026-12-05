"use strict";
// ---------- ask: the app's own confirm / notice dialog ----------
// window.confirm() and alert() show nothing in Delta Chat's webxdc view on iOS — confirm()
// just returns false, so a delete silently did nothing. Every question goes through here.
// It is a <dialog> opened with showModal(), so it stacks above any open dialog; Esc and the
// backdrop cancel. choose() resolves with the key of the button pressed (null = cancelled);
// ask() is the yes/no form, tell() a notice with one OK (sync-app-style ASK).
let askEl = null;
let askResolve = null;
function answerAsk(key) {
  const done = askResolve;
  askResolve = null;
  if (askEl.open) askEl.close();
  if (done) done(key);
}
function choose(msg, buttons) {
  if (!askEl) {
    askEl = document.createElement("dialog");
    askEl.id = "askdlg";
    askEl.className = "askdlg";
    askEl.setAttribute("role", "alertdialog");
    document.body.appendChild(askEl);
    askEl.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-ask]");
      if (b) answerAsk(b.dataset.ask || null);
      else if (e.target === askEl) answerAsk(null); // backdrop
    });
    askEl.addEventListener("cancel", (e) => {
      e.preventDefault();
      answerAsk(null);
    });
  }
  if (askResolve) answerAsk(null);
  askEl.innerHTML =
    `<p class="ask-msg">${esc(msg)}</p><div class="ask-acts">` +
    buttons.map(([k, label, cls]) => `<button class="btn ${cls}" data-ask="${k}">${esc(label)}</button>`).join("") +
    "</div>";
  return new Promise((resolve) => {
    askResolve = resolve;
    askEl.showModal();
    // a destructive question starts on Cancel, so Enter never deletes by reflex
    const btns = [...askEl.querySelectorAll("button")];
    (btns.some((b) => b.classList.contains("del")) ? btns[0] : btns[btns.length - 1]).focus();
  });
}
const ask = (msg, okLabel, danger) =>
  choose(msg, [["", "Cancel", "ghost"], ["ok", okLabel || "OK", danger ? "del solid" : "pri"]]).then(
    (k) => k === "ok",
  );
const tell = (msg) => choose(msg, [["ok", "OK", "pri"]]).then(() => undefined);

