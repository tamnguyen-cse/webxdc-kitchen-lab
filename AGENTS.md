# Kitchen Lab

A webxdc mini app for organizing recipes, ingredients with standard EUR pricing and nutrition,
kitchen experiment logs, meal plans, meal logs, and nutrition analytics — built with React 19,
Vite 8 and Tailwind CSS v4, wearing [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass)
components. It runs offline inside the messenger and keeps its data on the device.

## Style

- style: liquid-glass
- library: bilalgursen/liquid-glass@581f1af
- stamp: 2026-12-25

The `sync-app-style` skill's liquid-glass style (`styles/liquid-glass/` there): the kit in
`src/components/liquid-glass/`, the house adapter in `src/ui/`. To update, run that skill's
`style_status.py kitchen-lab` and follow its `styles/README.md` §5.

Global standards live in `~/.claude/CLAUDE.md`; under another harness, adopt the shared tier in
`~/Workspace/ai-harness` with its `init-harness` skill. This file overrides only where needed.
The vault's rules are `../../CLAUDE.md`; mini app platform docs are `../_docs/platform/`.
Before writing UI with the kit, read the `liquid-glass` skill (its `SKILL.md`,
`references/layout.md` and `references/components.md`), or https://liquidglass.onemorethink.dev/llms-full.txt
where that skill is not installed.

## Stack

React 19, Vite 8 (Rolldown), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript 7, Vitest,
oxlint, oxfmt, pnpm 11 on Node 22. The kit takes behaviour from UI SDK
(`@ui-sdk/core`, `@ui-sdk/react`), pinned at `0.1.0-beta.13`, the version the kit was built on.

## Commands

```bash
pnpm install     # after cloning; then `prek install`
pnpm dev         # local dev server; `pnpm dev --host` to open it on a phone on the same Wi-Fi
pnpm check       # typecheck, lint, format:check, test: the pre-commit gate
pnpm build       # build into dist/ and copy index.html, script.js, style.css to app root
pnpm xdc         # build, then pack root files + LICENSE into kitchen-lab.xdc (build.sh)
```

## Layout

