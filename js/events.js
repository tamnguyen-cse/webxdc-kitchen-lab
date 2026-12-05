"use strict";
// ---------- events ----------
document.querySelectorAll(".tab").forEach(
  (t) =>
    (t.onclick = () => {
      tab = t.dataset.tab;
      render();
    }),
);
// a new search, filter, sort or shelf starts again on page 1 (pagination.js)
const freshPage = () => {
  resetPage(tab);
  render();
};
document.getElementById("q").oninput = () => {
  resetPage(tab);
  renderCards();
};
["f-cat", "f-tag", "f-fav", "f-sort"].forEach((id) => (document.getElementById(id).onchange = freshPage));
document.getElementById("f-shelf").onchange = (e) => {
  shelf[tab] = !!e.target.value;
  freshPage();
};
// Column count is a per-browser view preference, not data: kept out of S and seed.js.
const COLS_KEY = "kitchen-lab-cols";
const colsSel = document.getElementById("f-cols");
function applyCols(n) {
  if (![...colsSel.options].some((o) => o.value === n)) n = "";
  colsSel.value = n;
  if (n) document.getElementById("cards").dataset.cols = n;
  else delete document.getElementById("cards").dataset.cols;
}
colsSel.onchange = () => {
  applyCols(colsSel.value);
  render(); // a page holds 10 lines, so the column count sets its size
  try {
    localStorage.setItem(COLS_KEY, colsSel.value);
  } catch (e) {
    /* storage blocked: the choice still applies until the page is closed */
  }
};
try {
  applyCols(localStorage.getItem(COLS_KEY) || "");
} catch (e) {
  applyCols("");
}
document.getElementById("btn-add").onclick = () => {
  editIdx = -1;
  openForm(blank());
};
document.getElementById("dlg-x").onclick = (e) =>
  confirmDiscard(e) || document.getElementById("dlg").close();
document.getElementById("dlg").addEventListener("cancel", confirmDiscard);
document.getElementById("dlg-ok").onclick = submitForm;
// Any way of closing the edit dialog (Save, X, Esc) returns to the
// detail page of the item that was being edited (if it still exists), without replaying entrance.
document.getElementById("dlg").addEventListener("close", (e) => {
  e.target.classList.remove("no-anim");
  if (editIdx >= 0 && S[tab][editIdx]) showDetail(S[tab][editIdx].id, true);
  editIdx = -1;
  formBaseline = null;
});
document.getElementById("detaildlg").addEventListener("close", (e) => {
  e.target.classList.remove("no-anim");
});
document.getElementById("settings-btn").onclick = openSettings;
const settingsPanel = document.getElementById("settings-panel");
settingsPanel.addEventListener("click", (e) => {
  const themeBtn = e.target.closest("[data-theme-choice]");
  const sw = e.target.closest("[data-opt-color]");
  const del = e.target.closest("[data-opt-del]");
  const row = e.target.closest("button.set-row");
  if (themeBtn) chooseTheme(themeBtn.dataset.themeChoice);
  else if (sw) setOptColor(sw.dataset.kind, +sw.dataset.i, sw.dataset.optColor);
  else if (del) removeOpt(del.dataset.kind, +del.dataset.i);
  else if (row && SETTINGS_ACTIONS[row.id]) SETTINGS_ACTIONS[row.id]();
});
settingsPanel.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-opt-add]");
  if (!form) return;
  e.preventDefault();
  addOpt(form.dataset.optAdd, form.querySelector("input"));
});
settingsPanel.addEventListener("change", (e) => {
  if (e.target.id !== "dt-import" || !e.target.files[0]) return;
  const r = new FileReader();
  r.onload = () => {
    e.target.value = ""; // allow re-picking the same file
    importBackup(r.result);
  };
  r.readAsText(e.target.files[0]);
});
