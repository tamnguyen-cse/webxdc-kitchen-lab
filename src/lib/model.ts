/* Domain types, storage persistence, migrations, pricing and reference helpers. */

import { UNIT_SCALE, UNIT_TO_BASE, normIngUnit, normUnit, plural, today } from "@/lib/units";

export const STORAGE_KEY = "kitchen-lab-v1";
/** The data shape this build writes. Data marked with a higher one is refused, never converted. */
export const DATA_VERSION = 2;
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
  deleted?: string;
};

/** Holds `ingredient_id`, or free text in `item` when no ingredient matches; never both. */
export type RecipeIngredient = {
  ingredient_id?: string;
  item?: string;
  amount: number | "";
  unit: string;
  note: string;
  group?: string;
};

export type Experiment = {
  id: string;
  recipe_id: string;
  date: string;
  status: string;
  note: string;
  img?: string;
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
  tags: string[];
  favorite?: boolean;
  created: string;
  updated: string;
  archived?: string;
  deleted?: string;
};

/** Holds `recipe_id`, or free text in `title` when no recipe matches; never both. */
export type MealEntry = {
  slot: string;
  recipe_id?: string;
  title?: string;
  servings: number | "";
  note: string;
};

export type MealDay = {
  id: string;
  date: string;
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
  version: typeof DATA_VERSION;
  ingredients: Ingredient[];
  recipes: Recipe[];
  experiments: Experiment[];
  meal_plan: MealDay[];
  meal_log: MealDay[];
  settings: AppSettings;
};

export type CollectionKey = "ingredients" | "recipes" | "experiments" | MealCollectionKey;
export type MealCollectionKey = "meal_plan" | "meal_log";
export type OptionKind = "cuisines" | "categories";

