import type { ReactNode } from "react";

import type { Colour } from "@/lib/model";

/* Plain building blocks: the panels, rows and fields that hold the glass controls. Glass goes
   on the controls; everything here is ordinary markup with its own background. */

export function Pill({ text, colour }: { text: string; colour: Colour }) {
  if (!text) return null;
  return (
    <span
      className={`tag-${colour} inline-flex h-[22px] max-w-full items-center truncate rounded-full px-2.5 text-[11.5px] leading-none font-semibold whitespace-nowrap`}
    >
      {text}
    </span>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-4 shadow-sm dark:bg-neutral-900 ${className}`}>
      {children}
    </section>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
      {children}
    </h2>
  );
}

export function Hint({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <p className={`text-sm ${warn ? "text-orange-600 dark:text-orange-400" : "text-neutral-500"}`}>
      {children}
    </p>
  );
}

/** A label on the leading edge and its value or control on the trailing one. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-black/5 py-1.5 last:border-b-0 dark:border-white/10">
      <span className="shrink-0 text-sm text-neutral-500">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 text-right">
        {children}
      </div>
    </div>
  );
}

/** A group of rows on a soft fill, inside a dialog's pane or a record page. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className="soft rounded-2xl bg-current/5 px-3.5">{children}</div>;
}

export const fieldClass =
  "h-10 shrink-0 min-w-0 rounded-xl bg-current/8 px-3 outline-none placeholder:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#3291FF] aria-invalid:outline-2 aria-invalid:outline-red-500 disabled:opacity-50";

export function Select({
  value,
  onChange,
  options,
  label,
  className = "",
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={`${fieldClass} max-w-full truncate py-0 pr-8 ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** The scrolling part of a dialog's pane: the pane itself never scrolls. */
export function SheetBody({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-[22px] flex min-h-0 flex-col gap-4 overflow-y-auto px-[22px] pb-1 *:shrink-0">
      {children}
    </div>
  );
}

export function BlockTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="-mb-2 flex items-baseline justify-between gap-2 px-1">
      <h3 className="text-xs font-semibold tracking-wide uppercase opacity-60">{children}</h3>
      {hint && <span className="text-xs opacity-60">{hint}</span>}
    </div>
  );
}

/** A plain red text button at the end of a dialog's body: the footer keeps Cancel and the main action. */
export function DangerButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="soft h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 dark:text-red-400"
    >
      {children}
    </button>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return <div className="soft rounded-2xl bg-current/5 p-3 text-sm">{children}</div>;
}

/** Pair each list item with a deterministic, duplicate-safe React key derived from its content. */
export function keyedItems<T>(
  items: readonly T[],
  sig: (item: T) => string,
): { key: string; item: T }[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = sig(item);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: `${base}#${n}`, item };
  });
}

export function Pager({
  page,
  pages,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onPage: (next: number) => void;
}) {
  if (pages <= 1) return null;
  const from = page * pageSize + 1;
  const to = Math.min(total, from + pageSize - 1);
  return (
    <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
          className="h-10 rounded-full bg-white px-4 text-sm font-medium shadow-sm disabled:opacity-40 dark:bg-neutral-900"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= pages - 1}
          onClick={() => onPage(page + 1)}
          className="h-10 rounded-full bg-white px-4 text-sm font-medium shadow-sm disabled:opacity-40 dark:bg-neutral-900"
        >
          Next
        </button>
      </div>
      <span className="text-xs text-neutral-500 tabular-nums">
        {from}–{to} of {total} · page {page + 1} of {pages}
      </span>
    </nav>
  );
}
