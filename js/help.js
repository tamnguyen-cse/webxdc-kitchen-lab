"use strict";
// ---------- Help sheet & Info sheets (About, Help) ----------
// Opened from Settings → Help as a read-only sheet: a short guide in plain steps, then touch
// tips (phones and tablets only) and the keyboard shortcuts (hidden on phones, which have no
// keyboard — the .touch-only / .kbd-only rules in css/settings.css and css/phone.css).
const HELP = {
  steps: [
    [
      "Add ingredients",
      "Ingredients tab → New: name, category, base unit (kg, l or pcs), standard EUR price " +
        "and nutrition per 100 g/ml.",
    ],
    [
      "Create a recipe",
      "Recipes tab → New: add grouped ingredients, steps and a reference link, then Save. " +
        "Total price and nutrition calculate on the detail view.",
    ],
    [
      "Cook, scale and log experiments",
      "Open a recipe to Scale to what you have on hand, mark ★ Favorite, or tap ＋ Experiment " +
        "to record notes and a photo.",
    ],
    [
      "Plan and log meals",
      "Meal plan → New builds a day's meals; tap → Log to copy them into Meal log. " +
        "Analytics charts your daily energy and meal history.",
    ],
    [
      "Make it yours",
      "Settings: edit cuisines, categories and pill colours, and make or restore a backup.",
    ],
  ],
  touch: [
    "Swipe the page sideways to switch tabs.",
    "Swipe down on an open detail sheet to close it.",
    "Drag ⠿ on an ingredient, step or meal row to reorder it.",
    "Scroll down to hide the top bar; scroll up to bring it back.",
  ],
};
function helpStepsHtml() {
  return (
    '<div class="data-card"><div class="stat-t">Quick guide</div><ol class="help-steps">' +
    HELP.steps
      .map(([title, text]) => "<li><b>" + esc(title) + "</b><span>" + esc(text) + "</span></li>")
      .join("") +
    "</ol></div>"
  );
}
function helpTouchHtml() {
  return (
    '<div class="data-card touch-only"><div class="stat-t">On a phone or tablet</div>' +
    '<ul class="about-list">' +
    HELP.touch.map((t) => "<li>" + esc(t) + "</li>").join("") +
    "</ul></div>"
  );
}
function guideHtml() {
  return (
    helpStepsHtml() +
    helpTouchHtml() +
    '<div class="data-card kbd-only"><div class="stat-t">Keyboard shortcuts</div>' +
    '<div class="kbd-page">' +
    shortcutsHtml() +
    "</div></div>"
  );
}

// ---------- info sheets (About, Help) ----------
// Read-only dialogs over Settings: a bottom sheet on phones that a swipe down closes
// (js/phone-bars.js), a centred dialog on wider screens. No editing, so nothing to save.
let tabBeforeSettings = "recipes";
function openSettings() {
  if (document.querySelector("dialog[open]")) return;
  if (tab !== "settings") tabBeforeSettings = tab;
  tab = "settings";
  render();
  window.scrollTo(0, 0);
}
function closeSettings() {
  if (document.querySelector("dialog[open]") || tab !== "settings") return;
  tab = tabBeforeSettings;
  render();
}
function openInfo(name) {
  if (document.querySelector("dialog[open]")) return;
  const about = name === "about";
  const dlg = document.getElementById("infodlg");
  document.getElementById("infodlg-crumb").textContent = "Settings / " + (about ? "About" : "Help");
  document.getElementById("infodlg-title").textContent = about ? "About" : "Help";
  document.getElementById("infodlg-body").innerHTML = about ? aboutHtml() : guideHtml();
  dlg.showModal();
  dlg.querySelector(".dlg-body").scrollTop = 0;
}
function bindInfoSheet() {
  const dlg = document.getElementById("infodlg");
  document.getElementById("infodlg-x").onclick = () => dlg.close();
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close(); // backdrop or strip above the phone sheet
  });
}
