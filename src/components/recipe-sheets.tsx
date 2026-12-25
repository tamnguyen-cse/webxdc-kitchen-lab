import { useMemo, useState } from "react";

import { type NameRef, PickCancelled, ingredientPicker } from "@/components/pick-entry";
import { ImageViewerSheet, QuickIngredientSheet } from "@/components/recipe-extras";
import { Banner, Hint, Panel, Pill, fieldClass, keyedItems, parseDecimal } from "@/components/ui";
import {
  type AppState,
  EXP_STATUSES,
  type Experiment,
  type Recipe,
  type RecipeIngredient,
  STATUS_COLORS,
  experimentsOf,
  hashColor,
  ingGroups,
  live,
  nextId,
  optColor,
  optNames,
  parseAmount,
  recipeTotals,
  rowName,
  usesOf,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtNutrLine, recipeNutrition } from "@/lib/nutrition";
import { UNITS, UNIT_FULL, eur, fmtNum, today } from "@/lib/units";
import {
  BlockTitle,
  ChoicePopover,
  CloseIcon,
  confirmDelete,
  EditorPage,
  GlassButton,
  GlassSelect,
  GlassTabs,
  RecordPage,
  Row,
  Rows,
  TAB_HIGHLIGHT,
  TINTED,
  TitleField,
} from "@/ui";

/**
 * Ask to archive or delete a recipe and apply the choice. Delete only marks it, so meals that
 * use it keep its name and nutrition.
 */
export async function runDeleteRecipe(
  ctx: AppCtx,
  rec: Recipe,
  onDone?: () => void,
): Promise<void> {
  const picked = await confirmDelete({
    name: rec.name || "Untitled",
    canArchive: !rec.archived,
    uses: usesOf(ctx.data, "recipes", rec.id),
    detail:
      "Meals that already use it keep its name and nutrition, but a deleted entry can’t be restored.",
  });
  if (picked === "archive") {
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (target) target.archived = today();
    });
    onDone?.();
    ctx.notify("Recipe archived");
  } else if (picked === "delete") {
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (target) target.deleted = today();
    });
    onDone?.();
    ctx.notify("Recipe deleted");
  }
}

function parseHttpHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.hostname.replace(/^www\./, "");
    }
  } catch {
    return null;
  }
  return null;
}

function ReferenceLink({ url }: { url: string }) {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const host = parseHttpHost(trimmed);
  if (host) {
    return (
      <a
        href={trimmed}
        target="_blank"
        rel="noopener noreferrer"
        title={trimmed}
        className="font-medium text-[#007AFF] hover:underline dark:text-[#409CFF]"
      >
        ↗ {host}
      </a>
    );
  }
  return <span className="break-all">{trimmed}</span>;
}

const EXP_STATUS_CHOICES = EXP_STATUSES.map((s) => ({
  value: s,
  label: s,
  colour: STATUS_COLORS[s] ?? "gray",
}));

const UNIT_OPTIONS = [
  { value: "", label: "— unit —" },
  ...UNITS.map((u) => ({ value: u, label: `${u} (${UNIT_FULL[u]})` })),
];

