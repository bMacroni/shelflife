// Turn an ingredient name into a matching key: lower case, singular,
// and without words that don't change what you buy ("fresh", "large", "chopped").

const DROP_WORDS = new Set([
  "fresh", "freshly", "large", "small", "medium", "extra", "big",
  "chopped", "diced", "minced", "sliced", "cubed", "crushed", "halved", "quartered",
  "finely", "roughly", "coarsely", "thinly", "thickly", "lightly",
  "peeled", "seeded", "trimmed", "rinsed", "drained", "packed", "heaping", "level",
  "softened", "melted", "cold", "warm", "room", "temperature", "beaten",
  "about", "approximately", "optional", "divided", "plus", "more",
  "of", "a", "an", "the",
]);

// Words that end in "s" but are already singular.
const KEEP_AS_IS = new Set([
  "asparagus", "hummus", "couscous", "molasses", "swiss", "brussels",
  "oats", "grits", "jus", "citrus", "hibiscus", "watercress", "series",
  "chips", "fries", "greens", "noodles", "sprinkles", "pancakes", "waffles", "crackers",
  "sprouts", "doritos", "cheerios", "oreos", "wipes", "diapers",
]);

const IRREGULAR: Record<string, string> = {
  leaves: "leaf",
  loaves: "loaf",
  halves: "half",
  knives: "knife",
  potatoes: "potato",
  tomatoes: "tomato",
  mangoes: "mango",
  avocados: "avocado",
  cherries: "cherry",
  anchovies: "anchovy",
  children: "child",
  mice: "mouse",
};

export function singularize(word: string): string {
  if (KEEP_AS_IS.has(word)) return word;
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length <= 3) return word;
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (/(ches|shes|xes|sses|zes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("ss") || word.endsWith("us") || word.endsWith("is")) return word;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

export function normalizeName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ") // parentheticals
    .replace(/[®™]/g, "")
    .replace(/[^a-z0-9'\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/'s\b/g, "s")
    .replace(/'/g, "");
  const words = cleaned
    .split(/\s+/)
    .filter((w) => w && !DROP_WORDS.has(w))
    .map(singularize);
  return words.join(" ").trim();
}

/** "red onion" -> "Red onion" for display. */
export function displayName(normalized: string): string {
  if (!normalized) return normalized;
  return normalized[0].toUpperCase() + normalized.slice(1);
}
