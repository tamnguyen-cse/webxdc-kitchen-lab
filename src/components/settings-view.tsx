import { type ReactNode, useState } from "react";

import { ask, tell } from "@/components/ask";
import { BackupIcon, BoxIcon, HelpIcon, RestoreIcon } from "@/components/icons";
import { APP_VERSION } from "@/components/info-sheets";
import { Hint, Panel, Pill, SectionTitle, SheetBody, fieldClass } from "@/components/ui";
import {
  APP_KEYS,
  type AppState,
  COLOURS,
  type Colour,
  type OptionKind,
  THEME_KEY,
  isData,
  present,
  upgrade,
} from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural, today } from "@/lib/units";
import { pickJsonFile, shareFile } from "@/lib/webxdc";
import {
  BackIcon,
  ChevronIcon,
  GlassButton,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassSlideToConfirm,
  GlassTabs,
  PANE_GLASS,
  PANE_PLACE,
  TAB_HIGHLIGHT,
  THEMES,
  TINTED,
  type Theme,
  chooseTheme,
  currentTheme,
  useBackScreen,
} from "@/ui";

const STORAGE_QUOTA = 5 * 1024 * 1024;

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function storageSummary(ctx: AppCtx): { text: string; warn: boolean } {
  try {
    const mine = new Set<string>(APP_KEYS);
    let app = 0;
    let all = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      const n = k.length + (localStorage.getItem(k) || "").length;
      all += n;
      if (mine.has(k)) app += n;
    }
    const free = Math.max(0, STORAGE_QUOTA - all);
    return {
      text:
        `${plural(present(ctx.data.recipes).length, "recipe")} · ` +
        `${plural(present(ctx.data.ingredients).length, "ingredient")} · ` +
        `${plural(ctx.data.meal_plan.length, "planned day")} · ` +
        `${plural(ctx.data.meal_log.length, "logged day")} · ` +
        `${fmtSize(app)} used · ${fmtSize(free)} free`,
      warn: all / STORAGE_QUOTA >= 0.7,
    };
  } catch (err) {
    return {
      text: `Storage size unavailable: ${err instanceof Error ? err.message : String(err)}`,
      warn: false,
    };
  }
}

function optionUsage(ctx: AppCtx, kind: OptionKind, name: string): number {
  const target = name.toLowerCase();
  if (kind === "cuisines") {
    return present(ctx.data.recipes).filter((x) => x.cuisine.toLowerCase() === target).length;
  }
  return present(ctx.data.ingredients).filter((x) => x.category.toLowerCase() === target).length;
}

