/* Domain types, storage persistence, migrations, pricing and reference helpers. */

import { UNIT_SCALE, UNIT_TO_BASE, normIngUnit, normUnit, plural, today } from "@/lib/units";

export const STORAGE_KEY = "kitchen-lab-v1";
export const THEME_KEY = "kitchen-lab-theme";
export const APP_KEYS = [STORAGE_KEY, THEME_KEY] as const;

export const COLOURS = [
  "gray",
  "brown",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
  "pink",
  "red",
] as const;
export type Colour = (typeof COLOURS)[number];

const HASH_COLORS: readonly Colour[] = COLOURS.filter((c) => c !== "cyan");

export const DEFAULT_CATS = [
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
] as const;

export const DEFAULT_CUISINES = [
  "Vietnamese",
  "Italian",
  "Japanese",
  "Chinese",
  "Korean",
  "Finnish",
  "Other",
] as const;

export const EXP_STATUSES = ["New", "Testing", "Good", "Proficient"] as const;
export type ExpStatus = (typeof EXP_STATUSES)[number];

export const STATUS_COLORS: Record<string, Colour> = {
  New: "gray",
  Testing: "yellow",
  Good: "green",
  Proficient: "blue",
};

export const MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;

export type MicroEntry = {
  name: string;
  amount: number | "";
  unit: string;
};

export type Nutrition = {
  protein: number | string;
  carb: number | string;
  fat: number | string;
  micro: MicroEntry[];
};

export type Ingredient = {
  id: string;
  name: string;
  category: string;
  unit: string;
  std_price: number | "";
  nutrition: Nutrition;
  notes: string;
  tags: string[];
  created: string;
  updated: string;
  archived?: string;
};

export type RecipeIngredient = {
  item: string;
  amount: number | string;
  unit: string;
  note: string;
  group?: string;
};

export type ExperimentEntry = {
  date: string;
  status: string;
  note: string;
  img: string;
};

export type Recipe = {
  id: string;
  name: string;
  cuisine: string;
  servings: number;
  time: { prep_min: number; cook_min: number };
  reference: string;
  notes: string;
  ingredients: RecipeIngredient[];
  steps: string[];
  experiment_log: ExperimentEntry[];
  tags: string[];
  favorite?: boolean;
  created: string;
  updated: string;
  archived?: string;
};

export type MealEntry = {
  slot: string;
  recipe: string;
  servings: number | "";
  note: string;
};

export type MealDay = {
  id: string;
  date: string;
  name: string;
  meals: MealEntry[];
  created: string;
  updated: string;
  archived?: string;
};

export type OptionItem = {
  name: string;
  color: Colour;
};

export type AppSettings = {
  cuisines: OptionItem[];
  categories: OptionItem[];
};

export type AppState = {
  ingredients: Ingredient[];
  recipes: Recipe[];
  meal_plan: MealDay[];
  meal_log: MealDay[];
  settings: AppSettings;
};

export type CollectionKey = "ingredients" | "recipes" | "meal_plan" | "meal_log";
export type MealCollectionKey = "meal_plan" | "meal_log";
export type OptionKind = "cuisines" | "categories";

const ID_PFX: Record<CollectionKey, string> = {
  ingredients: "ing-",
  recipes: "rec-",
  meal_plan: "pl-",
  meal_log: "lg-",
};

export function hashColor(text: string): Colour {
  const s = String(text);
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1_000_003;
  return HASH_COLORS[h % HASH_COLORS.length] ?? "gray";
}

export function isColour(v: unknown): v is Colour {
  return typeof v === "string" && (COLOURS as readonly string[]).includes(v);
}

