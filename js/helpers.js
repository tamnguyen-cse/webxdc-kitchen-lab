"use strict";
// Kitchen Lab — domain constants, units, pricing, pills, icons, rename propagation and state upgrade.
const P = window.Prism;
const esc = P.esc;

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
const EXP_STATUSES = ["New", "Testing", "Good", "Proficient"];
const STATUS_COLORS = { New: "gray", Testing: "yellow", Good: "green", Proficient: "blue" };
const MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snack"];
const PAGES = {
  recipes: "Recipes",
  ingredients: "Ingredients",
  meal_plan: "Meal plan",
  meal_log: "Meal log",
  analytics: "Analytics",
  settings: "Settings",
};
const isMealTab = (t) => t === "meal_plan" || t === "meal_log";

// Deterministic tag colour from text (draws from the 9 non-cyan colours so defaults match history).
const HASH_COLORS = P.COLOURS.filter((c) => c !== "cyan");
function hashColor(text) {
  const s = String(text);
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return HASH_COLORS[h % HASH_COLORS.length];
}
const pill = (text, color) =>
  `<span class="pill tag-${color || hashColor(text)}">${esc(String(text))}</span>`;

function optNames(kind) {
  return P.values(kind).map((o) => o.name);
}
// Settings colour of a cuisine / category; a value removed from Settings keeps its hash colour.
function optColor(kind, name) {
  const n = String(name || "").toLowerCase();
  const o = P.values(kind).find((x) => x.name.toLowerCase() === n);
  return o ? o.color : hashColor(name);
}
const optKindOf = (t) => (t === "ingredients" ? "categories" : "cuisines");
const optPill = (t, name) => pill(name, optColor(optKindOf(t), name));

const ID_PFX = { ingredients: "ing-", recipes: "rec-", meal_plan: "pl-", meal_log: "lg-" };
const nextId = (k) =>
  (ID_PFX[k] || "rec-") + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const blankNutrition = () => ({ protein: "", carb: "", fat: "", micro: [] });

// ---------- line icons for property rows ----------
const svgIc = (d) =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" ` +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  prep: svgIc('<circle cx="8" cy="9" r="5.2"/><path d="M8 9V6.4M6.4 2h3.2M8 2v1.8"/>'),
  cook: svgIc(
    '<path d="M8 14.5c-2.5 0-4.4-1.8-4.4-4.2 0-2.7 2.1-3.9 2.6-6.8 1.6 1 2.5 2.6 2.5 4 .6-.4 1-1.2 1.1-2 1.6 1.2 2.8 2.9 2.8 4.8 0 2.4-1.9 4.2-4.6 4.2z"/>',
  ),
  nutrition: svgIc(
    '<path d="M8 5.2C7 4.2 3.5 3.9 3.5 7.6c0 3.2 2 6.4 3.3 6.4.5 0 .8-.3 1.2-.3s.7.3 1.2.3c1.3 0 3.3-3.2 3.3-6.4 0-3.7-3.5-3.4-4.5-2.4zM8 5.2c0-1.5.6-2.6 2-3.2"/>',
  ),
  serving: svgIc('<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="3"/>'),
  protein: svgIc('<path d="M8 2c2.5 0 4.5 3.6 4.5 6.6a4.5 4.5 0 0 1-9 0C3.5 5.6 5.5 2 8 2z"/>'),
  carb: svgIc(
    '<path d="M8 14.5V5M8 7.5C6.4 7.2 5.4 6.1 5.4 4.4 7 4.6 8 5.7 8 7.5zm0 0c1.6-.3 2.6-1.4 2.6-3.1C9 4.6 8 5.7 8 7.5zm0 3.5c-1.6-.3-2.6-1.4-2.6-3.1C7 8.1 8 9.2 8 11zm0 0c1.6-.3 2.6-1.4 2.6-3.1C9 8.1 8 9.2 8 11zM8 5V2"/>',
  ),
  fat: svgIc('<path d="M8 2.2c2.4 3 4 5.1 4 7.4a4 4 0 0 1-8 0c0-2.3 1.6-4.4 4-7.4z"/>'),
  image: svgIc(
    '<rect x="1.8" y="4.5" width="12.4" height="9" rx="1.6"/><circle cx="8" cy="9" r="2.3"/><path d="M5.6 4.5l1-2h2.8l1 2"/>',
  ),
};

// ---------- units ----------
const UNITS = ["g", "kg", "ml", "l", "tbsp", "tsp", "pcs"];
const ING_UNITS = ["l", "kg", "pcs"];
const UNIT_TO_BASE = { g: "kg", kg: "kg", ml: "l", l: "l", tbsp: "l", tsp: "l", pcs: "pcs" };
const UNIT_SCALE = { g: 0.001, kg: 1, ml: 0.001, l: 1, tbsp: 0.015, tsp: 0.005, pcs: 1 };
const UNIT_FULL = {
  g: "gram",
  kg: "kilogram",
  ml: "milliliter",
  l: "liter",
  tbsp: "tablespoon ≈ 15 ml",
  tsp: "teaspoon ≈ 5 ml",
  pcs: "pieces",
};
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
const unitOpts = (sel, list = UNITS) => {
  const s = list === ING_UNITS ? normIngUnit(sel) : normUnit(sel);
  const opts = list.map(
    (u) => `<option value="${u}"${u === s ? " selected" : ""}>${u} (${UNIT_FULL[u]})</option>`,
  );
  return s && list.includes(s)
    ? opts.join("")
    : `<option value="" selected>— no unit —</option>` + opts.join("");
};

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
  return MICRO_UNITS.includes(s)
    ? opts
    : `<option value="${esc(s)}" selected>${esc(s)}</option>` + opts;
};