function OptionValueSheet({
  ctx,
  target,
  onClose,
}: {
  ctx: AppCtx;
  target: { kind: OptionKind; name: string } | null;
  onClose: () => void;
}) {
  const [last, setLast] = useState(target);
  if (target && (target.kind !== last?.kind || target.name !== last.name)) setLast(target);
  const shown = target ?? last;
  const item = shown ? ctx.data.settings[shown.kind].find((x) => x.name === shown.name) : undefined;
  useBackScreen(!!target && !!item, onClose);

  const setColor = (color: Colour) => {
    if (!shown) return;
    ctx.change((draft) => {
      const found = draft.settings[shown.kind].find((x) => x.name === shown.name);
      if (found) found.color = color;
    });
  };

  const remove = async () => {
    if (!shown || !item) return;
    const used = optionUsage(ctx, shown.kind, item.name);
    const noun = shown.kind === "cuisines" ? "recipe" : "ingredient";
    if (
      used > 0 &&
      !(await ask(
        `Remove “${item.name}”?`,
        `${plural(used, noun)} use it and will keep it.`,
        "Remove",
      ))
    ) {
      return;
    }
    ctx.change((draft) => {
      draft.settings[shown.kind] = draft.settings[shown.kind].filter((x) => x.name !== shown.name);
    });
    onClose();
  };

  const singular = shown?.kind === "cuisines" ? "cuisine" : "category";
  const recordPlural = shown?.kind === "cuisines" ? "recipes" : "ingredients";

  return (
    <GlassDialog open={!!target && !!item} onOpenChange={(open) => !open && onClose()}>
      <GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>
        <GlassDialogTitle>{item?.name ?? ""}</GlassDialogTitle>
        {item && (
          <SheetBody>
            {/* Each choice is the value's own pill in that colour, the current one ringed. */}
            <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2 pt-1">
              {COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={item.color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                  className="grid h-11 max-w-full place-items-center rounded-full px-1.5 ring-current/60 aria-checked:ring-2"
                >
                  <Pill text={item.name} colour={c} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void remove()}
              className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 dark:text-red-400"
            >
              Remove {singular}
            </button>
            <Hint>Removing it keeps it on {recordPlural} that already carry it.</Hint>
          </SheetBody>
        )}
        <GlassDialogFooter>
          <GlassDialogClose variant="solid">Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

function OptionListPanel({
  ctx,
  kind,
  title,
  hint,
  placeholder,
  onPick,
}: {
  ctx: AppCtx;
  kind: OptionKind;
  title: string;
  hint: string;
  placeholder: string;
  onPick: (target: { kind: OptionKind; name: string }) => void;
}) {
  const list = ctx.data.settings[kind];
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (list.some((t) => t.name.toLowerCase() === n.toLowerCase())) {
      setNote(`“${n}” is already in the list.`);
      return;
    }
    const color = COLOURS.find((c) => c !== "gray" && !list.some((t) => t.color === c)) ?? "gray";
    ctx.change((draft) => {
      draft.settings[kind].push({ name: n, color });
    });
    setName("");
    setNote("");
  };

  return (
    <Panel>
      <SectionTitle>
        {title} · {list.length}
      </SectionTitle>
      <Hint>{hint}</Hint>
      {list.length > 0 && (
        <ul className="my-3 flex flex-col">
          {list.map((opt) => {
            const used = optionUsage(ctx, kind, opt.name);
            return (
              <li key={opt.name}>
                <button
                  type="button"
                  onClick={() => onPick({ kind, name: opt.name })}
                  className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-black/5 py-1.5 text-left last:border-b-0 dark:border-white/10"
                >
                  <Pill text={opt.name} colour={opt.color} />
                  <span className="flex items-center gap-2 text-xs text-neutral-500 [&>svg]:size-4">
                    {used > 0 && <span>{used}</span>}
                    <ChevronIcon />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          aria-label={placeholder}
          placeholder={placeholder}
          maxLength={40}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (note) setNote("");
          }}
          className={`${fieldClass} flex-1`}
        />
        <button type="submit" className="h-10 rounded-xl bg-current/8 px-4 text-sm font-medium">
          Add
        </button>
      </form>
      {note && (
        <div className="mt-2">
          <Hint warn>{note}</Hint>
        </div>
      )}
    </Panel>
  );
}

function SetRow({
  icon,
  title,
  sub,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  sub: ReactNode;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-current/5 [&>img]:size-9 [&>img]:rounded-xl [&>svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-neutral-500">{sub}</span>
      </span>
      {onClick && (
        <span className="text-neutral-400 [&>svg]:size-4">
          <ChevronIcon />
        </span>
      )}
    </>
  );
  const cls =
    "flex w-full items-center gap-3 border-b border-black/5 py-2.5 text-left last:border-b-0 dark:border-white/10";
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function SettingsView({ ctx, onBack }: { ctx: AppCtx; onBack?: () => void }) {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const [editing, setEditing] = useState<{ kind: OptionKind; name: string } | null>(null);
  const storage = storageSummary(ctx);

  const handleBackup = async () => {
    try {
      await shareFile(
        `kitchen-lab-backup-${today()}.json`,
        JSON.stringify(ctx.data, null, 2),
        `Kitchen Lab backup · ${today()}`,
      );
      ctx.notify("Backup exported");
    } catch (err) {
      await tell("The backup failed.", err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestore = async () => {
    let parsed: unknown;
    try {
      const text = await pickJsonFile();
      if (text === null) return;
      parsed = JSON.parse(text);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      await tell("The file is not a backup.", `It could not be read as JSON (${why}).`);
      return;
    }
    if (!isData(parsed)) {
      await tell(
        "The file is not a Kitchen Lab backup.",
        "It has no list of recipes or ingredients.",
      );
      return;
    }
    let next: AppState;
    try {
      next = upgrade(parsed);
    } catch (err) {
      await tell(
        "The backup can’t be restored.",
        `${err instanceof Error ? err.message : String(err)} Nothing was changed.`,
      );
      return;
    }
    const ok = await ask(
      "Replace everything on this device with this backup?",
      `${plural(present(next.recipes).length, "recipe")} · ${plural(present(next.ingredients).length, "ingredient")} · ${plural(next.meal_plan.length, "planned day")} · ${plural(next.meal_log.length, "logged day")}. You can’t undo this.`,
      "Replace",
    );
    if (!ok) return;
    ctx.replace(next);
    ctx.notify("Backup restored");
  };

  const handleErase = async () => {
    const yes = await ask(
      "Erase everything?",
      "Every recipe, ingredient, meal plan, meal log and setting on this device goes. You can’t undo this.",
      "Erase",
    );
    if (!yes) throw new Error("Erase cancelled");
    for (const k of APP_KEYS) localStorage.removeItem(k);
    chooseTheme("os", THEME_KEY);
    setTheme("os");
    ctx.reload();
    ctx.notify("Everything erased");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="mt-1 flex items-center gap-3 px-1">
        {onBack && (
          <GlassButton
            aria-label="Back"
            material="tinted"
            icon={<BackIcon />}
            className={`w-10 shrink-0 !px-0 ${TINTED}`}
            onClick={onBack}
          />
        )}
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">Settings</h1>
      </div>

      <Panel>
        <SectionTitle>Appearance</SectionTitle>
        <div className="flex items-center justify-between gap-3">
          <span>Theme</span>
          <GlassTabs
            aria-label="Theme"
            highlightClassName={TAB_HIGHLIGHT}
            value={theme}
            onValueChange={(mode) => {
              chooseTheme(mode as Theme, THEME_KEY);
              setTheme(mode as Theme);
            }}
            options={THEMES}
          />
        </div>
      </Panel>

      <OptionListPanel
        ctx={ctx}
        kind="cuisines"
        title="Cuisines"
        hint="Recipe cuisines for pills, filter menus and the editor. Tap a cuisine to pick its colour or remove it."
        placeholder="New cuisine"
        onPick={setEditing}
      />

      <OptionListPanel
        ctx={ctx}
        kind="categories"
        title="Categories"
        hint="Ingredient categories for pills, filter menus and the editor. Tap a category to pick its colour or remove it."
        placeholder="New category"
        onPick={setEditing}
      />

      <OptionValueSheet ctx={ctx} target={editing} onClose={() => setEditing(null)} />

      <Panel>
        <SectionTitle>Data</SectionTitle>
        <SetRow
          icon={<BoxIcon />}
          title="Safely saved on this device"
          sub={
            <>
              {storage.text}
              {storage.warn && (
                <span className="block text-orange-600 dark:text-orange-400">
                  Storage is filling up — make a backup first.
                </span>
              )}
            </>
          }
        />
        <SetRow
          icon={<BackupIcon />}
          title="Make a backup"
          sub="All your recipes, ingredients, meals and settings in one file."
          onClick={() => void handleBackup()}
        />
        <SetRow
          icon={<RestoreIcon />}
          title="Restore a backup"
          sub="Replace local records from a saved Kitchen Lab backup file."
          onClick={() => void handleRestore()}
        />
        <div className="mt-4 flex flex-col gap-2">
          <GlassSlideToConfirm
            size="md"
            fillClassName="bg-red-600 text-white"
            pendingLabel="Confirm to erase"
            successLabel="Erased"
            resetAfter={2000}
            onConfirm={handleErase}
          >
            Slide to erase everything
          </GlassSlideToConfirm>
          <Hint>
            Deletes every recipe, ingredient, meal plan, meal log and setting on this device, then
            starts fresh.
          </Hint>
        </div>
      </Panel>

      <Panel>
        <SectionTitle>About</SectionTitle>
        <SetRow
          icon={<img src="./icon.png" alt="" />}
          title="Kitchen Lab"
          sub={`Version ${APP_VERSION} · what it does, your data, what’s new`}
          onClick={() => ctx.go({ kind: "about" })}
        />
        <SetRow
          icon={<HelpIcon />}
          title="Help"
          sub="A quick guide to using the app."
          onClick={() => ctx.go({ kind: "help" })}
        />
      </Panel>
    </div>
  );
}