export function RecipeViewPage({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const [nutrScope, setNutrScope] = useState<"serving" | "whole">("serving");
  const [viewImg, setViewImg] = useState<string | null>(null);

  const id =
    nav?.kind === "recipe" || nav?.kind === "scale" || nav?.kind === "new-exp" ? nav.id : null;
  const rec = id ? ctx.data.recipes.find((x) => x.id === id && !x.deleted) : undefined;

  if (!rec) return null;

  const arch = Boolean(rec.archived);
  const { tot, missing } = recipeTotals(ctx.data, rec.ingredients);
  const nn = recipeNutrition(ctx.data, rec.ingredients);
  const groups = ingGroups(rec.ingredients);
  const experiments = experimentsOf(ctx.data, rec.id);
  const hasMultiServ = rec.servings > 0 && rec.servings !== 1;
  const activeScope = hasMultiServ ? nutrScope : "whole";
  const nutrFactor = activeScope === "serving" ? 1 / rec.servings : 1;

  const toggleFav = () => {
    if (arch) return;
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (!target) return;
      if (target.favorite) delete target.favorite;
      else target.favorite = true;
    });
    ctx.notify(rec.favorite ? "Removed from favorites" : "Added to favorites");
  };

  const handleRestore = () => {
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (target) delete target.archived;
    });
    ctx.notify("Recipe restored");
  };

  return (
    <>
      <RecordPage
        crumb={arch ? "Recipes / Archive" : "Recipes"}
        title={rec.name || "Untitled"}
        onClose={() => ctx.go(null)}
        onDelete={() => void runDeleteRecipe(ctx, rec, () => ctx.go(null))}
        {...(arch
          ? { onRestore: handleRestore }
          : {
              onEdit: () => ctx.go({ kind: "recipe-edit", id: rec.id, fromView: true }),
              onDuplicate: () =>
                ctx.go({ kind: "recipe-edit", id: null, fromView: true, copyOf: rec.id }),
              actions: [
                { label: "Scale", run: () => ctx.go({ kind: "scale", id: rec.id }) },
                { label: "Add experiment", run: () => ctx.go({ kind: "new-exp", id: rec.id }) },
                {
                  label: rec.favorite ? "Remove from favorites" : "Add to favorites",
                  run: toggleFav,
                },
              ],
            })}
      >
        {arch && (
          <Banner>
            <span className="flex flex-wrap items-center gap-2">
              <Pill text={`Archived ${rec.archived}`} colour="gray" />
              <span className="text-neutral-500">
                Hidden from lists and pickers. Restore it to edit or use it again.
              </span>
            </span>
          </Banner>
        )}

        <Rows>
          <Row label="Cuisine">
            {rec.cuisine ? (
              <Pill text={rec.cuisine} colour={optColor(ctx.data, "cuisines", rec.cuisine)} />
            ) : null}
          </Row>
          <Row label="Servings">{rec.servings || null}</Row>
          <Row label="Prep">{rec.time.prep_min} min</Row>
          <Row label="Cook">{rec.time.cook_min} min</Row>
          <Row label="Total price">
            <span className="font-medium tabular-nums">
              {eur(tot)}
              {missing > 0 && (
                <span className="text-xs font-normal text-neutral-500">
                  {" "}
                  ({missing} without price info)
                </span>
              )}
            </span>
          </Row>
          <Row label="Nutrition">
            {nn.known ? (
              <span className="text-sm tabular-nums">
                {fmtNutrLine(nn)}
                {hasMultiServ && (
                  <span className="text-xs text-neutral-500">
                    {" "}
                    (≈ {Math.round(nn.kcal / rec.servings)} kcal / serving)
                  </span>
                )}
              </span>
            ) : null}
          </Row>
          <Row label="Reference">
            <ReferenceLink url={rec.reference} />
          </Row>
          <Row label="Tags">
            {rec.tags.length > 0
              ? rec.tags.map((t) => <Pill key={t} text={t} colour={hashColor(t)} />)
              : null}
          </Row>
          <Row label="Created">{rec.created || "—"}</Row>
          <Row label="Updated">{rec.updated || rec.created || "—"}</Row>
        </Rows>

        {!arch && (
          <GlassButton
            material="tinted"
            className={`w-full ${TINTED}`}
            onClick={() => ctx.go({ kind: "scale", id: rec.id })}
          >
            Scale recipe
          </GlassButton>
        )}

        <BlockTitle>Ingredients</BlockTitle>
        {groups.length === 0 ? (
          <Panel>
            <Hint>No ingredients yet.</Hint>
          </Panel>
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((g) => (
              <div key={g.name || "ungrouped"} className="flex flex-col gap-1.5">
                {g.name && (
                  <h4 className="px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                    {g.name}
                  </h4>
                )}
                <Rows>
                  {g.rows.map(({ r, i }) => (
                    <div
                      key={`${r.ingredient_id ?? r.item}-${i}`}
                      className="flex min-h-11 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10"
                    >
                      <span className="min-w-0">
                        <span className="font-medium">{rowName(ctx.data, r)}</span>
                        {r.note && <span className="text-sm text-neutral-500"> — {r.note}</span>}
                      </span>
                      {r.amount !== "" && (
                        <span className="shrink-0 text-sm text-neutral-500 tabular-nums">
                          {r.amount}
                          {r.unit ? ` ${r.unit}` : ""}
                        </span>
                      )}
                    </div>
                  ))}
                </Rows>
              </div>
            ))}
          </div>
        )}

        {nn.known && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h3 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                Nutrition
              </h3>
              {hasMultiServ ? (
                <GlassTabs
                  aria-label="Nutrition scope"
                  size="sm"
                  highlightClassName={TAB_HIGHLIGHT}
                  value={activeScope}
                  onValueChange={(v) => setNutrScope(v as "serving" | "whole")}
                  options={[
                    { value: "serving", label: `Per serving (1/${rec.servings})` },
                    { value: "whole", label: "Whole recipe" },
                  ]}
                />
              ) : (
                <span className="text-xs text-neutral-500">whole recipe</span>
              )}
            </div>
            <Rows>
              <Row label="Protein">{fmtNum(nn.protein * nutrFactor)} g</Row>
              <Row label="Carbs">{fmtNum(nn.carb * nutrFactor)} g</Row>
              <Row label="Fat">{fmtNum(nn.fat * nutrFactor)} g</Row>
              <Row label="Energy">≈ {Math.round(nn.kcal * nutrFactor)} kcal</Row>
              {nn.micro.map((m) => (
                <Row key={`${m.name}-${m.unit}`} label={m.name}>
                  {fmtNum(m.amount * nutrFactor)}
                  {m.unit ? ` ${m.unit}` : ""}
                </Row>
              ))}
            </Rows>
            {nn.missing > 0 && <Hint>{nn.missing} ingredient(s) without nutrition info.</Hint>}
            {nn.raw.length > 0 && <Hint>Not summed (no amount or name): {nn.raw.join(", ")}</Hint>}
          </>
        )}

        <BlockTitle>Steps</BlockTitle>
        {rec.steps.length === 0 ? (
          <Panel>
            <Hint>No steps yet.</Hint>
          </Panel>
        ) : (
          <Panel>
            <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-sm">
              {keyedItems(rec.steps, (s) => s).map(({ key, item: step }) => (
                <li key={key} className="whitespace-pre-line">
                  {step}
                </li>
              ))}
            </ol>
          </Panel>
        )}

        {experiments.length > 0 && (
          <>
            <BlockTitle>Experiments</BlockTitle>
            <div className="flex flex-col gap-2">
              {experiments.map((exp) => (
                <Panel key={exp.id} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-neutral-500 tabular-nums">
                      {exp.date}
                    </span>
                    {exp.status && (
                      <Pill text={exp.status} colour={STATUS_COLORS[exp.status] ?? "gray"} />
                    )}
                  </div>
                  {exp.note && <p className="text-sm whitespace-pre-line">{exp.note}</p>}
                  {exp.img && (
                    <button
                      type="button"
                      onClick={() => setViewImg(exp.img ?? null)}
                      className="w-fit overflow-hidden rounded-xl"
                    >
                      <img
                        src={exp.img}
                        alt="Experiment photo"
                        className="max-h-48 rounded-xl object-cover"
                      />
                    </button>
                  )}
                </Panel>
              ))}
            </div>
          </>
        )}

        {rec.notes && (
          <>
            <BlockTitle>Notes</BlockTitle>
            <p className="px-1 text-[15px] whitespace-pre-line">{rec.notes}</p>
          </>
        )}
      </RecordPage>

      <ImageViewerSheet src={viewImg} onClose={() => setViewImg(null)} />
    </>
  );
}

