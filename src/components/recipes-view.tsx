import { useMemo, useState } from "react";

import { RecipesIcon, StarIcon } from "@/components/icons";
import { ListTools } from "@/components/list-tools";
import { runDeleteRecipe } from "@/components/recipe-sheets";
import { Hint, Pager, Panel, Pill } from "@/components/ui";
import {
  type Recipe,
  hashColor,
  live,
  optColor,
  optNames,
  present,
  experimentsOf,
} from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural } from "@/lib/units";
import {
  CloseIcon,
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
  TabHero,
} from "@/ui";

type SortKey = "name" | "updated" | "created";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "updated", label: "Last updated" },
  { value: "created", label: "Created" },
];

const PAGE_SIZE = 15;

function RecipeRow({
  r,
  ctx,
  onOpen,
  onDelete,
}: {
  r: Recipe;
  ctx: AppCtx;
  onOpen: () => void;
  onDelete: () => void;
}) {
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
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 pr-12 text-left shadow-sm transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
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
          <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
            {r.notes}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={`Delete ${r.name || "recipe"}`}
        title="Delete"
        onClick={onDelete}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export function RecipesView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [tag, setTag] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("name");
  const [archivedShelf, setArchivedShelf] = useState(false);
  const [page, setPage] = useState(0);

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
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const filterMenu = (
    <>
      <GlassMenuGroup>
        <GlassMenuLabel>Show</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={archivedShelf ? "archive" : "active"}
          onValueChange={(v) => {
            setArchivedShelf(v === "archive");
            setPage(0);
          }}
        >
          <GlassMenuRadioItem value="active">Active ({liveList.length})</GlassMenuRadioItem>
          <GlassMenuRadioItem value="archive">Archive ({archivedCount})</GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
      <GlassMenuSeparator />
      <GlassMenuCheckboxItem
        value="favorites"
        checked={favOnly}
        onCheckedChange={(checked) => {
          setFavOnly(checked);
          setPage(0);
        }}
      >
        Favorites only
      </GlassMenuCheckboxItem>
      <GlassMenuSub>
        <GlassMenuSubTrigger>Sort: {sortLabel}</GlassMenuSubTrigger>
        <GlassMenuSubContent>
          <GlassMenuRadioGroup
            value={sort}
            onValueChange={(v) => {
              setSort(v as SortKey);
              setPage(0);
            }}
          >
            {SORTS.map((s) => (
              <GlassMenuRadioItem key={s.value} value={s.value}>
                {s.label}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuSubContent>
      </GlassMenuSub>
      {cuisines.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>
            Cuisine{activeCuisine ? `: ${activeCuisine}` : ""}
          </GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              className="max-h-72 overflow-y-auto"
              value={activeCuisine || "*"}
              onValueChange={(v) => {
                setCuisine(v === "*" ? "" : v);
                setPage(0);
              }}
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
              onValueChange={(v) => {
                setTag(v === "*" ? "" : v);
                setPage(0);
              }}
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
              setPage(0);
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
          onQuery={(v) => {
            setQuery(v);
            setPage(0);
          }}
          searchPlaceholder="Search recipes…"
          filters={filterMenu}
          filtered={hasFilters}
          newLabel="New recipe"
          onNew={
            archivedShelf ? null : () => ctx.go({ kind: "recipe-edit", id: null, fromView: false })
          }
        />
      </TabHero>

      {hasFilters && (
        <p className="mb-2 px-1 text-sm text-neutral-500">
          {[
            archivedShelf ? "Archive" : "",
            favOnly ? "Favorites" : "",
            activeCuisine ? `Cuisine: ${activeCuisine}` : "",
            activeTag ? `Tag: ${activeTag}` : "",
            sort !== "name" ? `Sorted by ${sortLabel.toLowerCase()}` : "",
            plural(filtered.length, "recipe"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {rows.length === 0 ? (
        <Panel className="py-8 text-center">
          <Hint>
            {query.trim() || activeCuisine || activeTag || favOnly
              ? `Nothing matches “${query.trim() || activeCuisine || activeTag || "favorites"}”.`
              : archivedShelf
                ? "Nothing archived."
                : "No recipes yet — add one with +, or open Settings to restore a backup."}
          </Hint>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <RecipeRow
              key={r.id}
              r={r}
              ctx={ctx}
              onOpen={() => ctx.go({ kind: "recipe", id: r.id })}
              onDelete={() => void runDeleteRecipe(ctx, r)}
            />
          ))}
        </ul>
      )}

      <Pager
        page={safePage}
        pages={pages}
        total={filtered.length}
        pageSize={PAGE_SIZE}
        onPage={setPage}
      />
    </div>
  );
}
