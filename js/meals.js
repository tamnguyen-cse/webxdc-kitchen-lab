"use strict";
// ---------- meal plan / meal log ----------
// Recipes referenced by name — the same match the price / nutrition totals use.
function recipeByName(name) {
  const n = String(name || "").trim().toLowerCase();
  return n ? S.recipes.find((x) => String(x.name || "").toLowerCase() === n) : null;
}
// Nutrition of one meal row: the recipe's whole totals scaled to the servings eaten —
// blank servings means the whole recipe (factor 1). Null when the recipe doesn't resolve
// or none of its ingredients carry nutrition info.
function mealEntryNutrition(m) {
  const rec = recipeByName(m && m.recipe);
  if (!rec) return null;
  const nn = recipeNutrition(rec.ingredients);
  if (!nn.known) return null;
  const rs = parseFloat(rec.servings) || 1;
  const es = m.servings === "" || m.servings == null ? rs : parseFloat(m.servings);
  const f = (isFinite(es) && es > 0 ? es : rs) / rs;
  return { protein: nn.protein * f, carb: nn.carb * f, fat: nn.fat * f, kcal: nn.kcal * f };
}
// Day totals: sum every row; rows whose recipe or nutrition can't be resolved count as
// missing, the same way the recipe detail counts missing price/nutrition rows.
function mealDayNutrition(meals) {
  const out = { protein: 0, carb: 0, fat: 0, kcal: 0, missing: 0, known: false };
  (meals || []).forEach((m) => {
    const e = m && m.recipe ? mealEntryNutrition(m) : null;
    if (!e) {
      if (m && m.recipe) out.missing++;
      return;
    }
    out.known = true;
    out.protein += e.protein;
    out.carb += e.carb;
    out.fat += e.fat;
    out.kcal += e.kcal;
  });
  return out;
}
// Monday (YYYY-MM-DD) of the week containing dateStr — local time, like today().
const weekKey = (dateStr) => {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
// <option> list for a value <select>. A stored value that isn't in the list (legacy data) is kept
// as its own option so opening + saving a record never silently rewrites the value.
const selOpts = (list, cur) =>
  (cur && !list.includes(cur) ? [cur, ...list] : list)
    .map((c) => `<option${c === cur ? " selected" : ""}>${esc(c)}</option>`)
    .join("");
// Slot <select> for a meal row; keeps a "— slot —" option while the row has no slot so a
// blank slot never displays as the first one.
const slotOpts = (sel) => {
  const s = String(sel || "").trim();
  const opts = MEAL_SLOTS.map((o) => `<option${o === s ? " selected" : ""}>${esc(o)}</option>`).join("");
  return s ? opts : `<option value="" selected>— slot —</option>` + opts;
};
function renderIngOptions() {
  const dl = document.getElementById("ing-options");
  if (dl)
    dl.innerHTML = live(S.ingredients)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
      .map((x) => `<option value="${esc(x.name)}">`)
      .join("");
}
function renderRecipeOptions() {
  const dl = document.getElementById("rec-options");
  if (dl)
    dl.innerHTML = live(S.recipes)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
      .map((x) => `<option value="${esc(x.name)}">`)
      .join("");
}

