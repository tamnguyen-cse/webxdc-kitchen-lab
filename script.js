"use strict";
// Kitchen Lab — app logic. The sync-app-style skill's design source; it uses <dialog>
// elements rather than the template's modalWrap, so changelog recipes are adapted, not copied.
// Template: sync-app-style 2026-12-07.7 (upgrades: the skill's references/changelog.md)
// Data model (localStorage key KEY in js/helpers.js, seeded from data/seed.js as HK_SEED):
//   ingredients: [{ id, name, category, unit, std_price, nutrition, notes, tags, created, updated, archived? }]
//   recipes:     [{ id, name, cuisine, servings, prep, cook, reference, description, ingredients, steps,
//                   experiment_log, tags, favorite?, created, updated, archived? }]
//   meal_plan / meal_log: [{ id, date, name, meals: [{ slot, recipe, servings, note }], notes, tags, created, updated, archived? }]
//   settings:    { cuisines: [{ name, color }], categories: [{ name, color }] }
// Code: one file per section in js/, loaded as classic scripts in the order index.html
// lists them, all sharing one global scope. This file loads last and only starts the
// app: a top-level statement in js/ may use only what an earlier file declared.
function init() {
  S = load();
  migrate();
  bindModalOpen();
  bindKeyboardReset();
  bindBarScroll();
  bindTitleBar();
  bindDetailSwipe();
  bindPagers();
  bindCalendars();
  bindInfoSheet();
  paintIcons(document);
  render();
}
init();
