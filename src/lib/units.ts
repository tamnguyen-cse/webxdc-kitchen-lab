/* Units, formatting and scaling math for ingredients and recipes. */

export const UNITS = ["g", "kg", "ml", "l", "tbsp", "tsp", "pcs"] as const;
export type Unit = (typeof UNITS)[number];

export const ING_UNITS = ["l", "kg", "pcs"] as const;
export type BaseUnit = (typeof ING_UNITS)[number];

export const VOLUME_UNITS: readonly Unit[] = ["ml", "l", "tbsp", "tsp"];

export const UNIT_TO_BASE: Record<Unit, BaseUnit> = {
  g: "kg",
  kg: "kg",
  ml: "l",
  l: "l",
  tbsp: "l",
  tsp: "l",
  pcs: "pcs",
};

export const UNIT_SCALE: Record<Unit, number> = {
  g: 0.001,
  kg: 1,
  ml: 0.001,
  l: 1,
  tbsp: 0.015,
  tsp: 0.005,
  pcs: 1,
};

export const UNIT_FULL: Record<Unit, string> = {
  g: "gram",
  kg: "kilogram",
  ml: "milliliter",
  l: "liter",
  tbsp: "tablespoon ≈ 15 ml",
  tsp: "teaspoon ≈ 5 ml",
  pcs: "pieces",
};

export const SAME_FAMILY: Partial<Record<Unit, readonly Unit[]>> = {
  g: ["g", "kg"],
  kg: ["g", "kg"],
  ml: VOLUME_UNITS,
  l: VOLUME_UNITS,
  tbsp: VOLUME_UNITS,
  tsp: VOLUME_UNITS,
};

export const MICRO_UNITS = ["mg", "µg", "g", "%", "IU"] as const;

export const MICRO_UNIT_FULL: Record<(typeof MICRO_UNITS)[number], string> = {
  mg: "milligram",
  µg: "microgram",
  g: "gram",
  "%": "percent",
  IU: "international unit",
};

const UNIT_ALIASES: Record<string, Unit> = {
  g: "g",
  gram: "g",
  grams: "g",
  gr: "g",
  kg: "kg",
  kilogram: "kg",
  kilograms: "kg",
  ml: "ml",
  milliliter: "ml",
  millilitre: "ml",
  milliliters: "ml",
  millilitres: "ml",
  l: "l",
  liter: "l",
  litre: "l",
  liters: "l",
  litres: "l",
  tbsp: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  pcs: "pcs",
  pc: "pcs",
  piece: "pcs",
  pieces: "pcs",
};

/** Normalise any unit string to a canonical Kitchen Lab unit, or `""` when unknown. */
export function normUnit(u: unknown): Unit | "" {
  const s = String(u ?? "")
    .trim()
    .toLowerCase();
  return UNIT_ALIASES[s] ?? "";
}

/** Map a unit to its ingredient base unit (`kg`, `l`, or `pcs`), or `""`. */
export function normIngUnit(u: unknown): BaseUnit | "" {
  const n = normUnit(u);
  return n ? UNIT_TO_BASE[n] : "";
}

export function unitBase(u: unknown): string {
  const n = normUnit(u);
  return n ? UNIT_TO_BASE[n] : "unit";
}

export function stdPriceUnitLabel(u: unknown): string {
  const b = normIngUnit(u);
  return b ? `EUR / ${b}` : "select a unit";
}

export function toNum(v: unknown): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function fmtNum(n: number | string): string {
  const x = typeof n === "number" ? n : parseFloat(n);
  if (!Number.isFinite(x)) return "0";
  return String(+x.toFixed(2));
}

export function fmtQty(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const digits = n >= 100 ? 0 : n >= 10 ? 1 : 2;
  return String(+n.toFixed(digits));
}

export function eur(n: number): string {
  return `€ ${n.toFixed(2)}`;
}

export function plural(n: number, singular: string, pluralWord?: string): string {
  return `${n} ${n === 1 ? singular : (pluralWord ?? `${singular}s`)}`;
}

/** Local today as ISO `YYYY-MM-DD`. */
export function today(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Convert a recipe row's amount from its stored unit into a target unit in the same family. */
export function amountIn(
  amount: number | string | undefined,
  fromUnit: unknown,
  toUnit: Unit | "",
): number {
  const from = normUnit(fromUnit);
  const a = parseFloat(String(amount ?? ""));
  if (!Number.isFinite(a)) return 0;
  return from && toUnit ? (a * UNIT_SCALE[from]) / UNIT_SCALE[toUnit] : a;
}
