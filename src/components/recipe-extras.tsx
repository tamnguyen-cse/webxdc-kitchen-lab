import { useMemo, useRef, useState } from "react";

import { tell } from "@/components/ask";
import { Sheet } from "@/components/sheet";
import { BlockTitle, Hint, Row, Rows, Select, fieldClass } from "@/components/ui";
import {
  EXP_STATUSES,
  type Recipe,
  blankNutrition,
  downscaleImage,
  ingByName,
  ingGroups,
  nextId,
  optNames,
  recipeTotals,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtNutrLine, recipeNutrition } from "@/lib/nutrition";
import {
  ING_UNITS,
  SAME_FAMILY,
  UNIT_FULL,
  type Unit,
  amountIn,
  eur,
  fmtNum,
  fmtQty,
  normUnit,
  stdPriceUnitLabel,
  today,
} from "@/lib/units";
import { GlassButton, GlassDialogClose, GlassTabs, TAB_HIGHLIGHT } from "@/ui";

/* ---------- Image viewer sheet ---------- */

export function ImageViewerSheet({
  src,
  meta,
  readOnly,
  onReplace,
  onRemove,
  onClose,
}: {
  src: string | null;
  meta?: string;
  readOnly?: boolean;
  onReplace?: (dataUrl: string) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastSrc, setLastSrc] = useState(src);
  if (src && src !== lastSrc) setLastSrc(src);
  const shown = src ?? lastSrc;

  const handleFile = async (file: File | undefined) => {
    if (!file || !onReplace) return;
    try {
      const dataUrl = await downscaleImage(file);
      onReplace(dataUrl);
    } catch (err) {
      await tell("Could not load image", err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <Sheet
      open={Boolean(src)}
      title="Experiment image"
      onClose={onClose}
      footer={
        readOnly ? (
          <GlassDialogClose variant="solid">Close</GlassDialogClose>
        ) : (
          <>
            {onRemove && (
              <GlassDialogClose
                variant="destructive"
                onClick={() => {
                  onRemove();
                  onClose();
                }}
              >
                Remove
              </GlassDialogClose>
            )}
            {onReplace && (
              <GlassButton onClick={() => inputRef.current?.click()}>Replace</GlassButton>
            )}
            <GlassDialogClose variant="solid">Done</GlassDialogClose>
          </>
        )
      }
    >
      {meta && <Hint>{meta}</Hint>}
      {shown && (
        <img
          src={shown}
          alt="Experiment photo"
          className="max-h-[60dvh] w-full rounded-2xl object-contain"
        />
      )}
      {!readOnly && (
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void handleFile(file);
          }}
        />
      )}
    </Sheet>
  );
}

/* ---------- Quick new ingredient sheet (opened from Recipe editor) ---------- */

export function QuickIngredientSheet({
  open,
  ctx,
  onCreated,
  onClose,
}: {
  open: boolean;
  ctx: AppCtx;
  onCreated: (name: string, unit: string) => void;
  onClose: () => void;
}) {
  const cats = useMemo(() => optNames(ctx.data, "categories"), [ctx.data]);
  const defaultCat = cats.includes("Other") ? "Other" : (cats[0] ?? "Other");
  const [name, setName] = useState("");
  const [category, setCategory] = useState(defaultCat);
  const [unit, setUnit] = useState("kg");
  const [stdPriceText, setStdPriceText] = useState("");
  const dirty = Boolean(name.trim() || stdPriceText.trim());

  const resetAndClose = () => {
    setName("");
    setCategory(defaultCat);
    setUnit("kg");
    setStdPriceText("");
    onClose();
  };

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      void tell("Give the ingredient a name first.");
      return;
    }
    if (ingByName(ctx.data, trimmed)) {
      void tell(`“${trimmed}” already exists in your ingredients.`);
      return;
    }
    const rawPrice = parseFloat(stdPriceText);
    const std_price =
      Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice * 100) / 100 : "";
    ctx.change((draft) => {
      draft.ingredients.push({
        id: nextId("ingredients"),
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
    onCreated(trimmed, unit);
    ctx.notify("Ingredient added");
    resetAndClose();
  };

  const unitOptions = useMemo(
    () => [
      { value: "", label: "— no unit —" },
      ...ING_UNITS.map((u) => ({ value: u, label: `${u} (${UNIT_FULL[u]})` })),
    ],
    [],
  );

  return (
    <Sheet
      open={open}
      title="New ingredient"
      dirty={dirty}
      onClose={resetAndClose}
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
            placeholder="Ingredient name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${fieldClass} w-full max-w-[13rem]`}
          />
        </Row>
        <Row label="Category">
          <Select
            label="Category"
            value={category}
            onChange={setCategory}
            options={cats.map((c) => ({ value: c, label: c }))}
          />
        </Row>
        <Row label="Unit">
          <Select label="Base unit" value={unit} onChange={setUnit} options={unitOptions} />
        </Row>
        <Row label="Standard price">
          <input
            aria-label="Standard price"
            type="number"
            step="0.01"
            min="0"
            placeholder="7.00"
            value={stdPriceText}
            onChange={(e) => setStdPriceText(e.target.value)}
            className={`${fieldClass} w-24 text-right tabular-nums`}
          />
          <span className="text-xs text-neutral-500">{stdPriceUnitLabel(unit)}</span>
        </Row>
      </Rows>
    </Sheet>
  );
}

/* ---------- Quick-add experiment sheet ---------- */

function QuickExpForm({
  ctx,
  recipe,
  onClose,
}: {
  ctx: AppCtx;
  recipe: Recipe;
  onClose: () => void;
}) {
  const lastStatus = recipe.experiment_log[recipe.experiment_log.length - 1]?.status || "New";
  const [date, setDate] = useState(() => today());
  const [status, setStatus] = useState(lastStatus);
  const [note, setNote] = useState("");
  const [img, setImg] = useState("");
  const [viewingImg, setViewingImg] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = Boolean(note.trim() || img);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setImg(await downscaleImage(file));
    } catch (err) {
      await tell("Could not load image", err instanceof Error ? err.message : String(err));
    }
  };

  const save = () => {
    const trimmed = note.trim();
    if (!trimmed && !img) {
      void tell("Write a note or attach an image.");
      return;
    }
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === recipe.id);
      if (!target) return;
      target.experiment_log.push({
        date: date || today(),
        status: status || "New",
        note: trimmed,
        img,
      });
      target.updated = today();
    });
    ctx.notify("Experiment added");
    onClose();
  };

  return (
    <>
      <Sheet
        open
        title={`${recipe.name || "Untitled"} · Experiment`}
        dirty={dirty}
        onClose={onClose}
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
            <Select
              label="Experiment status"
              value={status}
              onChange={setStatus}
              options={EXP_STATUSES.map((s) => ({ value: s, label: s }))}
            />
          </Row>
          <Row label="Photo">
            {img ? (
              <span className="flex items-center gap-2">
                <button type="button" onClick={() => setViewingImg(true)}>
                  <img src={img} alt="Experiment" className="size-10 rounded-lg object-cover" />
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="h-9 rounded-xl bg-current/8 px-3 text-xs font-medium"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => setImg("")}
                  className="h-9 rounded-xl bg-current/8 px-3 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  Remove
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-9 rounded-xl bg-current/8 px-3 text-sm font-medium"
              >
                Attach photo
              </button>
            )}
          </Row>
        </Rows>

        <textarea
          aria-label="Experiment note"
          rows={4}
          placeholder="What did you change, how did it turn out, what to try next?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${fieldClass} h-auto min-h-28 w-full py-2.5`}
        />

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void handleFile(file);
          }}
        />
      </Sheet>

      <ImageViewerSheet
        src={viewingImg ? img : null}
        readOnly
        onClose={() => setViewingImg(false)}
      />
    </>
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

