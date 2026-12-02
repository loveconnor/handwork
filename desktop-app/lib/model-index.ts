type Choice = { value: string; name: string; description?: string };
export type ModelRow<T extends Choice = Choice> = { choice: T; label: string; name: string; version?: string; opens: boolean };

/** "GPT 6.1 Sol" is version 6.1 of Sol. Names that don't lead with a version ("Opus 5.5") are left whole. */
function split(label: string) {
  const match = /^([A-Za-z]+) (\d+(?:\.\d+)?) ([A-Za-z].*)$/.exec(label);
  return match ? { brand: match[1], version: match[2], name: match[3] } : undefined;
}

/**
 * Presentation only. When every model is one brand's numbered family, the number
 * becomes an index down the side, printed once per run, and the row keeps the part
 * that differs. The engine's order never changes; any odd name keeps the list plain.
 */
export function modelRows<T extends Choice>(choices: T[], display: (name: string) => string): ModelRow<T>[] {
  const labels = choices.map(choice => display(choice.name));
  const parts = labels.map(split);
  const indexed = choices.length > 1 && parts.every(part => part && part.brand === parts[0]?.brand);
  return choices.map((choice, at) => indexed
    ? { choice, label: labels[at], name: parts[at]!.name, version: parts[at]!.version, opens: parts[at]!.version !== parts[at - 1]?.version }
    : { choice, label: labels[at], name: labels[at], opens: false });
}

/** The choice that hands the decision to the provider, rather than sitting on the scale. */
export const isNeutral = (choice: { value: string }) => /^(auto|default)$/i.test(choice.value);
