import { useMemo, useState } from "react";

import { MealLogIcon, MealPlanIcon } from "@/components/icons";
import { ListTools } from "@/components/list-tools";
import { runDeleteMealDay } from "@/components/meal-sheets";
import { Hint, Pager, Panel, Pill, keyedItems } from "@/components/ui";
import { type MealCollectionKey, type MealDay, live, mealName } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { mealDayNutrition } from "@/lib/nutrition";
import { plural, today } from "@/lib/units";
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

type SortKey = "date-desc" | "date-asc" | "updated";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "date-desc", label: "Newest date" },
  { value: "date-asc", label: "Oldest date" },
  { value: "updated", label: "Last updated" },
];

const PAGE_SIZE = 15;

function MealDayRow({
  day,
  ctx,
  onOpen,
  onDelete,
}: {
  day: MealDay;
  ctx: AppCtx;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const nn = mealDayNutrition(ctx.data, day.meals);
  const mealRows = day.meals
    .map((m) => ({ slot: m.slot, name: mealName(ctx.data, m) }))
    .filter((m) => m.name || m.slot);

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full flex-col gap-1.5 rounded-2xl bg-white px-4 py-3.5 pr-12 text-left shadow-sm transition-colors hover:bg-neutral-50 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-neutral-900 dark:hover:bg-neutral-800/80"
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
      </button>
      <button
        type="button"
        aria-label={`Delete ${day.date || "day"}`}
        title="Delete"
        onClick={onDelete}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-neutral-400 opacity-100 hover:bg-black/5 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:hover:bg-white/10 [@media(hover:none)]:opacity-100 [&_svg]:size-4"
      >
        <CloseIcon />
      </button>
    </li>
  );
}

export function MealDaysView({ ctx, col }: { ctx: AppCtx; col: MealCollectionKey }) {
  const isPlan = col === "meal_plan";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>(isPlan ? "date-asc" : "date-desc");
  const [archivedShelf, setArchivedShelf] = useState(false);
  const [page, setPage] = useState(0);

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
      {hasFilters && (
        <>
          <GlassMenuSeparator />
          <GlassMenuItem
            onSelect={() => {
              setSort(defaultSort);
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
          onQuery={(v) => {
            setQuery(v);
            setPage(0);
          }}
          searchPlaceholder={isPlan ? "Search meal plan…" : "Search meal log…"}
          filters={filterMenu}
          filtered={hasFilters}
          newLabel={isPlan ? "New planned day" : "New logged day"}
          onNew={
            archivedShelf
              ? null
              : () => ctx.go({ kind: "meal-edit", col, id: null, fromView: false })
          }
        />
      </TabHero>

      {hasFilters && (
        <p className="mb-2 px-1 text-sm text-neutral-500">
          {[
            archivedShelf ? "Archive" : "",
            sort !== defaultSort ? `Sorted by ${sortLabel.toLowerCase()}` : "",
            plural(filtered.length, noun),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {rows.length === 0 ? (
        <Panel className="py-8 text-center">
          <Hint>
            {query.trim()
              ? `Nothing matches “${query.trim()}”.`
              : archivedShelf
                ? "Nothing archived."
                : isPlan
                  ? "No planned days yet — add one with +."
                  : "No meals logged yet — add a day with +, or copy one from Meal plan."}
          </Hint>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((day) => (
            <MealDayRow
              key={day.id}
              day={day}
              ctx={ctx}
              onOpen={() => ctx.go({ kind: "meal", col, id: day.id })}
              onDelete={() => void runDeleteMealDay(ctx, col, day)}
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