/* ---------- Recipe editor page ---------- */

type IngRowDraft = {
  id: number;
  ref?: NameRef;
  item: string;
  amount: string;
  unit: string;
  note: string;
  gid: number;
};

type GroupDraft = {
  id: number;
  name: string;
};

type StepDraft = {
  id: number;
  text: string;
};

type ExpDraft = {
  id: number;
  /** The saved experiment this row edits; absent on a new one. */
  expId?: string;
  date: string;
  status: string;
  note: string;
  img: string;
};

type RecipeDraft = {
  name: string;
  cuisine: string;
  servings: string;
  prep_min: string;
  cook_min: string;
  reference: string;
  notes: string;
  tagsText: string;
  groups: GroupDraft[];
  ingredients: IngRowDraft[];
  steps: StepDraft[];
  experiments: ExpDraft[];
};

function makeRecipeDraft(
  data: AppState,
  rec: Recipe | undefined,
  defaultCuisine: string,
  isCopy: boolean,
): RecipeDraft {
  const groups: GroupDraft[] = [];
  const gidByName = new Map<string, number>();
  for (const r of rec?.ingredients ?? []) {
    const g = (r.group ?? "").trim();
    if (g && !gidByName.has(g)) {
      const id = groups.length + 1;
      gidByName.set(g, id);
      groups.push({ id, name: g });
    }
  }
  return {
    name: rec ? `${rec.name}${isCopy ? " (copy)" : ""}` : "",
    cuisine: rec?.cuisine || defaultCuisine,
    servings: String(rec?.servings ?? 2),
    prep_min: String(rec?.time.prep_min ?? 10),
    cook_min: String(rec?.time.cook_min ?? 20),
    reference: rec?.reference ?? "",
    notes: rec?.notes ?? "",
    tagsText: (rec?.tags ?? []).join(", "),
    groups,
    ingredients: (rec?.ingredients ?? []).map((r, i) => ({
      id: i + 1,
      item: rowName(data, r),
      ...(r.ingredient_id ? { ref: { id: r.ingredient_id, name: rowName(data, r) } } : {}),
      amount: r.amount !== "" ? String(r.amount) : "",
      unit: r.unit,
      note: r.note,
      gid: gidByName.get((r.group ?? "").trim()) ?? 0,
    })),
    steps: (rec?.steps ?? []).map((text, i) => ({ id: i + 1, text })),
    experiments: (rec ? experimentsOf(data, rec.id) : []).map((e, i) => ({
      id: i + 1,
      ...(isCopy ? {} : { expId: e.id }),
      date: e.date || today(),
      status: e.status || "New",
      note: e.note,
      img: e.img ?? "",
    })),
  };
}

