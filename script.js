"use strict";
/* ============================================================
   Kitchen Lab — app wiring, on the Prism adapter (js/prism.js; the API is the skill's
   styles/prism/STYLE.md).
   Data model (localStorage key kitchen-lab-v1, seeded from data/seed.js as HK_SEED):
     ingredients: [{ id, name, category, unit, std_price, nutrition, notes, tags, created, updated, archived? }]
     recipes:     [{ id, name, cuisine, servings, time: { prep_min, cook_min }, reference, notes,
                     ingredients, steps, experiment_log, tags, favorite?, created, updated, archived? }]
     meal_plan / meal_log: [{ id, date, name, meals: [{ slot, recipe, servings, note }], created, updated, archived? }]
     settings:    { cuisines: [{ name, color }], categories: [{ name, color }] }
   ============================================================ */

// Extra Kitchen Lab shortcuts on top of Prism's built-ins (1–5, ,, N, /, ↑↓/JK, ←→, E/Enter, Delete, ?, ⌘Enter, ⌘⌫, Esc).
function bindKitchenShortcuts() {
  const VIEW_ACTS = { d: "copy", n: "exp", s: "scale", f: "fav" };
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector("#ask-root .ask")) return;
    if (P.isTyping(e.target)) return;
    const d = P.dialog();
    const k = e.key.toLowerCase();
    if (d) {
      if (d.kind !== "view") return;
      const act = VIEW_ACTS[k];
      const btn = act && P.modalRoot().querySelector(`[data-kact="${act}"]`);
      if (btn && !btn.disabled) {
        e.preventDefault();
        btn.click();
      }
      return;
    }
    if (k === "6") {
      e.preventDefault();
      P.openSettings();
      return;
    }
    if (k === "f" && P.ui.tab === "recipes") {
      const row = e.target.classList?.contains("rowcard") ? e.target : null;
      if (row && row.dataset.rec) {
        e.preventDefault();
        toggleFav(row.dataset.rec);
      }
    }
  });
}

bindListTabs();
bindAnalytics();
bindEditorExtras();
bindKitchenShortcuts();

P.start({
  slug: "kitchen-lab",
  key: "kitchen-lab-v1",
  title: "Kitchen Lab",
  label: "recipes, ingredients and meals",
  noun: "entry",
  seed: window.HK_SEED,
  collections: ["ingredients", "recipes", "meal_plan", "meal_log"],
  upgrade: upgradeState,
  describe(s) {
    return [
      P.plural((s.recipes || []).length, "recipe"),
      P.plural((s.ingredients || []).length, "ingredient"),
      P.plural((s.meal_plan || []).length, "planned day"),
      P.plural((s.meal_log || []).length, "logged day"),
    ].join(" · ");
  },
  tabs: [
    {
      id: "recipes",
      label: "Recipes",
      tint: "orange",
      render: () => renderListTab("recipes"),
      summary: () => tabSummary("recipes"),
    },
    {
      id: "ingredients",
      label: "Ingredients",
      tint: "green",
      render: () => renderListTab("ingredients"),
      summary: () => tabSummary("ingredients"),
    },
    {
      id: "meal_plan",
      label: "Meal plan",
      tint: "blue",
      render: () => renderListTab("meal_plan"),
      summary: () => tabSummary("meal_plan"),
    },
    {
      id: "meal_log",
      label: "Meal log",
      tint: "pink",
      render: () => renderListTab("meal_log"),
      summary: () => tabSummary("meal_log"),
    },
    {
      id: "analytics",
      label: "Analytics",
      tint: "purple",
      render: renderAnalytics,
      summary: () => tabSummary("analytics"),
    },
  ],
  dialogs: {
    view: { readOnly: true, html: viewHtml, click: viewClick },
    edit: {
      html: editHtml,
      click: editClick,
      input: editInput,
      change: editChange,
      dirty: editDirty,
    },
    newing: {
      html: newIngHtml,
      click: newIngClick,
      input: newIngInput,
      change: newIngChange,
      dirty: newIngDirty,
    },
    newexp: {
      html: newExpHtml,
      click: newExpClick,
      input: newExpInput,
      change: newExpChange,
      dirty: newExpDirty,
    },
    scale: {
      html: scaleHtml,
      click: scaleClick,
      input: scaleInput,
      change: scaleChange,
    },
    img: { readOnly: true, html: imgHtml, click: imgClick, change: imgChange },
  },
  lists: [
    {
      key: "cuisines",
      title: "Cuisines",
      hint:
        "Recipe cuisines for pills, filters and the editor. Pick a colour for each. " +
        "Removing one keeps it on recipes that already use it.",
      placeholder: "New cuisine",
      defaults: DEFAULT_CUISINES.map((name) => [name, hashColor(name)]),
      noun: "recipe",
      used: (name) =>
        P.state.recipes.filter(
          (x) => String(x.cuisine || "").toLowerCase() === name.toLowerCase(),
        ).length,
    },
    {
      key: "categories",
      title: "Categories",
      hint:
        "Ingredient categories for pills, filters and the editor. Pick a colour for each. " +
        "Removing one keeps it on ingredients that already use it.",
      placeholder: "New category",
      defaults: DEFAULT_CATS.map((name) => [name, hashColor(name)]),
      noun: "ingredient",
      used: (name) =>
        P.state.ingredients.filter(
          (x) => String(x.category || "").toLowerCase() === name.toLowerCase(),
        ).length,
    },
  ],
  about: {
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
    changes: [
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
    ],
  },
  help: {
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
  },
});
