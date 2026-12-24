/* Analytics ranges, daily/weekly energy series and calendar history helpers. */

import { type AppState, type MealDay, mealName } from "@/lib/model";
import {
  type MealDayNutrition,
  mealDayNutrition,
  mealEntryNutrition,
  weekKey,
} from "@/lib/nutrition";
import { today } from "@/lib/units";

export type RangeKey = "30" | "90" | "365" | "all";

export const RANGES: readonly { value: RangeKey; label: string }[] = [
  { value: "30", label: "30 d" },
  { value: "90", label: "90 d" },
  { value: "365", label: "1 y" },
  { value: "all", label: "All" },
];

export function rangeFrom(range: RangeKey, now = today()): string {
  if (range === "all") return "";
  const d = new Date(`${now}T12:00:00`);
  d.setDate(d.getDate() - Number(range));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Open on the narrowest range holding the latest logged day so Analytics opens on data. */
export function defaultRangeFor(latest: string, now = today()): RangeKey {
  if (!latest) return "90";
  for (const r of RANGES) {
    const from = rangeFrom(r.value, now);
    if (!from || latest >= from) return r.value;
  }
  return "all";
}

export type DaySummary = {
  day: MealDay;
  nutr: MealDayNutrition;
};

export type AnalyticsSummary = {
  days: DaySummary[];
  knownCount: number;
  mealsAvg: number;
  avgKcal: number;
  avgProtein: number;
  avgCarb: number;
  avgFat: number;
  dailyPoints: { date: string; kcal: number; mealCount: number }[];
  weeklyBars: { week: string; kcal: number }[];
};

export function computeAnalytics(data: AppState, from: string): AnalyticsSummary {
  const days = data.meal_log
    .filter((d) => !d.archived && (!from || d.date >= from))
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .map((day) => ({ day, nutr: mealDayNutrition(data, day.meals) }));

  const known = days.filter((t) => t.nutr.known);
  const avg = (k: "kcal" | "protein" | "carb" | "fat") =>
    known.length ? known.reduce((acc, t) => acc + t.nutr[k], 0) / known.length : 0;
  const mealsAvg = days.length
    ? days.reduce((acc, t) => acc + t.day.meals.length, 0) / days.length
    : 0;

  const dailyPoints = known.map((t) => ({
    date: t.day.date,
    kcal: Math.round(t.nutr.kcal),
    mealCount: t.day.meals.length,
  }));

  const weeks = new Map<string, number>();
  for (const t of known) {
    const k = weekKey(t.day.date);
    weeks.set(k, (weeks.get(k) ?? 0) + t.nutr.kcal);
  }
  const weeklyBars = [...weeks.entries()]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([week, kcal]) => ({ week, kcal: Math.round(kcal) }));

  return {
    days,
    knownCount: known.length,
    mealsAvg,
    avgKcal: avg("kcal"),
    avgProtein: avg("protein"),
    avgCarb: avg("carb"),
    avgFat: avg("fat"),
    dailyPoints,
    weeklyBars,
  };
}

export type HistoryItem = {
  id: string;
  key: string;
  label: string;
  right: string;
};

export function mealHistoryDays(data: AppState): Record<string, HistoryItem[]> {
  const out: Record<string, HistoryItem[]> = {};
  for (const d of data.meal_log) {
    if (d.archived || !d.date) continue;
    d.meals.forEach((m, i) => {
      const name = mealName(data, m);
      if (!name && !m.slot) return;
      const e = mealEntryNutrition(data, m);
      const list = (out[d.date] ??= []);
      list.push({
        id: d.id,
        key: `${d.id}-${i}`,
        label: [m.slot, name].filter(Boolean).join(": "),
        right: e ? `≈ ${Math.round(e.kcal)} kcal` : "no nutrition info",
      });
    });
  }
  return out;
}

export function shiftMonth(ym: string, delta: number): string {
  const [y = 2026, m = 1] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function defaultCalendarMonth(days: Record<string, unknown[]>): string {
  const dates = Object.keys(days)
    .filter((d) => (days[d]?.length ?? 0) > 0)
    .toSorted();
  return (dates[dates.length - 1] ?? today()).slice(0, 7);
}

export function lastDayIn(days: Record<string, unknown[]>, month: string): string {
  const inMonth = Object.keys(days)
    .filter((d) => d.startsWith(`${month}-`) && (days[d]?.length ?? 0) > 0)
    .toSorted();
  return inMonth[inMonth.length - 1] ?? "";
}
