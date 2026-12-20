"use strict";
// Kitchen Lab — macro and micro nutrition parsing and recipe totals.
// Ingredient nutrition is stored per 100 g (mass / unset), per 100 ml (volume), or per 1 pcs.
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
function parseMicro(s) {
  const m = String(s || "")
    .trim()
    .match(/^(.+?)\s*[:\-–—]?\s+(\d+(?:[.,]\d+)?)\s*([A-Za-z\u00b5\u03bc%\/°]*)$/);
  if (!m) return null;
  const val = parseFloat(m[2].replace(",", "."));
  return isFinite(val) ? { name: m[1].trim(), val, unit: (m[3] || "").trim() } : null;
}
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
function rowNutrition(r, ing) {
  const n = ing && ing.nutrition;
  if (!n || !hasNutrition(n)) return null;
  const a = parseFloat(r.amount);
  if (!(a > 0)) return null;
  const ru = normUnit(r.unit) || normUnit(ing.unit);
  const fam = UNIT_TO_BASE[normUnit(ing.unit)] || "kg";
  if (!ru || UNIT_TO_BASE[ru] !== fam) return null;
  const k = fam === "pcs" ? a : (a * UNIT_SCALE[ru] * 1000) / NUTR_PER;
  const entries = microEntries(n);
  return {
    protein: k * num(n.protein),
    carb: k * num(n.carb),
    fat: k * num(n.fat),
    micro: entries
      .filter((m) => m.name && m.amount !== "")
      .map((m) => ({ name: m.name, unit: m.unit, amount: m.amount * k })),
    raw: entries
      .filter((m) => !m.name || m.amount === "")
      .map((m) => m.name || "(no name)"),
  };
}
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
