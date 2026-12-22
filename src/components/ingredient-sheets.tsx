import { useMemo, useState } from "react";

import { confirmArchive, confirmDeleteOrArchive, tell } from "@/components/ask";
import { RecordPage } from "@/components/record-page";
import { Sheet } from "@/components/sheet";
import {
  Banner,
  BlockTitle,
  DangerButton,
  Hint,
  Panel,
  Pill,
  Row,
  Rows,
  Select,
  fieldClass,
  keyedItems,
} from "@/components/ui";
import {
  type Ingredient,
  type MicroEntry,
  blankNutrition,
  hashColor,
  ingByName,
  nextId,
  optColor,
  optNames,
  propagateRename,
  stdPrice,
  usesOf,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtMacros, hasNutrition, kcalOf, nutrBasisLabel } from "@/lib/nutrition";
import {
  ING_UNITS,
  MICRO_UNITS,
  MICRO_UNIT_FULL,
  UNIT_FULL,
  eur,
  fmtNum,
  stdPriceUnitLabel,
  toNum,
  today,
  unitBase,
} from "@/lib/units";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

/** Ask to archive or delete an ingredient (or delete forever when archived) and apply the choice. */
export async function runDeleteIngredient(
  ctx: AppCtx,
  ing: Ingredient,
  onDone?: () => void,
): Promise<void> {
  const uses = ing.archived ? "" : usesOf(ctx.data, "ingredients", ing);
  const pick = await confirmDeleteOrArchive(ing.name || "Untitled", Boolean(ing.archived), uses);
  if (pick === "archive") {
    ctx.change((draft) => {
      const target = draft.ingredients.find((x) => x.id === ing.id);
      if (target) target.archived = today();
    });
    onDone?.();
    ctx.notify("Ingredient archived");
  } else if (pick === "delete") {
    ctx.change((draft) => {
      draft.ingredients = draft.ingredients.filter((x) => x.id !== ing.id);
    });
    onDone?.();
    ctx.notify("Ingredient deleted");
  }
}

