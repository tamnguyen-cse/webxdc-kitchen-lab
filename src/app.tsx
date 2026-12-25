import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { AnalyticsView } from "@/components/analytics-view";
import {
  AnalyticsIcon,
  IngredientsIcon,
  MealLogIcon,
  MealPlanIcon,
  RecipesIcon,
} from "@/components/icons";
import { AboutSheet, HelpSheet } from "@/components/info-sheets";
import { IngredientEditSheet, IngredientViewPage } from "@/components/ingredient-sheets";
import { IngredientsView } from "@/components/ingredients-view";
import { MealDaysView } from "@/components/meal-days-view";
import { MealDayEditSheet, MealDayViewPage } from "@/components/meal-sheets";
import { QuickExpSheet, ScaleSheet } from "@/components/recipe-extras";
import { RecipeEditSheet, RecipeViewPage } from "@/components/recipe-sheets";
import { RecipesView } from "@/components/recipes-view";
import { SettingsView } from "@/components/settings-view";
import type { AppCtx, MainTab, Nav, Tab } from "@/lib/nav";
import { useAppData } from "@/lib/use-app-data";
import {
  AFTER_DIALOG_MS,
  AskHost,
  GearIcon,
  GlassButton,
  GlassTabBar,
  GlassToaster,
  TINTED,
  TitleBar,
  isTyping,
  overPage,
  toast,
  useBackScreen,
  useGlassBar,
  usePageOpen,
  useTabKeys,
  useTabScroll,
  useTabSwipe,
  useWarmToasts,
} from "@/ui";

const NAV_TABS: readonly { value: MainTab; label: string; icon: ReactNode }[] = [
  { value: "recipes", label: "Recipes", icon: <RecipesIcon /> },
  { value: "ingredients", label: "Ingredients", icon: <IngredientsIcon /> },
  { value: "meal_plan", label: "Meal plan", icon: <MealPlanIcon /> },
  { value: "meal_log", label: "Meal log", icon: <MealLogIcon /> },
  { value: "analytics", label: "Analytics", icon: <AnalyticsIcon /> },
];

