"use strict";
// ---------- keyboard shortcuts ----------
// Topmost dialog wins: new-ingredient and image dialogs sit on top of the edit dialog.
// Esc closes any dialog natively (the edit dialog still asks before discarding changes).
const isOpen = (id) => !!document.getElementById(id)?.open; // askdlg exists after first use
const clickBtn = (id) => document.getElementById(id).click();
const isTyping = (el) => !!(el.closest && el.closest("input, textarea, select, [contenteditable]"));
const DETAIL_KEYS = {
  e: "detail-edit",
  d: "detail-copy",
  n: "detail-exp",
  s: "detail-scale",
  f: "detail-fav",
};
// a hidden button is not an action here (another tab's tool, or an archived entry)
const clickShown = (ids) => {
  const b = ids.map((id) => document.getElementById(id)).find((el) => !el.hidden);
  if (b) b.click();
};
const TAB_KEYS = { 1: "recipes", 2: "ingredients", 3: "meal_plan", 4: "meal_log", 5: "analytics" };
function onDialogKey(e) {
  if (isOpen("askdlg")) return; // its buttons and Esc handle themselves
  const mod = e.metaKey || e.ctrlKey;
  const save = mod && e.key === "Enter";
  // Enter saves, except where it has its own meaning: new lines, list rows, focused buttons
  const enter =
    e.key === "Enter" &&
    !mod &&
    !["TEXTAREA", "BUTTON"].includes(e.target.tagName) &&
    !e.target.closest(".li-list");
  if (isOpen("imgdlg") || isOpen("infodlg") || isOpen("kbddlg")) return;
  if (isOpen("scaledlg")) {
    if (save) {
      e.preventDefault();
      clickBtn("sc-save");
    }
    return; // other keys type into its fields (plain Enter won't overwrite the recipe)
  }
  if (isOpen("newingdlg")) {
    if (save || enter) {
      e.preventDefault();
      clickBtn("ni-ok");
    }
    return;
  }
  if (isOpen("newexpdlg")) {
    if (save || enter) {
      e.preventDefault();
      clickBtn("ne-ok");
    }
    return;
  }
  if (isOpen("dlg")) {
    if (save || enter) {
      e.preventDefault();
      submitForm();
    }
    return;
  }
  if (!isOpen("detaildlg") || e.altKey || isTyping(e.target)) return;
  if (mod && e.key === "Backspace") {
    e.preventDefault();
    clickBtn("detail-del");
  } else if (!mod && e.key.toLowerCase() === "a") {
    e.preventDefault();
    clickShown(["detail-restore"]);
  } else if (!mod) {
    const id = DETAIL_KEYS[e.key.toLowerCase()];
    if (id) {
      e.preventDefault();
      clickShown([id]);
    }
  }
}
// Gallery navigation: arrows move between cards, Enter opens, Delete / Backspace deletes.
const cardEls = () => [...document.querySelectorAll("#cards .card")];
function moveCardFocus(card, key) {
  const cards = cardEls();
  if (!cards.length) return;
  if (!card) return cards[0].focus();
  const i = cards.indexOf(card);
  // columns = cards sharing the first row's top edge
  const cols = cards.filter((c) => c.offsetTop === cards[0].offsetTop).length;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[key];
  const next = cards[i + step];
  if (next) next.focus();
  else if (i + step < 0) pressStep(-1, "last"); // past the page's edge: the previous / next page
  else if (i + step >= cards.length && i >= cards.length - cols) pressStep(1, "first");
}
function onCardKey(e, card) {
  if (e.key.startsWith("Arrow")) {
    moveCardFocus(card, e.key);
  } else if (card && e.key === "Enter") {
    showDetail(card.dataset.id);
  } else if (card && tab === "recipes" && e.key.toLowerCase() === "f") {
    window.toggleFav(card.dataset.id);
    document.querySelector(`#cards .card[data-id="${card.dataset.id}"]`)?.focus();
  } else if (card && (e.key === "Delete" || e.key === "Backspace")) {
    const i = cardEls().indexOf(card);
    window.delItem(card.dataset.id).then((gone) => {
      const cards = cardEls();
      if (gone && cards.length) cards[Math.min(i, cards.length - 1)].focus();
    });
  } else {
    return false;
  }
  e.preventDefault();
  return true;
}
function onPageKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
  const listPage = tab !== "settings" && tab !== "analytics";
  if (listPage && onCardKey(e, e.target.closest(".card"))) return;
  if (e.key === "?") {
    e.preventDefault();
    return openShortcuts();
  }
  const k = e.key.toLowerCase();
  if (TAB_KEYS[k]) {
    document.querySelector(`.tab[data-tab="${TAB_KEYS[k]}"]`).click();
  } else if (k === "6" || k === ",") {
    clickBtn("settings-btn");
  } else if (tab === "analytics" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    if (!pressStep(e.key === "ArrowLeft" ? -1 : 1)) return; // the log history's month
  } else if (!listPage) {
    return;
  } else if (k === "n") {
    clickBtn("btn-add");
  } else if (k === "/") {
    document.getElementById("q").focus();
  } else {
    return;
  }
  e.preventDefault();
}
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) onDialogKey(e);
  else onPageKey(e);
});
const SHORTCUT_GROUPS = [
  [
    "Page",
    [
      ["Recipes / Ingredients / Meal plan / Meal log / Analytics tab", ["1", "2", "3", "4", "5"]],
      ["Settings (cuisines, categories, data, about)", ["6", ","]],
      ["New item", ["N"]],
      ["Focus search", ["/"]],
      ["Show keyboard shortcuts", ["?"]],
    ],
  ],
  [
    "Gallery",
    [
      ["Select a card (past the first or last card: previous / next page)", ["← ↑ → ↓"]],
      ["Analytics: previous / next month of the log history", ["←", "→"]],
      ["Open selected card", ["Enter"]],
      ["Delete selected card", ["Delete", "Backspace"]],
      ["Favorite selected recipe", ["F"]],
    ],
  ],
  [
    "Detail",
    [
      ["Add experiment (recipes)", ["N"]],
      ["Scale to the amount you have (recipes)", ["S"]],
      ["Favorite (recipes)", ["F"]],
      ["Edit", ["E"]],
      ["Duplicate", ["D"]],
      ["Restore an archived entry", ["A"]],
      ["Delete", ["⌘ Backspace"]],
    ],
  ],
  [
    "Edit / New ingredient / New experiment",
    [
      ["Save from any field (also Scale)", ["⌘ Enter"]],
      ["Save (not in text areas, list rows or on buttons)", ["Enter"]],
    ],
  ],
  ["Any dialog", [["Close", ["Esc"]]]],
];
function shortcutsHtml() {
  return (
    SHORTCUT_GROUPS.map(
      ([heading, rows]) =>
        `<h3 class="blk-h">${esc(heading)}</h3>` +
        rows
          .map(
            ([label, keys]) =>
              `<div class="kbd-row"><span>${esc(label)}</span><span>` +
              keys.map((k) => `<kbd>${esc(k)}</kbd>`).join(" ") +
              `</span></div>`,
          )
          .join(""),
    ).join("") +
    '<p class="meta kbd-foot">' +
    "⌘ is Ctrl on Windows / Linux. Page keys are ignored while typing in a field.</p>"
  );
}
const openShortcuts = () => {
  document.getElementById("kbd-body").innerHTML = shortcutsHtml();
  document.getElementById("kbddlg").showModal();
};
document.getElementById("kbd-btn").onclick = openShortcuts;
document.getElementById("kbddlg-x").onclick = () => document.getElementById("kbddlg").close();

