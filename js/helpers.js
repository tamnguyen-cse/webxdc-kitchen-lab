"use strict";
// Default ingredient categories and recipe cuisines. The live lists (names + pill colours) are
// S.settings.categories / S.settings.cuisines, edited on the Settings page; these seed them.
const DEFAULT_CATS = [
  "Vegetable",
  "Fruit",
  "Meat",
  "Seafood",
  "Dairy",
  "Grain",
  "Nut & Seed",
  "Herb & Aromatic",
  "Seasoning",
  "Sauce",
  "Fat",
  "Other",
];
const DEFAULT_CUISINES = [
  "Vietnamese",
  "Italian",
  "Japanese",
  "Chinese",
  "Korean",
  "Finnish",
  "Other",
];
// Notion-style pill colours a cuisine or category may use. Declared before the startup
// migrate() call, which seeds S.settings with them.
const PILL_COLORS = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "red",
];
// A value without a chosen colour always gets the same one, picked from its text. The pick
// draws from the original nine (teal came later) so existing tags keep their colours.
const HASH_COLORS = PILL_COLORS.filter((c) => c !== "teal");
function hashColor(text) {
  const s = String(text);
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return HASH_COLORS[h % HASH_COLORS.length];
}
const EXP_STATUSES = ["New", "Testing", "Good", "Proficient"];
const KEY = "kitchen-lab-v1";
// Nutrition is stored per 100 g (mass ingredients, or ones without a unit yet) or per 100 ml
// (volume ingredients). Declared before the startup migrate() call for the same reason
// normUnit is: migrate normalizes every ingredient with it.
const blankNutrition = () => ({ protein: "", carb: "", fat: "", micro: [] });
// Meal plan / meal log: one entry per date; its meals reference recipes by name (the same
// match the price / nutrition totals use). Declared before the startup migrate() call.
const MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snack"];
const isMealTab = (t) => t === "meal_plan" || t === "meal_log";

// ---------- units: recipe rows support g, kg, ml, l, tbsp, tsp, pcs; ingredients use l, kg, pcs ----
// Declared BEFORE state init because migrate() (run at startup) uses normUnit.
const UNITS = ["g", "kg", "ml", "l", "tbsp", "tsp", "pcs"];
const ING_UNITS = ["l", "kg", "pcs"];
// base unit per family: mass -> kg, volume -> l, count -> pcs. Scale = amount in base unit.
// tbsp ≈ 15 ml and tsp ≈ 5 ml, so spoon rows price and add up like any volume row.
const UNIT_TO_BASE = { g: "kg", kg: "kg", ml: "l", l: "l", tbsp: "l", tsp: "l", pcs: "pcs" };
const UNIT_SCALE = { g: 0.001, kg: 1, ml: 0.001, l: 1, tbsp: 0.015, tsp: 0.005, pcs: 1 };
const normUnit = (u) => {
  const s = String(u || "")
    .trim()
    .toLowerCase();
  if (["g", "gram", "grams", "gr"].includes(s)) return "g";
  if (["kg", "kilogram", "kilograms"].includes(s)) return "kg";
  if (["ml", "milliliter", "millilitre", "milliliters", "millilitres"].includes(s)) return "ml";
  if (["l", "liter", "litre", "liters", "litres"].includes(s)) return "l";
  if (["tbsp", "tablespoon", "tablespoons"].includes(s)) return "tbsp";
  if (["tsp", "teaspoon", "teaspoons"].includes(s)) return "tsp";
  if (["pcs", "pc", "piece", "pieces"].includes(s)) return "pcs";
  return "";
};
const normIngUnit = (u) => UNIT_TO_BASE[normUnit(u)] || "";

// ---------- helpers ----------
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const ID_PFX = { ingredients: "ing-", recipes: "rec-", meal_plan: "pl-", meal_log: "lg-" };
const nextId = (k) =>
  (ID_PFX[k] || "rec-") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
// Notion-style select/tag pills: a value always gets the same colour, picked from its text,
// unless the caller passes one (cuisines and categories use their Settings colour).
const STATUS_COLORS = { New: "gray", Testing: "yellow", Good: "green", Proficient: "blue" };
const pill = (text, color) =>
  `<span class="pill c-${color || hashColor(text)}">${esc(String(text))}</span>`;