// ---------- pricing & references ----------
function ingByName(name) {
  const n = String(name || "")
    .trim()
    .toLowerCase();
  return n ? P.state.ingredients.find((x) => String(x.name || "").toLowerCase() === n) : null;
}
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
  return sp;
}
const unitBase = (u) => UNIT_TO_BASE[normUnit(u)] || "unit";
const stdPriceUnitLabel = (u) => {
  const b = UNIT_TO_BASE[normUnit(u)];
  return b ? "EUR / " + b : "select a unit";
};
const eur = (n) => "€ " + n.toFixed(2);
function recipeTotals(rows) {
  let tot = 0;
  let miss = 0;
  (rows || []).forEach((r) => {
    const it = typeof r === "string" ? { item: r } : r || {};
    const ing = ingByName(it.item);
    const sp = stdPrice(ing);
    const a = parseFloat(it.amount) || 0;
    const ru = normUnit(it.unit) || normUnit(ing && ing.unit);
    const iu = normUnit(ing && ing.unit);
    if (sp != null && a > 0 && ru && iu && UNIT_TO_BASE[ru] === UNIT_TO_BASE[iu])
      tot += a * UNIT_SCALE[ru] * sp;
    else if (it.item) miss++;
  });
  return { tot, missing: miss };
}

// What still points at an entry by name — "2 recipes", "3 meal days" — or "".
function usesOf(col, x) {
  const n = String(x.name || "")
    .trim()
    .toLowerCase();
  if (!n) return "";
  if (col === "ingredients") {
    const k = P.state.recipes.filter((rec) =>
      (rec.ingredients || []).some((r) => r && ingByName(typeof r === "string" ? r : r.item) === x),
    ).length;
    return k ? P.plural(k, "recipe") : "";
  }
  if (col === "recipes") {
    const k = [...P.state.meal_plan, ...P.state.meal_log].filter((d) =>
      (d.meals || []).some((m) => String(m.recipe || "").trim().toLowerCase() === n),
    ).length;
    return k ? P.plural(k, "meal day") : "";
  }
  return "";
}

// Renames propagate to every reference stored by name.
function propagateRename(kind, oldName, newName) {
  const old = String(oldName || "")
    .trim()
    .toLowerCase();
  const next = String(newName || "").trim();
  if (!old || !next || old === next.toLowerCase()) return;
  const hit = (v) => String(v || "").trim().toLowerCase() === old;
  if (kind === "ingredients") {
    P.state.recipes.forEach((rec) => {
      let touched = false;
      (rec.ingredients || []).forEach((r, i, rows) => {
        if (typeof r === "string") {
          if (hit(r)) {
            rows[i] = next;
            touched = true;
          }
        } else if (r && hit(r.item)) {
          r.item = next;
          touched = true;
        }
      });
      if (touched) rec.updated = P.today();
    });
  } else {
    [...P.state.meal_plan, ...P.state.meal_log].forEach((day) => {
      let touched = false;
      (day.meals || []).forEach((m) => {
        if (m && hit(m.recipe)) {
          m.recipe = next;
          touched = true;
        }
      });
      if (touched) day.updated = P.today();
    });
  }
}

// Downscale an uploaded photo to ≤1000 px JPEG so localStorage stays lean.
function downscaleImage(file, cb) {
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const max = 1000;
      const sc = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * sc);
      c.height = Math.round(im.height * sc);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      cb(c.toDataURL("image/jpeg", 0.82));
    };
    im.src = r.result;
  };
  r.readAsDataURL(file);
}

// ---------- state upgrade (called by Prism on load and Restore a backup) ----------
function canon(list, v) {
  const s = String(v ?? "").trim();
  return list.find((c) => c.toLowerCase() === s.toLowerCase()) || s;
}
function splitTextAmount(r) {
  const raw = String(r.amount ?? "").trim();
  if (raw === "" || isFinite(Number(raw.replace(",", ".")))) {
    if (raw !== "") r.amount = Number(raw.replace(",", "."));
    return;
  }
  let metric = [...raw.matchAll(/(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)/g)].find((m) => normUnit(m[2]));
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
function upgradeState(s) {
  const catNames = (s.settings.categories || []).map((o) => o.name);
  const cuisineNames = (s.settings.cuisines || []).map((o) => o.name);
  for (const it of s.ingredients) {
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
      const a = parseFloat(it.amount);
      const p = parseFloat(it.price);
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
      it.nutrition.micro = microEntries(it.nutrition);
    }
    if (it.category) it.category = canon(catNames, it.category);
  }
  for (const rec of s.recipes) {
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
  for (const d of [...s.meal_plan, ...s.meal_log]) {
    if (!d.date && d.name) d.date = d.name;
    if (!d.name) d.name = d.date || "";
    d.meals = (Array.isArray(d.meals) ? d.meals : []).map((m) => ({
      slot: String((m && m.slot) || ""),
      recipe: String((m && m.recipe) || ""),
      servings: m && m.servings !== undefined && m.servings !== null ? m.servings : "",
      note: String((m && m.note) || ""),
    }));
  }
  return s;
}
