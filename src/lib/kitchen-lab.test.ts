import { describe, expect, it } from "vitest";

import {
  computeAnalytics,
  defaultCalendarMonth,
  defaultRangeFor,
  lastDayIn,
  mealHistoryDays,
  shiftMonth,
} from "@/lib/analytics";
import {
  type AppState,
  STORAGE_KEY,
  emptyState,
  ingGroups,
  isData,
  loadState,
  propagateRename,
  recipeTotals,
  stdPrice,
  upgrade,
  usesOf,
} from "@/lib/model";
import { kcalOf, mealDayNutrition, nutrBasisLabel, recipeNutrition } from "@/lib/nutrition";
import { amountIn, fmtQty, normIngUnit, normUnit, stdPriceUnitLabel } from "@/lib/units";

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

describe("units and conversion", () => {
  it("normalizes metric, volume and piece aliases", () => {
    expect(normUnit("Grams")).toBe("g");
    expect(normUnit("kilogram")).toBe("kg");
    expect(normUnit("millilitres")).toBe("ml");
    expect(normUnit("Tablespoons")).toBe("tbsp");
    expect(normUnit("tsp")).toBe("tsp");
    expect(normUnit("pieces")).toBe("pcs");
    expect(normUnit("pinch")).toBe("");
    expect(normIngUnit("g")).toBe("kg");
    expect(normIngUnit("tbsp")).toBe("l");
    expect(normIngUnit("pcs")).toBe("pcs");
    expect(stdPriceUnitLabel("g")).toBe("EUR / kg");
    expect(stdPriceUnitLabel("")).toBe("select a unit");
  });

  it("converts amounts within the same unit family", () => {
    expect(amountIn(500, "g", "kg")).toBeCloseTo(0.5);
    expect(amountIn(2, "tbsp", "ml")).toBeCloseTo(30);
    expect(amountIn(1, "tbsp", "tsp")).toBeCloseTo(3);
    expect(fmtQty(125.6)).toBe("126");
    expect(fmtQty(12.34)).toBe("12.3");
    expect(fmtQty(1.234)).toBe("1.23");
  });
});

describe("migrations and storage", () => {
  it("upgrades legacy ingredient prices, text amounts and string micros", () => {
    const upgraded = upgrade({
      ingredients: [
        {
          id: "ing-1",
          name: "Chicken Breast",
          category: "meat",
          quantity: "500 g",
          price: 4.5,
          nutrition: {
            protein: 23,
            carb: 0,
            fat: 1.5,
            micro: ["Iron: 1.2 mg", "Vitamin B6 0.6 mg"],
          },
        },
      ],
      recipes: [
        {
          id: "rec-1",
          name: "Pho",
          cuisine: "vietnamese",
          servings: 2,
          ingredients: [
            { item: "Chicken Breast", amount: "1 pack (250 g)", unit: "", group: " Main " },
          ],
          steps: ["Simmer"],
          experiment_log: [{ date: "2026-10-01", result: "Good", lesson: "Less salt" }],
        },
      ],
      meal_plan: [{ id: "pl-1", name: "2026-10-02", meals: [{ slot: "Lunch", recipe: "Pho" }] }],
      meal_log: [],
    });

    const ing = upgraded.ingredients[0];
    expect(ing.category).toBe("Meat");
    expect(ing.unit).toBe("kg");
    expect(ing.std_price).toBe(9);
    expect(ing.nutrition.micro).toEqual([
      { name: "Iron", amount: 1.2, unit: "mg" },
      { name: "Vitamin B6", amount: 0.6, unit: "mg" },
    ]);

    const rec = upgraded.recipes[0];
    expect(rec.cuisine).toBe("Vietnamese");
    expect(rec.ingredients[0]).toEqual({
      item: "Chicken Breast",
      amount: 250,
      unit: "g",
      note: "1 pack",
      group: "Main",
    });
    expect(rec.experiment_log[0]).toEqual({
      date: "2026-10-01",
      status: "Good",
      note: "Good — Less salt",
      img: "",
    });
    expect(upgraded.meal_plan[0].date).toBe("2026-10-02");
  });

  it("seeds storage on fresh install and rejects corrupted storage without overwriting", () => {
    const storage = makeMemoryStorage();
    const seeded = loadState(storage, { ingredients: [], recipes: [] });
    expect(seeded.settings.cuisines.length).toBeGreaterThan(0);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();

    storage.setItem(STORAGE_KEY, "{not json");
    expect(() => loadState(storage, {})).toThrow();
    expect(storage.getItem(STORAGE_KEY)).toBe("{not json");

    expect(isData({ recipes: [] })).toBe(true);
    expect(isData({})).toBe(false);
    expect(isData(null)).toBe(false);
  });
});

