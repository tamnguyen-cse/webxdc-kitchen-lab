import { useState, useSyncExternalStore } from "react";

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  PANE_GLASS,
  createAlertDialogController,
  useBackScreen,
} from "@/ui";

/* Every question the app asks before something that cannot be taken back: one alert, asked
   from code. Never window.confirm, which shows nothing in Delta Chat on iOS. Answers are
   written Cancel first, the main action last; the footer orders and stacks them. */

export type Answer = { value: string; label: string; main?: boolean; destructive?: boolean };
type Question = { title: string; message: string; answers: Answer[]; notice?: boolean };

const controller = createAlertDialogController();
let waiting = 0;
let question: Question = { title: "", message: "", answers: [] };
let open = false;
const listeners = new Set<() => void>();
const tellListeners = () => {
  for (const l of listeners) l();
};
let queue: Promise<unknown> = Promise.resolve();

/**
 * Ask a question with a few answers besides Cancel.
 *
 * @returns The chosen answer value, or `""` when cancelled.
 */
export function choose(
  title: string,
  message: string,
  answers: Answer[],
  notice = false,
): Promise<string> {
  waiting++;
  const turn = queue.then(async () => {
    question = { title, message, answers, notice };
    open = true;
    tellListeners();
    try {
      const { returnValue } = await controller.open();
      return typeof returnValue === "string" ? returnValue : "";
    } finally {
      open = false;
      tellListeners();
    }
  });
  queue = turn.catch(() => undefined);
  return turn.finally(() => {
    waiting--;
  });
}

/** Ask before one irreversible action; resolves `true` when confirmed. */
export async function ask(title: string, message: string, confirm: string): Promise<boolean> {
  return (await choose(title, message, [{ value: "yes", label: confirm, main: true }])) === "yes";
}

/** Show a one-button informational notice for failures the user must see. */
export async function tell(title: string, message = ""): Promise<void> {
  await choose(title, message, [{ value: "ok", label: "OK", main: true }], true);
}

/**
 * Return `true` while an alert question is open or queued so an underlying dirty sheet does not
 * treat presses on the alert as outside-dismiss attempts.
 */
export const asking = (): boolean => waiting > 0;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function AskHost() {
  const q = useSyncExternalStore(subscribe, () => question);
  const isOpen = useSyncExternalStore(subscribe, () => open);
  const [ctl] = useState(() => controller);
  // The messenger's Back answers Cancel, as Escape would (a synthetic Escape does not reach it).
  useBackScreen(isOpen, () => controller.close());
  return (
    <GlassDialog alert controller={ctl}>
      <GlassDialogContent {...PANE_GLASS}>
        <GlassDialogTitle>{q.title}</GlassDialogTitle>
        {q.message && (
          <GlassDialogDescription className="whitespace-pre-line">
            {q.message}
          </GlassDialogDescription>
        )}
        <GlassDialogFooter>
          {!q.notice && <GlassDialogClose>Cancel</GlassDialogClose>}
          {q.answers.map((a) => (
            <GlassDialogClose
              key={a.value}
              value={a.value}
              variant={a.main ? "solid" : a.destructive ? "destructive" : "quiet"}
            >
              {a.label}
            </GlassDialogClose>
          ))}
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

/** Before archiving a record: it leaves lists and pickers while preserving history. */
export async function confirmArchive(label: string): Promise<boolean> {
  return ask(
    `Archive “${label}”?`,
    "It leaves active lists and pickers while keeping its history, and you can restore it any time.",
    "Archive",
  );
}

/**
 * Ask whether to Archive or Delete an active record, or confirm Delete for an archived one.
 * Returns `"archive"`, `"delete"`, or `""`. `linked` marks a kind other records link to: its
 * delete only hides it, so the question says the links survive.
 */
export async function confirmDeleteOrArchive(
  label: string,
  { archived, linked = false, uses = "" }: { archived: boolean; linked?: boolean; uses?: string },
): Promise<"archive" | "delete" | ""> {
  const fate = linked
    ? "A deleted entry can’t be restored. Recipes and meals that already use it keep its name, cost and nutrition."
    : "Deleting cannot be undone.";
  const lead = uses ? `“${label}” is used by ${uses}.` : `Delete “${label}”?`;
  if (archived) {
    return (await ask(lead, fate, "Delete")) ? "delete" : "";
  }
  const pick = await choose(
    lead,
    `Archive it to hide it from lists and pickers and restore it any time, or delete it. ${fate}`,
    [
      { value: "delete", label: "Delete", destructive: true },
      { value: "archive", label: "Archive", main: true },
    ],
  );
  return pick === "archive" || pick === "delete" ? pick : "";
}
