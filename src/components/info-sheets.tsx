import { Sheet } from "@/components/sheet";
import { BlockTitle, Pill, Row, Rows } from "@/components/ui";
import { APP_KEYS, STORAGE_KEY, present } from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { plural } from "@/lib/units";
import { inMessenger } from "@/lib/webxdc";
import { GlassDialogClose } from "@/ui";

const CHANGES = [
  {
    v: "3.1.0",
    date: "2026-12-23",
    what:
      "Recipes and meals now stay linked when you rename an ingredient or recipe, and names may " +
      "repeat: the app asks which one you mean. Deleting an ingredient or recipe no longer breaks " +
      "recipes or past meals. The meal plan and the meal log each hold one day per date. " +
      "Experiments are listed by date, and adding photos is paused. Data from a newer version is " +
      "refused instead of damaged. Your data is converted on opening.",
  },
  {
    v: "3.0.0",
    date: "2026-12-20",
    what:
      "Rebuilt in the Liquid Glass look: vibrant colour bands with glass summary cards and " +
      "toolbars on every tab, a frosted five-icon dock, full-screen record pages with Edit and " +
      "a ⋯ menu for Scale, Experiment, Favorite, Duplicate, Archive and Delete, frosted editor " +
      "panes, cuisine and category colour panes, slide-to-erase, and full Snaptic Back support. " +
      "Your data carries over unchanged.",
  },
  {
    v: "2.1.0",
    date: "2026-12-04",
    what:
      "Floating Prism top bar and glass bottom dock on phones and tablets. Theme (OS / Light / " +
      "Dark) moved into Settings under Appearance.",
  },
  {
    v: "2.0.0",
    date: "2026-11-22",
    what:
      "Runs as a Delta Chat mini app: data stays on this device, with backup, restore and " +
      "erase in Settings, plus About and Help pages, paginated lists and a log history calendar.",
  },
  {
    v: "1.6.0",
    date: "2026-11-21",
    what:
      "Settings page with editable cuisines, categories and ten pill colours, recipe favorites, " +
      "and spoon units (tbsp / tsp).",
  },
  {
    v: "1.4.0",
    date: "2026-11-06",
    what: "Archive instead of deleting (Active / Archive shelf, Restore, Delete forever).",
  },
  {
    v: "1.3.0",
    date: "2026-10-25",
    what: "Meal plan, Meal log and Analytics tabs, macro and micro nutrition tracking.",
  },
  {
    v: "1.2.0",
    date: "2026-10-10",
    what: "Ingredient groups in recipes, structured metric amounts, and automatic rename updates.",
  },
  {
    v: "1.1.0",
    date: "2026-09-30",
    what: "Recipe scaling calculator, quick-add experiments, keyboard shortcuts, and themes.",
  },
  {
    v: "1.0.0",
    date: "2026-09-21",
    what: "First version: recipes, ingredients with standard pricing, and experiment logs.",
  },
];

export const APP_VERSION = CHANGES[0]?.v ?? "3.0.0";

const FEATURES = [
  "Recipes: ingredients in groups, steps, experiment logs, favorites, reference links, and live cost and nutrition per serving.",
  "Scale: enter the amount you have of any ingredient or the servings you want, and every other amount, price and macro follows.",
  "Ingredients: standard EUR prices per kg, l or piece, macro and micro nutrition per 100 g/ml (or 1 pcs), and where each ingredient is used.",
  "Meal plan & Meal log: plan days ahead, copy a plan straight into the log, and see daily nutrition totals.",
  "Analytics: average macros and energy per day, daily and weekly charts, and a calendar of logged meals.",
  "Archive entries you no longer use without losing linked recipes or meal history.",
];

const HELP_STEPS: [string, string][] = [
  [
    "Add ingredients",
    "Ingredients → +: enter name, category, base unit (kg, l or pcs), standard EUR price and nutrition per 100 g/ml.",
  ],
  [
    "Create a recipe",
    "Recipes → +: add grouped ingredients, steps and a reference link, then Save. Total price and nutrition calculate on the recipe page.",
  ],
  [
    "Cook, scale and log experiments",
    "Tap a recipe to open its page; use the ⋯ menu to Scale to what you have on hand, mark ★ Favorite, or add an Experiment.",
  ],
  [
    "Plan and log meals",
    "Meal plan → + builds a day’s meals; open its ⋯ menu and choose Copy to Meal log to record what you ate. Analytics charts your energy and calendar history.",
  ],
  [
    "Make it yours",
    "Settings (top-right gear): change theme, tap a cuisine or category to pick its colour, and export or restore a JSON backup.",
  ],
];