const ID_PFX: Record<CollectionKey, string> = {
  ingredients: "ing-",
  recipes: "rec-",
  experiments: "exp-",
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

/** Every entry the user can still see: active and archived, without the soft-deleted. */
export function present<T extends { deleted?: string }>(items: readonly T[]): T[] {
  return items.filter((x) => !x.deleted);
}

/** Active entries: neither archived nor soft-deleted. */
export function live<T extends { archived?: string; deleted?: string }>(items: readonly T[]): T[] {
  return items.filter((x) => !x.archived && !x.deleted);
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
    version: DATA_VERSION,
    ingredients: [],
    recipes: [],
    experiments: [],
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

type RawRow = Omit<RecipeIngredient, "amount"> & { amount: unknown };

/** Read an amount as a number, with a decimal point or comma; `""` when it is not one. */
export function parseAmount(raw: unknown): number | "" {
  const text = String(raw ?? "").trim();
  const n = Number(text.replace(",", "."));
  return text !== "" && Number.isFinite(n) ? n : "";
}

function splitTextAmount(r: RawRow): RecipeIngredient {
  const raw = String(r.amount ?? "").trim();
  const plain = parseAmount(raw);
  if (raw === "" || plain !== "") return { ...r, amount: plain };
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
  return {
    ...r,
    amount: metric ? parseAmount(metric[1]) : "",
    unit: metric ? normUnit(metric[2]) : r.unit,
    note: rest ? (r.note ? `${rest} · ${r.note}` : rest) : r.note,
  };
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
  if (o.deleted) out.deleted = String(o.deleted);
  return out;
}

function upgradeRecipeIngredient(raw: unknown): RecipeIngredient {
  if (typeof raw === "string") return { item: raw, amount: "", unit: "", note: "" };
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const base: RawRow = {
    ...(o.ingredient_id
      ? { ingredient_id: String(o.ingredient_id) }
      : { item: String(o.item ?? "") }),
    amount: o.amount,
    unit: o.unit !== undefined ? normUnit(o.unit) : "",
    note: String(o.note ?? ""),
  };
  const group = o.group != null ? String(o.group).trim() : "";
  if (group) base.group = group;
  return splitTextAmount(base);
}

function upgradeExperiment(raw: unknown, id: string, recipeId: string): Experiment {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const resultStr = String(o.result ?? "");
  const lessonStr = String(o.lesson ?? "");
  const fallbackStatus = (EXP_STATUSES as readonly string[]).includes(resultStr)
    ? resultStr
    : "New";
  const fallbackNote = [resultStr, lessonStr].filter(Boolean).join(" — ");
  const out: Experiment = {
    id,
    recipe_id: recipeId,
    date: String(o.date || today()),
    status: String(o.status || fallbackStatus),
    note: String(o.note ?? fallbackNote),
  };
  if (o.img) out.img = String(o.img);
  return out;
}

/**
 * Collect v2 experiments plus the ones v1 kept inside each recipe. The ids of moved ones derive
 * from the recipe and position, because every device migrates on its own: random ids would sync
 * as one duplicate per device.
 */
function upgradeExperiments(o: Record<string, unknown>, recipes: readonly Recipe[]): Experiment[] {
  const out = (Array.isArray(o.experiments) ? o.experiments : []).filter(Boolean).map((e) => {
    const raw = e as Record<string, unknown>;
    return upgradeExperiment(
      raw,
      String(raw.id || nextId("experiments")),
      String(raw.recipe_id ?? ""),
    );
  });
  const seen = new Set(out.map((e) => e.id));
  recipes.forEach((rec, i) => {
    const raw = (o.recipes as (Record<string, unknown> | null)[])[i];
    const log = Array.isArray(raw?.experiment_log) ? raw.experiment_log.filter(Boolean) : [];
    log.forEach((entry, n) => {
      const id = `exp-${rec.id}-${n + 1}`;
      if (!seen.has(id)) out.push(upgradeExperiment(entry, id, rec.id));
    });
  });
  return out;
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
    tags: Array.isArray(o.tags) ? o.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    created: String(o.created || today()),
    updated: String(o.updated || o.created || today()),
  };
  if (o.favorite) out.favorite = true;
  if (o.archived) out.archived = String(o.archived);
  if (o.deleted) out.deleted = String(o.deleted);
  return out;
}

function upgradeMealDay(raw: unknown, col: MealCollectionKey): MealDay {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const date = String(o.date || o.name || today());
  const meals: MealEntry[] = Array.isArray(o.meals)
    ? o.meals.map((m) => {
        const mo = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
        const rawServ = mo.servings;
        const parsedServ = parseFloat(String(rawServ ?? ""));
        const title = String(mo.title ?? mo.recipe ?? "").trim();
        return {
          slot: String(mo.slot ?? ""),
          ...(mo.recipe_id ? { recipe_id: String(mo.recipe_id) } : title ? { title } : {}),
          servings:
            rawServ !== "" && rawServ != null && Number.isFinite(parsedServ) ? parsedServ : "",
          note: String(mo.note ?? ""),
        };
      })
    : [];
  const out: MealDay = {
    id: String(o.id || nextId(col)),
    date,
    meals,
    created: String(o.created || today()),
    updated: String(o.updated || o.created || today()),
  };
  if (o.archived) out.archived = String(o.archived);
  return out;
}

/**
 * Upgrade any legacy or fresh state object into a valid `AppState`. It decides by the shape of
 * each record, not by `version`: Snaptic merges record by record, so v1 and v2 can be mixed.
 *
 * @throws Error when the data was written by a newer version of the app.
 */
export function upgrade(raw: unknown): AppState {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof o.version === "number" && o.version > DATA_VERSION) {
    throw new Error("This data was saved by a newer version of Kitchen Lab. Update the app first.");
  }
  const rawSettings =
    o.settings && typeof o.settings === "object" ? (o.settings as Record<string, unknown>) : {};
  const settings: AppSettings = {
    cuisines: normalizeOptions(rawSettings.cuisines, DEFAULT_CUISINES),
    categories: normalizeOptions(rawSettings.categories, DEFAULT_CATS),
  };
  const catNames = settings.categories.map((x) => x.name);
  const cuisineNames = settings.cuisines.map((x) => x.name);
  const recipes = Array.isArray(o.recipes)
    ? o.recipes.map((x) => upgradeRecipe(x, cuisineNames))
    : [];
  const mealDays = (col: MealCollectionKey) => {
    const days = o[col];
    return Array.isArray(days) ? days.map((x) => upgradeMealDay(x, col)) : [];
  };
  const out: AppState = {
    version: DATA_VERSION,
    ingredients: Array.isArray(o.ingredients)
      ? o.ingredients.map((x) => upgradeIngredient(x, catNames))
      : [],
    recipes,
    experiments: upgradeExperiments(o, recipes),
    meal_plan: mealDays("meal_plan"),
    meal_log: mealDays("meal_log"),
    settings,
  };
  linkNames(out);
  return out;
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

const nameKey = (name: unknown) =>
  String(name ?? "")
    .trim()
    .toLowerCase();

/**
 * Entries a typed name can mean, ignoring case: the active ones, or the archived ones when no
 * active entry matches. Names may repeat, so this can return several.
 */
export function matchesByName<T extends { name: string; archived?: string; deleted?: string }>(
  items: readonly T[],
  name: string,
): T[] {
  const key = nameKey(name);
  if (!key) return [];
  const hits = present(items).filter((x) => nameKey(x.name) === key);
  const active = live(hits);
  return active.length ? active : hits;
}

/** The first visible entry per name, as v1 resolved a name. */
function firstByName<T extends { name: string; deleted?: string }>(items: readonly T[]) {
  const out = new Map<string, T>();
  for (const x of present(items)) {
    const key = nameKey(x.name);
    if (key && !out.has(key)) out.set(key, x);
  }
  return out;
}

/**
 * Link free text to the entry with that name, in place, and give each linked meal its servings.
 * Runs on load and after every change, so text typed before its ingredient or recipe existed
 * links as soon as it does. A blank serving means the whole recipe; storing the number keeps a
 * logged meal unchanged when the recipe is scaled later.
 */
export function linkNames(data: AppState): void {
  const ingredients = firstByName(data.ingredients);
  for (const row of data.recipes.flatMap((r) => r.ingredients)) {
    const hit = row.ingredient_id ? undefined : ingredients.get(nameKey(row.item));
    if (!hit) continue;
    row.ingredient_id = hit.id;
    delete row.item;
  }
  const recipes = firstByName(data.recipes);
  for (const meal of [...data.meal_plan, ...data.meal_log].flatMap((d) => d.meals)) {
    const hit = meal.recipe_id ? undefined : recipes.get(nameKey(meal.title));
    if (hit) {
      meal.recipe_id = hit.id;
      delete meal.title;
    }
    if (meal.servings === "") meal.servings = recipeOf(data, meal)?.servings ?? "";
  }
}

/** The ingredient a row links to, soft-deleted ones included. */
export function ingredientOf(data: AppState, row: RecipeIngredient): Ingredient | undefined {
  return row.ingredient_id ? data.ingredients.find((x) => x.id === row.ingredient_id) : undefined;
}

/** The recipe a meal links to, soft-deleted ones included. */
export function recipeOf(data: AppState, meal: MealEntry): Recipe | undefined {
  return meal.recipe_id ? data.recipes.find((x) => x.id === meal.recipe_id) : undefined;
}

export function rowName(data: AppState, row: RecipeIngredient): string {
  if (!row.ingredient_id) return row.item ?? "";
  return ingredientOf(data, row)?.name || "Missing ingredient";
}

/** What a meal is called, or `""` for one with only a slot or a note. */
export function mealName(data: AppState, meal: MealEntry): string {
  if (!meal.recipe_id) return meal.title ?? "";
  return recipeOf(data, meal)?.name || "Missing recipe";
}

/** A recipe's experiments, oldest first. */
export function experimentsOf(data: AppState, recipeId: string): Experiment[] {
  return data.experiments
    .filter((e) => e.recipe_id === recipeId)
    .toSorted((a, b) => a.date.localeCompare(b.date));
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
    const ing = ingredientOf(data, it);
    const sp = stdPrice(ing);
    const a = parseFloat(String(it.amount ?? "")) || 0;
    const ru = normUnit(it.unit) || normUnit(ing?.unit);
    const iu = normUnit(ing?.unit);
    if (sp != null && a > 0 && ru && iu && UNIT_TO_BASE[ru] === UNIT_TO_BASE[iu]) {
      tot += a * UNIT_SCALE[ru] * sp;
    } else if (it.ingredient_id || it.item) {
      missing++;
    }
  }
  return { tot, missing };
}

/** Describe what still links to an entry ("2 recipes", "3 meal days") or "". */
export function usesOf(data: AppState, col: "ingredients" | "recipes", id: string): string {
  if (col === "ingredients") {
    const k = present(data.recipes).filter((rec) =>
      rec.ingredients.some((r) => r.ingredient_id === id),
    ).length;
    return k ? plural(k, "recipe") : "";
  }
  const k = [...data.meal_plan, ...data.meal_log].filter((d) =>
    d.meals.some((m) => m.recipe_id === id),
  ).length;
  return k ? plural(k, "meal day") : "";
}

/** The active day already on `date`, other than `exceptId`: each list holds one per date. */
export function dayOn(
  data: AppState,
  col: MealCollectionKey,
  date: string,
  exceptId?: string,
): MealDay | undefined {
  return data[col].find((d) => d.date === date && !d.archived && d.id !== exceptId);
}
