import { type AppState, matchesByName, stdPrice } from "@/lib/model";
import { eur, unitBase } from "@/lib/units";
import { choose } from "@/ui";

/** A link a typed name already had when its editor opened. */
export type NameRef = { id: string; name: string };

type Entry = {
  id: string;
  name: string;
  created: string;
  archived?: string;
  deleted?: string;
};

/** Thrown when the user cancels the "which one" question, so the save stops. */
export class PickCancelled extends Error {}

/**
 * Turns typed names into ids for one save. A row whose text is unchanged keeps its id; other
 * text links to the one entry with that name, and asks which when several share it.
 */
function namePicker<T extends Entry>(items: readonly T[], describe: (item: T) => string[]) {
  const answers = new Map<string, string>();
  return async (text: string, ref?: NameRef): Promise<string | undefined> => {
    if (ref && ref.name.trim() === text) return ref.id;
    const matches = matchesByName(items, text);
    if (matches.length < 2) return matches[0]?.id;
    const key = text.toLowerCase();
    const known = answers.get(key);
    if (known) return known;
    // The details go in the message: they are too long for a button on a phone.
    const lines = matches.map(
      (x, i) => `${i + 1}. ${[...describe(x), `added ${x.created}`].filter(Boolean).join(" · ")}`,
    );
    const picked = await choose({
      title: `Which “${text}”?`,
      message: `More than one entry has this name.\n\n${lines.join("\n")}`,
      answers: matches.map((x, i) => ({ value: x.id, label: `Use ${i + 1}` })),
    });
    if (!picked) throw new PickCancelled();
    answers.set(key, picked);
    return picked;
  };
}

export const ingredientPicker = (data: AppState) =>
  namePicker(data.ingredients, (x) => {
    const price = stdPrice(x);
    return [x.category, price == null ? "" : `${eur(price)} / ${unitBase(x.unit)}`];
  });

export const recipePicker = (data: AppState) => namePicker(data.recipes, (x) => [x.cuisine]);
