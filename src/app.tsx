import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { AnalyticsView } from "@/components/analytics-view";
import { AskHost } from "@/components/ask";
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
  GearIcon,
  GlassButton,
  GlassTabs,
  GlassToaster,
  TAB_HIGHLIGHT,
  TINTED,
  TitleBar,
  toast,
  useBackScreen,
  useGlassBar,
  useWarmToasts,
} from "@/ui";

const NAV_TABS: readonly { value: MainTab; label: string; icon: ReactNode }[] = [
  { value: "recipes", label: "Recipes", icon: <RecipesIcon /> },
  { value: "ingredients", label: "Ingredients", icon: <IngredientsIcon /> },
  { value: "meal_plan", label: "Meal plan", icon: <MealPlanIcon /> },
  { value: "meal_log", label: "Meal log", icon: <MealLogIcon /> },
  { value: "analytics", label: "Analytics", icon: <AnalyticsIcon /> },
];

const OVERLAY_SEL = "[role=alertdialog], [role=dialog], [role=menu], [role=listbox]";

function hasOpenOverlay(): boolean {
  for (const el of document.querySelectorAll(OVERLAY_SEL)) {
    if (el.closest("[hidden], [data-closed], [inert]")) continue;
    if (el.checkVisibility?.() ?? true) return true;
  }
  return false;
}

/**
 * Each tab keeps its own window scroll, since one window scroll serves every view: the tab
 * switched to is scrolled back to where it was left before it paints.
 */
function useTabScroll(tab: Tab): () => void {
  const shown = useRef(tab);
  const saved = useRef<Partial<Record<Tab, number>>>({});
  useLayoutEffect(() => {
    if (shown.current === tab) return;
    shown.current = tab;
    scrollTo(0, saved.current[tab] ?? 0);
  }, [tab]);
  return useCallback(() => {
    saved.current[shown.current] = scrollY;
  }, []);
}

function useShortcuts({
  tab,
  prevTab,
  nav,
  onTab,
  onOpenSettings,
  onNav,
  onToggleFav,
}: {
  tab: Tab;
  prevTab: MainTab;
  nav: Nav;
  onTab: (next: Tab) => void;
  onOpenSettings: () => void;
  onNav: (next: Nav) => void;
  onToggleFav: (id: string) => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const typing =
        !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
      if (typing) return;

      const k = e.key.toLowerCase();
      if (nav !== null) {
        if (k === "e") {
          if (nav.kind === "recipe") {
            e.preventDefault();
            onNav({ kind: "recipe-edit", id: nav.id, fromView: true });
          } else if (nav.kind === "ingredient") {
            e.preventDefault();
            onNav({ kind: "ingredient-edit", id: nav.id, fromView: true });
          } else if (nav.kind === "meal") {
            e.preventDefault();
            onNav({ kind: "meal-edit", col: nav.col, id: nav.id, fromView: true });
          }
        } else if (nav.kind === "recipe" && k === "s") {
          e.preventDefault();
          onNav({ kind: "scale", id: nav.id });
        } else if (nav.kind === "recipe" && k === "f") {
          e.preventDefault();
          onToggleFav(nav.id);
        }
        return;
      }

      if (hasOpenOverlay()) return;
      if (e.key === "Escape" && tab === "settings") onTab(prevTab);
      else if (e.key === "1") onTab("recipes");
      else if (e.key === "2") onTab("ingredients");
      else if (e.key === "3") onTab("meal_plan");
      else if (e.key === "4") onTab("meal_log");
      else if (e.key === "5") onTab("analytics");
      else if (e.key === "6" || e.key === ",") onOpenSettings();
      else if (e.key === "?") onNav({ kind: "help" });
      else if (k === "n") {
        if (tab === "recipes") onNav({ kind: "recipe-edit", id: null, fromView: false });
        else if (tab === "ingredients")
          onNav({ kind: "ingredient-edit", id: null, fromView: false });
        else if (tab === "meal_plan" || tab === "meal_log") {
          onNav({ kind: "meal-edit", col: tab, id: null, fromView: false });
        } else return;
      } else if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>(
          'section:not([hidden]) input[type="search"]',
        );
        if (!search) return;
        e.preventDefault();
        search.focus();
        return;
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nav, onNav, onOpenSettings, onTab, onToggleFav, prevTab, tab]);
}

