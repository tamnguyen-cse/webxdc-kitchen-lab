import { useMemo, useState } from "react";

import { RecipesIcon, StarIcon } from "@/components/icons";
import { runDeleteRecipe } from "@/components/recipe-sheets";
import { Pill } from "@/components/ui";
import {
  type Recipe,
  experimentsOf,
  hashColor,
  live,
  optColor,
  optNames,
  present,
} from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural } from "@/lib/units";
import {
  EmptyPanel,
  GlassMenuCheckboxItem,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GrowingList,
  ListTools,
  RowCard,
  TabHero,
} from "@/ui";

type SortKey = "name" | "updated" | "created";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "updated", label: "Last updated" },
  { value: "created", label: "Created" },
];

const STEP = 20;

function emptyText(query: string, filtered: boolean, archivedShelf: boolean): string {
  if (query.trim()) return `No recipes match “${query.trim()}”.`;
  if (filtered) return "No recipes match these filters.";
  return archivedShelf ? "Nothing archived." : "No recipes yet. Add one with +.";
}

function RecipeCard({ r, ctx }: { r: Recipe; ctx: AppCtx }) {
  const experiments = experimentsOf(ctx.data, r.id).length;
  const timeBits = [
    r.servings ? plural(r.servings, "serving") : "",
    r.time.prep_min ? `${r.time.prep_min} min prep` : "",
    r.time.cook_min ? `${r.time.cook_min} min cook` : "",
  ].filter(Boolean);
  const countBits = [
    plural(r.ingredients.length, "ingredient"),
    plural(r.steps.length, "step"),
    experiments ? plural(experiments, "experiment") : "",
  ].filter(Boolean);
  const hasPills = Boolean(r.cuisine || r.tags.length || r.archived);

  return (
    <RowCard
      name={r.name || "recipe"}
      onOpen={() => ctx.go({ kind: "recipe", id: r.id })}
      onDelete={() => void runDeleteRecipe(ctx, r)}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[16px] font-semibold tracking-tight">
          {r.name || "Untitled"}
        </span>
        {r.favorite && !r.archived && (
          <span className="shrink-0 text-amber-500" aria-label="Favorite">
            <StarIcon filled />
          </span>
        )}
      </span>

      {hasPills && (
        <span className="flex flex-wrap gap-1.5">
          {r.cuisine && (
            <Pill text={r.cuisine} colour={optColor(ctx.data, "cuisines", r.cuisine)} />
          )}
          {r.tags.map((t) => (
            <Pill key={t} text={t} colour={hashColor(t)} />
          ))}
          {r.archived && <Pill text={`archived ${r.archived}`} colour="gray" />}
        </span>
      )}

      {timeBits.length > 0 && (
        <span className="text-sm text-neutral-600 dark:text-neutral-400">
          {timeBits.join(" · ")}
        </span>
      )}

      <span className="text-xs text-neutral-500">{countBits.join(" · ")}</span>

      {r.notes && (
        <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">{r.notes}</span>
      )}
    </RowCard>
  );
}