function sampleData(): AppState {
  const state = emptyState();
  state.ingredients.push(
    {
      id: "ing-oats",
      name: "Oats",
      category: "Grain",
      unit: "kg",
      std_price: 2.5,
      nutrition: {
        protein: 13,
        carb: 60,
        fat: 7,
        micro: [{ name: "Iron", amount: 4, unit: "mg" }],
      },
      notes: "",
      tags: [],
      created: "2026-10-01",
      updated: "2026-10-01",
    },
    {
      id: "ing-milk",
      name: "Milk",
      category: "Dairy",
      unit: "l",
      std_price: 1.4,
      nutrition: {
        protein: 3.4,
        carb: 4.8,
        fat: 1.5,
        micro: [{ name: "Calcium", amount: 120, unit: "mg" }],
      },
      notes: "",
      tags: [],
      created: "2026-10-01",
      updated: "2026-10-01",
    },
    {
      id: "ing-egg",
      name: "Egg",
      category: "Dairy",
      unit: "pcs",
      std_price: 0.35,
      nutrition: { protein: 6, carb: 0.5, fat: 5, micro: [] },
      notes: "",
      tags: [],
      created: "2026-10-01",
      updated: "2026-10-01",
    },
  );
  state.recipes.push({
    id: "rec-oatmeal",
    name: "Oatmeal",
    cuisine: "Finnish",
    servings: 2,
    time: { prep_min: 5, cook_min: 10 },
    reference: "",
    notes: "",
    ingredients: [
      { item: "Oats", amount: 100, unit: "g", note: "", group: "Base" },
      { item: "Milk", amount: 250, unit: "ml", note: "", group: "Base" },
      { item: "Egg", amount: 2, unit: "pcs", note: "" },
      { item: "Cinnamon", amount: 1, unit: "tsp", note: "" },
    ],
    steps: ["Boil"],
    experiment_log: [],
    tags: ["breakfast"],
    created: "2026-10-01",
    updated: "2026-10-01",
  });
  state.meal_log.push({
    id: "lg-1",
    date: "2026-12-10",
    name: "2026-12-10",
    meals: [{ slot: "Breakfast", recipe: "Oatmeal", servings: 1, note: "" }],
    created: "2026-12-10",
    updated: "2026-12-10",
  });
  return state;
}

describe("pricing, nutrition and references", () => {
  it("computes standard price, recipe totals, groups and nutrition accurately", () => {
    const data = sampleData();
    expect(stdPrice(data.ingredients[0])).toBe(2.5);
    expect(nutrBasisLabel("kg")).toBe("per 100 g");
    expect(nutrBasisLabel("l")).toBe("per 100 ml");
    expect(nutrBasisLabel("pcs")).toBe("per 1 pcs");

    const rec = data.recipes[0];
    const totals = recipeTotals(data, rec.ingredients);
    // 0.1*2.5 + 0.25*1.4 + 2*0.35 = 0.25 + 0.35 + 0.70 = 1.30; Cinnamon missing
    expect(totals.tot).toBeCloseTo(1.3);
    expect(totals.missing).toBe(1);

    const groups = ingGroups(rec.ingredients);
    expect(groups.map((g) => g.name)).toEqual(["", "Base"]);

    const nutr = recipeNutrition(data, rec.ingredients);
    expect(nutr.known).toBe(true);
    expect(nutr.missing).toBe(1);
    expect(nutr.protein).toBeCloseTo(13 + 3.4 * 2.5 + 12);
    expect(nutr.carb).toBeCloseTo(60 + 4.8 * 2.5 + 1);
    expect(nutr.fat).toBeCloseTo(7 + 1.5 * 2.5 + 10);
    expect(nutr.kcal).toBeCloseTo(kcalOf(nutr));
    expect(nutr.micro).toEqual([
      { name: "Calcium", amount: 300, unit: "mg" },
      { name: "Iron", amount: 4, unit: "mg" },
    ]);

    const dayNutr = mealDayNutrition(data, data.meal_log[0].meals);
    expect(dayNutr.known).toBe(true);
    expect(dayNutr.kcal).toBeCloseTo(nutr.kcal / 2);
  });

  it("tracks uses and propagates renames across recipes and meal days", () => {
    const data = sampleData();
    expect(usesOf(data, "ingredients", data.ingredients[0])).toBe("1 recipe");
    expect(usesOf(data, "recipes", data.recipes[0])).toBe("1 meal day");

    propagateRename(data, "ingredients", "Oats", "Rolled Oats");
    expect(data.recipes[0].ingredients[0].item).toBe("Rolled Oats");

    propagateRename(data, "recipes", "Oatmeal", "Warm Oatmeal");
    expect(data.meal_log[0].meals[0].recipe).toBe("Warm Oatmeal");
  });

  it("computes analytics summaries, ranges and calendar history", () => {
    const data = sampleData();
    expect(defaultRangeFor("2026-12-10", "2026-12-20")).toBe("30");
    expect(defaultRangeFor("2026-10-01", "2026-12-20")).toBe("90");
    expect(defaultRangeFor("2025-01-01", "2026-12-20")).toBe("all");

    const stats = computeAnalytics(data, "");
    expect(stats.days).toHaveLength(1);
    expect(stats.knownCount).toBe(1);
    expect(stats.mealsAvg).toBe(1);
    expect(stats.weeklyBars).toHaveLength(1);

    const history = mealHistoryDays(data);
    expect(defaultCalendarMonth(history)).toBe("2026-12");
    expect(lastDayIn(history, "2026-12")).toBe("2026-12-10");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
});
