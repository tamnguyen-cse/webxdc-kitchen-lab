import { useMemo, useState } from "react";

import { Banner, Hint, Panel, Pill, fieldClass, keyedItems, parseDecimal } from "@/components/ui";
import {
  type Ingredient,
  type MicroEntry,
  blankNutrition,
  hashColor,
  nextId,
  optColor,
  optNames,
  present,
  stdPrice,
  usesOf,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtMacros, hasNutrition, kcalOf, nutrBasisLabel } from "@/lib/nutrition";
import {
  ING_UNITS,
  MICRO_UNITS,
  MICRO_UNIT_FULL,
  eur,
  fmtNum,
  stdPriceUnitLabel,
  toNum,
  today,
  unitBase,
} from "@/lib/units";
import {
  BlockTitle,
  ChoicePopover,
  CloseIcon,
  confirmDelete,
  EditorPage,
  GlassSelect,
  GlassTabs,
  RecordPage,
  Row,
  Rows,
  TAB_HIGHLIGHT,
  TitleField,
} from "@/ui";

/**
 * Ask to archive or delete an ingredient and apply the choice. Delete only marks it, so recipes
 * that use it keep its name, price and nutrition.
 */
export async function runDeleteIngredient(
  ctx: AppCtx,
  ing: Ingredient,
  onDone?: () => void,
): Promise<void> {
  const picked = await confirmDelete({
    name: ing.name || "Untitled",
    canArchive: !ing.archived,
    uses: usesOf(ctx.data, "ingredients", ing.id),
    detail:
      "Recipes and meals that already use it keep its name, cost and nutrition, but a deleted entry can’t be restored.",
  });
  if (picked === "archive") {
    ctx.change((draft) => {
      const target = draft.ingredients.find((x) => x.id === ing.id);
      if (target) target.archived = today();
    });
    onDone?.();
    ctx.notify("Ingredient archived");
  } else if (picked === "delete") {
    ctx.change((draft) => {
      const target = draft.ingredients.find((x) => x.id === ing.id);
      if (target) target.deleted = today();
    });
    onDone?.();
    ctx.notify("Ingredient deleted");
  }
}

function UsedInSection({ ing, ctx }: { ing: Ingredient; ctx: AppCtx }) {
  const uses = useMemo(() => {
    const out: { id: string; name: string; amt: string }[] = [];
    for (const rec of present(ctx.data.recipes)) {
      const hits = rec.ingredients.filter((r) => r.ingredient_id === ing.id);
      if (!hits.length) continue;
      const amt = hits
        .map((r) => (r.amount !== "" ? `${r.amount}${r.unit ? ` ${r.unit}` : ""}` : "as needed"))
        .join(" + ");
      out.push({ id: rec.id, name: rec.name || "Untitled", amt });
    }
    return out.toSorted((a, b) => a.name.localeCompare(b.name));
  }, [ctx.data, ing.id]);

  return (
    <>
      <BlockTitle>Used in recipes ({uses.length})</BlockTitle>
      {uses.length === 0 ? (
        <Panel>
          <Hint>Not used in any recipe yet.</Hint>
        </Panel>
      ) : (
        <Rows>
          {uses.map((u) => (
            <div
              key={u.id}
              className="flex min-h-11 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10"
            >
              <button
                type="button"
                onClick={() => {
                  ctx.switchTab("recipes");
                  ctx.go({ kind: "recipe", id: u.id });
                }}
                className="min-w-0 truncate text-left font-medium text-[#007AFF] hover:underline dark:text-[#409CFF]"
              >
                {u.name}
              </button>
              <span className="shrink-0 text-sm text-neutral-500 tabular-nums">{u.amt}</span>
            </div>
          ))}
        </Rows>
      )}
    </>
  );
}

