"use strict";
// Kitchen Lab — meal day nutrition, recipe lookup, select and datalist option builders.
function recipeByName(name) {
  const n = String(name || "")
    .trim()
    .toLowerCase();
  return n ? P.state.recipes.find((x) => String(x.name || "").toLowerCase() === n) : null;
}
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
const weekKey = (dateStr) => {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const selOpts = (list, cur) =>
  (cur && !list.includes(cur) ? [cur, ...list] : list)
    .map((c) => `<option${c === cur ? " selected" : ""}>${esc(c)}</option>`)
    .join("");
const slotOpts = (sel) => {
  const s = String(sel || "").trim();
  const opts = MEAL_SLOTS.map((o) => `<option${o === s ? " selected" : ""}>${esc(o)}</option>`).join("");
  return s ? opts : `<option value="" selected>— slot —</option>` + opts;
};
function renderIngOptions() {
  const dl = document.getElementById("ing-options");
  if (dl)
    dl.innerHTML = P.live(P.state.ingredients)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
      .map((x) => `<option value="${esc(x.name)}">`)
      .join("");
}
function renderRecipeOptions() {
  const dl = document.getElementById("rec-options");
  if (dl)
    dl.innerHTML = P.live(P.state.recipes)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
      .map((x) => `<option value="${esc(x.name)}">`)
      .join("");
}