export function RecipesView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [tag, setTag] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("name");
  const [archivedShelf, setArchivedShelf] = useState(false);

  const all = useMemo(() => present(ctx.data.recipes), [ctx.data.recipes]);
  const liveList = useMemo(() => live(all), [all]);
  const archivedCount = all.length - liveList.length;
  const favCount = useMemo(() => liveList.filter((r) => r.favorite).length, [liveList]);
  const cuisineCount = useMemo(
    () => new Set(liveList.map((r) => r.cuisine).filter(Boolean)).size,
    [liveList],
  );
  const expCount = useMemo(() => {
    const ids = new Set(liveList.map((r) => r.id));
    return ctx.data.experiments.filter((e) => ids.has(e.recipe_id)).length;
  }, [ctx.data.experiments, liveList]);

  const cuisines = useMemo(() => {
    const used = all.map((r) => r.cuisine).filter(Boolean);
    return [...new Set([...optNames(ctx.data, "cuisines"), ...used])].toSorted();
  }, [ctx.data, all]);

  const tags = useMemo(() => [...new Set(all.flatMap((r) => r.tags))].toSorted(), [all]);

  const activeCuisine = cuisine && cuisines.includes(cuisine) ? cuisine : "";
  const activeTag = tag && tags.includes(tag) ? tag : "";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter((r) => {
      if (Boolean(r.archived) !== archivedShelf) return false;
      if (activeCuisine && r.cuisine !== activeCuisine) return false;
      if (activeTag && !r.tags.includes(activeTag)) return false;
      if (favOnly && !r.favorite) return false;
      if (!q) return true;
      const hay = `${r.name} ${r.notes} ${r.tags.join(" ")} ${r.cuisine}`.toLowerCase();
      return hay.includes(q);
    });
    return list.toSorted((a, b) => {
      const favDiff = Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
      if (favDiff !== 0) return favDiff;
      if (sort === "name") return a.name.localeCompare(b.name);
      return String(b[sort] || "").localeCompare(String(a[sort] || ""));
    });
  }, [all, archivedShelf, activeCuisine, activeTag, favOnly, query, sort]);

  const hasFilters = Boolean(
    activeCuisine || activeTag || favOnly || sort !== "name" || archivedShelf,
  );
  const sortLabel = SORTS.find((s) => s.value === sort)?.label ?? "Name";

  const filterMenu = (
    <>
      <GlassMenuGroup>
        <GlassMenuLabel>Show</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={archivedShelf ? "archive" : "active"}
          onValueChange={(v) => setArchivedShelf(v === "archive")}
        >
          <GlassMenuRadioItem value="active">Active ({liveList.length})</GlassMenuRadioItem>
          <GlassMenuRadioItem value="archive">Archive ({archivedCount})</GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
      <GlassMenuSeparator />
      <GlassMenuCheckboxItem value="favorites" checked={favOnly} onCheckedChange={setFavOnly}>
        Favorites only
      </GlassMenuCheckboxItem>
      {cuisines.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>
            Cuisine{activeCuisine ? `: ${activeCuisine}` : ""}
          </GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              className="max-h-72 overflow-y-auto"
              value={activeCuisine || "*"}
              onValueChange={(v) => setCuisine(v === "*" ? "" : v)}
            >
              <GlassMenuRadioItem value="*">All cuisines</GlassMenuRadioItem>
              {cuisines.map((c) => (
                <GlassMenuRadioItem key={c} value={c}>
                  {c}
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
          </GlassMenuSubContent>
        </GlassMenuSub>
      )}
      {tags.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>Tag{activeTag ? `: ${activeTag}` : ""}</GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              className="max-h-72 overflow-y-auto"
              value={activeTag || "*"}
              onValueChange={(v) => setTag(v === "*" ? "" : v)}
            >
              <GlassMenuRadioItem value="*">All tags</GlassMenuRadioItem>
              {tags.map((t) => (
                <GlassMenuRadioItem key={t} value={t}>
                  {t}
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
          </GlassMenuSubContent>
        </GlassMenuSub>
      )}
      <GlassMenuSub>
        <GlassMenuSubTrigger>Sort: {sortLabel}</GlassMenuSubTrigger>
        <GlassMenuSubContent>
          <GlassMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            {SORTS.map((s) => (
              <GlassMenuRadioItem key={s.value} value={s.value}>
                {s.label}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuSubContent>
      </GlassMenuSub>
      {hasFilters && (
        <>
          <GlassMenuSeparator />
          <GlassMenuItem
            onSelect={() => {
              setCuisine("");
              setTag("");
              setFavOnly(false);
              setSort("name");
              setArchivedShelf(false);
            }}
          >
            Reset filters
          </GlassMenuItem>
        </>
      )}
    </>
  );

  return (
    <div>
      <TabHero
        tone="orange"
        icon={<RecipesIcon />}
        title="Recipes"
        summary={`${plural(liveList.length, "recipe")}${archivedCount ? ` · ${archivedCount} archived` : ""}`}
        kicker={archivedShelf ? "Archive" : "Highlights"}
        stats={
          archivedShelf
            ? [
                { value: archivedCount ? String(archivedCount) : "—", label: "archived" },
                {
                  value: expCount ? String(expCount) : "—",
                  label: expCount === 1 ? "experiment" : "experiments",
                },
              ]
            : [
                {
                  value: favCount ? String(favCount) : "—",
                  label: favCount === 1 ? "favorite" : "favorites",
                },
                {
                  value: cuisineCount ? String(cuisineCount) : "—",
                  label: cuisineCount === 1 ? "cuisine" : "cuisines",
                },
              ]
        }
      >
        <ListTools
          query={query}
          onQuery={setQuery}
          searchLabel="Search recipes"
          menu={filterMenu}
          menuChanged={hasFilters}
          newLabel="New recipe"
          onNew={
            archivedShelf ? null : () => ctx.go({ kind: "recipe-edit", id: null, fromView: false })
          }
        />
      </TabHero>

      {filtered.length === 0 ? (
        <EmptyPanel>
          {emptyText(query, Boolean(activeCuisine || activeTag || favOnly), archivedShelf)}
        </EmptyPanel>
      ) : (
        <GrowingList
          items={filtered}
          step={STEP}
          resetKey={`${query}|${archivedShelf}|${activeCuisine}|${activeTag}|${favOnly}|${sort}`}
          keyOf={(r) => r.id}
        >
          {(r) => <RecipeCard r={r} ctx={ctx} />}
        </GrowingList>
      )}
    </div>
  );
}
