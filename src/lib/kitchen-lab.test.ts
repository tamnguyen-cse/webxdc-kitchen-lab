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
  dayOn,
  emptyState,
  experimentsOf,
  ingGroups,
  isData,
  linkNames,
  loadState,
  matchesByName,
  mealName,
  parseAmount,
  present,
  recipeTotals,
  rowName,
  saveState,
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
      ingredient_id: "ing-1",
      amount: 250,
      unit: "g",
      note: "1 pack",
      group: "Main",
    });
    expect(upgraded.experiments[0]).toEqual({
      id: "exp-rec-1-1",
      recipe_id: "rec-1",
      date: "2026-10-01",
      status: "Good",
      note: "Good — Less salt",
    });
    expect(upgraded.meal_plan[0]).not.toHaveProperty("name");
    expect(upgraded.meal_plan[0].date).toBe("2026-10-02");
    expect(upgraded.meal_plan[0].meals[0]).toEqual({
      slot: "Lunch",
      recipe_id: "rec-1",
      servings: 2,
      note: "",
    });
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

/** Two recipes and a log day as v1 stored them, with every link kept as a copied name. */
function v1Data() {
  return {
    ingredients: [
      { id: "ing-a", name: "Rice", category: "Grain", unit: "kg", std_price: 2 },
      { id: "ing-b", name: "rice", category: "Grain", unit: "kg", std_price: 9 },
    ],
    recipes: [
      {
        id: "rec-a",
        name: "Fried Rice",
        servings: 4,
        ingredients: [
          { item: " RICE ", amount: "500", unit: "g", note: "" },
          { item: "Love", amount: "", unit: "", note: "" },
        ],
        experiment_log: [
          { date: "2026-10-02", status: "Good", note: "Second", img: "data:x" },
          { date: "2026-10-01", status: "New", note: "First", img: "" },
        ],
      },
    ],
    meal_plan: [],
    meal_log: [
      {
        id: "lg-a",
        date: "2026-10-05",
        name: "2026-10-05 (copy)",
        meals: [
          { slot: "Lunch", recipe: "fried rice", servings: "", note: "" },
          { slot: "Dinner", recipe: "Eating out", servings: "", note: "" },
          { slot: "Snack", recipe: "", servings: "", note: "tea" },
        ],
      },
    ],
  };
}

