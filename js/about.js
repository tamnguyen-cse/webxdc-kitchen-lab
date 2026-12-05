"use strict";
// ---------- About sheet ----------
// Opened from Settings → About (the app's row) as a read-only sheet: who the app is for,
// how its data is kept, what changed in each version, and a few details for support. Add a
// CHANGES entry (newest first) for every build handed out — the top one is the version shown
// everywhere. ✕, Esc, the backdrop or a swipe down closes it (js/help.js).
const ABOUT = {
  summary:
    "Organise recipes, ingredients and kitchen experiments, plan and log meals, and track nutrition.",
  features: [
    "Recipes: ingredients in groups, steps, experiment logs with photos, favorites, reference " +
      "links, and live cost and nutrition per serving.",
    "Scale: enter the amount you have of any ingredient or the servings you want, and every " +
      "other amount, price and macro follows.",
    "Ingredients: standard EUR prices per kg, l or piece, macro and micro nutrition per " +
      "100 g/ml, and where each ingredient is used.",
    "Meal plan & Meal log: plan days ahead, copy a plan straight into the log with → Log, " +
      "and see daily nutrition totals.",
    "Analytics: average macros and energy per day, daily and weekly charts, and a calendar " +
      "of logged meals.",
    "Archive entries you no longer use without losing linked recipes or meal history.",
  ],
};
// Versions were numbered on 2026-11-22, from the milestones in README.md's Key decisions.
const CHANGES = [
  {
    v: "2.1.0",
    date: "2026-12-04",
    what:
      "Floating Prism top bar (app icon badge on the left, centred tab name, glass buttons on " +
      "the right) and floating glass bottom dock on phones and tablets. Scrolling down hides the " +
      "top bar and compacts the bottom dock to icons only; scrolling up restores both. Theme " +
      "(OS / Light / Dark) moved into Settings under Appearance.",
  },
  {
    v: "2.0.0",
    date: "2026-11-22",
    what:
      "Runs as a Delta Chat mini app: data stays on this device, with backup, restore and " +
      "erase in Settings, plus About and Help pages. Paginated lists (10 lines a page), Log " +
      "history calendar, swipe-down to close detail sheets, auto-hiding bars on tablets, and " +
      "a slim landscape tab bar.",
  },
  {
    v: "1.6.0",
    date: "2026-11-21",
    what:
      "Settings page with editable cuisines, categories and ten pill colours, recipe " +
      "favorites, live swipe between tabs, spoon units (tbsp / tsp), and the new indigo look.",
  },
  {
    v: "1.5.0",
    date: "2026-11-15",
    what: "Renamed from Cooking Lab to Healthy Kitchen.",
  },
  {
    v: "1.4.0",
    date: "2026-11-06",
    what: "Archive instead of deleting (Active / Archive shelf, Restore, Delete forever).",
  },
  {
    v: "1.3.0",
    date: "2026-10-25",
    what:
      "Meal plan, Meal log and Analytics tabs, macro and micro nutrition tracking, and " +
      "Delta Chat mini app layout.",
  },
  {
    v: "1.2.0",
    date: "2026-10-10",
    what:
      "Ingredient groups in recipes, structured metric amounts, and automatic reference " +
      "updates on rename.",
  },
  {
    v: "1.1.0",
    date: "2026-09-30",
    what:
      "Recipe scaling calculator, quick-add experiments from the detail view, keyboard " +
      "shortcuts, and light / dark themes.",
  },
  {
    v: "1.0.0",
    date: "2026-09-21",
    what: "First version: recipes, ingredients with standard pricing, and experiment logs.",
  },
];
const APP_VERSION = CHANGES[0].v;
function runsIn() {
  return window.webxdc ? "Delta Chat (mini app)" : "Web browser";
}
function aboutHeroHtml() {
  return (
    '<div class="data-card about-hero"><img class="about-app" src="icon.png" alt="">' +
    '<h2 class="about-name">Kitchen Lab</h2>' +
    '<p class="about-ver">Version ' +
    esc(APP_VERSION) +
    " · updated " +
    esc(CHANGES[0].date) +
    "</p>" +
    '<p class="about-sum">' +
    esc(ABOUT.summary) +
    "</p></div>"
  );
}
function aboutFeaturesHtml() {
  return (
    '<div class="data-card"><div class="stat-t">What it does</div><ul class="about-list">' +
    ABOUT.features.map((f) => "<li>" + esc(f) + "</li>").join("") +
    "</ul></div>"
  );
}
function aboutDataHtml() {
  return (
    '<div class="stat-t set-group">Your data</div><div class="data-card set-list">' +
    setRow({
      icon: "saved",
      title: "Stays on this device",
      sub: "Nothing is uploaded. Erasing the app or this device's storage deletes it.",
    }) +
    setRow({
      icon: "offline",
      title: "Works offline",
      sub: "The app never connects to the internet; it only opens links you tap.",
    }) +
    setRow({
      icon: "backup",
      title: "Back up to keep a copy",
      sub: "Settings → Make a backup saves everything in one file you can restore later.",
    }) +
    "</div>"
  );
}
function aboutChangesHtml() {
  return (
    '<div class="data-card"><div class="stat-t">What\'s new</div><ul class="about-changes">' +
    CHANGES.map(
      (c) =>
        "<li>" +
        pill(c.v, "purple") +
        '<span class="about-date">' +
        esc(c.date) +
        '</span><p class="about-what">' +
        esc(c.what) +
        "</p></li>",
    ).join("") +
    "</ul></div>"
  );
}
function aboutDetailsHtml() {
  let size = "unavailable";
  try {
    size = fmtSize(storageUse().app);
  } catch (e) {
    console.warn("Storage size unavailable:", e);
  }
  return (
    '<div class="data-card"><div class="stat-t">Details</div><div class="props about-props">' +
    prop("#", "Version", esc(APP_VERSION)) +
    prop("◷", "Updated", esc(CHANGES[0].date)) +
    prop("▢", "Runs in", esc(runsIn())) +
    prop("≡", "Saved data", esc(size) + " · " + dataSummary(S)) +
    prop("⚿", "Storage key", "<code>" + esc(KEY) + "</code>") +
    "</div></div>"
  );
}
function aboutHtml() {
  return (
    aboutHeroHtml() + aboutFeaturesHtml() + aboutDataHtml() + aboutChangesHtml() + aboutDetailsHtml()
  );
}