export function nextId(col: CollectionKey): string {
  return `${ID_PFX[col]}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export function blankNutrition(): Nutrition {
  return { protein: "", carb: "", fat: "", micro: [] };
}

export function live<T extends { archived?: string }>(items: readonly T[]): T[] {
  return items.filter((x) => !x.archived);
}

export function optNames(data: AppState, kind: OptionKind): string[] {
  return data.settings[kind].map((o) => o.name);
}

export function optColor(data: AppState, kind: OptionKind, name: string): Colour {
  const n = String(name || "").toLowerCase();
  const found = data.settings[kind].find((x) => x.name.toLowerCase() === n);
  return found ? found.color : hashColor(name);
}

export function defaultSettings(): AppSettings {
  return {
    cuisines: DEFAULT_CUISINES.map((name) => ({ name, color: hashColor(name) })),
    categories: DEFAULT_CATS.map((name) => ({ name, color: hashColor(name) })),
  };
}

export function emptyState(): AppState {
  return {
    ingredients: [],
    recipes: [],
    meal_plan: [],
    meal_log: [],
    settings: defaultSettings(),
  };
}

/** Check whether an unknown parsed JSON value looks like a Kitchen Lab backup. */
export function isData(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return (
    Array.isArray(o.recipes) ||
    Array.isArray(o.ingredients) ||
    Array.isArray(o.meal_plan) ||
    Array.isArray(o.meal_log)
  );
}

function parseMicroText(s: string): { name: string; val: number; unit: string } | null {
  const m = s.trim().match(/^(.+?)\s*[:\-–—]?\s+(\d+(?:[.,]\d+)?)\s*([A-Za-z\u00b5\u03bc%/°]*)$/);
  if (!m) return null;
  const val = parseFloat(m[2].replace(",", "."));
  return Number.isFinite(val) ? { name: m[1].trim(), val, unit: (m[3] || "").trim() } : null;
}

export function parseMicroList(raw: unknown): MicroEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: MicroEntry[] = [];
  for (const m of raw) {
    if (m && typeof m === "object") {
      const o = m as Record<string, unknown>;
      const a = parseFloat(String(o.amount ?? ""));
      const entry: MicroEntry = {
        name: String(o.name ?? "").trim(),
        amount: o.amount === "" || o.amount == null || !Number.isFinite(a) || a < 0 ? "" : a,
        unit: String(o.unit ?? "").trim(),
      };
      if (entry.name || entry.amount !== "") out.push(entry);
    } else {
      const text = String(m ?? "").trim();
      const parsed = parseMicroText(text);
      const entry: MicroEntry = parsed
        ? { name: parsed.name, amount: parsed.val, unit: parsed.unit }
        : { name: text, amount: "", unit: "" };
      if (entry.name || entry.amount !== "") out.push(entry);
    }
  }
  return out;
}

function canon(list: readonly string[], v: unknown): string {
  const s = String(v ?? "").trim();
  return list.find((c) => c.toLowerCase() === s.toLowerCase()) ?? s;
}

function splitTextAmount(r: RecipeIngredient): RecipeIngredient {
  const raw = String(r.amount ?? "").trim();
  if (raw === "" || Number.isFinite(Number(raw.replace(",", ".")))) {
    return raw !== "" ? { ...r, amount: Number(raw.replace(",", ".")) } : r;
  }
  const found = [...raw.matchAll(/(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)/g)].find((m) => normUnit(m[2]));
  let metric: [string, string, string] | undefined = found
    ? [found[0], found[1], found[2]]
    : undefined;
  if (!metric && normUnit(r.unit)) {
    const n = raw.match(/(\d+(?:[.,]\d+)?)(?![\d.,]*\s*[a-zA-Z])/);
    if (n) metric = [n[0], n[1], r.unit];
  }
  const rest = metric
    ? raw
        .replace(metric[0], "")
        .replace(/\(\s*\)/g, "")
        .replace(/\s+/g, " ")
        .trim()
    : raw;
  const next: RecipeIngredient = {
    ...r,
    amount: metric ? Number(metric[1].replace(",", ".")) : "",
    unit: metric ? normUnit(metric[2]) : r.unit,
    note: rest ? (r.note ? `${rest} · ${r.note}` : rest) : r.note,
  };
  return next;
}

function normalizeOptions(raw: unknown, defaults: readonly string[]): OptionItem[] {
  if (!Array.isArray(raw)) {
    return defaults.map((name) => ({ name, color: hashColor(name) }));
  }
  const out: OptionItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const name =
      typeof entry === "string"
        ? entry.trim()
        : entry && typeof entry === "object"
          ? String((entry as Record<string, unknown>).name ?? "").trim()
          : "";
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const rawColor =
      entry && typeof entry === "object" ? (entry as Record<string, unknown>).color : undefined;
    out.push({ name, color: isColour(rawColor) ? rawColor : hashColor(name) });
  }
  return out;
}

function upgradeLegacyPrice(
  o: Record<string, unknown>,
  unit: string,
): { std_price: number | ""; unit: string } {
  let amountVal: number | "" =
    o.amount !== undefined && o.amount !== "" ? parseFloat(String(o.amount)) : "";
  let resolvedUnit = unit;
  if (o.quantity != null && (o.amount === undefined || o.amount === "")) {
    const m = String(o.quantity)
      .trim()
      .match(/^([\d.,]+)\s*(.*)$/);
    const parsedAmt = m ? parseFloat(m[1].replace(",", ".")) : NaN;
    amountVal = Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt : "";
    if (!resolvedUnit) resolvedUnit = normUnit(m ? m[2] || "" : String(o.quantity));
  }
  const a = typeof amountVal === "number" ? amountVal : NaN;
  const p = parseFloat(String(o.price ?? ""));
  const u = normUnit(resolvedUnit);
  if (a > 0 && p > 0 && u) {
    return { std_price: Math.round((p / (a * UNIT_SCALE[u])) * 100) / 100, unit: u };
  }
  const sp = parseFloat(String(o.std_price ?? ""));
  return {
    std_price: Number.isFinite(sp) && sp > 0 ? Math.round(sp * 100) / 100 : "",
    unit: u,
  };
}

function upgradeIngredient(raw: unknown, catNames: readonly string[]): Ingredient {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  let unit: string = normUnit(o.unit);
  const hasLegacy = o.amount !== undefined || o.price !== undefined || o.quantity !== undefined;
  let std_price: number | "" = "";
  if (hasLegacy) {
    const legacy = upgradeLegacyPrice(o, unit);
    std_price = legacy.std_price;
    unit = legacy.unit;
  } else if (o.std_price !== undefined && o.std_price !== null && o.std_price !== "") {
    const sp = parseFloat(String(o.std_price));
    std_price = Number.isFinite(sp) && sp > 0 ? Math.round(sp * 100) / 100 : "";
  }
  const rawNutr =
    o.nutrition && typeof o.nutrition === "object"
      ? (o.nutrition as Record<string, unknown>)
      : null;
  const nutrition: Nutrition = rawNutr
    ? {
        protein:
          rawNutr.protein === undefined || rawNutr.protein === null
            ? ""
            : (rawNutr.protein as number | string),
        carb:
          rawNutr.carb === undefined || rawNutr.carb === null
            ? ""
            : (rawNutr.carb as number | string),
        fat:
          rawNutr.fat === undefined || rawNutr.fat === null ? "" : (rawNutr.fat as number | string),
        micro: parseMicroList(rawNutr.micro),
      }
    : blankNutrition();
  const out: Ingredient = {
    id: String(o.id || nextId("ingredients")),
    name: String(o.name ?? ""),
    category: o.category ? canon(catNames, o.category) : "",
    unit: normIngUnit(unit),
    std_price,
    nutrition,
    notes: String(o.notes ?? ""),
    tags: Array.isArray(o.tags) ? o.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    created: String(o.created || today()),
    updated: String(o.updated || o.created || today()),
  };
  if (o.archived) out.archived = String(o.archived);
  return out;
}

function upgradeRecipeIngredient(raw: unknown): RecipeIngredient {
  if (typeof raw === "string") return { item: raw, amount: "", unit: "", note: "" };
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const base: RecipeIngredient = {
    item: String(o.item ?? ""),
    amount: o.amount === undefined || o.amount === null ? "" : (o.amount as number | string),
    unit: o.unit !== undefined ? normUnit(o.unit) : "",
    note: String(o.note ?? ""),
  };
  const group = o.group != null ? String(o.group).trim() : "";
  if (group) base.group = group;
  return splitTextAmount(base);
}

function upgradeExperiment(raw: unknown): ExperimentEntry {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const resultStr = String(o.result ?? "");
  const lessonStr = String(o.lesson ?? "");
  const fallbackStatus = (EXP_STATUSES as readonly string[]).includes(resultStr)
    ? resultStr
    : "New";
  const fallbackNote = [resultStr, lessonStr].filter(Boolean).join(" — ");
  return {
    date: String(o.date || today()),
    status: String(o.status || fallbackStatus),
    note: String(o.note ?? fallbackNote),
    img: String(o.img ?? ""),
  };
}

function upgradeRecipe(raw: unknown, cuisineNames: readonly string[]): Recipe {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawTime = o.time && typeof o.time === "object" ? (o.time as Record<string, unknown>) : {};
  const prep = parseInt(String(rawTime.prep_min ?? 0), 10);
  const cook = parseInt(String(rawTime.cook_min ?? 0), 10);
  const serv = parseFloat(String(o.servings ?? 2));
  const out: Recipe = {
    id: String(o.id || nextId("recipes")),
    name: String(o.name ?? ""),
    cuisine: o.cuisine ? canon(cuisineNames, o.cuisine) : "",
    servings: Number.isFinite(serv) && serv > 0 ? serv : 1,
    time: {
      prep_min: Number.isFinite(prep) && prep >= 0 ? prep : 0,
      cook_min: Number.isFinite(cook) && cook >= 0 ? cook : 0,
    },
    reference: String(o.reference ?? ""),
    notes: String(o.notes ?? ""),
    ingredients: Array.isArray(o.ingredients)
      ? o.ingredients.filter(Boolean).map(upgradeRecipeIngredient)
      : [],
    steps: Array.isArray(o.steps) ? o.steps.map((s) => String(s ?? "")) : [],
    experiment_log: Array.isArray(o.experiment_log)
      ? o.experiment_log.filter(Boolean).map(upgradeExperiment)
      : [],
    tags: Array.isArray(o.tags) ? o.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    created: String(o.created || today()),
    updated: String(o.updated || o.created || today()),
  };
  if (o.favorite) out.favorite = true;
  if (o.archived) out.archived = String(o.archived);
  return out;
}

function upgradeMealDay(raw: unknown, col: MealCollectionKey): MealDay {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const date = String(o.date || o.name || today());
  const name = String(o.name || date);
  const meals: MealEntry[] = Array.isArray(o.meals)
    ? o.meals.map((m) => {
        const mo = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
        const rawServ = mo.servings;
        const parsedServ = parseFloat(String(rawServ ?? ""));
        return {
          slot: String(mo.slot ?? ""),
          recipe: String(mo.recipe ?? ""),
          servings:
            rawServ !== "" && rawServ != null && Number.isFinite(parsedServ) ? parsedServ : "",
          note: String(mo.note ?? ""),
        };
      })
    : [];
  const out: MealDay = {
    id: String(o.id || nextId(col)),
    date,
    name,
    meals,
    created: String(o.created || today()),
    updated: String(o.updated || o.created || today()),
  };
  if (o.archived) out.archived = String(o.archived);
  return out;
}

/** Upgrade any legacy or fresh state object into a valid `AppState`. */
export function upgrade(raw: unknown): AppState {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawSettings =
    o.settings && typeof o.settings === "object" ? (o.settings as Record<string, unknown>) : {};
  const settings: AppSettings = {
    cuisines: normalizeOptions(rawSettings.cuisines, DEFAULT_CUISINES),
    categories: normalizeOptions(rawSettings.categories, DEFAULT_CATS),
  };
  const catNames = settings.categories.map((x) => x.name);
  const cuisineNames = settings.cuisines.map((x) => x.name);
  return {
    ingredients: Array.isArray(o.ingredients)
      ? o.ingredients.map((x) => upgradeIngredient(x, catNames))
      : [],
    recipes: Array.isArray(o.recipes) ? o.recipes.map((x) => upgradeRecipe(x, cuisineNames)) : [],
    meal_plan: Array.isArray(o.meal_plan)
      ? o.meal_plan.map((x) => upgradeMealDay(x, "meal_plan"))
      : [],
    meal_log: Array.isArray(o.meal_log) ? o.meal_log.map((x) => upgradeMealDay(x, "meal_log")) : [],
    settings,
  };
}

export function loadState(storage: Storage, seed: unknown): AppState {
  const saved = storage.getItem(STORAGE_KEY);
  if (saved !== null) {
    const parsed: unknown = JSON.parse(saved);
    if (!isData(parsed)) {
      throw new Error("Stored data does not match Kitchen Lab's format");
    }
    return upgrade(parsed);
  }
  const initial = upgrade(seed ?? {});
  saveState(storage, initial);
  return initial;
}

export function saveState(storage: Storage, state: AppState): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ---------- pricing & references ----------

export function ingByName(data: AppState, name: string): Ingredient | undefined {
  const n = String(name || "")
    .trim()
    .toLowerCase();
  return n ? data.ingredients.find((x) => String(x.name || "").toLowerCase() === n) : undefined;
}

export function recipeByName(data: AppState, name: string): Recipe | undefined {
  const n = String(name || "")
    .trim()
    .toLowerCase();
  return n ? data.recipes.find((x) => String(x.name || "").toLowerCase() === n) : undefined;
}

export type IngredientGroup = {
  name: string;
  rows: { r: RecipeIngredient; i: number }[];
};

export function ingGroups(rows: readonly RecipeIngredient[]): IngredientGroup[] {
  const out: IngredientGroup[] = [{ name: "", rows: [] }];
  rows.forEach((r, i) => {
    const name = String(r.group || "").trim();
    let g = out.find((o) => o.name === name);
    if (!g) {
      g = { name, rows: [] };
      out.push(g);
    }
    g.rows.push({ r, i });
  });
  return out.filter((g) => g.rows.length > 0);
}

export function stdPrice(ing: Ingredient | undefined): number | null {
  if (!ing) return null;
  const sp = parseFloat(String(ing.std_price ?? ""));
  const u = normUnit(ing.unit);
  if (!(sp > 0) || !u) return null;
  return sp;
}

export function recipeTotals(
  data: AppState,
  rows: readonly RecipeIngredient[],
): { tot: number; missing: number } {
  let tot = 0;
  let missing = 0;
  for (const it of rows) {
    const ing = ingByName(data, it.item);
    const sp = stdPrice(ing);
    const a = parseFloat(String(it.amount ?? "")) || 0;
    const ru = normUnit(it.unit) || normUnit(ing?.unit);
    const iu = normUnit(ing?.unit);
    if (sp != null && a > 0 && ru && iu && UNIT_TO_BASE[ru] === UNIT_TO_BASE[iu]) {
      tot += a * UNIT_SCALE[ru] * sp;
    } else if (it.item) {
      missing++;
    }
  }
  return { tot, missing };
}

/** Describe what still points at an entry by name ("2 recipes", "3 meal days") or "". */
export function usesOf(data: AppState, col: CollectionKey, item: { name: string }): string {
  const n = String(item.name || "")
    .trim()
    .toLowerCase();
  if (!n) return "";
  if (col === "ingredients") {
    const k = data.recipes.filter((rec) =>
      rec.ingredients.some(
        (r) =>
          String(r.item || "")
            .trim()
            .toLowerCase() === n,
      ),
    ).length;
    return k ? plural(k, "recipe") : "";
  }
  if (col === "recipes") {
    const k = [...data.meal_plan, ...data.meal_log].filter((d) =>
      d.meals.some(
        (m) =>
          String(m.recipe || "")
            .trim()
            .toLowerCase() === n,
      ),
    ).length;
    return k ? plural(k, "meal day") : "";
  }
  return "";
}

/** Propagate a rename to every reference stored by name inside `draft`. */
export function propagateRename(
  draft: AppState,
  kind: "ingredients" | "recipes",
  oldName: string,
  newName: string,
): void {
  const old = String(oldName || "")
    .trim()
    .toLowerCase();
  const next = String(newName || "").trim();
  if (!old || !next || old === next.toLowerCase()) return;
  const hit = (v: string) =>
    String(v || "")
      .trim()
      .toLowerCase() === old;
  if (kind === "ingredients") {
    for (const rec of draft.recipes) {
      let touched = false;
      for (const r of rec.ingredients) {
        if (hit(r.item)) {
          r.item = next;
          touched = true;
        }
      }
      if (touched) rec.updated = today();
    }
  } else {
    for (const day of [...draft.meal_plan, ...draft.meal_log]) {
      let touched = false;
      for (const m of day.meals) {
        if (hit(m.recipe)) {
          m.recipe = next;
          touched = true;
        }
      }
      if (touched) day.updated = today();
    }
  }
}

/** Downscale an uploaded photo to ≤1000 px JPEG so localStorage stays lean. */
export function downscaleImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", () => reject(new Error("Could not read the image file.")));
    reader.addEventListener("load", () => {
      const img = new Image();
      img.addEventListener("error", () =>
        reject(new Error("The selected file is not a supported image.")),
      );
      img.addEventListener("load", () => {
        const max = 1000;
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * sc);
        canvas.height = Math.round(img.height * sc);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable to resize image."));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      });
      img.src = String(reader.result);
    });
    reader.readAsDataURL(file);
  });
}
