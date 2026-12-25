import { useMemo, useState } from "react";

import { IngredientsIcon } from "@/components/icons";
import { runDeleteIngredient } from "@/components/ingredient-sheets";
import { Pill } from "@/components/ui";
import {
  type Ingredient,
  hashColor,
  live,
  optColor,
  optNames,
  present,
  stdPrice,
} from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { hasNutrition, kcalOf } from "@/lib/nutrition";
import { eur, plural, unitBase } from "@/lib/units";
import {
  EmptyPanel,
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
  if (query.trim()) return `No ingredients match “${query.trim()}”.`;
  if (filtered) return "No ingredients match these filters.";
  return archivedShelf ? "Nothing archived." : "No ingredients yet. Add one with +.";
}

function IngredientCard({ ing, ctx }: { ing: Ingredient; ctx: AppCtx }) {
  const sp = stdPrice(ing);
  const priceText = sp != null ? `${eur(sp)} / ${unitBase(ing.unit)}` : ing.unit || "";
  const hasNutr = hasNutrition(ing.nutrition);
  const hasPills = Boolean(ing.category || ing.tags.length || ing.archived);

  return (
    <RowCard
      name={ing.name || "ingredient"}
      onOpen={() => ctx.go({ kind: "ingredient", id: ing.id })}
      onDelete={() => void runDeleteIngredient(ctx, ing)}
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
    </RowCard>
  );
}

export function IngredientsView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [archivedShelf, setArchivedShelf] = useState(false);

  const all = useMemo(() => present(ctx.data.ingredients), [ctx.data.ingredients]);
  const liveList = useMemo(() => live(all), [all]);
  const archivedCount = all.length - liveList.length;
  const pricedCount = useMemo(() => liveList.filter((i) => stdPrice(i) != null).length, [liveList]);
  const nutrCount = useMemo(
    () => liveList.filter((i) => hasNutrition(i.nutrition)).length,
    [liveList],
  );

  const cats = useMemo(() => {
    const used = all.map((i) => i.category).filter(Boolean);
    return [...new Set([...optNames(ctx.data, "categories"), ...used])].toSorted();
  }, [ctx.data, all]);

  const tags = useMemo(() => [...new Set(all.flatMap((i) => i.tags))].toSorted(), [all]);

  const activeCat = cat && cats.includes(cat) ? cat : "";
  const activeTag = tag && tags.includes(tag) ? tag : "";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter((i) => {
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
  }, [all, archivedShelf, activeCat, activeTag, query, sort]);

  const hasFilters = Boolean(activeCat || activeTag || sort !== "name" || archivedShelf);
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
      {cats.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>Category{activeCat ? `: ${activeCat}` : ""}</GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              className="max-h-72 overflow-y-auto"
              value={activeCat || "*"}
              onValueChange={(v) => setCat(v === "*" ? "" : v)}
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
              setCat("");
              setTag("");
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
          onQuery={setQuery}
          searchLabel="Search ingredients"
          menu={filterMenu}
          menuChanged={hasFilters}
          newLabel="New ingredient"
          onNew={
            archivedShelf
              ? null
              : () => ctx.go({ kind: "ingredient-edit", id: null, fromView: false })
          }
        />
      </TabHero>

      {filtered.length === 0 ? (
        <EmptyPanel>{emptyText(query, Boolean(activeCat || activeTag), archivedShelf)}</EmptyPanel>
      ) : (
        <GrowingList
          items={filtered}
          step={STEP}
          resetKey={`${query}|${archivedShelf}|${activeCat}|${activeTag}|${sort}`}
          keyOf={(ing) => ing.id}
        >
          {(ing) => <IngredientCard ing={ing} ctx={ctx} />}
        </GrowingList>
      )}
    </div>
  );
}
