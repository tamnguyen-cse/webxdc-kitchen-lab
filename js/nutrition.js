"use strict";
// ---------- nutrition ----------
// Ingredient nutrition is stored per 100 g for mass ingredients (or ones without a unit yet),
// per 100 ml for volume ingredients, and per 1 pcs for piece ingredients.
// Macros are grams; micro entries are free text or structured { name, amount, unit } rows.
const NUTR_PER = 100;
const nutrBasisLabel = (ing) => {
  const b = UNIT_TO_BASE[normUnit(ing && ing.unit)];
  return b === "pcs" ? "per 1 pcs" : b === "l" ? "per 100 ml" : "per 100 g";
};
const num = (v) => {
  const n = parseFloat(v);
  return isFinite(n) && n > 0 ? n : 0;
};
const fmtNum = (n) => String(+(+n).toFixed(2));
const kcalOf = (n) => num(n.protein) * 4 + num(n.carb) * 4 + num(n.fat) * 9;
// One-line macro summary for the detail properties and the scale dialog; f scales it.
const fmtMacros = (n, f) => {
  const k = f || 1;
  return (
    `Protein ${fmtNum(num(n.protein) * k)} g · Carbs ${fmtNum(num(n.carb) * k)} g · ` +
    `Fat ${fmtNum(num(n.fat) * k)} g`
  );
};
const fmtNutrLine = (n, f) => {
  const k = f || 1;
  return `${fmtMacros(n, k)} · ≈ ${Math.round(n.kcal * k)} kcal`;
};
function hasNutrition(n) {
  if (!n) return false;
  return (
    num(n.protein) > 0 ||
    num(n.carb) > 0 ||
    num(n.fat) > 0 ||
    microEntries(n).some((m) => m.name || m.amount > 0)
  );
}
// Legacy free text ("Calcium 40 mg") -> { name, val, unit }. A function declaration (not a
// const) so migrate(), which runs during startup, can call it. Null when there is no trailing
// number to add up, so an entry like "Vitamin D3" (a name only) is still shown, never summed.
function parseMicro(s) {
  const m = String(s || "")
    .trim()
    .match(/^(.+?)\s*[:\-–—]?\s+(\d+(?:[.,]\d+)?)\s*([A-Za-z\u00b5\u03bc%\/°]*)$/);
  if (!m) return null;
  const val = parseFloat(m[2].replace(",", "."));
  return isFinite(val) ? { name: m[1].trim(), val, unit: (m[3] || "").trim() } : null;
}
// Micro rows are { name, amount, unit }. Older data (or an import that skipped migrate) may
// still hold free text like "Calcium 40 mg" — parse it on read so both shapes work everywhere.
// Hoisted function declaration: migrate() normalizes every ingredient with this at startup.
function microEntries(n) {
  return (n && Array.isArray(n.micro) ? n.micro : [])
    .map((m) => {
      if (m && typeof m === "object") {
        const a = parseFloat(m.amount);
        return {
          name: String(m.name || "").trim(),
          amount: m.amount === "" || m.amount == null || !isFinite(a) || a < 0 ? "" : a,
          unit: String(m.unit || "").trim(),
        };
      }
      const p = parseMicro(m);
      return p
        ? { name: p.name, amount: p.val, unit: p.unit }
        : { name: String(m || "").trim(), amount: "", unit: "" };
    })
    .filter((m) => m.name || m.amount !== "");
}
// Nutrition one recipe row contributes: the amount converted to g / ml and divided by the
// ingredient's 100-unit basis. Null when the row can't be resolved — no usable amount, a unit
// family that doesn't match the basis (ml row vs g basis), no matching ingredient, or no
// nutrition info on it — recipeNutrition counts those rows as missing, the way price does.
function rowNutrition(r, ing) {
  const n = ing && ing.nutrition;
  if (!n || !hasNutrition(n)) return null;
  const a = parseFloat(r.amount);
  if (!(a > 0)) return null;
  const ru = normUnit(r.unit) || normUnit(ing.unit); // fall back to the ingredient's unit
  const fam = UNIT_TO_BASE[normUnit(ing.unit)] || "kg";
  if (!ru || UNIT_TO_BASE[ru] !== fam) return null;
  const k = fam === "pcs" ? a : (a * UNIT_SCALE[ru] * 1000) / NUTR_PER; // basis units this row covers
  const entries = microEntries(n);
  return {
    protein: k * num(n.protein),
    carb: k * num(n.carb),
    fat: k * num(n.fat),
    // micro amounts scale with the row just like the macros
    micro: entries
      .filter((m) => m.name && m.amount !== "")
      .map((m) => ({ name: m.name, unit: m.unit, amount: m.amount * k })),
    raw: entries
      .filter((m) => !m.name || m.amount === "")
      .map((m) => m.name || "(no name)"),
  };
}
// Recipe totals: sum every resolvable row (the same name match the price total uses). kcal is
// the 4/4/9 Atwater energy of the summed macros. Micro amounts group by name + unit, so
// 40 mg from one ingredient and 20 mg from another become one 60 mg line; rows whose micro has
// no amount (or no name) come back in `raw` so the view can show them unsummed.
function recipeNutrition(rows) {
  const out = { protein: 0, carb: 0, fat: 0, kcal: 0, micro: [], raw: [], missing: 0, known: false };
  const sums = new Map();
  (rows || []).forEach((r0) => {
    const r = typeof r0 === "string" ? { item: r0 } : r0 || {};
    const c = rowNutrition(r, ingByName(r.item));
    if (!c) {
      if (r.item) out.missing++;
      return;
    }
    out.known = true;
    out.protein += c.protein;
    out.carb += c.carb;
    out.fat += c.fat;
    out.raw.push(...c.raw);
    c.micro.forEach((m) => {
      const key = m.name.toLowerCase() + "\u0000" + m.unit.toLowerCase();
      const cur = sums.get(key);
      if (cur) cur.amount += m.amount;
      else sums.set(key, { name: m.name, unit: m.unit, amount: m.amount });
    });
  });
  out.micro = [...sums.values()].sort((a, b) => a.name.localeCompare(b.name));
  out.kcal = kcalOf(out);
  return out;
}
