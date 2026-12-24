# Migration note: data model v1 to v2

Status: **implemented in app version 3.1.0, not rolled out**. The Snaptic steps under Rollout are
still to do. "Today (v1)" and the line numbers describe commit `3ce77f6`.

The goal is one home for each fact. V2 removes copied names, links records by id, and moves
experiments out of recipes. It makes the data consistent, not smaller: the total size stays about
the same.

## Relationships today (v1)

State lives in one `localStorage` key, `kitchen-lab-v1`. Snaptic syncs each collection element as
a separate record, and the last write to a record wins.

| From | To | Linked by | Verdict |
|---|---|---|---|
| `recipes[].ingredients[].item` | `ingredients[]` | copied name | Change to id |
| `meal_plan[].meals[].recipe` | `recipes[]` | copied name | Change to id |
| `meal_log[].meals[].recipe` | `recipes[]` | copied name | Change to id |
| `recipes[].experiment_log[]` | its recipe | nested | Move to its own collection |
| `ingredients[].category` | `settings.categories[]` | name | Keep |
| `recipes[].cuisine` | `settings.cuisines[]` | name | Keep |
| `meal_plan` day | `meal_log` day | none; Copy to log duplicates the meals | Keep |

## Problems

### Fixed by the new shape

1. **A name is stored in every record that uses it.** `propagateRename` (`src/lib/model.ts:625`)
   rewrites every recipe or meal day that holds the old name. Each rewrite is a synced record, so
   a rename can overwrite an edit made to one of those recipes on another device. A reference
   added on another device during the rename keeps the old name and is orphaned.
2. **Duplicate names are allowed, so a link can be ambiguous.** The main editors do not check for
   an existing name, and lookups return the first match, archived or not. Renaming one of two
   ingredients with the same name moves all recipe rows to the renamed one.
3. **A rename that changes only upper or lower case is not propagated**, so recipes and meals keep
   showing the old spelling.
4. **A photo can stop a recipe from syncing.** Photos are data URLs up to 1000 px inside the
   recipe. Snaptic does not send a record over 100 KiB; it keeps it on that device. From then on
   every edit to the recipe stays there, and those edits do not reach the next packed build.
5. **Logging an experiment rewrites the whole recipe**, so two devices logging at the same time
   lose one entry.
6. **`MealDay.name` copies `date`.** The editor always saves them equal. Only Duplicate makes them
   differ, with a "(copy)" name that disappears on the next save.

### Fixed by code changes alongside it

7. **`amount` is a number after loading but a string after saving.** The recipe editor and Scale
   store strings; `upgrade` turns them into numbers on the next load. The next unrelated save then
   sends that recipe as changed, and can overwrite another device's edit.
8. **Deleting something leaves broken links.** Deleting an archived entry does not even
   mention its uses. Deleting a recipe removes its nutrition from past meal logs.
9. **A meal with blank servings means "the whole recipe", read live.** Scaling the recipe by 2
   doubles the calories of meals already logged.
10. **Two live days can share a date.** Analytics counts them as two days, which lowers the daily
    averages, and Copy to log adds to whichever comes first.
11. **Data from a newer version is accepted and damaged.** `isData` checks only that a list exists,
    although `AGENTS.md` says a newer copy must survive. The v1 app reads a v2 recipe row as a
    blank ingredient and saves it that way.

## Target shape (v2)

Only the changed parts are shown. `settings` keeps its shape. `Ingredient` and `Recipe` both gain
`deleted?: string`, the date of a soft delete.

```ts
type RecipeIngredient = {
  ingredient_id?: string; // link to ingredients[].id
  item?: string;          // free text, only when there is no ingredient_id
  amount: number | "";    // never a string of digits
  unit: string;
  note: string;
  group?: string;
};

type Recipe = { /* as v1, without experiment_log, plus deleted */ };

type Experiment = {
  id: string;
  recipe_id: string;
  date: string;
  status: string;
  note: string;
  img?: string;           // existing photos only; the app adds no new ones for now
};

type MealEntry = {
  slot: string;
  recipe_id?: string;     // link to recipes[].id
  title?: string;         // free text, only when there is no recipe_id
  servings: number | "";  // "" only when there is no recipe_id
  note: string;
};

type MealDay = { /* as v1, without name */ };

type AppState = {
  version: 2;
  ingredients: Ingredient[];
  recipes: Recipe[];
  experiments: Experiment[]; // new collection
  meal_plan: MealDay[];
  meal_log: MealDay[];
  settings: AppSettings;
};
```

### Rules the app must keep

- A row has `ingredient_id` or `item`, never both. A meal has `recipe_id` or `title`, never both.
- Names may repeat. A link is an id, so two entries with the same name never affect each other. An
  editor keeps a row's id while its name text is unchanged. When newly typed text matches several
  live entries, the app asks which one, showing details that tell them apart (category and price,
  or cuisine and date). It never picks the first one silently.
- Free text links itself as soon as an entry with that name exists, as v1 did. If several match, it
  takes the first.
- Experiments show in date order. V1's manual order is gone, because sync does not keep the order
  of a collection.
- **Archive and Delete are separate.** Archive hides an entry and can be undone in the app. Delete
  on an ingredient or recipe is a soft delete: it sets `deleted` and keeps the record.
- A soft-deleted entry appears in no list, Archive shelf, picker, search or count, and the app has
  no way to restore it. Links to it still resolve, so recipes and past meals keep its name, cost
  and nutrition; the name just does not open a page. A deleted recipe keeps its experiments.
- Soft-deleted entries stay in backups and in synced data. Only Erase everything removes them.
- Meal days and experiments are still removed for good, because nothing links to them.
- A link whose target is missing, which two devices can still cause, shows as "Missing ingredient"
  or "Missing recipe" and counts as missing in totals. It is never dropped on save.