| Path | What |
|---|---|
| `src/app.tsx` | Shell: header (or the title in Snaptic's bar row), all views (kept mounted), `GlassTabBar` 5-tab dock, pages and panes, toaster, ask host |
| `src/components/*-view.tsx` | Recipes, Ingredients, Meal plan / Meal log, Analytics, Settings |
| `src/components/*-sheets.tsx` | Record pages (`RecordPage`), editor panes (`Sheet`), scale calculator, quick experiment & ingredient sheets, image viewer, About and Help |
| `src/components/record-page.tsx` | Full-screen record page over the tab: Edit (or Restore) and a ⋯ menu |
| `src/components/list-tools.tsx` | The band's tools row (search, filled options menu, optional +) |
| `src/components/icons.tsx` | App-specific 24 px line icons, drawn with `Line` from `@/ui` |
| `src/components/pick-entry.ts` | Turns typed ingredient and recipe names into ids on save, asking when several match |
| `src/components/ask.tsx` | Every question and notice (`ask`, `choose`, `tell`, `confirmDeleteOrArchive`): one glass alert |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at the Style block's pin |
| `src/ui/` | The house adapter (`@/ui`), copied verbatim from the skill: Back, `Back*` popups, `TitleBar`, `TabHero`, theme, `webxdc()`, tempo, toast warm-up, pane glass, shared icons, and every kit component app code uses |
| `src/lib/*.ts` | Domain model, units, pricing, nutrition, analytics, webxdc helpers (tested) |
| `src/index.html` | Page source; `pnpm build` writes built `index.html`, `script.js`, `style.css` to root |
| `data/seed.js` | Synthetic starting seed (`window.HK_SEED`), linked into `public/data` for dev |
| `manifest.toml`, `icon.png` | The `.xdc`'s name and icon at the app root |

## Domain invariants — do not violate

- **Never edit `src/components/liquid-glass/` or `src/ui/`.** Customise the glass only through
  props, `className` and `--glass-tint`, as the kit's skill requires. Both folders are copied
  whole from the skill when the Style block moves; an edit is lost on the next copy, so a
  change the app needs goes into the skill's adapter with a changelog entry.
- **App code imports glass only from `@/ui`**, never `@/components/liquid-glass*`; the
  `no-restricted-imports` rule refuses it outside `src/ui/`.
- **The kit is why three TypeScript flags are off** (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`): its source does not
  compile with them. Turn them back on only if the kit does. oxlint, oxfmt and prek skip the
  kit's folder for the same reason.
- **Every view stays mounted; switching tabs only hides the others.** Mounting a view builds
  its glass again while the tab lens is still travelling, which stutters on a phone.
- **A toast waits for the dialog it follows to close** (`AFTER_DIALOG_MS`), and the toast's
  page lean is warmed while idle (`useWarmToasts`).
- **`base: ""` and single-bundle output in `vite.config.ts` stay.** Snaptic's packer accepts only
  plain relative paths (`script.js`, `style.css`, `data/seed.js`, `webxdc.js`) at the app root,
  and `scripts/check-build-fresh.sh` verifies the committed build matches `src/`.
- **The app is offline-first.** webxdc blocks the network: no CDN, no web fonts, no remote images.
- **Stored data that fails to parse is never overwritten.** `useAppData` shows the error and
  keeps changes in memory, so a newer or damaged copy survives until it is handled. A data
  model change adds a migration in `upgrade`; never change `STORAGE_KEY` (`kitchen-lab-v1`) to
  reset. A shape an older build cannot read raises `DATA_VERSION`, or that build saves over it.
- **`upgrade` decides by each record's shape and makes no random ids.** Snaptic merges record by
  record, so v1 and v2 records can be mixed, and every device migrates on its own: a random id
  would sync as one duplicate per device.
- **Recipe rows, meals and experiments link by id; names are never a key.** Names may repeat, so a
  lookup by name can hit the wrong entry. Show names through `rowName` and `mealName`, and turn
  typed names into ids with `pick-entry.ts`, which asks when several entries match.
- **Deleting an ingredient or recipe only sets `deleted`.** Removing the record would take its name,
  cost and nutrition out of recipes and past meals. Lists, pickers and counts go through `live` or
  `present`; link lookups (`ingredientOf`, `recipeOf`) must still find it.
- **Each active date has one day in the meal plan and one in the meal log.** Two would count as two
  days and lower the daily averages in Analytics.
- **Experiments take no new photos for now.** A data URL can push a record over Snaptic's 100 KiB
  limit, and then it never syncs. Uploads wait for one solution for all mini apps.
- **Every page, pane, alert and menu registers with `useBackScreen`** (`@/ui`): the messenger's
  Back leaves the one opened last, and its Close turns into Back only while one is open.
- **A record's page stays open under the editor it opened**, so Save or Cancel lands back on it.
  While a record page is open, the shell's own bar glass under it is hidden so controls do not
  melt into one body.
- **Glass over the page is tinted; glass on a band is clear.** Every pane takes `PANE_GLASS`
  (tall ones `PANE_PLACE` too, so Snaptic's bar never covers a title); a record page's buttons
  are `material="tinted"` with `TINTED`, its ⋯ and the options trigger `data-glass-fill` with
  `TINTED_FILL`. A record page also calls `usePageLock`.
- **Clear glass needs something to bend.** Over a flat panel use `material="tinted"` with a
  `bg-*` class. `GlassCard` is a small card over colour, never a layout box.

## Conventions

- A recipe, ingredient, meal plan or meal log opens on its `RecordPage`: one main action in sight
  (Edit, or Restore), extra actions, Archive and Delete in its ⋯ menu
  (`BackDropdownMenu over="edge"`), each confirmed by an alert. List rows only open the page.
- Every editor pane goes through `Sheet` (title, scrolling body, footer of `GlassDialogClose`
  parts).
- Files are kebab-case. Imports use the `@/` alias, never `../`.
- No `window.confirm` / `alert` / `prompt`: they show nothing in Delta Chat on iOS. Ask with
  `GlassDialog alert` via `AskHost`.
- Dependencies are pinned exactly; `.npmrc` holds a 24-hour minimum release age and blocks
  install scripts.
- The app's research (`README.local.md`, `notes.md`, `sources.md`) is gitignored; real data
  lives in `../_data/kitchen-lab/`, never in this public repo.
- Never `rm -rf`; use `trash`. Never `git push --force`.
