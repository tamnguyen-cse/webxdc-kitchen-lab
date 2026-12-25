import type { ReactNode } from "react";

import { type Colour, FIELD, Pill as UiPill } from "@/ui";

/* Plain domain helpers on top of `@/ui` primitives. Glass goes on controls; everything here is
   ordinary markup with its own background. */

export function Pill({ text, colour }: { text: string; colour: Colour }) {
  if (!text) return null;
  return <UiPill colour={colour}>{text}</UiPill>;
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

export const fieldClass = `${FIELD} shrink-0`;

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

/** Accept decimal commas or points and return a finite non-negative number, or null. */
export function parseDecimal(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}
