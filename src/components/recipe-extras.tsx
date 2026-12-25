import { useMemo, useState } from "react";

import { Hint, fieldClass, parseDecimal } from "@/components/ui";
import {
  EXP_STATUSES,
  type Recipe,
  STATUS_COLORS,
  blankNutrition,
  experimentsOf,
  ingGroups,
  matchesByName,
  nextId,
  optColor,
  optNames,
  parseAmount,
  recipeTotals,
  rowName,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtNutrLine, recipeNutrition } from "@/lib/nutrition";
import {
  ING_UNITS,
  SAME_FAMILY,
  type Unit,
  amountIn,
  eur,
  fmtNum,
  fmtQty,
  normUnit,
  stdPriceUnitLabel,
  today,
} from "@/lib/units";
import {
  BlockTitle,
  ChoicePopover,
  FormDialog,
  GlassButton,
  GlassSelect,
  GlassTabs,
  InfoDialog,
  Row,
  Rows,
  TAB_HIGHLIGHT,
} from "@/ui";

/* ---------- Image viewer dialog ---------- */

/** Shows a photo saved before uploads were paused; `onRemove` offers to take it off. */
export function ImageViewerSheet({
  src,
  meta,
  onRemove,
  onClose,
}: {
  src: string | null;
  meta?: string;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const [lastSrc, setLastSrc] = useState(src);
  if (src && src !== lastSrc) setLastSrc(src);
  const shown = src ?? lastSrc;

  return (
    <InfoDialog open={Boolean(src)} title="Experiment image" onClose={onClose}>
      {meta && <Hint>{meta}</Hint>}
      {shown && (
        <img
          src={shown}
          alt="Experiment photo"
          className="max-h-[60dvh] w-full rounded-2xl object-contain"
        />
      )}
      {onRemove && (
        <button
          type="button"
          onClick={() => {
            onRemove();
            onClose();
          }}
          className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 dark:text-red-400"
        >
          Remove photo
        </button>
      )}
    </InfoDialog>
  );
}

/* ---------- Quick new ingredient dialog (opened from Recipe editor) ---------- */

const ING_UNIT_OPTIONS = [
  { value: "", label: "None" },
  ...ING_UNITS.map((u) => ({ value: u, label: u })),
];

export function QuickIngredientSheet({
  open,
  ctx,
  onCreated,
  onClose,
}: {
  open: boolean;
  ctx: AppCtx;
  onCreated: (created: { id: string; name: string; unit: string }) => void;
  onClose: () => void;
}) {
  const cats = useMemo(() => optNames(ctx.data, "categories"), [ctx.data]);
  const defaultCat = cats.includes("Other") ? "Other" : (cats[0] ?? "Other");
  const [name, setName] = useState("");
  const [category, setCategory] = useState(defaultCat);
  const [unit, setUnit] = useState("kg");
  const [stdPriceText, setStdPriceText] = useState("");
  const [tried, setTried] = useState(false);
  const dirty = Boolean(name.trim() || stdPriceText.trim());

  const catChoices = useMemo(
    () => cats.map((c) => ({ value: c, label: c, colour: optColor(ctx.data, "categories", c) })),
    [cats, ctx.data],
  );
  const catOptions = useMemo(() => cats.map((c) => ({ value: c, label: c })), [cats]);

  let nameError: string | undefined;
  if (tried) {
    const trimmed = name.trim();
    if (!trimmed) nameError = "Enter a name.";
    else if (matchesByName(ctx.data.ingredients, trimmed).length > 0) {
      nameError = `“${trimmed}” already exists.`;
    }
  }

  const resetAndClose = () => {
    setName("");
    setCategory(defaultCat);
    setUnit("kg");
    setStdPriceText("");
    setTried(false);
    onClose();
  };

  const save = () => {
    setTried(true);
    const trimmed = name.trim();
    if (!trimmed || matchesByName(ctx.data.ingredients, trimmed).length > 0) return;

    const rawPrice = parseDecimal(stdPriceText);
    const std_price = rawPrice !== null && rawPrice > 0 ? Math.round(rawPrice * 100) / 100 : "";
    const id = nextId("ingredients");
    ctx.change((draft) => {
      draft.ingredients.push({
        id,
        name: trimmed,
        category: category || "Other",
        unit,
        std_price,
        nutrition: blankNutrition(),
        notes: "",
        tags: [],
        created: today(),
        updated: today(),
      });
    });
    onCreated({ id, name: trimmed, unit });
    ctx.notify("Ingredient added");
    resetAndClose();
  };

  return (
    <FormDialog
      open={open}
      title="New ingredient"
      dirty={dirty}
      onClose={resetAndClose}
      onSave={save}
    >
      <Rows>
        <Row label="Name" error={nameError}>
          <input
            aria-label="Ingredient name"
            aria-invalid={nameError ? true : undefined}
            placeholder="Ingredient name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${fieldClass} w-full max-w-[13rem]`}
          />
        </Row>
        <Row label="Category">
          {catChoices.length <= 10 ? (
            <ChoicePopover
              title="Category"
              value={category}
              options={catChoices}
              onChange={setCategory}
            />
          ) : (
            <GlassSelect
              label="Category"
              search="Search categories"
              value={category}
              onValueChange={(v) => setCategory(v ?? "")}
              options={catOptions}
              className="w-40"
            />
          )}
        </Row>
        <Row label="Unit">
          <GlassTabs
            aria-label="Base unit"
            size="sm"
            highlightClassName={TAB_HIGHLIGHT}
            value={unit}
            onValueChange={setUnit}
            options={ING_UNIT_OPTIONS}
          />
        </Row>
        <Row label="Standard price">
          <input
            aria-label="Standard price"
            type="text"
            inputMode="decimal"
            placeholder="7.00"
            value={stdPriceText}
            onChange={(e) => setStdPriceText(e.target.value)}
            className={`${fieldClass} w-24 text-right tabular-nums`}
          />
          <span className="text-xs text-neutral-500">{stdPriceUnitLabel(unit)}</span>
        </Row>
      </Rows>
    </FormDialog>
  );
}

/* ---------- Quick-add experiment dialog ---------- */

const EXP_STATUS_CHOICES = EXP_STATUSES.map((s) => ({
  value: s,
  label: s,
  colour: STATUS_COLORS[s] ?? "gray",
}));

function QuickExpForm({
  ctx,
  recipe,
  onClose,
}: {
  ctx: AppCtx;
  recipe: Recipe;
  onClose: () => void;
}) {
  const lastStatus = experimentsOf(ctx.data, recipe.id).at(-1)?.status || "New";
  const [date, setDate] = useState(() => today());
  const [status, setStatus] = useState(lastStatus);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const dirty = Boolean(note.trim());
  const noteError = tried && !note.trim() ? "Write a note first." : undefined;

  const save = () => {
    setTried(true);
    const trimmed = note.trim();
    if (!trimmed) return;
    ctx.change((draft) => {
      draft.experiments.push({
        id: nextId("experiments"),
        recipe_id: recipe.id,
        date: date || today(),
        status: status || "New",
        note: trimmed,
      });
    });
    ctx.notify("Experiment added");
    onClose();
  };

  return (
    <FormDialog
      open
      title={`${recipe.name || "Untitled"} · Experiment`}
      dirty={dirty}
      onClose={onClose}
      onSave={save}
    >
      <Rows>
        <Row label="Date">
          <input
            aria-label="Experiment date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${fieldClass} w-40`}
          />
        </Row>
        <Row label="Status">
          <ChoicePopover
            title="Experiment status"
            value={status}
            options={EXP_STATUS_CHOICES}
            onChange={setStatus}
          />
        </Row>
      </Rows>

      <div>
        <textarea
          aria-label="Experiment note"
          aria-invalid={noteError ? true : undefined}
          rows={4}
          placeholder="What did you change, how did it turn out, what to try next?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${fieldClass} h-auto min-h-28 w-full py-2.5`}
        />
        {noteError && (
          <p role="alert" className="mt-1 text-sm font-medium text-red-600 dark:text-red-400">
            {noteError}
          </p>
        )}
      </div>
    </FormDialog>
  );
}

export function QuickExpSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "new-exp" ? n : null));
  if (!open || !value) return null;
  const recipe = ctx.data.recipes.find((x) => x.id === value.id);
  if (!recipe) return null;
  return (
    <QuickExpForm
      key={recipe.id}
      ctx={ctx}
      recipe={recipe}
      onClose={() => ctx.go({ kind: "recipe", id: recipe.id })}
    />
  );
}

