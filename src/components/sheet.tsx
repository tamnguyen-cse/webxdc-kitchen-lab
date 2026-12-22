import type { ReactNode } from "react";

import { ask, asking } from "@/components/ask";
import { SheetBody } from "@/components/ui";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  PANE_GLASS,
  PANE_PLACE,
  useBackScreen,
} from "@/ui";

/** Ask before discarding unsaved edits in an open sheet. */
export async function confirmDiscard(): Promise<boolean> {
  return ask("Discard your changes?", "What you typed here will be lost.", "Discard");
}

/**
 * An editor or info sheet: a frosted glass pane with its title, a scrolling inner body, and
 * `GlassDialogClose` actions in its footer. Escape, pressing outside, and the messenger's Back
 * ask first when `dirty`.
 */
export function Sheet({
  open,
  title,
  dirty = false,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: ReactNode;
  dirty?: boolean;
  onClose: (value: string) => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  const leave = async () => {
    if (asking()) return;
    if (!dirty || (await confirmDiscard())) onClose("");
  };
  useBackScreen(open, () => void leave());
  return (
    <GlassDialog
      open={open}
      dismissible={!dirty}
      onDismissAttempt={leave}
      onOpenChange={(next, details) => {
        if (!next) onClose(typeof details.returnValue === "string" ? details.returnValue : "");
      }}
    >
      <GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>
        <GlassDialogTitle className="break-words">{title}</GlassDialogTitle>
        <SheetBody>{children}</SheetBody>
        <GlassDialogFooter>{footer}</GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
