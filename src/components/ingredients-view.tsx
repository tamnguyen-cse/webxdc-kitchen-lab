import { useMemo, useState } from "react";

import { IngredientsIcon } from "@/components/icons";
import { runDeleteIngredient } from "@/components/ingredient-sheets";
import { ListTools } from "@/components/list-tools";
import { Hint, Pager, Panel, Pill } from "@/components/ui";
import { type Ingredient, hashColor, live, optColor, optNames, stdPrice } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { hasNutrition, kcalOf } from "@/lib/nutrition";
import { eur, plural, unitBase } from "@/lib/units";
import {
  CloseIcon,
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

function IngredientRow({
  ing,
  ctx,
  onOpen,
  onDelete,
}: {
  ing: Ingredient;
  ctx: AppCtx;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const sp = stdPrice(ing);
  const priceText = sp != null ? `${eur(sp)} / ${unitBase(ing.unit)}` : ing.unit || "";
  const hasNutr = hasNutrition(ing.nutrition);
  const hasPills = Boolean(ing.category || ing.tags.length || ing.archived);

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 pr-12 text-left shadow-sm transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
      >
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-[16px] font-semibold tracking-tight">
            {ing.name || "Untitled"}
          </span>
          {priceText ? (
            <span className="shrink-0 font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
              {priceText}
            </span>
          ) : (
            <span className="shrink-0 text-xs text-neutral-400">No price</span>
          )}
        </span>

        {hasPills && (
          <span className="flex flex-wrap gap-1.5">
            {ing.category && (
              <Pill text={ing.category} colour={optColor(ctx.data, "categories", ing.category)} />
            )}
            {ing.tags.map((t) => (
              <Pill key={t} text={t} colour={hashColor(t)} />
            ))}
            {ing.archived && <Pill text={`archived ${ing.archived}`} colour="gray" />}
          </span>
        )}

        {hasNutr && (
          <span className="text-xs text-neutral-500 tabular-nums">
            ≈ {Math.round(kcalOf(ing.nutrition))} kcal
            {ing.unit === "pcs" ? " / pcs" : ing.unit === "l" ? " / 100 ml" : " / 100 g"}
          </span>
        )}

        {ing.notes && (
          <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">
            {ing.notes}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={`Delete ${ing.name || "ingredient"}`}
        title="Delete"
        onClick={onDelete}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export function IngredientsView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [archivedShelf, setArchivedShelf] = useState(false);
  const [page, setPage] = useState(0);

  const liveList = useMemo(() => live(ctx.data.ingredients), [ctx.data.ingredients]);
  const archivedCount = ctx.data.ingredients.length - liveList.length;
  const pricedCount = useMemo(() => liveList.filter((i) => stdPrice(i) != null).length, [liveList]);
  const nutrCount = useMemo(
    () => liveList.filter((i) => hasNutrition(i.nutrition)).length,
    [liveList],
  );

  const cats = useMemo(() => {
    const used = ctx.data.ingredients.map((i) => i.category).filter(Boolean);
    return [...new Set([...optNames(ctx.data, "categories"), ...used])].toSorted();
  }, [ctx.data]);

  const tags = useMemo(
    () => [...new Set(ctx.data.ingredients.flatMap((i) => i.tags))].toSorted(),
    [ctx.data.ingredients],
  );

  const activeCat = cat && cats.includes(cat) ? cat : "";
  const activeTag = tag && tags.includes(tag) ? tag : "";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = ctx.data.ingredients.filter((i) => {
      if (Boolean(i.archived) !== archivedShelf) return false;
      if (activeCat && i.category !== activeCat) return false;
      if (activeTag && !i.tags.includes(activeTag)) return false;
      if (!q) return true;
      const hay = `${i.name} ${i.notes} ${i.tags.join(" ")} ${i.category}`.toLowerCase();
      return hay.includes(q);
    });
    return list.toSorted((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      return String(b[sort] || "").localeCompare(String(a[sort] || ""));
    });
  }, [ctx.data.ingredients, archivedShelf, activeCat, activeTag, query, sort]);

  const hasFilters = Boolean(activeCat || activeTag || sort !== "name" || archivedShelf);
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
      {cats.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>Category{activeCat ? `: ${activeCat}` : ""}</GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              className="max-h-72 overflow-y-auto"
              value={activeCat || "*"}
              onValueChange={(v) => {
                setCat(v === "*" ? "" : v);
                setPage(0);
              }}
            >
              <GlassMenuRadioItem value="*">All categories</GlassMenuRadioItem>
              {cats.map((c) => (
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
              setCat("");
              setTag("");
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
        tone="emerald"
        icon={<IngredientsIcon />}
        title="Ingredients"
        summary={`${plural(liveList.length, "ingredient")}${archivedCount ? ` · ${archivedCount} archived` : ""}`}
        kicker={archivedShelf ? "Archive" : "Data coverage"}
        stats={
          archivedShelf
            ? [
                { value: archivedCount ? String(archivedCount) : "—", label: "archived" },
                { value: pricedCount ? String(pricedCount) : "—", label: "active priced" },
              ]
            : [
                { value: pricedCount ? String(pricedCount) : "—", label: "priced" },
                { value: nutrCount ? String(nutrCount) : "—", label: "with nutrition" },
              ]
        }
      >
        <ListTools
          query={query}
          onQuery={(v) => {
            setQuery(v);
            setPage(0);
          }}
          searchPlaceholder="Search ingredients…"
          filters={filterMenu}
          filtered={hasFilters}
          newLabel="New ingredient"
          onNew={
            archivedShelf
              ? null
              : () => ctx.go({ kind: "ingredient-edit", id: null, fromView: false })
          }
        />
      </TabHero>

      {hasFilters && (
        <p className="mb-2 px-1 text-sm text-neutral-500">
          {[
            archivedShelf ? "Archive" : "",
            activeCat ? `Category: ${activeCat}` : "",
            activeTag ? `Tag: ${activeTag}` : "",
            sort !== "name" ? `Sorted by ${sortLabel.toLowerCase()}` : "",
            plural(filtered.length, "ingredient"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {rows.length === 0 ? (
        <Panel className="py-8 text-center">
          <Hint>
            {query.trim() || activeCat || activeTag
              ? `Nothing matches “${query.trim() || activeCat || activeTag}”.`
              : archivedShelf
                ? "Nothing archived."
                : "No ingredients yet — add one with +, or open Settings to restore a backup."}
          </Hint>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((ing) => (
            <IngredientRow
              key={ing.id}
              ing={ing}
              ctx={ctx}
              onOpen={() => ctx.go({ kind: "ingredient", id: ing.id })}
              onDelete={() => void runDeleteIngredient(ctx, ing)}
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
