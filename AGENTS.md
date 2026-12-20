# Kitchen Lab

A webxdc mini app for organizing recipes, ingredients with standard EUR pricing and nutrition,
kitchen experiment logs, meal plans, meal logs, and nutrition analytics. Plain HTML, CSS and JS
with no build step: it opens with a double-click from Finder and runs offline inside the
messenger, keeping its data on the device. Built with the `sync-app-style` skill's Prism look.

## Style

- style: prism
- stamp: 2026-12-07.7

Global standards live in `~/.claude/CLAUDE.md`; under another harness, adopt the shared tier in
`~/Workspace/ai-harness` with its `init-harness` skill. This file overrides only where needed.
The vault's rules are `../../CLAUDE.md`; mini app platform docs are `../_docs/platform/`.

## Stack

HTML, CSS and classic JS scripts on the Prism adapter (`js/prism.js`, `css/prism.css`),
whose API is `styles/prism/STYLE.md` in the `sync-app-style` skill. No dependencies, no
bundler, no `package.json`.

## Commands

```bash
node --check script.js && for f in js/*.js; do node --check "$f"; done
python3 -m http.server 8766 --bind 127.0.0.1   # then open http://127.0.0.1:8766/
./build.sh                                     # package kitchen-lab.xdc
```

## Layout

| Path | What |
|---|---|
| `index.html` | Page shell: top bar, tab bar, `<section id="sec-<tab>">` per tab, datalists, scripts |
| `script.js` | Data model header, Kitchen Lab keyboard shortcuts, and `Prism.start(config)` |
| `style.css` | `@import`s `css/prism.css`, then Kitchen Lab's own rules |
| `js/prism.js`, `css/prism.css` | The Prism adapter, copied verbatim from the skill |
| `js/helpers.js` | Domain constants, units, pricing, pills, reference/rename helpers, state upgrade |
| `js/nutrition.js` | Macro/micro nutrition parsing and recipe totals |
| `js/meals.js` | Meal day nutrition, recipe lookup, select/datalist option builders |
| `js/tabs.js` | Recipes, Ingredients, Meal plan, and Meal log list tabs, cards, favorites, delete |
| `js/analytics.js` | SVG charts and Analytics tab (using `Prism.historyCalendar`) |
| `js/detail.js` | Read-only detail sheet (`view`), duplicate, Plan → Log, and image viewer (`img`) |
| `js/editor.js` | Record editor (`edit`), dynamic list editor with drag-reorder, quick new ingredient (`newing`) |
| `js/quick-exp.js` | Quick-add experiment sheet (`newexp`) |
| `js/scale.js` | Recipe scaling calculator (`scale`) |
| `data/seed.js` | Sample data for a fresh install (`window.HK_SEED`) |
| `manifest.toml`, `icon.png` | The `.xdc`'s name and icon |

## Domain invariants — do not violate

- **Never edit `js/prism.js` or `css/prism.css`.** They are replaced whole when the app
  moves to a newer stamp (the skill's `styles/README.md` §5); an edit is lost then, and
  `style_status.py` reports it. Change the look through app rules in `style.css`, and
  never name a file `js/prism*.js` or `css/prism*.css` of the app's own.
- **App code calls only `Prism.*`, never `Prism._`.** `Prism._` is how the library's files
  reach each other and changes without a changelog entry.
- **Every script `index.html` loads is a top-level file it names.** The Snaptic bot packs only
  `index.html`, `script.js`, `style.css`, `manifest.toml`, `icon.png`, `data/seed.js` and
  top-level files in `js/` and `css/` that `index.html` names or `style.css` `@import`s.
- **`data/seed.js` sets `window.HK_SEED` and holds synthetic data only.** The bot packs the
  author's real seed in its place; this repo is public.
- **The whole state lives in one localStorage key (`kitchen-lab-v1`), each collection an array of
  records keyed by `id`.** A data-model change is a migration in `upgrade` behind a version
  flag inside the state, never a new key: a new key strands every record under the old one.
- **Never call `window.confirm`, `alert` or `prompt`.** They show nothing in Delta Chat on
  iOS; use `Prism.ask`, `Prism.choose` and `Prism.tell`.

## Conventions

- Every confirm, notice and dialog goes through the library (`Prism.open`, `Prism.modalWrap`).
- Dialog bar buttons carry `data-act` (`edit`, `restore`, `save`, `delete`), and a tab's New
  button `data-act="new"`, so the keyboard shortcuts press them.
