# Kitchen Lab

A local-first [webxdc](https://webxdc.org/) mini app for organizing recipes, ingredients with standard pricing and nutrition, kitchen experiment logs, meal plans, meal logs, and nutrition analytics — built with React 19, Vite 8, Tailwind CSS v4, and [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass).

## Features

- **Recipes**: ingredient groups, steps, experiment logs, favorites, reference links, and derived cost and nutrition per serving.
- **Scale**: enter the amount of any ingredient you have or the servings you want, and all other amounts, prices, and macros scale proportionally.
- **Ingredients**: standard EUR prices per `kg`, `l`, or `pcs`, macro and micro nutrition per `100 g/ml` (or `1 pcs`), and where each ingredient is used.
- **Meal plan & Meal log**: plan days ahead, copy a plan into the log, and view daily nutrition totals.
- **Analytics**: average macros and energy per day, daily/weekly charts, and a calendar of logged meals.
- **Archive & Settings**: archive or delete unused entries without breaking linked recipes or meal history, customize cuisines/categories/pill colors, and choose OS / Light / Dark theme.

## Data & Privacy

All data is stored locally on your device in `localStorage` (`kitchen-lab-v1`). Nothing is sent over the network. You can export a `.json` backup, restore from a backup, or erase all data in **Settings → Data**.

### Data model (version 2)

| Collection | Links to |
|---|---|
| `ingredients` | — |
| `recipes` | `ingredients[].ingredient_id` → `ingredients`; free text in `item` when nothing matches |
| `experiments` | `recipe_id` → `recipes` |
| `meal_plan`, `meal_log` | `meals[].recipe_id` → `recipes`; free text in `title` when nothing matches |

`settings` holds the cuisine and category lists, which recipes and ingredients use by name. Older data and backups are converted when they are opened.

## Build

```bash
pnpm install     # install dependencies
pnpm dev         # start local dev server
pnpm check       # typecheck, lint, format:check, unit tests
pnpm build       # build index.html, script.js, style.css to the app root
pnpm xdc         # build and package kitchen-lab.xdc
```

## License

[MIT](LICENSE)