function appBytes(): string {
  try {
    const mine = new Set<string>(APP_KEYS);
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (mine.has(k)) total += k.length + (localStorage.getItem(k) || "").length;
    }
    if (total < 1024) return `${total} B`;
    if (total < 1024 * 1024) return `${(total / 1024).toFixed(1)} KB`;
    return `${(total / 1024 / 1024).toFixed(1)} MB`;
  } catch {
    return "unavailable";
  }
}

export function AboutSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open } = useLatest(nav, (n) => (n?.kind === "about" ? n : null));
  const latest = CHANGES[0];

  return (
    <Sheet
      open={open}
      title="About"
      onClose={() => ctx.go(null)}
      footer={<GlassDialogClose variant="solid">Done</GlassDialogClose>}
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <img src="./icon.png" alt="" className="size-16 rounded-2xl shadow-xs" />
        <p className="text-sm opacity-70">
          Version {APP_VERSION} · updated {latest?.date}
        </p>
        <p>
          Organise recipes, ingredients and kitchen experiments, plan and log meals, and track
          nutrition.
        </p>
      </div>

      <BlockTitle>What it does</BlockTitle>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        {FEATURES.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>

      <BlockTitle>Your data</BlockTitle>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        <li>Stays on this device. Nothing is uploaded; erasing app storage deletes it.</li>
        <li>Works completely offline inside Delta Chat or any web browser.</li>
        <li>Settings → Make a backup saves everything in one JSON file you can restore later.</li>
      </ul>

      <BlockTitle>What’s new</BlockTitle>
      <ul className="flex flex-col gap-3">
        {CHANGES.map((c) => (
          <li key={c.v} className="text-sm">
            <span className="flex items-center gap-2">
              <Pill text={c.v} colour="purple" />
              <span className="opacity-60">{c.date}</span>
            </span>
            <span className="mt-1 block">{c.what}</span>
          </li>
        ))}
      </ul>

      <BlockTitle>Details</BlockTitle>
      <Rows>
        <Row label="Version">{APP_VERSION}</Row>
        <Row label="Runs in">{inMessenger() ? "Delta Chat (mini app)" : "Web browser"}</Row>
        <Row label="Saved data">
          {appBytes()} · {plural(present(ctx.data.recipes).length, "recipe")} ·{" "}
          {plural(present(ctx.data.ingredients).length, "ingredient")} ·{" "}
          {plural(ctx.data.meal_log.length, "logged day")}
        </Row>
        <Row label="Storage key">
          <code className="text-sm">{STORAGE_KEY}</code>
        </Row>
      </Rows>
    </Sheet>
  );
}

export function HelpSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open } = useLatest(nav, (n) => (n?.kind === "help" ? n : null));
  const touch = typeof window !== "undefined" && matchMedia("(hover: none)").matches;

  return (
    <Sheet
      open={open}
      title="Help"
      onClose={() => ctx.go(null)}
      footer={<GlassDialogClose variant="solid">Done</GlassDialogClose>}
    >
      <ol className="flex flex-col gap-3">
        {HELP_STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-current/8 text-sm font-semibold">
              {i + 1}
            </span>
            <span>
              <b className="block">{title}</b>
              <span className="text-sm opacity-80">{text}</span>
            </span>
          </li>
        ))}
      </ol>

      {touch ? (
        <>
          <BlockTitle>On a phone or tablet</BlockTitle>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>Switch tabs from the frosted glass dock at the bottom.</li>
            <li>The messenger’s Back button closes menus, panes, record pages, and Settings.</li>
          </ul>
        </>
      ) : (
        <>
          <BlockTitle>Keyboard shortcuts</BlockTitle>
          <Rows>
            <Row label="Switch tabs">1 – 5</Row>
            <Row label="Settings">,</Row>
            <Row label="New record">N</Row>
            <Row label="Focus search">/</Row>
            <Row label="Edit open view">E</Row>
            <Row label="Scale open recipe">S</Row>
            <Row label="Favorite open recipe">F</Row>
            <Row label="Help">?</Row>
          </Rows>
        </>
      )}
    </Sheet>
  );
}
