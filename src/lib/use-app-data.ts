import { useCallback, useState } from "react";

import { type AppState, emptyState, linkNames, loadState, saveState } from "@/lib/model";

type Loaded = { data: AppState; error: string | null };

function readStored(): Loaded {
  try {
    return { data: loadState(localStorage, window.HK_SEED), error: null };
  } catch (error) {
    // Show what went wrong and never overwrite data this version cannot read.
    console.error(error);
    return {
      data: emptyState(),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * The app's data and ways to change it: `change` hands a mutable clone to edit and persists it,
 * `replace` writes an upgraded backup, and `reload` re-reads storage after an erase. While
 * stored data could not be read, changes stay in memory only so the stored copy is never lost.
 */
export function useAppData() {
  const [{ data, error }, setLoaded] = useState(readStored);

  const change = useCallback((edit: (draft: AppState) => void) => {
    setLoaded((current) => {
      const draft = structuredClone(current.data);
      edit(draft);
      linkNames(draft);
      if (!current.error) saveState(localStorage, draft);
      return { data: draft, error: current.error };
    });
  }, []);

  const replace = useCallback((next: AppState) => {
    saveState(localStorage, next);
    setLoaded({ data: next, error: null });
  }, []);

  const reload = useCallback(() => {
    setLoaded(readStored());
  }, []);

  return { data, error, change, replace, reload };
}
