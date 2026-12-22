import { useMemo, useRef, useState } from "react";

import { confirmArchive, confirmDeleteOrArchive, tell } from "@/components/ask";
import { ImageViewerSheet, QuickIngredientSheet } from "@/components/recipe-extras";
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
  EXP_STATUSES,
  type ExperimentEntry,
  type Recipe,
  type RecipeIngredient,
  STATUS_COLORS,
  downscaleImage,
  hashColor,
  ingGroups,
  live,
  nextId,
  optColor,
  optNames,
  propagateRename,
  recipeTotals,
  usesOf,
} from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { fmtNutrLine, recipeNutrition } from "@/lib/nutrition";
import { UNITS, UNIT_FULL, eur, fmtNum, today } from "@/lib/units";
import { GlassButton, GlassDialogClose, GlassTabs, TAB_HIGHLIGHT, TINTED } from "@/ui";

/** Ask to archive or delete a recipe (or delete forever when archived) and apply the choice. */
export async function runDeleteRecipe(
  ctx: AppCtx,
  rec: Recipe,
  onDone?: () => void,
): Promise<void> {
  const arch = Boolean(rec.archived);
  const uses = arch ? "" : usesOf(ctx.data, "recipes", rec);
  const pick = await confirmDeleteOrArchive(rec.name || "Untitled", arch, uses);
  if (pick === "archive") {
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (target) target.archived = today();
    });
    onDone?.();
    ctx.notify("Recipe archived");
  } else if (pick === "delete") {
    ctx.change((draft) => {
      draft.recipes = draft.recipes.filter((x) => x.id !== rec.id);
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
  if (!trimmed) return <span className="text-neutral-400">Empty</span>;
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

export function RecipeViewPage({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const [nutrScope, setNutrScope] = useState<"serving" | "whole">("serving");
  const [viewImg, setViewImg] = useState<string | null>(null);

  const id =
    nav?.kind === "recipe" ||
    nav?.kind === "scale" ||
    nav?.kind === "new-exp" ||
    (nav?.kind === "recipe-edit" && nav.fromView)
      ? nav.id
      : null;
  const rec = id ? ctx.data.recipes.find((x) => x.id === id) : undefined;
  const open = Boolean(id && rec);

  if (!rec) return null;

  const arch = Boolean(rec.archived);
  const { tot, missing } = recipeTotals(ctx.data, rec.ingredients);
  const nn = recipeNutrition(ctx.data, rec.ingredients);
  const groups = ingGroups(rec.ingredients);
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

  const duplicate = () => {
    const copy: Recipe = {
      ...structuredClone(rec),
      id: nextId("recipes"),
      name: `${rec.name || ""} (copy)`.trim(),
      created: today(),
      updated: today(),
    };
    delete copy.favorite;
    delete copy.archived;
    ctx.change((draft) => {
      draft.recipes.push(copy);
    });
    ctx.go({ kind: "recipe-edit", id: copy.id, fromView: true });
    ctx.notify("Recipe duplicated");
  };

  const handleArchive = async () => {
    if (!(await confirmArchive(rec.name || "Untitled"))) return;
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (target) target.archived = today();
    });
    ctx.go(null);
    ctx.notify("Recipe archived");
  };

  const handleRestore = () => {
    ctx.change((draft) => {
      const target = draft.recipes.find((x) => x.id === rec.id);
      if (target) delete target.archived;
    });
    ctx.notify("Recipe restored");
  };

  const handleDelete = () => runDeleteRecipe(ctx, rec, () => ctx.go(null));

  const more = arch
    ? [{ label: "Delete forever", destructive: true, run: () => void handleDelete() }]
    : [
        { label: "Scale", run: () => ctx.go({ kind: "scale", id: rec.id }) },
        { label: "Add experiment", run: () => ctx.go({ kind: "new-exp", id: rec.id }) },
        {
          label: rec.favorite ? "Remove from favorites" : "Add to favorites",
          run: toggleFav,
        },
        { label: "Duplicate", run: duplicate },
        { label: "Archive", run: () => void handleArchive() },
        { label: "Delete", destructive: true, run: () => void handleDelete() },
      ];

  return (
    <>
      <RecordPage
        open={open}
        crumb={arch ? "Recipes / Archive" : "Recipes"}
        title={rec.name || "Untitled"}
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
              onClick={() => ctx.go({ kind: "recipe-edit", id: rec.id, fromView: true })}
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
            ) : (
              <span className="text-neutral-400">Empty</span>
            )}
          </Row>
          <Row label="Servings">
            {rec.servings || <span className="text-neutral-400">Empty</span>}
          </Row>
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
            ) : (
              <span className="text-neutral-400">Empty</span>
            )}
          </Row>
          <Row label="Reference">
            <ReferenceLink url={rec.reference} />
          </Row>
          <Row label="Tags">
            {rec.tags.length > 0 ? (
              rec.tags.map((t) => <Pill key={t} text={t} colour={hashColor(t)} />)
            ) : (
              <span className="text-neutral-400">Empty</span>
            )}
          </Row>
          <Row label="Created">{rec.created || "—"}</Row>
          <Row label="Updated">{rec.updated || rec.created || "—"}</Row>
        </Rows>

        {rec.notes && (
          <>
            <BlockTitle>Description</BlockTitle>
            <Panel>
              <p className="text-sm whitespace-pre-line">{rec.notes}</p>
            </Panel>
          </>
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
                      key={`${r.item}-${i}`}
                      className="flex min-h-11 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10"
                    >
                      <span className="min-w-0">
                        <span className="font-medium">{r.item}</span>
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
              <h3 className="text-xs font-semibold tracking-wide uppercase opacity-60">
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
                <span className="text-xs opacity-60">whole recipe</span>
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

        {rec.experiment_log.length > 0 && (
          <>
            <BlockTitle>Experiments</BlockTitle>
            <div className="flex flex-col gap-2">
              {keyedItems(rec.experiment_log, (e) => `${e.date}-${e.status}-${e.note}`).map(
                ({ key, item: exp }) => (
                  <Panel key={key} className="flex flex-col gap-2">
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
                        onClick={() => setViewImg(exp.img)}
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
                ),
              )}
            </div>
          </>
        )}
      </RecordPage>

      <ImageViewerSheet src={viewImg} readOnly onClose={() => setViewImg(null)} />
    </>
  );
}