/* ---------- Recipe scaling calculator dialog ---------- */

function ScaleForm({ ctx, recipe, onClose }: { ctx: AppCtx; recipe: Recipe; onClose: () => void }) {
  const [factor, setFactor] = useState(1);
  const [units, setUnits] = useState<(Unit | "")[]>(() =>
    recipe.ingredients.map((r) => normUnit(r.unit)),
  );
  const [editedKey, setEditedKey] = useState<string | null>(null);
  const [editedVal, setEditedVal] = useState("");
  const [nutrScope, setNutrScope] = useState<"serving" | "whole">("serving");

  const baseServ = recipe.servings > 0 ? recipe.servings : 0;
  const { tot, missing } = useMemo(
    () => recipeTotals(ctx.data, recipe.ingredients),
    [ctx.data, recipe.ingredients],
  );
  const nn = useMemo(
    () => recipeNutrition(ctx.data, recipe.ingredients),
    [ctx.data, recipe.ingredients],
  );
  const groups = useMemo(() => ingGroups(recipe.ingredients), [recipe.ingredients]);

  const servingsValue =
    editedKey === "servings" ? editedVal : baseServ > 0 ? fmtQty(baseServ * factor) : "";

  const handleServingsChange = (raw: string) => {
    setEditedKey("servings");
    setEditedVal(raw);
    const v = parseDecimal(raw);
    if (v !== null && v > 0 && baseServ > 0) setFactor(v / baseServ);
  };

  const handleRowAmountChange = (i: number, raw: string) => {
    setEditedKey(`row-${i}`);
    setEditedVal(raw);
    const v = parseDecimal(raw);
    const row = recipe.ingredients[i];
    if (!row || v === null || !(v > 0)) return;
    const base = amountIn(row.amount, row.unit, units[i]);
    if (base > 0) setFactor(v / base);
  };

  const handleReset = () => {
    setFactor(1);
    setUnits(recipe.ingredients.map((r) => normUnit(r.unit)));
    setEditedKey(null);
    setEditedVal("");
    setNutrScope("serving");
  };

  const unitChanged = recipe.ingredients.some(
    (r, i) => (parseDecimal(String(r.amount ?? "")) ?? 0) > 0 && units[i] !== normUnit(r.unit),
  );
  const dirty = factor !== 1 || unitChanged;

  const save = () => {
    if (!dirty) {
      onClose();
      return;
    }
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === recipe.id);
      if (!target) return;
      target.ingredients.forEach((r, i) => {
        if (!((parseDecimal(String(r.amount ?? "")) ?? 0) > 0)) return;
        const u = units[i];
        const scaled = parseAmount(fmtQty(amountIn(r.amount, r.unit, u) * factor));
        if (editedKey === `row-${i}`) {
          const typed = parseDecimal(editedVal);
          r.amount = typed !== null && typed > 0 ? typed : scaled;
        } else {
          r.amount = scaled;
        }
        if (u) r.unit = u;
      });
      if (baseServ > 0) {
        const typedServ = editedKey === "servings" ? parseDecimal(editedVal) : null;
        target.servings =
          typedServ !== null && typedServ > 0 ? typedServ : +fmtQty(baseServ * factor);
      }
      target.updated = today();
    });
    ctx.notify("Recipe scaled");
    onClose();
  };

  const hasMultiServ = baseServ > 0 && baseServ !== 1;
  const activeScope = hasMultiServ ? nutrScope : "whole";
  const origK = activeScope === "serving" ? 1 / baseServ : 1;
  const scaledK = activeScope === "serving" ? 1 / baseServ : factor;

  return (
    <FormDialog
      open
      title={`${recipe.name || "Untitled"} · Scale`}
      dirty={dirty}
      onClose={onClose}
      onSave={save}
    >
      <Hint>
        Type the amount you have for any ingredient, or the servings you want. Every other amount
        follows the original ratio. Save overwrites this recipe.
      </Hint>

      <div className="flex justify-end">
        <GlassButton size="sm" onClick={handleReset}>
          Reset
        </GlassButton>
      </div>

      <Rows>
        <Row label="Factor">
          <span className="font-semibold tabular-nums">× {fmtQty(factor)}</span>
        </Row>
        <Row label="Servings">
          <input
            aria-label="Target servings"
            type="text"
            inputMode="decimal"
            disabled={!(baseServ > 0)}
            placeholder={baseServ > 0 ? "" : "not set"}
            value={servingsValue}
            onChange={(e) => handleServingsChange(e.target.value)}
            className={`${fieldClass} w-28 text-right tabular-nums`}
          />
        </Row>
        <Row label="Total price">
          <span className="font-medium tabular-nums">
            {eur(tot * factor)}
            {missing > 0 && (
              <span className="text-xs text-neutral-500"> ({missing} without price)</span>
            )}
          </span>
        </Row>
        <Row label="Nutrition">
          {nn.known ? (
            <span className="text-sm tabular-nums">{fmtNutrLine(nn, factor)}</span>
          ) : null}
        </Row>
        {nn.known && baseServ > 0 && (
          <Row label="Per serving">
            <span className="text-sm tabular-nums">{fmtNutrLine(nn, 1 / baseServ)}</span>
          </Row>
        )}
      </Rows>

      <BlockTitle>Ingredients</BlockTitle>
      <div className="flex flex-col gap-3">
        {groups.map((g) => (
          <div key={g.name || "ungrouped"} className="flex flex-col gap-1.5">
            {g.name && (
              <h4 className="px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                {g.name}
              </h4>
            )}
            <Rows>
              {g.rows.map(({ r, i }) => {
                const hasAmt = (parseDecimal(String(r.amount ?? "")) ?? 0) > 0;
                const name = rowName(ctx.data, r);
                const u = units[i];
                const fam = u ? SAME_FAMILY[u] : undefined;
                const val =
                  editedKey === `row-${i}`
                    ? editedVal
                    : hasAmt
                      ? fmtQty(amountIn(r.amount, r.unit, u) * factor)
                      : "";
                return (
                  <div
                    key={`${name}-${i}`}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-black/5 py-2 last:border-b-0 dark:border-white/10"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {name}
                        {r.note && (
                          <span className="font-normal text-neutral-500"> — {r.note}</span>
                        )}
                      </span>
                      {hasAmt && (
                        <span className="block text-xs text-neutral-500">
                          original {r.amount} {r.unit}
                        </span>
                      )}
                    </span>
                    {hasAmt ? (
                      <span className="flex shrink-0 items-center gap-1.5">
                        <input
                          aria-label={`${name} scaled amount`}
                          type="text"
                          inputMode="decimal"
                          value={val}
                          onChange={(e) => handleRowAmountChange(i, e.target.value)}
                          className={`${fieldClass} w-24 text-right tabular-nums`}
                        />
                        {fam ? (
                          <GlassTabs
                            aria-label={`${name} unit`}
                            size="sm"
                            highlightClassName={TAB_HIGHLIGHT}
                            value={u}
                            onValueChange={(nextU) => {
                              setEditedKey(null);
                              setUnits((arr) =>
                                arr.map((cur, idx) => (idx === i ? (nextU as Unit) : cur)),
                              );
                            }}
                            options={fam.map((o) => ({ value: o, label: o }))}
                          />
                        ) : (
                          <span className="w-10 text-sm text-neutral-500">{u || r.unit}</span>
                        )}
                      </span>
                    ) : (
                      <span className="text-xs text-neutral-500">as needed</span>
                    )}
                  </div>
                );
              })}
            </Rows>
          </div>
        ))}
      </div>

      {nn.known && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="text-xs font-semibold tracking-wide uppercase opacity-60">Nutrition</h3>
            {hasMultiServ ? (
              <GlassTabs
                aria-label="Scaled nutrition scope"
                size="sm"
                highlightClassName={TAB_HIGHLIGHT}
                value={activeScope}
                onValueChange={(v) => setNutrScope(v as "serving" | "whole")}
                options={[
                  { value: "serving", label: `1/${fmtQty(baseServ * factor)}` },
                  { value: "whole", label: "Whole" },
                ]}
              />
            ) : (
              <span className="text-xs opacity-60">whole recipe</span>
            )}
          </div>
          <Rows>
            <Row label={`Protein (orig ${fmtNum(nn.protein * origK)} g)`}>
              <span className="font-medium tabular-nums">{fmtNum(nn.protein * scaledK)} g</span>
            </Row>
            <Row label={`Carbs (orig ${fmtNum(nn.carb * origK)} g)`}>
              <span className="font-medium tabular-nums">{fmtNum(nn.carb * scaledK)} g</span>
            </Row>
            <Row label={`Fat (orig ${fmtNum(nn.fat * origK)} g)`}>
              <span className="font-medium tabular-nums">{fmtNum(nn.fat * scaledK)} g</span>
            </Row>
            <Row label={`Energy (orig ≈ ${Math.round(nn.kcal * origK)} kcal)`}>
              <span className="font-medium tabular-nums">
                ≈ {Math.round(nn.kcal * scaledK)} kcal
              </span>
            </Row>
            {nn.micro.map((m) => {
              const u = m.unit ? ` ${m.unit}` : "";
              return (
                <Row
                  key={`${m.name}-${m.unit}`}
                  label={`${m.name} (orig ${fmtNum(m.amount * origK)}${u})`}
                >
                  <span className="font-medium tabular-nums">
                    {fmtNum(m.amount * scaledK)}
                    {u}
                  </span>
                </Row>
              );
            })}
          </Rows>
        </>
      )}
    </FormDialog>
  );
}

export function ScaleSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "scale" ? n : null));
  if (!open || !value) return null;
  const recipe = ctx.data.recipes.find((x) => x.id === value.id);
  if (!recipe) return null;
  return (
    <ScaleForm
      key={recipe.id}
      ctx={ctx}
      recipe={recipe}
      onClose={() => ctx.go({ kind: "recipe", id: recipe.id })}
    />
  );
}