describe("data model v2", () => {
  it("links names, moves experiments and fills blank servings", () => {
    const data = upgrade(v1Data());
    expect(data.version).toBe(2);
    // A repeated name resolves to the first entry, as v1 did, so the cost is unchanged.
    expect(data.recipes[0].ingredients).toEqual([
      { ingredient_id: "ing-a", amount: 500, unit: "g", note: "" },
      { item: "Love", amount: "", unit: "", note: "" },
    ]);
    expect(recipeTotals(data, data.recipes[0].ingredients)).toEqual({ tot: 1, missing: 1 });
    expect(data.recipes[0]).not.toHaveProperty("experiment_log");
    expect(experimentsOf(data, "rec-a").map((e) => [e.id, e.note, e.img])).toEqual([
      ["exp-rec-a-2", "First", undefined],
      ["exp-rec-a-1", "Second", "data:x"],
    ]);
    expect(data.meal_log[0]).not.toHaveProperty("name");
    expect(data.meal_log[0].meals).toEqual([
      { slot: "Lunch", recipe_id: "rec-a", servings: 4, note: "" },
      { slot: "Dinner", title: "Eating out", servings: "", note: "" },
      { slot: "Snack", servings: "", note: "tea" },
    ]);
  });

  it("changes nothing on a second run or after a save and reload", () => {
    const once = upgrade(v1Data());
    expect(upgrade(structuredClone(once))).toEqual(once);
    const storage = makeMemoryStorage();
    saveState(storage, once);
    expect(loadState(storage, {})).toEqual(JSON.parse(storage.getItem(STORAGE_KEY) ?? ""));
  });

  it("upgrades a state that mixes v1 and v2 records without doubling experiments", () => {
    const once = upgrade(v1Data());
    const mixed = { ...once, recipes: v1Data().recipes };
    expect(upgrade(mixed)).toEqual(once);
  });

  it("refuses data from a newer version and leaves it stored", () => {
    const storage = makeMemoryStorage();
    const newer = JSON.stringify({ version: 3, recipes: [], ingredients: [] });
    storage.setItem(STORAGE_KEY, newer);
    expect(() => loadState(storage, {})).toThrow(/newer version/);
    expect(storage.getItem(STORAGE_KEY)).toBe(newer);
  });

  it("reads typed amounts as numbers", () => {
    expect(parseAmount(" 1,5 ")).toBe(1.5);
    expect(parseAmount("0")).toBe(0);
    expect(parseAmount("")).toBe("");
    expect(parseAmount("some")).toBe("");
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
      { ingredient_id: "ing-oats", amount: 100, unit: "g", note: "", group: "Base" },
      { ingredient_id: "ing-milk", amount: 250, unit: "ml", note: "", group: "Base" },
      { ingredient_id: "ing-egg", amount: 2, unit: "pcs", note: "" },
      { item: "Cinnamon", amount: 1, unit: "tsp", note: "" },
    ],
    steps: ["Boil"],
    tags: ["breakfast"],
    created: "2026-10-01",
    updated: "2026-10-01",
  });
  state.meal_log.push({
    id: "lg-1",
    date: "2026-12-10",
    meals: [{ slot: "Breakfast", recipe_id: "rec-oatmeal", servings: 1, note: "" }],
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

  it("tracks uses by id and follows a rename without rewriting links", () => {
    const data = sampleData();
    expect(usesOf(data, "ingredients", "ing-oats")).toBe("1 recipe");
    expect(usesOf(data, "recipes", "rec-oatmeal")).toBe("1 meal day");

    data.ingredients[0].name = "OATS";
    data.recipes[0].name = "Warm Oatmeal";
    expect(rowName(data, data.recipes[0].ingredients[0])).toBe("OATS");
    expect(mealName(data, data.meal_log[0].meals[0])).toBe("Warm Oatmeal");
  });

  it("keeps cost, nutrition and names when a linked entry is soft-deleted", () => {
    const data = sampleData();
    const before = recipeNutrition(data, data.recipes[0].ingredients);
    data.ingredients[0].deleted = "2026-12-20";
    data.recipes[0].deleted = "2026-12-20";

    expect(present(data.ingredients).map((x) => x.name)).not.toContain("Oats");
    expect(matchesByName(data.ingredients, "oats")).toEqual([]);
    expect(recipeNutrition(data, data.recipes[0].ingredients)).toEqual(before);
    expect(mealName(data, data.meal_log[0].meals[0])).toBe("Oatmeal");
    expect(upgrade(data).recipes[0].deleted).toBe("2026-12-20");
    expect(upgrade(data).ingredients[0].deleted).toBe("2026-12-20");
  });

  it("shows a link whose target is gone and counts it as missing", () => {
    const data = sampleData();
    data.ingredients.shift();
    data.recipes[0].ingredients.pop();
    expect(rowName(data, data.recipes[0].ingredients[0])).toBe("Missing ingredient");
    expect(recipeTotals(data, data.recipes[0].ingredients).missing).toBe(1);
    expect(upgrade(data).recipes[0].ingredients[0].ingredient_id).toBe("ing-oats");
    data.recipes = [];
    expect(mealName(data, data.meal_log[0].meals[0])).toBe("Missing recipe");
    expect(mealDayNutrition(data, data.meal_log[0].meals).missing).toBe(1);
  });

  it("returns every active entry sharing a name, and archived ones only without an active one", () => {
    const data = sampleData();
    const twin = { ...structuredClone(data.ingredients[0]), id: "ing-oats-2", name: " oats " };
    data.ingredients.push(twin);
    expect(matchesByName(data.ingredients, "OATS").map((x) => x.id)).toEqual([
      "ing-oats",
      "ing-oats-2",
    ]);
    twin.archived = "2026-12-01";
    expect(matchesByName(data.ingredients, "Oats").map((x) => x.id)).toEqual(["ing-oats"]);
    data.ingredients[0].deleted = "2026-12-01";
    expect(matchesByName(data.ingredients, "Oats").map((x) => x.id)).toEqual(["ing-oats-2"]);
    expect(matchesByName(data.ingredients, "  ")).toEqual([]);
  });

  it("links free text once its entry exists", () => {
    const data = sampleData();
    const cinnamon = data.recipes[0].ingredients[3];
    linkNames(data);
    expect(cinnamon.item).toBe("Cinnamon");
    data.ingredients.push({
      ...structuredClone(data.ingredients[0]),
      id: "ing-c",
      name: "cinnamon",
    });
    linkNames(data);
    expect(cinnamon.ingredient_id).toBe("ing-c");
    expect(cinnamon).not.toHaveProperty("item");
  });

  it("finds the active day on a date, ignoring archived days and the day itself", () => {
    const data = sampleData();
    expect(dayOn(data, "meal_log", "2026-12-10")?.id).toBe("lg-1");
    expect(dayOn(data, "meal_log", "2026-12-10", "lg-1")).toBeUndefined();
    expect(dayOn(data, "meal_plan", "2026-12-10")).toBeUndefined();
    data.meal_log[0].archived = "2026-12-11";
    expect(dayOn(data, "meal_log", "2026-12-10")).toBeUndefined();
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
