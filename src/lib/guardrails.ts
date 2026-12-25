import { createHash } from "node:crypto";

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type DishFacts = { vegType: "veg" | "egg" | "nonveg"; jainFriendly: boolean; allergens: string[] };

export const HIGH_VALUE_LIMIT = 2000;
export const MAX_QUANTITY = 50;

const ALLERGENS: Record<string, string[]> = {
  peanut: ["peanut"], peanuts: ["peanut"], groundnut: ["peanut"], groundnuts: ["peanut"],
  tree_nut: ["tree_nut"], "tree nut": ["tree_nut"], "tree nuts": ["tree_nut"], tree_nuts: ["tree_nut"],
  cashew: ["tree_nut"], almond: ["tree_nut"],
  nut: ["peanut", "tree_nut"], nuts: ["peanut", "tree_nut"],
  dairy: ["dairy"], milk: ["dairy"], lactose: ["dairy"],
  gluten: ["gluten"], wheat: ["gluten"],
  soy: ["soy"], soya: ["soy"],
  egg: ["egg"], eggs: ["egg"],
  shellfish: ["shellfish"], prawn: ["shellfish"], prawns: ["shellfish"], shrimp: ["shellfish"],
};

/** Throws on an unknown allergen: silently ignoring one would be unsafe. */
export function normalizeAllergens(input: string[]): string[] {
  const out = new Set<string>();
  for (const raw of input) {
    const key = raw.trim().toLowerCase();
    if (!key) continue;
    if (!Object.hasOwn(ALLERGENS, key)) throw new Error(`Unknown allergen: ${raw}`);
    for (const a of ALLERGENS[key]) out.add(a);
  }
  return [...out].sort();
}

export function dietAllows(diet: Diet, dish: DishFacts): boolean {
  switch (diet) {
    case "jain": return dish.vegType === "veg" && dish.jainFriendly;
    case "veg": return dish.vegType === "veg";
    case "eggetarian": return dish.vegType !== "nonveg";
    case "nonveg": return true;
  }
}

/** Reasons a dish is unsafe for this user; empty means safe. */
export function violations(profile: { diet: Diet; allergens: string[] }, dish: DishFacts): string[] {
  const out: string[] = [];
  if (!dietAllows(profile.diet, dish)) out.push(`Not allowed on a ${profile.diet} diet`);
  // Egg dishes count as containing egg even if the allergen list omits it.
  const present = new Set(dish.allergens);
  if (dish.vegType === "egg") present.add("egg");
  for (const a of profile.allergens) if (present.has(a)) out.push(`Contains ${a}`);
  return out;
}

export function isValidQuantity(q: number): boolean {
  return Number.isInteger(q) && q >= 1 && q <= MAX_QUANTITY;
}

/** Binds a confirmation id to the exact items, prices and address shown in the preview. */
export function cartHash(lines: { dishId: string; quantity: number; price: number }[], address: string): string {
  const canonical = [...lines]
    .sort((a, b) => a.dishId.localeCompare(b.dishId))
    .map((l) => [l.dishId, l.quantity, l.price]);
  return createHash("sha256").update(JSON.stringify([canonical, address])).digest("hex");
}