- Each collection has at most one live day per date. The editor offers to open the existing day.
  Days that already share a date are left for the user to merge. Duplicate opens an unsaved copy on
  the next free date, and an archived day cannot be restored onto a date that is taken.
- New photos cannot be attached to experiments. Photos already stored stay visible and are kept on
  save. Uploads return once there is one solution for all mini apps.

### Kept as it is

- **Category and cuisine stay linked by name.** Settings can add, recolour and remove a value but
  not rename it, so the names cannot drift. Removing a value deliberately leaves it on records.
- **Meal plan and meal log stay separate.** One is intent, the other is what was eaten.
- **Cost, calories and totals stay calculated**, never stored. Editing an ingredient or a recipe's
  ingredients therefore still changes the nutrition shown for past meals.

## Migration

There is already a basic mechanism: `upgrade` runs whenever the app loads its data or restores a
backup, and converts old shapes in memory; the next edit saves the result. It has no version
number, does not refuse newer data, and makes no backup first. V2 adds the version number and the
refusal; the backup is step 1 of the rollout.

Extend `upgrade` in `src/lib/model.ts`. Keep `STORAGE_KEY`.

1. Reject `version` above 2 before converting, both when loading and when restoring a backup.
2. Run the existing v1 clean-up first (units, text amounts, old price fields).
3. Index ingredients and recipes by trimmed, lower-case name. When a name occurs twice, use the
   first entry, as v1 does.
4. For each recipe row that has `item` and no `ingredient_id`: on a match, set `ingredient_id` and
   remove `item`. Otherwise keep `item` as free text.
5. For each meal that has `recipe`: on a match, set `recipe_id`. Otherwise move the text to
   `title`. Remove `recipe`.
6. For a matched meal with blank servings, store the recipe's current `servings`. The numbers shown
   do not change.
7. Move each `experiment_log[i]` to `experiments` with the id `exp-<recipe id>-<i + 1>`, unless that
   id already exists. Remove `experiment_log`.
8. Remove `name` from meal days, after v1's fallback has used it to fill a missing `date`.
9. Set `version: 2`.

Two properties matter for sync:

- **Decide by each record's shape, not by `version`.** Sync merges record by record, so a v2 state
  can contain v1 records. Running the migration twice must change nothing.
- **Never generate random ids here.** Each device migrates on its own; random experiment ids would
  duplicate every experiment once per device.

## Code changed

| File | Change |
|---|---|
| `src/lib/model.ts` | Types, `upgrade`, version check, lookups by id, soft delete, `usesOf` by id; remove `propagateRename` |
| `src/lib/nutrition.ts`, `src/lib/analytics.ts` | Look up by id; show the recipe's current name in history |
| `src/components/recipe-sheets.tsx` | Turn typed names into ids, numeric amounts, separate experiments, soft delete, no photo upload |
| `src/components/recipe-extras.tsx` | New ingredient returns an id; Scale stores numbers; add to `experiments`; no photo upload |
| `src/components/ingredient-sheets.tsx` | "Used in" by id, soft delete |
| `src/components/meal-sheets.tsx` | Turn typed names into ids, no `name`, one live day per date |
| `src/components/meal-days-view.tsx`, `src/components/recipes-view.tsx`, `src/components/ingredients-view.tsx` | Names and experiment counts through links; hide soft-deleted entries |
| `src/components/settings-view.tsx` | Version check on restore |
| `src/components/pick-entry.ts` (new) | Turn typed names into ids; ask which entry was meant |
| `src/components/ask.tsx` | Delete text that says linked recipes and meals keep it |
| `data/seed.js` | Add `version: 2` and `experiments: []` |
| `AGENTS.md` | Add the link and soft-delete rules to the invariants |

Tests cover: v1 to v2 gives the same cost and nutrition; a second run changes nothing; a state
mixing v1 and v2 records; unmatched and duplicate names; a soft-deleted entry
is hidden but still counts in linked totals; repeatable experiment ids; version 3 is
refused and left untouched; saving and reloading produces no changed records.

## Rollout

The order matters: v1 cannot read v2 data, and Snaptic must know about the new collection.

1. On every device, let sync finish, then export a backup in **Settings → Data**. If Snaptic warned
   that a record is over 100 KiB, the backup from that device is the only full copy of it.
2. Run `snaptic-bot review cooking-lab` and accept it. This saves a review base. Without one, review
   refuses to run after the collection list changes.
3. In the bot's config, add `"experiments"` to `[tools.cooking-lab] collections`. Without it, all
   experiments sync as a single value and devices overwrite each other.
4. Run `pnpm check` and `pnpm build`, then `pack cooking-lab`. Leave the vault's `seed.js` in v1; the
   app converts it when loading.
5. Open the new build and compare the recipe, ingredient and experiment counts and a few recipe
   costs with the old one. Then make one small edit: the converted data is saved and synced with
   the first edit, not on opening.
6. Run the review again. It should write the v2 data to the vault.

Steps 2 to 6 come from reading Snaptic's code and have not been run. Try them on a test copy first.

**Rollback:** go back to the v1 build and restore the step 1 backup. Never open v2 data or a v2
backup in the v1 app. Edits made after the migration are lost.

## Optional clean-up by hand

Do not automate these; they are the user's own words.

- **Row notes that repeat the amount**, such as `90 ml` with the note "6 tbsp". Scale changes the
  amount but not the note, so the two then disagree. Remove the repeated part, or store the row
  as `6 tbsp`, which the app can price and scale.
- **Tags that repeat the category or cuisine.** The filters already cover both.
- **The old `source` field** in seed files. The app already drops it when loading.
