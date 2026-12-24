import { useMemo, useState } from "react";

import { ask, confirmArchive, confirmDeleteOrArchive, tell } from "@/components/ask";
import { type NameRef, PickCancelled, recipePicker } from "@/components/pick-entry";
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
  type AppState,
  MEAL_SLOTS,
  type MealCollectionKey,
  type MealDay,
  type MealEntry,
  dayOn,
  hashColor,
  live,
  mealName,
  nextId,
  recipeOf,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtMacros, mealDayNutrition, mealEntryNutrition } from "@/lib/nutrition";
import { fmtNum, plural, today } from "@/lib/units";
import { GlassButton, GlassDialogClose, TINTED } from "@/ui";

/** Ask to archive or delete a meal day (or delete forever when archived) and apply the choice. */
export async function runDeleteMealDay(
  ctx: AppCtx,
  col: MealCollectionKey,
  day: MealDay,
  onDone?: () => void,
): Promise<void> {
  const pick = await confirmDeleteOrArchive(day.date, { archived: Boolean(day.archived) });
  if (pick === "archive") {
    ctx.change((draft) => {
      const rec = draft[col].find((x) => x.id === day.id);
      if (rec) rec.archived = today();
    });
    onDone?.();
    ctx.notify("Day archived");
  } else if (pick === "delete") {
    ctx.change((draft) => {
      draft[col] = draft[col].filter((x) => x.id !== day.id);
    });
    onDone?.();
    ctx.notify("Day deleted");
  }
}