export function IngredientViewPage({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const id = nav?.kind === "ingredient" ? nav.id : null;
  const ing = id ? ctx.data.ingredients.find((x) => x.id === id && !x.deleted) : undefined;

  if (!ing) return null;

  const sp = stdPrice(ing);
  const rawSp = parseDecimal(String(ing.std_price ?? "")) ?? 0;
  const hasNutr = hasNutrition(ing.nutrition);
  const arch = Boolean(ing.archived);

  const handleRestore = () => {
    ctx.change((draft) => {
      const target = draft.ingredients.find((x) => x.id === ing.id);
      if (target) delete target.archived;
    });
    ctx.notify("Ingredient restored");
  };

  return (
    <RecordPage
      crumb={arch ? "Ingredients / Archive" : "Ingredients"}
      title={ing.name || "Untitled"}
      onClose={() => ctx.go(null)}
      onDelete={() => void runDeleteIngredient(ctx, ing, () => ctx.go(null))}
      {...(arch
        ? { onRestore: handleRestore }
        : {
            onEdit: () => ctx.go({ kind: "ingredient-edit", id: ing.id, fromView: true }),
            onDuplicate: () =>
              ctx.go({
                kind: "ingredient-edit",
                id: null,
                fromView: true,
                copyOf: ing.id,
              }),
          })}
    >
      {arch && (
        <Banner>
          <span className="flex flex-wrap items-center gap-2">
            <Pill text={`Archived ${ing.archived}`} colour="gray" />
            <span className="text-neutral-500">
              Hidden from lists and pickers. Restore it to edit or use it again.
            </span>
          </span>
        </Banner>
      )}

      <Rows>
        <Row label="Category">
          {ing.category ? (
            <Pill text={ing.category} colour={optColor(ctx.data, "categories", ing.category)} />
          ) : null}
        </Row>
        <Row label="Unit">{ing.unit}</Row>
        <Row label="Standard price">
          {sp != null ? (
            <span className="font-medium tabular-nums">
              {eur(sp)} / {unitBase(ing.unit)}
            </span>
          ) : rawSp > 0 ? (
            <span>
              {eur(rawSp)} <span className="text-xs text-neutral-500">(select l, kg or pcs)</span>
            </span>
          ) : null}
        </Row>
        <Row label="Nutrition">
          {hasNutr ? (
            <span className="text-sm tabular-nums">
              {fmtMacros(ing.nutrition)} · ≈ {Math.round(kcalOf(ing.nutrition))} kcal{" "}
              <span className="text-xs text-neutral-500">{nutrBasisLabel(ing.unit)}</span>
            </span>
          ) : null}
        </Row>
        <Row label="Tags">
          {ing.tags.length > 0
            ? ing.tags.map((t) => <Pill key={t} text={t} colour={hashColor(t)} />)
            : null}
        </Row>
        <Row label="Created">{ing.created || "—"}</Row>
        <Row label="Updated">{ing.updated || ing.created || "—"}</Row>
      </Rows>

      {hasNutr && (
        <>
          <BlockTitle>Nutrition · {nutrBasisLabel(ing.unit)}</BlockTitle>
          <Rows>
            {toNum(ing.nutrition.protein) > 0 && (
              <Row label="Protein">{fmtNum(ing.nutrition.protein)} g</Row>
            )}
            {toNum(ing.nutrition.carb) > 0 && (
              <Row label="Carbs">{fmtNum(ing.nutrition.carb)} g</Row>
            )}
            {toNum(ing.nutrition.fat) > 0 && <Row label="Fat">{fmtNum(ing.nutrition.fat)} g</Row>}
            {(toNum(ing.nutrition.protein) > 0 ||
              toNum(ing.nutrition.carb) > 0 ||
              toNum(ing.nutrition.fat) > 0) && (
              <Row label="Energy">≈ {Math.round(kcalOf(ing.nutrition))} kcal</Row>
            )}
            {keyedItems(ing.nutrition.micro, (m) => `${m.name}-${m.unit}-${m.amount}`).map(
              ({ key, item: m }) => (
                <Row key={key} label={m.name || "Micronutrient"}>
                  {m.amount !== "" ? `${fmtNum(m.amount)}${m.unit ? ` ${m.unit}` : ""}` : "—"}
                </Row>
              ),
            )}
          </Rows>
        </>
      )}

      <UsedInSection ing={ing} ctx={ctx} />

      {ing.notes && (
        <>
          <BlockTitle>Notes</BlockTitle>
          <p className="px-1 text-[15px] whitespace-pre-line">{ing.notes}</p>
        </>
      )}
    </RecordPage>
  );
}

type IngDraft = {
  name: string;
  category: string;
  unit: string;
  std_price: string;
  protein: string;
  carb: string;
  fat: string;
  micro: { id: number; name: string; amount: string; unit: string }[];
  notes: string;
  tagsText: string;
};

function makeIngDraft(ing: Ingredient | undefined, defaultCat: string, isCopy: boolean): IngDraft {
  return {
    name: ing ? `${ing.name}${isCopy ? " (copy)" : ""}` : "",
    category: ing?.category || defaultCat,
    unit: ing?.unit ?? "",
    std_price: ing && ing.std_price !== "" ? String(ing.std_price) : "",
    protein: ing?.nutrition.protein !== undefined ? String(ing.nutrition.protein) : "",
    carb: ing?.nutrition.carb !== undefined ? String(ing.nutrition.carb) : "",
    fat: ing?.nutrition.fat !== undefined ? String(ing.nutrition.fat) : "",
    micro: (ing?.nutrition.micro ?? []).map((m, i) => ({
      id: i + 1,
      name: m.name,
      amount: m.amount !== "" ? String(m.amount) : "",
      unit: m.unit,
    })),
    notes: ing?.notes ?? "",
    tagsText: (ing?.tags ?? []).join(", "),
  };
}

function parseOptionalNumber(raw: string, decimals: number): number | "" {
  const n = parseDecimal(raw);
  if (n === null || n < 0) return "";
  const scale = 10 ** decimals;
  return Math.round(n * scale) / scale;
}

function moveItem<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = index + delta;
  if (next < 0 || next >= list.length) return [...list];
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

const ING_UNIT_OPTIONS = [
  { value: "", label: "None" },
  ...ING_UNITS.map((u) => ({ value: u, label: u })),
];

function IngredientEditorForm({
  ctx,
  existing,
  source,
  fromView,
  onDone,
}: {
  ctx: AppCtx;
  existing: Ingredient | undefined;
  source: Ingredient | undefined;
  fromView: boolean;
  onDone: (nextNav: Nav) => void;
}) {
  const cats = useMemo(() => optNames(ctx.data, "categories"), [ctx.data]);
  const defaultCat = cats.includes("Other") ? "Other" : (cats[0] ?? "Other");
  const initial = useMemo(
    () => makeIngDraft(existing ?? source, defaultCat, Boolean(source)),
    [existing, source, defaultCat],
  );
  const [draft, setDraft] = useState<IngDraft>(initial);
  const [tried, setTried] = useState(false);
  const [nextMicroId, setNextMicroId] = useState(initial.micro.length + 1);
  const dirty = Boolean(source) || JSON.stringify(draft) !== JSON.stringify(initial);

  const catNames = useMemo(
    () => (draft.category && !cats.includes(draft.category) ? [draft.category, ...cats] : cats),
    [cats, draft.category],
  );
  const catChoices = useMemo(
    () =>
      catNames.map((c) => ({ value: c, label: c, colour: optColor(ctx.data, "categories", c) })),
    [catNames, ctx.data],
  );
  const catSelectOptions = useMemo(() => catNames.map((c) => ({ value: c, label: c })), [catNames]);

  const errors: { name?: string; std_price?: string } = {};
  if (tried) {
    if (!draft.name.trim()) errors.name = "Enter a name.";
    if (draft.std_price.trim()) {
      const p = parseDecimal(draft.std_price);
      if (p === null || p < 0) errors.std_price = "Enter a valid number.";
    }
  }

  const closeBack = () => {
    const back = existing ?? source;
    onDone(fromView && back ? { kind: "ingredient", id: back.id } : null);
  };

  const save = () => {
    setTried(true);
    const name = draft.name.trim();
    const rawPrice = parseDecimal(draft.std_price);
    if (!name || (draft.std_price.trim() && (rawPrice === null || rawPrice < 0))) return;

    const std_price = rawPrice === null || rawPrice <= 0 ? "" : Math.round(rawPrice * 100) / 100;
    const micro: MicroEntry[] = draft.micro
      .map((m) => ({
        name: m.name.trim(),
        amount: parseOptionalNumber(m.amount, 3),
        unit: m.unit.trim(),
      }))
      .filter((m) => m.name || m.amount !== "");

    const record: Ingredient = {
      id: existing?.id ?? nextId("ingredients"),
      name,
      category: draft.category.trim(),
      unit: draft.unit.trim(),
      std_price,
      nutrition: {
        ...blankNutrition(),
        protein: parseOptionalNumber(draft.protein, 3),
        carb: parseOptionalNumber(draft.carb, 3),
        fat: parseOptionalNumber(draft.fat, 3),
        micro,
      },
      notes: draft.notes.trim(),
      tags: draft.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      created: existing?.created ?? today(),
      updated: today(),
      ...(existing?.archived ? { archived: existing.archived } : {}),
    };

    ctx.change((state) => {
      if (existing) {
        const idx = state.ingredients.findIndex((x) => x.id === existing.id);
        if (idx >= 0) state.ingredients[idx] = record;
      } else {
        state.ingredients.push(record);
      }
    });
    ctx.notify(existing ? "Ingredient saved" : "Ingredient added");
    onDone(existing && fromView ? { kind: "ingredient", id: record.id } : null);
  };

  return (
    <EditorPage
      crumb={`Ingredients / ${existing ? "Edit" : "New"}`}
      dirty={dirty}
      onClose={closeBack}
      onSave={save}
    >
      <TitleField
        value={draft.name}
        placeholder="New ingredient"
        error={errors.name}
        onChange={(name) => setDraft((d) => ({ ...d, name }))}
      />

      <Rows>
        <Row label="Category">
          {catChoices.length <= 10 ? (
            <ChoicePopover
              title="Category"
              value={draft.category}
              options={catChoices}
              onChange={(category) => setDraft((d) => ({ ...d, category }))}
            />
          ) : (
            <GlassSelect
              label="Category"
              search="Search categories"
              value={draft.category}
              onValueChange={(v) => setDraft((d) => ({ ...d, category: v ?? "" }))}
              options={catSelectOptions}
              className="w-44"
            />
          )}
        </Row>
        <Row label="Unit">
          <GlassTabs
            aria-label="Base unit"
            size="sm"
            highlightClassName={TAB_HIGHLIGHT}
            value={draft.unit}
            onValueChange={(unit) => setDraft((d) => ({ ...d, unit }))}
            options={ING_UNIT_OPTIONS}
          />
        </Row>
        <Row label="Standard price" error={errors.std_price}>
          <input
            aria-label="Standard price"
            aria-invalid={errors.std_price ? true : undefined}
            type="text"
            inputMode="decimal"
            placeholder="7.00"
            value={draft.std_price}
            onChange={(e) => setDraft((d) => ({ ...d, std_price: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
          <span className="text-xs text-neutral-500">{stdPriceUnitLabel(draft.unit)}</span>
        </Row>
        <Row label="Tags">
          <input
            aria-label="Tags"
            placeholder="comma, separated"
            value={draft.tagsText}
            onChange={(e) => setDraft((d) => ({ ...d, tagsText: e.target.value }))}
            className={`${fieldClass} w-full max-w-[14rem]`}
          />
        </Row>
      </Rows>

      <BlockTitle>Nutrition · {nutrBasisLabel(draft.unit)}</BlockTitle>
      <Rows>
        <Row label="Protein">
          <input
            aria-label="Protein in grams"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={draft.protein}
            onChange={(e) => setDraft((d) => ({ ...d, protein: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
          <span className="text-xs text-neutral-500">g</span>
        </Row>
        <Row label="Carbs">
          <input
            aria-label="Carbs in grams"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={draft.carb}
            onChange={(e) => setDraft((d) => ({ ...d, carb: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
          <span className="text-xs text-neutral-500">g</span>
        </Row>
        <Row label="Fat">
          <input
            aria-label="Fat in grams"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={draft.fat}
            onChange={(e) => setDraft((d) => ({ ...d, fat: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
          <span className="text-xs text-neutral-500">g</span>
        </Row>
      </Rows>

      <BlockTitle>Micronutrients</BlockTitle>
      <div className="flex flex-col gap-2">
        {draft.micro.map((m, idx) => {
          const microUnitOptions = [
            { value: "", label: "— unit —" },
            ...(m.unit && !(MICRO_UNITS as readonly string[]).includes(m.unit)
              ? [{ value: m.unit, label: m.unit }]
              : []),
            ...MICRO_UNITS.map((u) => ({ value: u, label: `${u} (${MICRO_UNIT_FULL[u]})` })),
          ];
          return (
            <div
              key={m.id}
              className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white p-2 shadow-sm dark:bg-neutral-900"
            >
              <input
                aria-label="Micronutrient name"
                placeholder="Nutrient (e.g. Calcium)"
                value={m.name}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    micro: d.micro.map((x) => (x.id === m.id ? { ...x, name: e.target.value } : x)),
                  }))
                }
                className={`${fieldClass} min-w-[8rem] flex-1`}
              />
              <input
                aria-label="Micronutrient amount"
                type="text"
                inputMode="decimal"
                placeholder="Amt"
                value={m.amount}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    micro: d.micro.map((x) =>
                      x.id === m.id ? { ...x, amount: e.target.value } : x,
                    ),
                  }))
                }
                className={`${fieldClass} w-20 text-right tabular-nums`}
              />
              <GlassSelect
                label="Micronutrient unit"
                value={m.unit}
                onValueChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    micro: d.micro.map((x) => (x.id === m.id ? { ...x, unit: v ?? "" } : x)),
                  }))
                }
                options={microUnitOptions}
                className="w-28"
              />
              <button
                type="button"
                aria-label="Move up"
                disabled={idx === 0}
                onClick={() => setDraft((d) => ({ ...d, micro: moveItem(d.micro, idx, -1) }))}
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={idx === draft.micro.length - 1}
                onClick={() => setDraft((d) => ({ ...d, micro: moveItem(d.micro, idx, 1) }))}
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                aria-label="Remove micronutrient"
                onClick={() =>
                  setDraft((d) => ({ ...d, micro: d.micro.filter((x) => x.id !== m.id) }))
                }
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-red-600 dark:text-red-400 [&_svg]:size-4"
              >
                <CloseIcon />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setDraft((d) => ({
              ...d,
              micro: [...d.micro, { id: nextMicroId, name: "", amount: "", unit: "mg" }],
            }));
            setNextMicroId((n) => n + 1);
          }}
          className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium whitespace-nowrap"
        >
          + Add micronutrient
        </button>
      </div>

      <BlockTitle>Notes</BlockTitle>
      <textarea
        aria-label="Notes"
        rows={3}
        placeholder="Add notes…"
        value={draft.notes}
        onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
        className="w-full rounded-2xl bg-white p-4 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[#3291FF] dark:bg-neutral-900"
      />
    </EditorPage>
  );
}

export function IngredientEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "ingredient-edit" ? n : null));
  if (!open || !value) return null;
  const existing = value.id ? ctx.data.ingredients.find((x) => x.id === value.id) : undefined;
  const source = value.copyOf ? ctx.data.ingredients.find((x) => x.id === value.copyOf) : undefined;
  return (
    <IngredientEditorForm
      key={`${value.id ?? "new"}-${value.copyOf ?? ""}-${value.fromView ? "v" : "l"}`}
      ctx={ctx}
      existing={existing}
      source={source}
      fromView={value.fromView}
      onDone={(nextNav) => ctx.go(nextNav)}
    />
  );
}