/* ---------- Recipe editor sheet ---------- */

type IngRowDraft = {
  id: number;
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

function makeRecipeDraft(rec: Recipe | undefined, defaultCuisine: string): RecipeDraft {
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
    name: rec?.name ?? "",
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
      item: r.item,
      amount: r.amount !== "" ? String(r.amount) : "",
      unit: r.unit,
      note: r.note,
      gid: gidByName.get((r.group ?? "").trim()) ?? 0,
    })),
    steps: (rec?.steps ?? []).map((text, i) => ({ id: i + 1, text })),
    experiments: (rec?.experiment_log ?? []).map((e, i) => ({
      id: i + 1,
      date: e.date || today(),
      status: e.status || "New",
      note: e.note,
      img: e.img,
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

function RecipeEditorForm({
  ctx,
  existing,
  fromView,
  onDone,
}: {
  ctx: AppCtx;
  existing: Recipe | undefined;
  fromView: boolean;
  onDone: (nextNav: Nav) => void;
}) {
  const cuisines = useMemo(() => optNames(ctx.data, "cuisines"), [ctx.data]);
  const defaultCuisine = cuisines.includes("Other") ? "Other" : (cuisines[0] ?? "Other");
  const initial = useMemo(
    () => makeRecipeDraft(existing, defaultCuisine),
    [existing, defaultCuisine],
  );
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const [seq, setSeq] = useState(
    Math.max(
      initial.groups.length,
      initial.ingredients.length,
      initial.steps.length,
      initial.experiments.length,
    ) + 10,
  );
  const [quickIngOpen, setQuickIngOpen] = useState(false);
  const [imgTargetId, setImgTargetId] = useState<number | null>(null);
  const [viewExpId, setViewExpId] = useState<number | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const ingNames = useMemo(
    () =>
      live(ctx.data.ingredients)
        .map((x) => x.name)
        .filter(Boolean)
        .toSorted((a, b) => a.localeCompare(b)),
    [ctx.data.ingredients],
  );

  const cuisineOptions = useMemo(() => {
    const names =
      draft.cuisine && !cuisines.includes(draft.cuisine) ? [draft.cuisine, ...cuisines] : cuisines;
    return names.map((c) => ({ value: c, label: c }));
  }, [cuisines, draft.cuisine]);

  const unitOptions = useMemo(
    () => [
      { value: "", label: "— unit —" },
      ...UNITS.map((u) => ({ value: u, label: `${u} (${UNIT_FULL[u]})` })),
    ],
    [],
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

  const closeBack = () => {
    onDone(fromView && existing ? { kind: "recipe", id: existing.id } : null);
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      void tell("Name is required.");
      return;
    }
    const groupName = (gid: number) => draft.groups.find((g) => g.id === gid)?.name.trim() ?? "";
    const ingredients: RecipeIngredient[] = draft.ingredients
      .map((r) => {
        const row: RecipeIngredient = {
          item: r.item.trim(),
          amount: r.amount.trim(),
          unit: r.unit.trim(),
          note: r.note.trim(),
        };
        const g = groupName(r.gid);
        if (g) row.group = g;
        return row;
      })
      .filter((r) => r.item);

    const steps = draft.steps.map((s) => s.text.trim()).filter(Boolean);
    const experiment_log: ExperimentEntry[] = draft.experiments
      .filter((e) => e.note.trim() || e.img)
      .map((e) => ({
        date: e.date || today(),
        status: e.status || "New",
        note: e.note.trim(),
        img: e.img,
      }));

    const prep = parseInt(draft.prep_min, 10);
    const cook = parseInt(draft.cook_min, 10);
    const serv = parseFloat(draft.servings);

    const record: Recipe = {
      id: existing?.id ?? nextId("recipes"),
      name,
      cuisine: draft.cuisine.trim(),
      servings: Number.isFinite(serv) && serv > 0 ? serv : 1,
      time: {
        prep_min: Number.isFinite(prep) && prep >= 0 ? prep : 0,
        cook_min: Number.isFinite(cook) && cook >= 0 ? cook : 0,
      },
      reference: draft.reference.trim(),
      notes: draft.notes.trim(),
      ingredients,
      steps,
      experiment_log,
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
        if (idx >= 0) {
          propagateRename(state, "recipes", state.recipes[idx].name, record.name);
          state.recipes[idx] = record;
        }
      } else {
        state.recipes.push(record);
      }
    });
    ctx.notify(existing ? "Recipe saved" : "Recipe added");
    onDone(fromView ? { kind: "recipe", id: record.id } : null);
  };

  const handleDelete = async () => {
    if (!existing) return;
    const uses = existing.archived ? "" : usesOf(ctx.data, "recipes", existing);
    const pick = await confirmDeleteOrArchive(
      existing.name || "Untitled",
      Boolean(existing.archived),
      uses,
    );
    if (pick === "archive") {
      ctx.change((state) => {
        const target = state.recipes.find((x) => x.id === existing.id);
        if (target) target.archived = today();
      });
      ctx.notify("Recipe archived");
      onDone(null);
    } else if (pick === "delete") {
      ctx.change((state) => {
        state.recipes = state.recipes.filter((x) => x.id !== existing.id);
      });
      ctx.notify("Recipe deleted");
      onDone(null);
    }
  };

  const handleExpImageUpload = async (file: File | undefined) => {
    if (!file || imgTargetId == null) return;
    try {
      const dataUrl = await downscaleImage(file);
      setDraft((d) => ({
        ...d,
        experiments: d.experiments.map((e) => (e.id === imgTargetId ? { ...e, img: dataUrl } : e)),
      }));
    } catch (err) {
      await tell("Could not load image", err instanceof Error ? err.message : String(err));
    } finally {
      setImgTargetId(null);
    }
  };

  const viewedExp =
    viewExpId != null ? draft.experiments.find((e) => e.id === viewExpId) : undefined;

  return (
    <>
      <Sheet
        open
        title={existing ? "Edit recipe" : "New recipe"}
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
        <datalist id="recipe-ing-options">
          {ingNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>

        <Rows>
          <Row label="Name">
            <input
              aria-label="Recipe name"
              placeholder="Dish name"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              className={`${fieldClass} w-full max-w-[14rem]`}
            />
          </Row>
          <Row label="Cuisine">
            <Select
              label="Cuisine"
              value={draft.cuisine}
              onChange={(v) => setDraft((d) => ({ ...d, cuisine: v }))}
              options={cuisineOptions}
            />
          </Row>
          <Row label="Servings">
            <input
              aria-label="Servings"
              type="number"
              min="1"
              step="any"
              value={draft.servings}
              onChange={(e) => setDraft((d) => ({ ...d, servings: e.target.value }))}
              className={`${fieldClass} w-24 text-right tabular-nums`}
            />
          </Row>
          <Row label="Prep (min)">
            <input
              aria-label="Prep minutes"
              type="number"
              min="0"
              value={draft.prep_min}
              onChange={(e) => setDraft((d) => ({ ...d, prep_min: e.target.value }))}
              className={`${fieldClass} w-24 text-right tabular-nums`}
            />
          </Row>
          <Row label="Cook (min)">
            <input
              aria-label="Cook minutes"
              type="number"
              min="0"
              value={draft.cook_min}
              onChange={(e) => setDraft((d) => ({ ...d, cook_min: e.target.value }))}
              className={`${fieldClass} w-24 text-right tabular-nums`}
            />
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

        <BlockTitle>Description</BlockTitle>
        <textarea
          aria-label="Description"
          rows={3}
          placeholder="What is this dish?"
          value={draft.notes}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          className={`${fieldClass} h-auto min-h-20 w-full py-2.5`}
        />

        <BlockTitle hint="groups & amounts">Ingredients</BlockTitle>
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
                  className="grid size-10 place-items-center rounded-xl bg-current/8 text-sm text-red-600 dark:text-red-400"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {draft.ingredients.map((r, idx) => (
            <div key={r.id} className="flex flex-col gap-1.5 rounded-2xl bg-current/5 p-2.5">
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
                  type="number"
                  step="any"
                  min="0"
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
                <Select
                  label="Unit"
                  value={r.unit}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      ingredients: d.ingredients.map((x) =>
                        x.id === r.id ? { ...x, unit: v } : x,
                      ),
                    }))
                  }
                  options={unitOptions}
                  className="w-28"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {draft.groups.length > 0 && (
                  <Select
                    label="Ingredient group"
                    value={String(r.gid)}
                    onChange={(v) =>
                      setDraft((d) => ({
                        ...d,
                        ingredients: d.ingredients.map((x) =>
                          x.id === r.id ? { ...x, gid: Number(v) } : x,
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
                  className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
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
                  className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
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
                  className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm text-red-600 dark:text-red-400"
                >
                  ✕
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
              className="h-10 flex-1 rounded-xl bg-current/8 px-3 text-sm font-medium"
            >
              + Add row
            </button>
            <button
              type="button"
              onClick={() => {
                const id = nextIdNum();
                setDraft((d) => ({ ...d, groups: [...d.groups, { id, name: "" }] }));
              }}
              className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium"
            >
              + Add group
            </button>
            <button
              type="button"
              onClick={() => setQuickIngOpen(true)}
              className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium"
            >
              + New ingredient
            </button>
          </div>
        </div>

        <BlockTitle>Steps</BlockTitle>
        <div className="flex flex-col gap-2">
          {draft.steps.map((s, idx) => (
            <div key={s.id} className="flex items-start gap-1.5 rounded-2xl bg-current/5 p-2">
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
                  className="grid size-8 place-items-center rounded-lg bg-current/8 text-xs disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move step down"
                  disabled={idx === draft.steps.length - 1}
                  onClick={() => setDraft((d) => ({ ...d, steps: moveInList(d.steps, idx, 1) }))}
                  className="grid size-8 place-items-center rounded-lg bg-current/8 text-xs disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Remove step"
                  onClick={() =>
                    setDraft((d) => ({ ...d, steps: d.steps.filter((x) => x.id !== s.id) }))
                  }
                  className="grid size-8 place-items-center rounded-lg bg-current/8 text-xs text-red-600 dark:text-red-400"
                >
                  ✕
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
            className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium"
          >
            + Add step
          </button>
        </div>

        <BlockTitle>Experiment log</BlockTitle>
        <div className="flex flex-col gap-2">
          {draft.experiments.map((exp, idx) => (
            <div key={exp.id} className="flex flex-col gap-1.5 rounded-2xl bg-current/5 p-2.5">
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
                <Select
                  label="Experiment status"
                  value={exp.status}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      experiments: d.experiments.map((x) =>
                        x.id === exp.id ? { ...x, status: v } : x,
                      ),
                    }))
                  }
                  options={EXP_STATUSES.map((s) => ({ value: s, label: s }))}
                  className="w-32"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (exp.img) {
                      setViewExpId(exp.id);
                    } else {
                      setImgTargetId(exp.id);
                      imgInputRef.current?.click();
                    }
                  }}
                  className="h-10 rounded-xl bg-current/8 px-3 text-xs font-medium"
                >
                  {exp.img ? "View photo" : "Attach photo"}
                </button>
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
                  aria-label="Move experiment up"
                  disabled={idx === 0}
                  onClick={() =>
                    setDraft((d) => ({ ...d, experiments: moveInList(d.experiments, idx, -1) }))
                  }
                  className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label="Move experiment down"
                  disabled={idx === draft.experiments.length - 1}
                  onClick={() =>
                    setDraft((d) => ({ ...d, experiments: moveInList(d.experiments, idx, 1) }))
                  }
                  className="grid size-9 place-items-center rounded-xl bg-current/8 text-sm disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label="Remove experiment"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      experiments: d.experiments.filter((x) => x.id !== exp.id),
                    }))
                  }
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
              const id = nextIdNum();
              setDraft((d) => ({
                ...d,
                experiments: [
                  ...d.experiments,
                  { id, date: today(), status: "New", note: "", img: "" },
                ],
              }));
            }}
            className="h-10 rounded-xl bg-current/8 px-3 text-sm font-medium"
          >
            + Add experiment
          </button>
        </div>

        <input
          ref={imgInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            void handleExpImageUpload(file);
          }}
        />

        {existing && <DangerButton onClick={() => void handleDelete()}>Delete recipe</DangerButton>}
      </Sheet>

      <QuickIngredientSheet
        open={quickIngOpen}
        ctx={ctx}
        onCreated={(name, unit) => {
          const id = nextIdNum();
          setDraft((d) => {
            const emptyIdx = d.ingredients.findIndex((r) => !r.item.trim());
            if (emptyIdx >= 0) {
              return {
                ...d,
                ingredients: d.ingredients.map((r, i) =>
                  i === emptyIdx ? { ...r, item: name, unit: r.unit || unit } : r,
                ),
              };
            }
            return {
              ...d,
              ingredients: [
                ...d.ingredients,
                { id, item: name, amount: "", unit, note: "", gid: 0 },
              ],
            };
          });
        }}
        onClose={() => setQuickIngOpen(false)}
      />

      <ImageViewerSheet
        src={viewedExp?.img ?? null}
        meta={viewedExp ? `${viewedExp.date} · ${viewedExp.status}` : undefined}
        onReplace={(dataUrl) => {
          if (viewExpId == null) return;
          setDraft((d) => ({
            ...d,
            experiments: d.experiments.map((e) =>
              e.id === viewExpId ? { ...e, img: dataUrl } : e,
            ),
          }));
        }}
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
  return (
    <RecipeEditorForm
      key={`${value.id ?? "new"}-${value.fromView ? "v" : "l"}`}
      ctx={ctx}
      existing={existing}
      fromView={value.fromView}
      onDone={(nextNav) => ctx.go(nextNav)}
    />
  );
}
