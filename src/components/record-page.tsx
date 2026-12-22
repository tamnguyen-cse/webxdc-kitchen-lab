import { type ReactNode, useEffect, useRef } from "react";

import {
  BackDropdownMenu,
  BackIcon,
  DotsIcon,
  GlassButton,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
  TINTED,
  TINTED_FILL,
  TitleBar,
  useBackScreen,
  useGlassBar,
  usePageLock,
} from "@/ui";

/** One entry of a record page's ⋯ menu. */
export type MoreAction = { label: string; run: () => void; destructive?: boolean };

const NO_MORE: MoreAction[] = [];

const OVER_PAGE =
  "[role=alertdialog], [role=dialog]:not([data-record-page]), [role=menu], [role=listbox]";

function hasOpenOverlay(): boolean {
  for (const el of document.querySelectorAll(OVER_PAGE)) {
    if (el.closest("[hidden], [data-closed], [inert]")) continue;
    if (el.checkVisibility?.() ?? true) return true;
  }
  return false;
}

/**
 * A record's own full-screen page over the tab. Its bar holds one main action and a ⋯ menu with
 * the rest: one action in sight, the others a tap away. Under Snaptic's minimal bar the crumb
 * and actions join the bar's row and Snaptic's Back leaves the page; elsewhere the page draws
 * its own Back. Escape leaves it too, unless an open overlay sits above it.
 */
export function RecordPage({
  open,
  crumb,
  title,
  main,
  more = NO_MORE,
  onClose,
  children,
}: {
  open: boolean;
  crumb: string;
  title: string;
  main?: ReactNode;
  more?: MoreAction[];
  onClose: () => void;
  children: ReactNode;
}) {
  const glassBar = useGlassBar();
  useBackScreen(open, onClose);
  usePageLock(open);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    // Capture phase sees open overlays (e.g. ⋯ menu) before their own Escape handler sets data-closed.
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "Escape" || hasOpenOverlay()) return;
      event.preventDefault();
      close.current();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [open]);
  if (!open) return null;

  const actions = (
    <div className="flex shrink-0 items-center gap-2">
      {main}
      {more.length > 0 && (
        <BackDropdownMenu over="edge">
          <GlassDropdownMenuTrigger
            aria-label="More actions"
            data-glass-fill=""
            className={`w-10 !px-0 ${TINTED_FILL}`}
          >
            <DotsIcon />
          </GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent align="end">
            {more.map((a) => (
              <GlassDropdownMenuItem key={a.label} destructive={a.destructive} onSelect={a.run}>
                {a.label}
              </GlassDropdownMenuItem>
            ))}
          </GlassDropdownMenuContent>
        </BackDropdownMenu>
      )}
    </div>
  );
  const crumbText = (
    <span className="min-w-0 flex-1 truncate text-sm text-neutral-500">{crumb}</span>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-record-page=""
      className="fixed inset-0 z-30 flex flex-col bg-neutral-100 dark:bg-neutral-950"
    >
      {glassBar ? (
        <TitleBar>
          {crumbText}
          {actions}
        </TitleBar>
      ) : (
        <header className="shrink-0 pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
            <GlassButton
              aria-label="Back"
              material="tinted"
              icon={<BackIcon />}
              className={`w-10 shrink-0 !px-0 ${TINTED}`}
              onClick={onClose}
            />
            {crumbText}
            {actions}
          </div>
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={`mx-auto flex max-w-2xl flex-col gap-4 overflow-x-clip px-4 pb-[calc(32px+env(safe-area-inset-bottom))] ${
            glassBar ? "pt-[calc(env(safe-area-inset-top)+20px)]" : "pt-2"
          }`}
        >
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight break-words">
            {title}
          </h1>
          {children}
        </div>
      </div>
    </div>
  );
}
