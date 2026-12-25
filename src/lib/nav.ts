import { useState } from "react";

import type { AppState, MealCollectionKey } from "@/lib/model";

export type Tab = "recipes" | "ingredients" | "meal_plan" | "meal_log" | "analytics" | "settings";
export type MainTab = Exclude<Tab, "settings">;

export type Nav =
  | null
  | { kind: "recipe"; id: string }
  | { kind: "recipe-edit"; id: string | null; fromView: boolean; copyOf?: string }
  | { kind: "scale"; id: string }
  | { kind: "new-exp"; id: string }
  | { kind: "ingredient"; id: string }
  | { kind: "ingredient-edit"; id: string | null; fromView: boolean; copyOf?: string }
  | { kind: "meal"; col: MealCollectionKey; id: string }
  | {
      kind: "meal-edit";
      col: MealCollectionKey;
      id: string | null;
      fromView: boolean;
      /** The day whose meals a new day starts from. */
      copyOf?: string;
    }
  | { kind: "about" }
  | { kind: "help" };

export type AppCtx = {
  data: AppState;
  change: (edit: (draft: AppState) => void) => void;
  replace: (next: AppState) => void;
  reload: () => void;
  tab: Tab;
  switchTab: (next: Tab) => void;
  go: (next: Nav) => void;
  notify: (text: string) => void;
};

/**
 * Remember the last matching navigation payload while a sheet plays its closing motion so the
 * content does not vanish before the dialog finishes fading out.
 */
export function useLatest<T>(
  nav: Nav,
  pick: (n: Nav) => T | null,
): { open: boolean; value: T | null } {
  const current = pick(nav);
  const [last, setLast] = useState<T | null>(current);
  if (current !== null && current !== last) setLast(current);
  return { open: current !== null, value: current ?? last };
}