/* "1 entry", "2 entries", "2 days": a consonant + y takes -ies, everything else -s. */
function plural(n, word) {
  if (n === 1) return n + " " + word;
  return n + " " + (/[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s");
}
/* Parse a single HTML element without touching the live DOM. */
function htmlToEl(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
/* Subtle entrance animation for an item inserted in place (respects reduced motion). */
function animateIn(el) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.classList.add("item-in");
  const clean = () => el.classList.remove("item-in");
  el.addEventListener("animationend", clean, { once: true });
  setTimeout(clean, 260);
}
/* Smoothly collapse and remove an item in place; axis "y" for cards/rows, "x" for inline pills/fields. */
function removeAnimated(el, onDone, axis) {
  if (!el) return;
  el.style.pointerEvents = "none";
  el.setAttribute("aria-hidden", "true");
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    el.remove();
    if (onDone) onDone();
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
  if (axis === "x") {
    const w = el.offsetWidth;
    if (!w) return finish();
    el.style.width = w + "px";
    el.style.minWidth = "0";
    el.style.overflow = "hidden";
    void el.offsetWidth;
    el.classList.add("item-out");
    el.style.width = "0";
    el.style.paddingLeft = "0";
    el.style.paddingRight = "0";
    el.style.borderLeftWidth = "0";
    el.style.borderRightWidth = "0";
    el.style.marginLeft = "0";
    el.style.marginRight = "0";
    el.style.opacity = "0";
  } else {
    const h = el.offsetHeight;
    if (!h) return finish();
    el.style.boxSizing = "border-box";
    el.style.height = h + "px";
    el.style.minHeight = "0";
    el.style.overflow = "hidden";
    void el.offsetHeight;
    el.classList.add("item-out");
    el.style.height = "0";
    el.style.paddingTop = "0";
    el.style.paddingBottom = "0";
    el.style.marginTop = "0";
    el.style.marginBottom = "0";
    el.style.borderTopWidth = "0";
    el.style.borderBottomWidth = "0";
    el.style.opacity = "0";
  }
  el.addEventListener("transitionend", (e) => {
    if (e.target === el) finish();
  });
  setTimeout(finish, 240);
}
// local calendar date: toISOString() alone is UTC, which is still yesterday in the early morning
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// full names for unit abbreviations, shown in the unit <select>s
const UNIT_FULL = {
  g: "gram",
  kg: "kilogram",
  ml: "milliliter",
  l: "liter",
  tbsp: "tablespoon ≈ 15 ml",
  tsp: "teaspoon ≈ 5 ml",
  pcs: "pieces",
};
// <option> list for a unit <select>; keeps a "no unit" option if the stored unit is unknown/blank
const unitOpts = (sel, list = UNITS) => {
  const s = list === ING_UNITS ? normIngUnit(sel) : normUnit(sel);
  const opts = list.map(
    (u) => `<option value="${u}"${u === s ? " selected" : ""}>${u} (${UNIT_FULL[u]})</option>`,
  );
  return s && list.includes(s)
    ? opts.join("")
    : `<option value="" selected>— no unit —</option>` + opts.join("");
};
// Unit <select> for a micro-nutrition row, labels include the full name like the main unit
// select does ("g (gram)"). A stored unit outside the list (legacy data) is kept as its own
// option so opening + saving a row never silently rewrites the value.
const MICRO_UNITS = ["mg", "µg", "g", "%", "IU"];
const MICRO_UNIT_FULL = {
  mg: "milligram",
  "µg": "microgram",
  g: "gram",
  "%": "percent",
  IU: "international unit",
};
const microUnitOpts = (sel) => {
  const s = String(sel || "").trim();
  const opts = MICRO_UNITS.map(
    (u) => `<option value="${u}"${u === s ? " selected" : ""}>${u} (${MICRO_UNIT_FULL[u]})</option>`,
  ).join("");
  if (!s) return `<option value="" selected>— no unit —</option>` + opts;
  return MICRO_UNITS.includes(s) ? opts : `<option value="${esc(s)}" selected>${esc(s)}</option>` + opts;
};

// Legacy data used lowercase category/cuisine names ("sauce", "protein"); map them onto the
// canonical list so the filters and edit-form selects agree on one spelling.
// Declared as a hoisted function: migrate() runs at startup, before this line is reached.
function canon(list, v) {
  const s = String(v ?? "").trim();
  return list.find((c) => c.toLowerCase() === s.toLowerCase()) || s;
}
// Recipe rows imported as free text ("1kg", "6tbsp (90ml)", "1/2tsp") would show as a blank
// number field in the editor and be dropped on Save. Split them once into a number + a
// supported unit (the first g/kg/ml/l/tbsp/tsp measure found, "(90ml)" included); any other
// wording ("2 cloves") moves to the front of the note so nothing is lost. A row with no
// supported measure keeps no amount: "2 cloves" is not two pieces.
function splitTextAmount(r) {
  const raw = String(r.amount ?? "").trim();
  if (raw === "" || isFinite(Number(raw.replace(",", ".")))) {
    if (raw !== "") r.amount = Number(raw.replace(",", "."));
    return;
  }
  let metric = [...raw.matchAll(/(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)/g)].find((m) => normUnit(m[2]));
  // the row already names its unit ("about 200" + g): take the bare number for it
  if (!metric && normUnit(r.unit)) {
    const n = raw.match(/(\d+(?:[.,]\d+)?)(?![\d.,]*\s*[a-zA-Z])/);
    if (n) metric = [n[0], n[1], r.unit];
  }
  const rest = metric
    ? raw.replace(metric[0], "").replace(/\(\s*\)/g, "").replace(/\s+/g, " ").trim()
    : raw;
  r.amount = metric ? Number(metric[1].replace(",", ".")) : "";
  if (metric) r.unit = normUnit(metric[2]);
  if (rest) r.note = r.note ? rest + " · " + r.note : rest;
}
// Migrate legacy ingredient data: convert { amount, unit, price } (or free-text quantity) -> std_price.
function migrate() {
  delete S._synced;
  ensureSettings();
  const catNames = optNames("categories");
  const cuisineNames = optNames("cuisines");
  for (const it of S.ingredients) {
    delete it.source;
    it.unit = normUnit(it.unit);
    if (it.amount !== undefined || it.price !== undefined || it.quantity !== undefined) {
      if (it.quantity != null && (it.amount === undefined || it.amount === "")) {
        const m = String(it.quantity)
          .trim()
          .match(/^([\d.,]+)\s*(.*)$/);
        it.amount = m ? parseFloat(m[1].replace(",", ".")) || "" : "";
        if (!it.unit) it.unit = normUnit(m ? m[2] || "" : String(it.quantity));
      }
      const a = parseFloat(it.amount),
        p = parseFloat(it.price);
      if (a > 0 && p > 0 && it.unit)
        it.std_price = Math.round((p / (a * UNIT_SCALE[it.unit])) * 100) / 100;
      else if (it.std_price === undefined) it.std_price = "";
      delete it.amount;
      delete it.price;
      delete it.quantity;
    }
    if (it.std_price === undefined || it.std_price === null) it.std_price = "";
    else if (it.std_price !== "") {
      const sp = parseFloat(it.std_price);
      it.std_price = isFinite(sp) && sp > 0 ? Math.round(sp * 100) / 100 : "";
    }
    it.unit = normIngUnit(it.unit);
    if (!it.nutrition || typeof it.nutrition !== "object") it.nutrition = blankNutrition();
    else {
      ["protein", "carb", "fat"].forEach((k) => {
        if (it.nutrition[k] === undefined) it.nutrition[k] = "";
      });
      // structured { name, amount, unit } rows; parses legacy free text too
      it.nutrition.micro = microEntries(it.nutrition);
    }
    if (it.category) it.category = canon(catNames, it.category);
  }
  // normalize recipe ingredient rows to the supported units too
  for (const rec of S.recipes || []) {
    delete rec.source;
    if (rec.reference === undefined) rec.reference = "";
    if (rec.cuisine) rec.cuisine = canon(cuisineNames, rec.cuisine);
    for (const r of rec.ingredients || []) {
      if (!r) continue;
      if (r.unit !== undefined) r.unit = normUnit(r.unit);
      splitTextAmount(r);
      if (r.group != null) r.group = String(r.group).trim();
      if (!r.group) delete r.group;
    }
  }
  // meal plan / meal log days (older data simply lacks these arrays)
  if (!Array.isArray(S.meal_plan)) S.meal_plan = [];
  if (!Array.isArray(S.meal_log)) S.meal_log = [];
  for (const d of [...S.meal_plan, ...S.meal_log]) {
    if (!d.date && d.name) d.date = d.name;
    if (!d.name) d.name = d.date || "";
    d.meals = (Array.isArray(d.meals) ? d.meals : []).map((m) => ({
      slot: String((m && m.slot) || ""),
      recipe: String((m && m.recipe) || ""),
      servings: m && m.servings !== undefined && m.servings !== null ? m.servings : "",
      note: String((m && m.note) || ""),
    }));
  }
}

// ---------- settings: the cuisine and category lists with their pill colours ----------
// S.settings = { cuisines: [{ name, color }], categories: [{ name, color }] }. Older data has no
// settings yet: seed them from the defaults, each keeping the colour it always showed.
// Hoisted function declarations (no module-level consts): migrate() runs them at startup.
function ensureSettings() {
  if (!S.settings || typeof S.settings !== "object") S.settings = {};
  const kinds = { cuisines: DEFAULT_CUISINES, categories: DEFAULT_CATS };
  for (const [kind, defaults] of Object.entries(kinds)) {
    const list = Array.isArray(S.settings[kind])
      ? S.settings[kind]
      : defaults.map((name) => ({ name, color: hashColor(name) }));
    S.settings[kind] = list
      .map((o) => ({ name: String((o && o.name) || "").trim(), color: o && o.color }))
      .filter((o) => o.name)
      .map((o) => ({ name: o.name, color: PILL_COLORS.includes(o.color) ? o.color : hashColor(o.name) }));
  }
}
function optNames(kind) {
  return S.settings[kind].map((o) => o.name);
}
// Settings colour of a cuisine / category; a value removed from Settings keeps its text colour.
function optColor(kind, name) {
  const n = String(name || "").toLowerCase();
  const o = S.settings[kind].find((x) => x.name.toLowerCase() === n);
  return o ? o.color : hashColor(name);
}
const optKindOf = (t) => (t === "ingredients" ? "categories" : "cuisines");
const optPill = (t, name) => pill(name, optColor(optKindOf(t), name));

// Price helpers: standard price = EUR per base unit (kg for g/kg, l for ml/l).
function ingByName(name) {
  const n = String(name || "")
    .trim()
    .toLowerCase();
  return n ? S.ingredients.find((x) => String(x.name || "").toLowerCase() === n) : null;
}
// Recipe rows may carry a `group` ("Ướp", "Sốt"…). Ungrouped rows come first, then each group
// in order of its first row. Returns [{ name, rows: [{ r, i }] }], i = the row's index in `rows`.
function ingGroups(rows) {
  const out = [{ name: "", rows: [] }];
  (rows || []).forEach((x, i) => {
    const r = typeof x === "string" ? { item: x } : x || {};
    const name = String(r.group || "").trim();
    let g = out.find((o) => o.name === name);
    if (!g) out.push((g = { name, rows: [] }));
    g.rows.push({ r, i });
  });
  return out.filter((g) => g.rows.length);
}
function stdPrice(ing) {
  const sp = parseFloat(ing && ing.std_price);
  const u = normUnit(ing && ing.unit);
  if (!(sp > 0) || !u) return null;
  return sp; // EUR per kg (mass) or per l (volume)
}
const unitBase = (u) => UNIT_TO_BASE[normUnit(u)] || "unit";
const stdPriceUnitLabel = (u) => {
  const b = UNIT_TO_BASE[normUnit(u)];
  return b ? "EUR / " + b : "select a unit";
};
const eur = (n) => "€ " + n.toFixed(2);
// Total recipe cost: sum(row amount converted to base unit * standard price per base unit).
// g/kg and ml/l are normalized via the 1000x scale; families that don't match the ingredient
// (mass vs volume) and rows with no usable price/amount count as missing.
function recipeTotals(rows) {
  let tot = 0,
    miss = 0;
  (rows || []).forEach((r) => {
    const it = typeof r === "string" ? { item: r } : r || {};
    const ing = ingByName(it.item);
    const sp = stdPrice(ing);
    const a = parseFloat(it.amount) || 0;
    const ru = normUnit(it.unit) || normUnit(ing && ing.unit); // fall back to the ingredient's unit
    const iu = normUnit(ing && ing.unit);
    if (sp != null && a > 0 && ru && iu && UNIT_TO_BASE[ru] === UNIT_TO_BASE[iu])
      tot += a * UNIT_SCALE[ru] * sp;
    else if (it.item) miss++;
  });
  return { tot, missing: miss };
}
