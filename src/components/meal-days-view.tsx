import { useMemo, useState } from "react";

import { MealLogIcon, MealPlanIcon } from "@/components/icons";
import { runDeleteMealDay } from "@/components/meal-sheets";
import { Pill, keyedItems } from "@/components/ui";
import { type MealCollectionKey, type MealDay, live, mealName } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { mealDayNutrition } from "@/lib/nutrition";
import { plural, today } from "@/lib/units";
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

type SortKey = "date-desc" | "date-asc" | "updated";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "date-desc", label: "Newest date" },
  { value: "date-asc", label: "Oldest date" },
  { value: "updated", label: "Last updated" },
];

const STEP = 20;

function emptyText(query: string, archivedShelf: boolean, isPlan: boolean): string {
  const pluralNoun = isPlan ? "planned days" : "logged days";
  if (query.trim()) return `No ${pluralNoun} match “${query.trim()}”.`;
  return archivedShelf ? "Nothing archived." : `No ${pluralNoun} yet. Add one with +.`;
}

function MealDayCard({ day, col, ctx }: { day: MealDay; col: MealCollectionKey; ctx: AppCtx }) {
  const nn = mealDayNutrition(ctx.data, day.meals);
  const mealRows = day.meals
    .map((m) => ({ slot: m.slot, name: mealName(ctx.data, m) }))
    .filter((m) => m.name || m.slot);

  return (
    <RowCard
      name={day.date || "day"}
      onOpen={() => ctx.go({ kind: "meal", col, id: day.id })}
      onDelete={() => void runDeleteMealDay(ctx, col, day)}
    >
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[16px] font-semibold tracking-tight tabular-nums">
          {day.date || "Untitled"}
        </span>
        {nn.known ? (
          <span className="shrink-0 font-semibold text-indigo-700 tabular-nums dark:text-indigo-300">
            ≈ {Math.round(nn.kcal)} kcal
          </span>
        ) : (
          <span className="shrink-0 text-xs text-neutral-400">
            {plural(mealRows.length, "meal")}
          </span>
        )}
      </span>

      {day.archived && (
        <span className="flex flex-wrap gap-1.5">
          <Pill text={`archived ${day.archived}`} colour="gray" />
        </span>
      )}

      {mealRows.length > 0 && (
        <span className="flex flex-col gap-0.5 text-sm text-neutral-600 dark:text-neutral-400">
          {keyedItems(mealRows.slice(0, 4), (m) => `${m.slot}-${m.name}`).map(
            ({ key, item: m }) => (
              <span key={key} className="truncate">
                {[m.slot, m.name].filter(Boolean).join(": ")}
              </span>
            ),
          )}
          {mealRows.length > 4 && (
            <span className="text-xs text-neutral-500">+{mealRows.length - 4} more</span>
          )}
        </span>
      )}

      <span className="text-xs text-neutral-500">
        {plural(mealRows.length, "meal")}
        {nn.missing > 0 ? ` · ${nn.missing} without nutrition info` : ""}
      </span>
    </RowCard>
  );
}

export function MealDaysView({ ctx, col }: { ctx: AppCtx; col: MealCollectionKey }) {
  const isPlan = col === "meal_plan";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>(isPlan ? "date-asc" : "date-desc");
  const [archivedShelf, setArchivedShelf] = useState(false);

  const items = ctx.data[col];
  const liveList = useMemo(() => live(items), [items]);
  const archivedCount = items.length - liveList.length;

  const sortedDates = useMemo(
    () =>
      liveList
        .map((d) => d.date)
        .filter(Boolean)
        .toSorted(),
    [liveList],
  );

  const totalMeals = useMemo(
    () =>
      liveList.reduce(
        (acc, d) => acc + d.meals.filter((m) => m.recipe_id || m.title || m.slot).length,
        0,
      ),
    [liveList],
  );

  const nextPlan = useMemo(
    () => (isPlan ? sortedDates.find((d) => d >= today()) : undefined),
    [isPlan, sortedDates],
  );
  const lastLog = sortedDates[sortedDates.length - 1];

  const defaultSort: SortKey = isPlan ? "date-asc" : "date-desc";
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((d) => {
      if (Boolean(d.archived) !== archivedShelf) return false;
      if (!q) return true;
      const mealHay = d.meals.map((m) => `${m.slot} ${mealName(ctx.data, m)} ${m.note}`).join(" ");
      return `${d.date} ${mealHay}`.toLowerCase().includes(q);
    });
    return list.toSorted((a, b) => {
      if (sort === "date-asc") return a.date.localeCompare(b.date);
      if (sort === "date-desc") return b.date.localeCompare(a.date);
      return String(b.updated || "").localeCompare(String(a.updated || ""));
    });
  }, [ctx.data, items, archivedShelf, query, sort]);

  const hasFilters = Boolean(sort !== defaultSort || archivedShelf);
  const sortLabel = SORTS.find((s) => s.value === sort)?.label ?? "Date";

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
              setSort(defaultSort);
              setArchivedShelf(false);
            }}
          >
            Reset filters
          </GlassMenuItem>
        </>
      )}
    </>
  );

  const noun = isPlan ? "planned day" : "logged day";

  return (
    <div>
      <TabHero
        tone={isPlan ? "blue" : "pink"}
        icon={isPlan ? <MealPlanIcon /> : <MealLogIcon />}
        title={isPlan ? "Meal plan" : "Meal log"}
        summary={
          liveList.length
            ? `${plural(liveList.length, noun)}${archivedCount ? ` · ${archivedCount} archived` : ""}`
            : isPlan
              ? "Plan days ahead"
              : "What you actually ate"
        }
        kicker={archivedShelf ? "Archive" : isPlan ? "Schedule" : "Activity"}
        stats={
          archivedShelf
            ? [
                { value: archivedCount ? String(archivedCount) : "—", label: "archived" },
                { value: totalMeals ? String(totalMeals) : "—", label: "active meals" },
              ]
            : isPlan
              ? [
                  { value: nextPlan ?? "—", label: "next planned" },
                  { value: totalMeals ? String(totalMeals) : "—", label: "planned meals" },
                ]
              : [
                  { value: lastLog ?? "—", label: "latest day" },
                  { value: totalMeals ? String(totalMeals) : "—", label: "logged meals" },
                ]
        }
      >
        <ListTools
          query={query}
          onQuery={setQuery}
          searchLabel={isPlan ? "Search meal plan" : "Search meal log"}
          menu={filterMenu}
          menuChanged={hasFilters}
          newLabel={isPlan ? "New planned day" : "New logged day"}
          onNew={
            archivedShelf
              ? null
              : () => ctx.go({ kind: "meal-edit", col, id: null, fromView: false })
          }
        />
      </TabHero>

      {filtered.length === 0 ? (
        <EmptyPanel>{emptyText(query, archivedShelf, isPlan)}</EmptyPanel>
      ) : (
        <GrowingList
          items={filtered}
          step={STEP}
          resetKey={`${query}|${archivedShelf}|${sort}`}
          keyOf={(day) => day.id}
        >
          {(day) => <MealDayCard day={day} col={col} ctx={ctx} />}
        </GrowingList>
      )}
    </div>
  );
}