/** Recipe-specific view page keys: S opens Scale, F toggles Favorite. */
function useRecipeKeys({
  nav,
  onNav,
  onToggleFav,
}: {
  nav: Nav;
  onNav: (next: Nav) => void;
  onToggleFav: (id: string) => void;
}) {
  useEffect(() => {
    if (nav?.kind !== "recipe") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (isTyping(target) || overPage()) return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        onNav({ kind: "scale", id: nav.id });
      } else if (k === "f") {
        e.preventDefault();
        onToggleFav(nav.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nav, onNav, onToggleFav]);
}

function TopBar({ onSettings }: { onSettings: () => void }) {
  const glassBar = useGlassBar();
  const pageOpen = usePageOpen();
  const content: ReactNode = (
    <>
      <img src="icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">Kitchen Lab</span>
      <GlassButton
        aria-label="Settings"
        title="Settings (,)"
        icon={<GearIcon />}
        material="tinted"
        className={`w-10 shrink-0 !px-0 ${TINTED}`}
        onClick={onSettings}
      />
    </>
  );

  return (
    <div className={pageOpen ? "invisible" : ""}>
      {glassBar ? (
        <TitleBar soft>{content}</TitleBar>
      ) : (
        <header className="mb-2 flex h-14 items-center gap-2">{content}</header>
      )}
    </div>
  );
}

export function App() {
  const { data, error, change, replace, reload } = useAppData();
  const [tab, setTab] = useState<MainTab>("recipes");
  const [settings, setSettings] = useState(false);
  const [nav, setNav] = useState<Nav>(null);
  const sliding = useRef<HTMLDivElement>(null);
  const currentTab: Tab = settings ? "settings" : tab;
  const { leave, savedOf } = useTabScroll<Tab>(currentTab);

  useWarmToasts();

  const goTab = useCallback(
    (next: Tab) => {
      leave();
      setSettings(next === "settings");
      if (next !== "settings") setTab(next);
    },
    [leave],
  );

  const toggleSettings = useCallback(() => {
    goTab(settings ? tab : "settings");
  }, [goTab, settings, tab]);

  const toTab = useCallback(
    (index: number) => {
      const target = NAV_TABS[index];
      if (target) goTab(target.value);
    },
    [goTab],
  );

  const notify = useCallback((text: string) => {
    setTimeout(() => toast.success(text), AFTER_DIALOG_MS);
  }, []);

  const toggleFav = useCallback(
    (id: string) => {
      change((draft) => {
        const rec = draft.recipes.find((x) => x.id === id);
        if (!rec || rec.archived) return;
        if (rec.favorite) delete rec.favorite;
        else rec.favorite = true;
      });
    },
    [change],
  );

  useBackScreen(settings, () => goTab(tab));
  useTabKeys({
    tabs: NAV_TABS.length,
    onTab: toTab,
    onSettings: toggleSettings,
    onHelp: () => setNav({ kind: "help" }),
  });
  useTabSwipe(
    sliding,
    NAV_TABS.findIndex((t) => t.value === tab),
    NAV_TABS.length,
    !settings && nav === null,
    toTab,
    (index) => savedOf(NAV_TABS[index]?.value ?? "recipes"),
  );
  useRecipeKeys({ nav, onNav: setNav, onToggleFav: toggleFav });

  const ctx: AppCtx = {
    data,
    change,
    replace,
    reload,
    tab: currentTab,
    switchTab: goTab,
    go: setNav,
    notify,
  };

  const shows = (t: MainTab) => !settings && tab === t;

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      {/* Hidden while a full-screen record page is open so shell glass never melts into its bar. */}
      <TopBar onSettings={toggleSettings} />

      <div ref={sliding}>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            Saved data could not be read, so nothing is saved until this is fixed: {error}
          </p>
        )}

        {/* Keep all views mounted so switching tabs never rebuilds WebGL glass mid-animation. */}
        <main className="relative">
          <section role="tabpanel" aria-label="Recipes" hidden={!shows("recipes")}>
            <RecipesView ctx={ctx} />
          </section>
          <section role="tabpanel" aria-label="Ingredients" hidden={!shows("ingredients")}>
            <IngredientsView ctx={ctx} />
          </section>
          <section role="tabpanel" aria-label="Meal plan" hidden={!shows("meal_plan")}>
            <MealDaysView ctx={ctx} col="meal_plan" />
          </section>
          <section role="tabpanel" aria-label="Meal log" hidden={!shows("meal_log")}>
            <MealDaysView ctx={ctx} col="meal_log" />
          </section>
          <section role="tabpanel" aria-label="Analytics" hidden={!shows("analytics")}>
            <AnalyticsView ctx={ctx} />
          </section>
          <section aria-label="Settings" hidden={!settings}>
            <SettingsView ctx={ctx} />
          </section>
        </main>
      </div>

      <RecipeViewPage ctx={ctx} nav={nav} />
      <RecipeEditSheet ctx={ctx} nav={nav} />
      <ScaleSheet ctx={ctx} nav={nav} />
      <QuickExpSheet ctx={ctx} nav={nav} />
      <IngredientViewPage ctx={ctx} nav={nav} />
      <IngredientEditSheet ctx={ctx} nav={nav} />
      <MealDayViewPage ctx={ctx} nav={nav} />
      <MealDayEditSheet ctx={ctx} nav={nav} />
      <AboutSheet ctx={ctx} nav={nav} />
      <HelpSheet ctx={ctx} nav={nav} />

      <AskHost />

      {/* The dock: an icon over a word for each tab, and a selection that lifts into a lens under a
          finger and can be dragged along the bar. Its glass reaches past the bar, so
          `overflow-x-clip` cuts it at the screen's edge. */}
      <nav
        aria-label="Tabs"
        className="pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center overflow-x-clip px-4"
      >
        <GlassTabBar
          aria-label="Tabs"
          className="pointer-events-auto"
          value={settings ? null : tab}
          onValueChange={goTab}
          items={NAV_TABS}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