function moveInList<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = index + delta;
  if (next < 0 || next >= list.length) return [...list];
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

/** Write an edited log back: rows taken out are removed, the rest updated in place or added. */
function applyExperiments(
  state: AppState,
  before: readonly ExpDraft[],
  after: readonly Experiment[],
): void {
  const kept = new Map(after.map((e) => [e.id, e]));
  const gone = new Set(before.flatMap((e) => (e.expId && !kept.has(e.expId) ? [e.expId] : [])));
  state.experiments = state.experiments
    .filter((e) => !gone.has(e.id))
    .map((e) => {
      const next = kept.get(e.id);
      kept.delete(e.id);
      return next ?? e;
    });
  state.experiments.push(...kept.values());
}

function RecipeEditorForm({
  ctx,
  existing,
  source,
  fromView,
  onDone,
}: {
  ctx: AppCtx;
  existing: Recipe | undefined;
  source: Recipe | undefined;
  fromView: boolean;
  onDone: (nextNav: Nav) => void;
}) {
  const cuisines = useMemo(() => optNames(ctx.data, "cuisines"), [ctx.data]);
  const defaultCuisine = cuisines.includes("Other") ? "Other" : (cuisines[0] ?? "Other");
  const [initial] = useState(() =>
    makeRecipeDraft(ctx.data, existing ?? source, defaultCuisine, Boolean(source)),
  );
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const [tried, setTried] = useState(false);
  const [seq, setSeq] = useState(
    Math.max(
      initial.groups.length,
      initial.ingredients.length,
      initial.steps.length,
      initial.experiments.length,
    ) + 10,
  );
  const [quickIngOpen, setQuickIngOpen] = useState(false);
  const [viewExpId, setViewExpId] = useState<number | null>(null);

  const dirty = Boolean(source) || JSON.stringify(draft) !== JSON.stringify(initial);

  const ingNames = useMemo(
    () =>
      [...new Set(live(ctx.data.ingredients).map((x) => x.name))]
        .filter(Boolean)
        .toSorted((a, b) => a.localeCompare(b)),
    [ctx.data.ingredients],
  );

  const cuisineNames = useMemo(
    () =>
      draft.cuisine && !cuisines.includes(draft.cuisine) ? [draft.cuisine, ...cuisines] : cuisines,
    [cuisines, draft.cuisine],
  );
  const cuisineChoices = useMemo(
    () =>
      cuisineNames.map((c) => ({ value: c, label: c, colour: optColor(ctx.data, "cuisines", c) })),
    [cuisineNames, ctx.data],
  );
  const cuisineSelectOptions = useMemo(
    () => cuisineNames.map((c) => ({ value: c, label: c })),
    [cuisineNames],
  );

  const groupOptions = useMemo(
    () => [
      { value: "0", label: "Ungrouped" },
      ...draft.groups.map((g) => ({ value: String(g.id), label: g.name || "Untitled group" })),
    ],
    [draft.groups],
  );

  const nextIdNum = () => {
    const id = seq;
    setSeq((n) => n + 1);
    return id;
  };

  const nameError = tried && !draft.name.trim() ? "Enter a name." : undefined;

  const closeBack = () => {
    const back = existing ?? source;
    onDone(fromView && back ? { kind: "recipe", id: back.id } : null);
  };

  /** The typed rows with each name turned into a link where an ingredient has it. */
  const readRows = async (): Promise<RecipeIngredient[]> => {
    const pick = ingredientPicker(ctx.data);
    const rows: RecipeIngredient[] = [];
    for (const r of draft.ingredients) {
      const item = r.item.trim();
      if (!item) continue;
      // One question at a time: each may open an alert.
      // oxlint-disable-next-line no-await-in-loop
      const id = await pick(item, r.ref);
      const group = draft.groups.find((g) => g.id === r.gid)?.name.trim();
      rows.push({
        ...(id ? { ingredient_id: id } : { item }),
        amount: parseAmount(r.amount),
        unit: r.unit.trim(),
        note: r.note.trim(),
        ...(group ? { group } : {}),
      });
    }
    return rows;
  };

  const save = async () => {
    setTried(true);
    const name = draft.name.trim();
    if (!name) return;
    let ingredients: RecipeIngredient[];
    try {
      ingredients = await readRows();
    } catch (err) {
      if (err instanceof PickCancelled) return;
      throw err;
    }
    const steps = draft.steps.map((s) => s.text.trim()).filter(Boolean);
    const id = existing?.id ?? nextId("recipes");
    const experiments: Experiment[] = draft.experiments
      .filter((e) => e.note.trim() || e.img)
      .map((e) => ({
        id: e.expId ?? nextId("experiments"),
        recipe_id: id,
        date: e.date || today(),
        status: e.status || "New",
        note: e.note.trim(),
        ...(e.img ? { img: e.img } : {}),
      }));

    const prep = parseDecimal(draft.prep_min);
    const cook = parseDecimal(draft.cook_min);
    const serv = parseDecimal(draft.servings);

    const record: Recipe = {
      id,
      name,
      cuisine: draft.cuisine.trim(),
      servings: serv !== null && serv > 0 ? serv : 1,
      time: {
        prep_min: prep !== null && prep >= 0 ? Math.round(prep) : 0,
        cook_min: cook !== null && cook >= 0 ? Math.round(cook) : 0,
      },
      reference: draft.reference.trim(),
      notes: draft.notes.trim(),
      ingredients,
      steps,
      tags: draft.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      created: existing?.created ?? today(),
      updated: today(),
      ...(existing?.favorite ? { favorite: true } : {}),
      ...(existing?.archived ? { archived: existing.archived } : {}),
    };

    ctx.change((state) => {
      if (existing) {
        const idx = state.recipes.findIndex((x) => x.id === existing.id);
        if (idx >= 0) state.recipes[idx] = record;
      } else {
        state.recipes.push(record);
      }
      applyExperiments(state, initial.experiments, experiments);
    });
    ctx.notify(existing ? "Recipe saved" : "Recipe added");
    onDone(existing && fromView ? { kind: "recipe", id: record.id } : null);
  };

  const viewedExp =
    viewExpId != null ? draft.experiments.find((e) => e.id === viewExpId) : undefined;

  return (
    <>
      <EditorPage
        crumb={`Recipes / ${existing ? "Edit" : "New"}`}
        dirty={dirty}
        onClose={closeBack}
        onSave={() => void save()}
      >
        <datalist id="recipe-ing-options">
          {ingNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <TitleField
          value={draft.name}
          placeholder="New recipe"
          error={nameError}
          onChange={(name) => setDraft((d) => ({ ...d, name }))}
        />

        <Rows>
          <Row label="Cuisine">
            {cuisineChoices.length <= 10 ? (
              <ChoicePopover
                title="Cuisine"
                value={draft.cuisine}
                options={cuisineChoices}
                onChange={(cuisine) => setDraft((d) => ({ ...d, cuisine }))}
              />
            ) : (
              <GlassSelect
                label="Cuisine"
                search="Search cuisines"
                value={draft.cuisine}
                onValueChange={(v) => setDraft((d) => ({ ...d, cuisine: v ?? "" }))}
                options={cuisineSelectOptions}
                className="w-44"
              />
            )}
          </Row>
          <Row label="Servings">
            <input
              aria-label="Servings"
              type="text"
              inputMode="decimal"
              value={draft.servings}
              onChange={(e) => setDraft((d) => ({ ...d, servings: e.target.value }))}
              className={`${fieldClass} w-24 text-right tabular-nums`}
            />
          </Row>
          <Row label="Prep">
            <input
              aria-label="Prep minutes"
              type="text"
              inputMode="decimal"
              value={draft.prep_min}
              onChange={(e) => setDraft((d) => ({ ...d, prep_min: e.target.value }))}
              className={`${fieldClass} w-24 text-right tabular-nums`}
            />
            <span className="text-xs text-neutral-500">min</span>
          </Row>
          <Row label="Cook">
            <input
              aria-label="Cook minutes"
              type="text"
              inputMode="decimal"
              value={draft.cook_min}
              onChange={(e) => setDraft((d) => ({ ...d, cook_min: e.target.value }))}
              className={`${fieldClass} w-24 text-right tabular-nums`}
            />
            <span className="text-xs text-neutral-500">min</span>
          </Row>
          <Row label="Reference">
            <input
              aria-label="Reference link"
              type="text"
              inputMode="url"
              placeholder="Website or video link"
              value={draft.reference}
              onChange={(e) => setDraft((d) => ({ ...d, reference: e.target.value }))}
              className={`${fieldClass} w-full max-w-[14rem]`}
            />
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

        <BlockTitle>Ingredients</BlockTitle>
        {draft.groups.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {draft.groups.map((g) => (
              <div key={g.id} className="flex items-center gap-1.5">
                <input
                  aria-label="Ingredient group name"
                  placeholder="Group name (e.g. Marinade)"
                  value={g.name}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      groups: d.groups.map((x) =>
                        x.id === g.id ? { ...x, name: e.target.value } : x,
                      ),
                    }))
                  }
                  className={`${fieldClass} flex-1`}
                />
                <button
                  type="button"
                  aria-label="Remove group"
                  title="Remove group (ingredients stay ungrouped)"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      groups: d.groups.filter((x) => x.id !== g.id),
                      ingredients: d.ingredients.map((r) =>
                        r.gid === g.id ? { ...r, gid: 0 } : r,
                      ),
                    }))
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-red-600 dark:text-red-400 [&_svg]:size-4"
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {draft.ingredients.map((r, idx) => (
            <div
              key={r.id}
              className="flex flex-col gap-1.5 rounded-2xl bg-white p-2.5 shadow-sm dark:bg-neutral-900"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  aria-label="Ingredient"
                  list="recipe-ing-options"
                  placeholder="Ingredient (type to search)"
                  value={r.item}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.map((x) =>
                        x.id === r.id ? { ...x, item: e.target.value } : x,
                      ),
                    }))
                  }
                  className={`${fieldClass} min-w-[9rem] flex-1`}
                />
                <input
                  aria-label="Amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="Amt"
                  value={r.amount}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.map((x) =>
                        x.id === r.id ? { ...x, amount: e.target.value } : x,
                      ),
                    }))
                  }
                  className={`${fieldClass} w-20 text-right tabular-nums`}
                />
                <GlassSelect
                  label="Unit"
                  search="Search units"
                  value={r.unit}
                  onValueChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.map((x) =>
                        x.id === r.id ? { ...x, unit: v ?? "" } : x,
                      ),
                    }))
                  }
                  options={UNIT_OPTIONS}
                  className="w-28"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {draft.groups.length > 0 && (
                  <GlassSelect
                    label="Ingredient group"
                    value={String(r.gid)}
                    onValueChange={(v) =>
                      setDraft((d) => ({
                        ...d,
                        ingredients: d.ingredients.map((x) =>
                          x.id === r.id ? { ...x, gid: Number(v ?? 0) } : x,
                        ),
                      }))
                    }
                    options={groupOptions}
                    className="w-32"
                  />
                )}
                <input
                  aria-label="Ingredient note"
                  placeholder="Note (brand, prep…)"
                  value={r.note}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.map((x) =>
                        x.id === r.id ? { ...x, note: e.target.value } : x,
                      ),
                    }))
                  }
                  className={`${fieldClass} min-w-[7rem] flex-1`}
                />
                <button
                  type="button"
                  aria-label="Move ingredient up"
                  disabled={idx === 0}
                  onClick={() =>
                    setDraft((d) => ({ ...d, ingredients: moveInList(d.ingredients, idx, -1) }))
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move ingredient down"
                  disabled={idx === draft.ingredients.length - 1}
                  onClick={() =>
                    setDraft((d) => ({ ...d, ingredients: moveInList(d.ingredients, idx, 1) }))
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Remove ingredient"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.filter((x) => x.id !== r.id),
                    }))
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-red-600 dark:text-red-400 [&_svg]:size-4"
                >
                  <CloseIcon />
                </button>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const id = nextIdNum();
                setDraft((d) => ({
                  ...d,
                  ingredients: [
                    ...d.ingredients,
                    { id, item: "", amount: "", unit: "", note: "", gid: 0 },
                  ],
                }));
              }}
              className="h-10 flex-1 rounded-xl bg-current/8 px-3 text-sm font-medium whitespace-nowrap"
            >
              + Add row
            </button>
            <button
              type="button"
              onClick={() => {
                const id = nextIdNum();
                setDraft((d) => ({ ...d, groups: [...d.groups, { id, name: "" }] }));
              }}
              className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium whitespace-nowrap"
            >
              + Add group
            </button>
            <button
              type="button"
              onClick={() => setQuickIngOpen(true)}
              className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium whitespace-nowrap"
            >
              + New ingredient
            </button>
          </div>
        </div>

        <BlockTitle>Steps</BlockTitle>
        <div className="flex flex-col gap-2">
          {draft.steps.map((s, idx) => (
            <div
              key={s.id}
              className="flex items-start gap-1.5 rounded-2xl bg-white p-2 shadow-sm dark:bg-neutral-900"
            >
              <span className="w-6 pt-2 text-center text-xs font-semibold text-neutral-500">
                {idx + 1}.
              </span>
              <textarea
                aria-label={`Step ${idx + 1}`}
                rows={2}
                placeholder="Step instructions…"
                value={s.text}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    steps: d.steps.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)),
                  }))
                }
                className={`${fieldClass} h-auto min-h-14 flex-1 py-2`}
              />
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-label="Move step up"
                  disabled={idx === 0}
                  onClick={() => setDraft((d) => ({ ...d, steps: moveInList(d.steps, idx, -1) }))}
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move step down"
                  disabled={idx === draft.steps.length - 1}
                  onClick={() => setDraft((d) => ({ ...d, steps: moveInList(d.steps, idx, 1) }))}
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Remove step"
                  onClick={() =>
                    setDraft((d) => ({ ...d, steps: d.steps.filter((x) => x.id !== s.id) }))
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-red-600 dark:text-red-400 [&_svg]:size-4"
                >
                  <CloseIcon />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const id = nextIdNum();
              setDraft((d) => ({ ...d, steps: [...d.steps, { id, text: "" }] }));
            }}
            className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium whitespace-nowrap"
          >
            + Add step
          </button>
        </div>

        <BlockTitle>Experiment log</BlockTitle>
        <div className="flex flex-col gap-2">
          {draft.experiments.map((exp) => (
            <div
              key={exp.id}
              className="flex flex-col gap-1.5 rounded-2xl bg-white p-2.5 shadow-sm dark:bg-neutral-900"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  aria-label="Experiment date"
                  type="date"
                  value={exp.date}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      experiments: d.experiments.map((x) =>
                        x.id === exp.id ? { ...x, date: e.target.value } : x,
                      ),
                    }))
                  }
                  className={`${fieldClass} w-36`}
                />
                <ChoicePopover
                  title="Experiment status"
                  value={exp.status}
                  options={EXP_STATUS_CHOICES}
                  onChange={(status) =>
                    setDraft((d) => ({
                      ...d,
                      experiments: d.experiments.map((x) =>
                        x.id === exp.id ? { ...x, status } : x,
                      ),
                    }))
                  }
                />
                {exp.img && (
                  <button
                    type="button"
                    onClick={() => setViewExpId(exp.id)}
                    className="h-10 rounded-xl bg-current/8 px-3 text-xs font-medium"
                  >
                    View photo
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  aria-label="Experiment note"
                  placeholder="Note"
                  value={exp.note}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      experiments: d.experiments.map((x) =>
                        x.id === exp.id ? { ...x, note: e.target.value } : x,
                      ),
                    }))
                  }
                  className={`${fieldClass} flex-1`}
                />
                <button
                  type="button"
                  aria-label="Remove experiment"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      experiments: d.experiments.filter((x) => x.id !== exp.id),
                    }))
                  }
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/8 text-red-600 dark:text-red-400 [&_svg]:size-4"
                >
                  <CloseIcon />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              const id = nextIdNum();
              setDraft((d) => ({
                ...d,
                experiments: [
                  ...d.experiments,
                  { id, date: today(), status: "New", note: "", img: "" },
                ],
              }));
            }}
            className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium whitespace-nowrap"
          >
            + Add experiment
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

      <QuickIngredientSheet
        open={quickIngOpen}
        ctx={ctx}
        onCreated={({ id: ingId, name, unit }) => {
          const ref = { id: ingId, name };
          const id = nextIdNum();
          setDraft((d) => {
            const emptyIdx = d.ingredients.findIndex((r) => !r.item.trim());
            if (emptyIdx >= 0) {
              return {
                ...d,
                ingredients: d.ingredients.map((r, i) =>
                  i === emptyIdx ? { ...r, ref, item: name, unit: r.unit || unit } : r,
                ),
              };
            }
            return {
              ...d,
              ingredients: [
                ...d.ingredients,
                { id, ref, item: name, amount: "", unit, note: "", gid: 0 },
              ],
            };
          });
        }}
        onClose={() => setQuickIngOpen(false)}
      />

      <ImageViewerSheet
        src={viewedExp?.img || null}
        meta={viewedExp ? `${viewedExp.date} · ${viewedExp.status}` : undefined}
        onRemove={() => {
          if (viewExpId == null) return;
          setDraft((d) => ({
            ...d,
            experiments: d.experiments.map((e) => (e.id === viewExpId ? { ...e, img: "" } : e)),
          }));
        }}
        onClose={() => setViewExpId(null)}
      />
    </>
  );
}

export function RecipeEditSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open, value } = useLatest(nav, (n) => (n?.kind === "recipe-edit" ? n : null));
  if (!open || !value) return null;
  const existing = value.id ? ctx.data.recipes.find((x) => x.id === value.id) : undefined;
  const source = value.copyOf ? ctx.data.recipes.find((x) => x.id === value.copyOf) : undefined;
  return (
    <RecipeEditorForm
      key={`${value.id ?? "new"}-${value.copyOf ?? ""}-${value.fromView ? "v" : "l"}`}
      ctx={ctx}
      existing={existing}
      source={source}
      fromView={value.fromView}
      onDone={(nextNav) => ctx.go(nextNav)}
    />
  );
}