/* ---------- Recipe scaling calculator sheet ---------- */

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
    const v = parseFloat(raw);
    if (v > 0 && baseServ > 0) setFactor(v / baseServ);
  };

  const handleRowAmountChange = (i: number, raw: string) => {
    setEditedKey(`row-${i}`);
    setEditedVal(raw);
    const v = parseFloat(raw);
    const row = recipe.ingredients[i];
    if (!row || !(v > 0)) return;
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

  const save = () => {
    const unitChanged = recipe.ingredients.some(
      (r, i) => parseFloat(String(r.amount ?? "")) > 0 && units[i] !== normUnit(r.unit),
    );
    if (factor === 1 && !unitChanged) {
      onClose();
      return;
    }
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === recipe.id);
      if (!target) return;
      target.ingredients.forEach((r, i) => {
        if (!(parseFloat(String(r.amount ?? "")) > 0)) return;
        const u = units[i];
        if (editedKey === `row-${i}`) {
          const typed = parseFloat(editedVal);
          r.amount = typed > 0 ? String(typed) : fmtQty(amountIn(r.amount, r.unit, u) * factor);
        } else {
          r.amount = fmtQty(amountIn(r.amount, r.unit, u) * factor);
        }
        if (u) r.unit = u;
      });
      if (baseServ > 0) {
        const typedServ = editedKey === "servings" ? parseFloat(editedVal) : NaN;
        target.servings = typedServ > 0 ? typedServ : +fmtQty(baseServ * factor);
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
    <Sheet
      open
      title={`${recipe.name || "Untitled"} · Scale`}
      onClose={onClose}
      footer={
        <>
          <GlassButton onClick={handleReset}>Reset</GlassButton>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassButton material="tinted" className="bg-[#0088ff] text-white" onClick={save}>
            Save
          </GlassButton>
        </>
      }
    >
      <Hint>
        Type the amount you have for any ingredient, or the servings you want. Every other amount
        follows the original ratio. Save overwrites this recipe.
      </Hint>

      <Rows>
        <Row label="Factor">
          <span className="font-semibold tabular-nums">× {fmtQty(factor)}</span>
        </Row>
        <Row label="Servings">
          <input
            aria-label="Target servings"
            type="number"
            step="any"
            min="0"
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
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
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
                const hasAmt = parseFloat(String(r.amount ?? "")) > 0;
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
                    key={`${r.item}-${i}`}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-black/5 py-2 last:border-b-0 dark:border-white/10"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {r.item}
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
                          aria-label={`${r.item} scaled amount`}
                          type="number"
                          step="any"
                          min="0"
                          value={val}
                          onChange={(e) => handleRowAmountChange(i, e.target.value)}
                          className={`${fieldClass} w-24 text-right tabular-nums`}
                        />
                        {fam ? (
                          <Select
                            label={`${r.item} unit`}
                            value={u}
                            onChange={(nextU) => {
                              setEditedKey(null);
                              setUnits((arr) =>
                                arr.map((cur, idx) => (idx === i ? (nextU as Unit) : cur)),
                              );
                            }}
                            options={fam.map((o) => ({ value: o, label: o }))}
                            className="w-20"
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
    </Sheet>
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