export function MealDayViewPage({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const target =
    nav?.kind === "meal"
      ? { col: nav.col, id: nav.id }
      : nav?.kind === "meal-edit" && nav.fromView
        ? { col: nav.col, id: nav.id ?? nav.copyOf }
        : null;
  const day = target ? ctx.data[target.col].find((x) => x.id === target.id) : undefined;
  const open = Boolean(target && day);

  if (!target || !day) return null;

  const { col } = target;
  const isPlan = col === "meal_plan";
  const arch = Boolean(day.archived);
  const nn = mealDayNutrition(ctx.data, day.meals);
  const mealRows = day.meals.filter((m) => m.recipe_id || m.title || m.slot || m.note);

  const duplicate = () =>
    ctx.go({ kind: "meal-edit", col, id: null, fromView: true, copyOf: day.id });

  const copyToLog = async () => {
    const meals = day.meals.map((m) => ({ ...m }));
    if (!meals.length) {
      await tell("No meals to copy", "This planned day has no meals yet.");
      return;
    }
    const existing = dayOn(ctx.data, "meal_log", day.date);
    if (existing) {
      const yes = await ask(
        `Add to ${day.date} log?`,
        `A meal log for ${day.date} already exists. Add the ${plural(meals.length, "planned meal")} to it?`,
        "Add meals",
      );
      if (!yes) return;
      ctx.change((draft) => {
        const dest = draft.meal_log.find((x) => x.id === existing.id);
        if (dest) {
          dest.meals = [...dest.meals, ...meals];
          dest.updated = today();
        }
      });
      ctx.switchTab("meal_log");
      ctx.go({ kind: "meal", col: "meal_log", id: existing.id });
      ctx.notify("Meals added to log");
      return;
    }
    const created: MealDay = {
      id: nextId("meal_log"),
      date: day.date,
      meals,
      created: today(),
      updated: today(),
    };
    ctx.change((draft) => {
      draft.meal_log.push(created);
    });
    ctx.switchTab("meal_log");
    ctx.go({ kind: "meal", col: "meal_log", id: created.id });
    ctx.notify("Copied to Meal log");
  };

  const handleArchive = async () => {
    if (!(await confirmArchive(day.date))) return;
    ctx.change((draft) => {
      const rec = draft[col].find((x) => x.id === day.id);
      if (rec) rec.archived = today();
    });
    ctx.go(null);
    ctx.notify("Day archived");
  };

  const handleRestore = async () => {
    if (dayOn(ctx.data, col, day.date)) {
      await tell(
        `${day.date} already has an active day.`,
        "Archive that day or change its date, then restore this one.",
      );
      return;
    }
    ctx.change((draft) => {
      const rec = draft[col].find((x) => x.id === day.id);
      if (rec) delete rec.archived;
    });
    ctx.notify("Day restored");
  };

  const handleDelete = () => runDeleteMealDay(ctx, col, day, () => ctx.go(null));

  const more = arch
    ? [{ label: "Delete forever", destructive: true, run: () => void handleDelete() }]
    : [
        ...(isPlan ? [{ label: "Copy to Meal log", run: () => void copyToLog() }] : []),
        { label: "Duplicate", run: duplicate },
        { label: "Archive", run: () => void handleArchive() },
        { label: "Delete", destructive: true, run: () => void handleDelete() },
      ];

  return (
    <RecordPage
      open={open}
      crumb={`${isPlan ? "Meal plan" : "Meal log"}${arch ? " / Archive" : ""}`}
      title={day.date || "Untitled"}
      onClose={() => ctx.go(null)}
      main={
        arch ? (
          <GlassButton
            material="tinted"
            className="bg-[#0088ff] text-white"
            onClick={() => void handleRestore()}
          >
            Restore
          </GlassButton>
        ) : (
          <GlassButton
            material="tinted"
            className={TINTED}
            onClick={() => ctx.go({ kind: "meal-edit", col, id: day.id, fromView: true })}
          >
            Edit
          </GlassButton>
        )
      }
      more={more}
    >
      {arch && (
        <Banner>
          <span className="flex flex-wrap items-center gap-2">
            <Pill text={`Archived ${day.archived}`} colour="gray" />
            <span className="text-neutral-500">
              Hidden from active lists. Restore it to edit or use it again.
            </span>
          </span>
        </Banner>
      )}

      <Rows>
        <Row label="Meals">
          {day.meals.length ? (
            plural(day.meals.length, "meal")
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
        </Row>
        <Row label="Nutrition">
          {nn.known ? (
            <span className="text-sm tabular-nums">
              {fmtMacros(nn)} · ≈ {Math.round(nn.kcal)} kcal
              {nn.missing > 0 && (
                <span className="text-xs text-neutral-500">
                  {" "}
                  ({nn.missing} without nutrition info)
                </span>
              )}
            </span>
          ) : (
            <span className="text-neutral-400">Empty</span>
          )}
        </Row>
        <Row label="Created">{day.created || "—"}</Row>
        <Row label="Updated">{day.updated || day.created || "—"}</Row>
      </Rows>

      <BlockTitle hint={plural(mealRows.length, "meal")}>Meals</BlockTitle>
      {mealRows.length === 0 ? (
        <Panel>
          <Hint>No meals yet — tap Edit to add some.</Hint>
        </Panel>
      ) : (
        <Rows>
          {keyedItems(
            mealRows,
            (m) => `${m.slot}-${m.recipe_id ?? m.title}-${m.servings}-${m.note}`,
          ).map(({ key, item: m }) => {
            const rec = recipeOf(ctx.data, m);
            const name = mealName(ctx.data, m);
            const e = mealEntryNutrition(ctx.data, m);
            const servText = m.servings !== "" ? plural(m.servings, "serving") : "";
            const right = [servText, e ? `≈ ${Math.round(e.kcal)} kcal` : ""]
              .filter(Boolean)
              .join(" · ");
            return (
              <div
                key={key}
                className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-black/5 py-2 last:border-b-0 dark:border-white/10"
              >
                <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {m.slot && <Pill text={m.slot} colour={hashColor(m.slot)} />}
                  {rec && !rec.deleted ? (
                    <button
                      type="button"
                      onClick={() => {
                        ctx.switchTab("recipes");
                        ctx.go({ kind: "recipe", id: rec.id });
                      }}
                      className="font-medium text-[#007AFF] hover:underline dark:text-[#409CFF]"
                    >
                      {name}
                    </button>
                  ) : name ? (
                    <span>
                      {name}
                      {!m.recipe_id && (
                        <span className="text-xs text-neutral-500"> (not a saved recipe)</span>
                      )}
                    </span>
                  ) : (
                    <span className="text-neutral-400">—</span>
                  )}
                  {m.note && <span className="text-sm text-neutral-500">— {m.note}</span>}
                </span>
                {right && (
                  <span className="shrink-0 text-sm text-neutral-500 tabular-nums">{right}</span>
                )}
              </div>
            );
          })}
        </Rows>
      )}

      {nn.known && (
        <>
          <BlockTitle hint="whole day">Nutrition</BlockTitle>
          <Rows>
            <Row label="Protein">{fmtNum(nn.protein)} g</Row>
            <Row label="Carbs">{fmtNum(nn.carb)} g</Row>
            <Row label="Fat">{fmtNum(nn.fat)} g</Row>
            <Row label="Energy">≈ {Math.round(nn.kcal)} kcal</Row>
          </Rows>
          {nn.missing > 0 && <Hint>{nn.missing} meal(s) without nutrition info.</Hint>}
        </>
      )}
    </RecordPage>
  );
}

type MealDraftRow = {
  id: number;
  ref?: NameRef;
  slot: string;
  recipe: string;
  servings: string;
  note: string;
};

function moveRow<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = index + delta;
  if (next < 0 || next >= list.length) return [...list];
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

/** The first date after `date` with no active day in this list yet. */
function nextFreeDate(data: AppState, col: MealCollectionKey, date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return today();
  let iso: string;
  do {
    d.setUTCDate(d.getUTCDate() + 1);
    iso = d.toISOString().slice(0, 10);
  } while (dayOn(data, col, iso));
  return iso;
}

function MealDayEditorForm({
  ctx,
  col,
  existing,
  source,
  fromView,
  onDone,
}: {
  ctx: AppCtx;
  col: MealCollectionKey;
  existing: MealDay | undefined;
  /** The day a new one copies its meals from. */
  source: MealDay | undefined;
  fromView: boolean;
  onDone: (nextNav: Nav) => void;
}) {
  const isPlan = col === "meal_plan";
  const initialDate =
    existing?.date || (source ? nextFreeDate(ctx.data, col, source.date) : today());
  const [initialMeals] = useState<MealDraftRow[]>(() =>
    ((existing ?? source)?.meals ?? []).map((m, i) => ({
      id: i + 1,
      slot: m.slot,
      recipe: mealName(ctx.data, m),
      ...(m.recipe_id ? { ref: { id: m.recipe_id, name: mealName(ctx.data, m) } } : {}),
      servings: m.servings !== "" ? String(m.servings) : "",
      note: m.note,
    })),
  );
  const [date, setDate] = useState(initialDate);
  const [meals, setMeals] = useState<MealDraftRow[]>(initialMeals);
  const [nextRowId, setNextRowId] = useState(initialMeals.length + 1);
  const dirty =
    Boolean(source) ||
    date !== initialDate ||
    JSON.stringify(meals) !== JSON.stringify(initialMeals);

  const recipeNames = useMemo(
    () =>
      [...new Set(live(ctx.data.recipes).map((r) => r.name))]
        .filter(Boolean)
        .toSorted((a, b) => a.localeCompare(b)),
    [ctx.data.recipes],
  );

  const slotOptions = useMemo(
    () => [{ value: "", label: "— slot —" }, ...MEAL_SLOTS.map((s) => ({ value: s, label: s }))],
    [],
  );

  const closeBack = () => {
    const back = existing ?? source;
    onDone(fromView && back ? { kind: "meal", col, id: back.id } : null);
  };

  /** The typed meals with each name turned into a link where a recipe has it. */
  const readMeals = async (): Promise<MealEntry[]> => {
    const pick = recipePicker(ctx.data);
    const out: MealEntry[] = [];
    for (const m of meals) {
      const title = m.recipe.trim();
      const slot = m.slot.trim();
      const note = m.note.trim();
      if (!title && !slot && !note) continue;
      // One question at a time: each may open an alert.
      // oxlint-disable-next-line no-await-in-loop
      const id = title ? await pick(title, m.ref) : undefined;
      const s = parseFloat(m.servings);
      out.push({
        slot,
        ...(id ? { recipe_id: id } : title ? { title } : {}),
        servings: Number.isFinite(s) && s > 0 ? s : "",
        note,
      });
    }
    return out;
  };

  const save = async () => {
    const trimmedDate = date.trim();
    if (!trimmedDate) {
      void tell("Date is required.");
      return;
    }
    const taken =
      trimmedDate === existing?.date ? undefined : dayOn(ctx.data, col, trimmedDate, existing?.id);
    if (taken) {
      const list = isPlan ? "Meal plan" : "Meal log";
      const yes = await ask(
        `${trimmedDate} is already in the ${list}.`,
        "Each date has one day. Open that day instead? What you entered here is not saved.",
        "Open that day",
      );
      if (yes) onDone({ kind: "meal", col, id: taken.id });
      return;
    }
    let cleanMeals: MealEntry[];
    try {
      cleanMeals = await readMeals();
    } catch (err) {
      if (err instanceof PickCancelled) return;
      throw err;
    }

    const record: MealDay = {
      id: existing?.id ?? nextId(col),
      date: trimmedDate,
      meals: cleanMeals,
      created: existing?.created ?? today(),
      updated: today(),
      ...(existing?.archived ? { archived: existing.archived } : {}),
    };

    ctx.change((state) => {
      if (existing) {
        const idx = state[col].findIndex((x) => x.id === existing.id);
        if (idx >= 0) state[col][idx] = record;
      } else {
        state[col].push(record);
      }
    });
    ctx.notify(existing ? "Day saved" : isPlan ? "Planned day added" : "Logged day added");
    onDone(fromView ? { kind: "meal", col, id: record.id } : null);
  };

  const handleDelete = async () => {
    if (existing) await runDeleteMealDay(ctx, col, existing, () => onDone(null));
  };

  const datalistId = `meal-recipe-list-${col}`;

  return (
    <Sheet
      open
      title={`${existing ? "Edit" : "New"} ${isPlan ? "planned day" : "logged day"}`}
      dirty={dirty}
      onClose={closeBack}
      footer={
        <>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassButton
            material="tinted"
            className="bg-[#0088ff] text-white"
            onClick={() => void save()}
          >
            Save
          </GlassButton>
        </>
      }
    >
      <datalist id={datalistId}>
        {recipeNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <Rows>
        <Row label="Date">
          <input
            aria-label="Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${fieldClass} w-44`}
          />
        </Row>
      </Rows>

      <BlockTitle hint="slot · recipe · servings · note">Meals</BlockTitle>
      <div className="flex flex-col gap-2">
        {meals.map((m, idx) => (
          <div key={m.id} className="flex flex-col gap-1.5 rounded-2xl bg-current/5 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Select
                label="Meal slot"
                value={m.slot}
                onChange={(v) =>
                  setMeals((list) => list.map((x) => (x.id === m.id ? { ...x, slot: v } : x)))
                }
                options={slotOptions}
                className="w-32"
              />
              <input
                aria-label="Recipe name"
                list={datalistId}
                placeholder="Recipe (type to search)"
                value={m.recipe}
                onChange={(e) =>
                  setMeals((list) =>
                    list.map((x) => (x.id === m.id ? { ...x, recipe: e.target.value } : x)),
                  )
                }
                className={`${fieldClass} min-w-[10rem] flex-1`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                aria-label="Servings"
                type="number"
                step="any"
                min="0"
                placeholder="Servings"
                value={m.servings}
                onChange={(e) =>
                  setMeals((list) =>
                    list.map((x) => (x.id === m.id ? { ...x, servings: e.target.value } : x)),
                  )
                }
                className={`${fieldClass} w-28 tabular-nums`}
              />
              <input
                aria-label="Note"
                placeholder="Note"
                value={m.note}
                onChange={(e) =>
                  setMeals((list) =>
                    list.map((x) => (x.id === m.id ? { ...x, note: e.target.value } : x)),
                  )
                }
                className={`${fieldClass} min-w-[7rem] flex-1`}
              />
              <button
                type="button"
                aria-label="Move up"
                disabled={idx === 0}
                onClick={() => setMeals((list) => moveRow(list, idx, -1))}
                className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={idx === meals.length - 1}
                onClick={() => setMeals((list) => moveRow(list, idx, 1))}
                className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                aria-label="Remove meal"
                onClick={() => setMeals((list) => list.filter((x) => x.id !== m.id))}
                className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm text-red-600 dark:text-red-400"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            setMeals((list) => [
              ...list,
              { id: nextRowId, slot: "", recipe: "", servings: "", note: "" },
            ]);
            setNextRowId((n) => n + 1);
          }}
          className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium"
        >
          + Add meal
        </button>
      </div>

      {existing && <DangerButton onClick={() => void handleDelete()}>Delete day</DangerButton>}
    </Sheet>
  );
}

export function MealDayEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "meal-edit" ? n : null));
  if (!open || !value) return null;
  const existing = value.id ? ctx.data[value.col].find((x) => x.id === value.id) : undefined;
  const source = value.copyOf ? ctx.data[value.col].find((x) => x.id === value.copyOf) : undefined;
  return (
    <MealDayEditorForm
      key={`${value.col}-${value.id ?? "new"}-${value.copyOf ?? ""}-${value.fromView ? "v" : "l"}`}
      ctx={ctx}
      col={value.col}
      existing={existing}
      source={source}
      fromView={value.fromView}
      onDone={(nextNav) => ctx.go(nextNav)}
    />
  );
}