function TopBar({ glassBar, onSettings }: { glassBar: boolean; onSettings: () => void }) {
  const brand = (
    <span className="flex min-w-0 items-center gap-2">
      <img src="./icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="truncate text-[15px] font-semibold">Kitchen Lab</span>
    </span>
  );

  const gear = (
    <GlassButton
      aria-label="Settings"
      title="Settings"
      icon={<GearIcon />}
      material="tinted"
      className={`w-10 !px-0 ${TINTED}`}
      onClick={onSettings}
    />
  );

  if (glassBar) {
    return (
      <TitleBar soft>
        <span className="min-w-0 flex-1">{brand}</span>
        {gear}
      </TitleBar>
    );
  }
  return (
    <header className="mb-2 flex h-14 items-center justify-between gap-2">
      {brand}
      {gear}
    </header>
  );
}

export function App() {
  const { data, error, change, replace, reload } = useAppData();
  const [tab, setTab] = useState<Tab>("recipes");
  const [prevTab, setPrevTab] = useState<MainTab>("recipes");
  const [nav, setNav] = useState<Nav>(null);
  const glassBar = useGlassBar();
  const leaveTab = useTabScroll(tab);

  useWarmToasts();

  const switchTab = useCallback(
    (next: Tab) => {
      leaveTab();
      if (next !== "settings") setPrevTab(next);
      setTab(next);
    },
    [leaveTab],
  );

  const toggleSettings = useCallback(() => {
    if (tab !== "settings") {
      leaveTab();
      setPrevTab(tab);
      setTab("settings");
    } else {
      leaveTab();
      setTab(prevTab);
    }
  }, [leaveTab, prevTab, tab]);

  const leaveSettings = useCallback(() => {
    if (tab === "settings") {
      leaveTab();
      setTab(prevTab);
    }
  }, [leaveTab, prevTab, tab]);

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

  useBackScreen(tab === "settings", leaveSettings);
  useShortcuts({
    tab,
    prevTab,
    nav,
    onTab: switchTab,
    onOpenSettings: toggleSettings,
    onNav: setNav,
    onToggleFav: toggleFav,
  });

  const ctx: AppCtx = {
    data,
    change,
    replace,
    reload,
    tab,
    switchTab,
    go: setNav,
    notify,
  };

  const pageOpen =
    nav?.kind === "recipe" ||
    nav?.kind === "scale" ||
    nav?.kind === "new-exp" ||
    nav?.kind === "ingredient" ||
    nav?.kind === "meal" ||
    ((nav?.kind === "recipe-edit" ||
      nav?.kind === "ingredient-edit" ||
      nav?.kind === "meal-edit") &&
      nav.fromView);

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      {/* Hidden while a full-screen record page is open so shell glass never melts into its bar. */}
      <div hidden={pageOpen}>
        <TopBar glassBar={glassBar} onSettings={toggleSettings} />
      </div>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          Saved data could not be read, so nothing is saved until this is fixed: {error}
        </p>
      )}

      {/* Keep all views mounted so switching tabs never rebuilds WebGL glass mid-animation. */}
      <main>
        <section hidden={tab !== "recipes"}>
          <RecipesView ctx={ctx} />
        </section>
        <section hidden={tab !== "ingredients"}>
          <IngredientsView ctx={ctx} />
        </section>
        <section hidden={tab !== "meal_plan"}>
          <MealDaysView ctx={ctx} col="meal_plan" />
        </section>
        <section hidden={tab !== "meal_log"}>
          <MealDaysView ctx={ctx} col="meal_log" />
        </section>
        <section hidden={tab !== "analytics"}>
          <AnalyticsView ctx={ctx} />
        </section>
        <section hidden={tab !== "settings"}>
          <SettingsView ctx={ctx} onBack={glassBar ? undefined : leaveSettings} />
        </section>
      </main>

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

      {/* One wide frosted pill floating over the page, icons alone: plain CSS frost so scrolling
          stays smooth, opaque selected pill carried by the glass lens. */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center px-2"
      >
        <GlassTabs
          aria-label="Sections"
          size="lg"
          className="w-full max-w-md justify-between !bg-white/70 p-1.5 shadow-lg ring-1 shadow-black/10 ring-black/5 backdrop-blur-xl backdrop-saturate-150 dark:!bg-neutral-900/70 dark:shadow-black/40 dark:ring-white/10 [&_svg]:!size-6 [&>[role=radio]]:h-11 [&>[role=radio]]:flex-1"
          highlightClassName={TAB_HIGHLIGHT}
          value={tab === "settings" ? null : tab}
          onValueChange={(next) => switchTab(next as MainTab)}
          options={NAV_TABS.map((t) => ({
            value: t.value,
            label: "",
            icon: t.icon,
            "aria-label": t.label,
          }))}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
