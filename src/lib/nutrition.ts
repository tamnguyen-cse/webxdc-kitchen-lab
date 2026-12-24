/* Macro and micro nutrition calculations for ingredients, recipes and meal days. */

import {
  type AppState,
  type Ingredient,
  type MealEntry,
  type MicroEntry,
  type Nutrition,
  type RecipeIngredient,
  ingredientOf,
  recipeOf,
} from "@/lib/model";
import { UNIT_SCALE, UNIT_TO_BASE, fmtNum, normUnit, toNum } from "@/lib/units";

export const NUTR_PER = 100;

export type Macros = {
  protein: number;
  carb: number;
  fat: number;
  kcal: number;
};

export type RecipeNutrition = Macros & {
  micro: { name: string; unit: string; amount: number }[];
  raw: string[];
  missing: number;
  known: boolean;
};

export type MealDayNutrition = Macros & {
  missing: number;
  known: boolean;
};

export function nutrBasisLabel(unit: unknown): string {
  const n = normUnit(unit);
  const b = n ? UNIT_TO_BASE[n] : "";
  return b === "pcs" ? "per 1 pcs" : b === "l" ? "per 100 ml" : "per 100 g";
}

export function kcalOf(n: {
  protein: number | string;
  carb: number | string;
  fat: number | string;
}): number {
  return toNum(n.protein) * 4 + toNum(n.carb) * 4 + toNum(n.fat) * 9;
}

export function fmtMacros(
  n: { protein: number | string; carb: number | string; fat: number | string },
  factor = 1,
): string {
  return (
    `Protein ${fmtNum(toNum(n.protein) * factor)} g · ` +
    `Carbs ${fmtNum(toNum(n.carb) * factor)} g · ` +
    `Fat ${fmtNum(toNum(n.fat) * factor)} g`
  );
}

export function fmtNutrLine(n: Macros, factor = 1): string {
  return `${fmtMacros(n, factor)} · ≈ ${Math.round(n.kcal * factor)} kcal`;
}

export function hasNutrition(n: Nutrition | undefined): boolean {
  if (!n) return false;
  return (
    toNum(n.protein) > 0 ||
    toNum(n.carb) > 0 ||
    toNum(n.fat) > 0 ||
    n.micro.some((m) => m.name || toNum(m.amount) > 0)
  );
}

function rowNutrition(
  row: RecipeIngredient,
  ing: Ingredient | undefined,
): {
  protein: number;
  carb: number;
  fat: number;
  micro: { name: string; unit: string; amount: number }[];
  raw: string[];
} | null {
  if (!ing || !hasNutrition(ing.nutrition)) return null;
  const a = parseFloat(String(row.amount ?? ""));
  if (!(a > 0)) return null;
  const ru = normUnit(row.unit) || normUnit(ing.unit);
  const iu = normUnit(ing.unit);
  const fam = iu ? UNIT_TO_BASE[iu] : "kg";
  if (!ru || UNIT_TO_BASE[ru] !== fam) return null;
  const k = fam === "pcs" ? a : (a * UNIT_SCALE[ru] * 1000) / NUTR_PER;
  const entries: MicroEntry[] = ing.nutrition.micro;
  return {
    protein: k * toNum(ing.nutrition.protein),
    carb: k * toNum(ing.nutrition.carb),
    fat: k * toNum(ing.nutrition.fat),
    micro: entries
      .filter((m): m is MicroEntry & { amount: number } => Boolean(m.name && m.amount !== ""))
      .map((m) => ({ name: m.name, unit: m.unit, amount: m.amount * k })),
    raw: entries.filter((m) => !m.name || m.amount === "").map((m) => m.name || "(no name)"),
  };
}

export function recipeNutrition(
  data: AppState,
  rows: readonly RecipeIngredient[],
): RecipeNutrition {
  const out: RecipeNutrition = {
    protein: 0,
    carb: 0,
    fat: 0,
    kcal: 0,
    micro: [],
    raw: [],
    missing: 0,
    known: false,
  };
  const sums = new Map<string, { name: string; unit: string; amount: number }>();
  for (const r of rows) {
    const c = rowNutrition(r, ingredientOf(data, r));
    if (!c) {
      if (r.ingredient_id || r.item) out.missing++;
      continue;
    }
    out.known = true;
    out.protein += c.protein;
    out.carb += c.carb;
    out.fat += c.fat;
    out.raw.push(...c.raw);
    for (const m of c.micro) {
      const key = `${m.name.toLowerCase()}\u0000${m.unit.toLowerCase()}`;
      const cur = sums.get(key);
      if (cur) cur.amount += m.amount;
      else sums.set(key, { name: m.name, unit: m.unit, amount: m.amount });
    }
  }
  out.micro = [...sums.values()].toSorted((a, b) => a.name.localeCompare(b.name));
  out.kcal = kcalOf(out);
  return out;
}

export function mealEntryNutrition(data: AppState, m: MealEntry): Macros | null {
  const rec = recipeOf(data, m);
  if (!rec) return null;
  const nn = recipeNutrition(data, rec.ingredients);
  if (!nn.known) return null;
  const rs = rec.servings > 0 ? rec.servings : 1;
  const es = m.servings === "" ? rs : m.servings;
  const f = (Number.isFinite(es) && es > 0 ? es : rs) / rs;
  return { protein: nn.protein * f, carb: nn.carb * f, fat: nn.fat * f, kcal: nn.kcal * f };
}

export function mealDayNutrition(data: AppState, meals: readonly MealEntry[]): MealDayNutrition {
  const out: MealDayNutrition = {
    protein: 0,
    carb: 0,
    fat: 0,
    kcal: 0,
    missing: 0,
    known: false,
  };
  for (const m of meals) {
    const e = mealEntryNutrition(data, m);
    if (!e) {
      if (m.recipe_id || m.title) out.missing++;
      continue;
    }
    out.known = true;
    out.protein += e.protein;
    out.carb += e.carb;
    out.fat += e.fat;
    out.kcal += e.kcal;
  }
  return out;
}

/** ISO date of the Monday starting the week of `dateStr`. */
export function weekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
