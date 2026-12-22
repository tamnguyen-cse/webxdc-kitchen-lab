import type { ReactNode } from "react";

import {
  BackMenu,
  FilterIcon,
  GlassButton,
  GlassInput,
  GlassMenuContent,
  GlassMenuTrigger,
  PlusIcon,
  SearchIcon,
  TINTED_FILL,
} from "@/ui";

/**
 * A list's 48 px toolbar row inside the band: clear search, filled options menu (so its list
 * never shows the page through its rows), and optional clear + action (omitted on Archive).
 */
export function ListTools({
  query,
  onQuery,
  searchPlaceholder = "Search…",
  filters,
  filtered,
  newLabel,
  onNew,
}: {
  query: string;
  onQuery: (q: string) => void;
  searchPlaceholder?: string;
  filters?: ReactNode;
  filtered?: boolean;
  newLabel: string;
  /** Omitted on the archive shelf so new records cannot be added there. */
  onNew: (() => void) | null;
}) {
  return (
    <div className="flex items-center gap-2">
      <GlassInput
        size="lg"
        type="search"
        aria-label={searchPlaceholder}
        placeholder={searchPlaceholder}
        clearLabel="Clear search"
        start={<SearchIcon />}
        value={query}
        onValueChange={onQuery}
        className="min-w-0 flex-1"
      />
      {filters && (
        <BackMenu>
          <GlassMenuTrigger
            aria-label={filtered ? "Filters (active)" : "Filters"}
            data-glass-fill=""
            className={`w-12 !px-0 ${TINTED_FILL}`}
          >
            <span className="relative">
              <FilterIcon />
              {filtered && (
                <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-[#3291FF]" />
              )}
            </span>
          </GlassMenuTrigger>
          <GlassMenuContent align="end" className="min-w-56">
            {filters}
          </GlassMenuContent>
        </BackMenu>
      )}
      {onNew && (
        <GlassButton
          size="lg"
          aria-label={newLabel}
          icon={<PlusIcon />}
          className="w-12 !px-0"
          onClick={onNew}
        />
      )}
    </div>
  );
}