function UsedInSection({ ing, ctx }: { ing: Ingredient; ctx: AppCtx }) {
  const uses = useMemo(() => {
    const out: { id: string; name: string; amt: string }[] = [];
    for (const rec of ctx.data.recipes) {
      const hits = rec.ingredients.filter((r) => ingByName(ctx.data, r.item)?.id === ing.id);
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
      <BlockTitle hint={String(uses.length)}>Used in recipes</BlockTitle>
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
  const id =
    nav?.kind === "ingredient"
      ? nav.id
      : nav?.kind === "ingredient-edit" && nav.fromView
        ? nav.id
        : null;
  const ing = id ? ctx.data.ingredients.find((x) => x.id === id) : undefined;
  const open = Boolean(id && ing);

  const duplicate = () => {
    if (!ing) return;
    const copy: Ingredient = {
      ...structuredClone(ing),
      id: nextId("ingredients"),
      name: `${ing.name || ""} (copy)`.trim(),
      created: today(),
      updated: today(),
    };
    delete copy.archived;
    ctx.change((draft) => {
      draft.ingredients.push(copy);
    });
    ctx.go({ kind: "ingredient-edit", id: copy.id, fromView: true });
    ctx.notify("Ingredient duplicated");
  };

  const handleArchive = async () => {
    if (!ing) return;
    if (!(await confirmArchive(ing.name || "Untitled"))) return;
    ctx.change((draft) => {
      const target = draft.ingredients.find((x) => x.id === ing.id);
      if (target) target.archived = today();
    });
    ctx.go(null);
    ctx.notify("Ingredient archived");
  };

  const handleRestore = () => {
    if (!ing) return;
    ctx.change((draft) => {
      const target = draft.ingredients.find((x) => x.id === ing.id);
      if (target) delete target.archived;
    });
    ctx.notify("Ingredient restored");
  };

  const handleDelete = () => (ing ? runDeleteIngredient(ctx, ing, () => ctx.go(null)) : undefined);

  if (!ing) return null;

  const sp = stdPrice(ing);
  const rawSp = parseFloat(String(ing.std_price ?? ""));
  const hasNutr = hasNutrition(ing.nutrition);
  const arch = Boolean(ing.archived);

  return (
    <RecordPage
      open={open}
      crumb={arch ? "Ingredients / Archive" : "Ingredients"}
      title={ing.name || "Untitled"}
      onClose={() => ctx.go(null)}
      main={
        arch ? (
          <GlassButton
            material="tinted"
            className="bg-[#0088ff] text-white"
            onClick={handleRestore}
          >
            Restore
          </GlassButton>
        ) : (
          <GlassButton
            material="tinted"
            className={TINTED}
            onClick={() => ctx.go({ kind: "ingredient-edit", id: ing.id, fromView: true })}
          >
            Edit
          </GlassButton>
        )
      }
      more={
        arch
          ? [{ label: "Delete forever", destructive: true, run: () => void handleDelete() }]
          : [
              { label: "Duplicate", run: duplicate },
              { label: "Archive", run: () => void handleArchive() },
              { label: "Delete", destructive: true, run: () => void handleDelete() },
            ]
      }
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
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
        </Row>
        <Row label="Unit">{ing.unit || <span className="text-neutral-400">Empty</span>}</Row>
        <Row label="Standard price">
          {sp != null ? (
            <span className="font-medium tabular-nums">
              {eur(sp)} / {unitBase(ing.unit)}
            </span>
          ) : rawSp > 0 ? (
            <span>
              {eur(rawSp)} <span className="text-xs text-neutral-500">(select l, kg or pcs)</span>
            </span>
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
        </Row>
        <Row label="Nutrition">
          {hasNutr ? (
            <span className="text-sm tabular-nums">
              {fmtMacros(ing.nutrition)} · ≈ {Math.round(kcalOf(ing.nutrition))} kcal{" "}
              <span className="text-xs text-neutral-500">{nutrBasisLabel(ing.unit)}</span>
            </span>
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
        </Row>
        <Row label="Tags">
          {ing.tags.length > 0 ? (
            ing.tags.map((t) => <Pill key={t} text={t} colour={hashColor(t)} />)
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
        </Row>
        <Row label="Created">{ing.created || "—"}</Row>
        <Row label="Updated">{ing.updated || ing.created || "—"}</Row>
      </Rows>

      {ing.notes && (
        <>
          <BlockTitle>Description</BlockTitle>
          <Panel>
            <p className="text-sm whitespace-pre-line">{ing.notes}</p>
          </Panel>
        </>
      )}

      {hasNutr && (
        <>
          <BlockTitle hint={nutrBasisLabel(ing.unit)}>Nutrition</BlockTitle>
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

function makeIngDraft(ing: Ingredient | undefined, defaultCat: string): IngDraft {
  return {
    name: ing?.name ?? "",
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
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const n = parseFloat(trimmed);
  if (!Number.isFinite(n) || n < 0) return "";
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

function IngredientEditorForm({
  ctx,
  existing,
  fromView,
  onDone,
}: {
  ctx: AppCtx;
  existing: Ingredient | undefined;
  fromView: boolean;
  onDone: (nextNav: Nav) => void;
}) {
  const cats = useMemo(() => optNames(ctx.data, "categories"), [ctx.data]);
  const defaultCat = cats.includes("Other") ? "Other" : (cats[0] ?? "Other");
  const initial = useMemo(() => makeIngDraft(existing, defaultCat), [existing, defaultCat]);
  const [draft, setDraft] = useState<IngDraft>(initial);
  const [nextMicroId, setNextMicroId] = useState(initial.micro.length + 1);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const catOptions = useMemo(() => {
    const names =
      draft.category && !cats.includes(draft.category) ? [draft.category, ...cats] : cats;
    return names.map((c) => ({ value: c, label: c }));
  }, [cats, draft.category]);

  const unitOptions = useMemo(
    () => [
      { value: "", label: "— no unit —" },
      ...ING_UNITS.map((u) => ({ value: u, label: `${u} (${UNIT_FULL[u]})` })),
    ],
    [],
  );

  const closeBack = () => {
    onDone(fromView && existing ? { kind: "ingredient", id: existing.id } : null);
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      void tell("Name is required.");
      return;
    }
    const rawPrice = parseFloat(draft.std_price);
    const std_price =
      draft.std_price.trim() === "" || !Number.isFinite(rawPrice) || rawPrice <= 0
        ? ""
        : Math.round(rawPrice * 100) / 100;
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
        if (idx >= 0) {
          propagateRename(state, "ingredients", state.ingredients[idx].name, record.name);
          state.ingredients[idx] = record;
        }
      } else {
        state.ingredients.push(record);
      }
    });
    ctx.notify(existing ? "Ingredient saved" : "Ingredient added");
    onDone(fromView ? { kind: "ingredient", id: record.id } : null);
  };

  const handleDelete = async () => {
    if (!existing) return;
    const uses = existing.archived ? "" : usesOf(ctx.data, "ingredients", existing);
    const pick = await confirmDeleteOrArchive(
      existing.name || "Untitled",
      Boolean(existing.archived),
      uses,
    );
    if (pick === "archive") {
      ctx.change((state) => {
        const target = state.ingredients.find((x) => x.id === existing.id);
        if (target) target.archived = today();
      });
      ctx.notify("Ingredient archived");
      onDone(null);
    } else if (pick === "delete") {
      ctx.change((state) => {
        state.ingredients = state.ingredients.filter((x) => x.id !== existing.id);
      });
      ctx.notify("Ingredient deleted");
      onDone(null);
    }
  };

  return (
    <Sheet
      open
      title={existing ? "Edit ingredient" : "New ingredient"}
      dirty={dirty}
      onClose={closeBack}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassButton material="tinted" className="bg-[#0088ff] text-white" onClick={save}>
            Save
          </GlassButton>
        </>
      }
    >
      <Rows>
        <Row label="Name">
          <input
            aria-label="Ingredient name"
            placeholder="e.g. Chicken breast"
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            className={`${fieldClass} w-full max-w-[14rem]`}
          />
        </Row>
        <Row label="Category">
          <Select
            label="Category"
            value={draft.category}
            onChange={(v) => setDraft((d) => ({ ...d, category: v }))}
            options={catOptions}
          />
        </Row>
        <Row label="Unit">
          <Select
            label="Base unit"
            value={draft.unit}
            onChange={(v) => setDraft((d) => ({ ...d, unit: v }))}
            options={unitOptions}
          />
        </Row>
        <Row label="Standard price">
          <input
            aria-label="Standard price"
            type="number"
            step="0.01"
            min="0"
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

      <BlockTitle hint={nutrBasisLabel(draft.unit)}>Nutrition</BlockTitle>
      <Rows>
        <Row label="Protein (g)">
          <input
            aria-label="Protein in grams"
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={draft.protein}
            onChange={(e) => setDraft((d) => ({ ...d, protein: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
        </Row>
        <Row label="Carbs (g)">
          <input
            aria-label="Carbs in grams"
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={draft.carb}
            onChange={(e) => setDraft((d) => ({ ...d, carb: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
        </Row>
        <Row label="Fat (g)">
          <input
            aria-label="Fat in grams"
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={draft.fat}
            onChange={(e) => setDraft((d) => ({ ...d, fat: e.target.value }))}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
        </Row>
      </Rows>

      <BlockTitle hint="optional">Micronutrients</BlockTitle>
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
              className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-current/5 p-2"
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
                type="number"
                step="any"
                min="0"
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
              <Select
                label="Micronutrient unit"
                value={m.unit}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    micro: d.micro.map((x) => (x.id === m.id ? { ...x, unit: v } : x)),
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
                className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={idx === draft.micro.length - 1}
                onClick={() => setDraft((d) => ({ ...d, micro: moveItem(d.micro, idx, 1) }))}
                className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                aria-label="Remove micronutrient"
                onClick={() =>
                  setDraft((d) => ({ ...d, micro: d.micro.filter((x) => x.id !== m.id) }))
                }
                className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm text-red-600 dark:text-red-400"
              >
                ✕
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
          className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium"
        >
          + Add micronutrient
        </button>
      </div>

      <BlockTitle>Description</BlockTitle>
      <textarea
        aria-label="Description"
        rows={3}
        placeholder="Research findings, brand notes…"
        value={draft.notes}
        onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
        className={`${fieldClass} h-auto min-h-24 w-full py-2.5`}
      />

      {existing && (
        <DangerButton onClick={() => void handleDelete()}>Delete ingredient</DangerButton>
      )}
    </Sheet>
  );
}

export function IngredientEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "ingredient-edit" ? n : null));
  if (!open || !value) return null;
  const existing = value.id ? ctx.data.ingredients.find((x) => x.id === value.id) : undefined;
  return (
    <IngredientEditorForm
      key={`${value.id ?? "new"}-${value.fromView ? "v" : "l"}`}
      ctx={ctx}
      existing={existing}
      fromView={value.fromView}
      onDone={(nextNav) => ctx.go(nextNav)}
    />
  );
}
