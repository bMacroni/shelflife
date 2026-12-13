// Read a recipe out of text the user copied from a web page and pasted in.
// Plain rules only (no AI): find the "Ingredients" and "Instructions" headings,
// take the first real line as the title, and look for a servings count.
// Runs in the browser, so keep this file free of server-only imports.

export type PastedStep = { section: string | null; text: string };

export type PastedRecipe = {
  title: string;
  servings: number | null;
  ingredients: string[];
  steps: PastedStep[];
};

const INGREDIENTS_HEADING = /^ingredients?\b[^a-z]*$/i;
const STEPS_HEADING = /^(instructions?|directions?|method|steps|preparation|how to make it)\b[^a-z]*$/i;
// Sections that come after the recipe on most sites: stop reading there.
const END_HEADING =
  /^(notes?|recipe notes|tips|nutrition( facts| information)?|equipment|video|storage|did you make this|leave a (comment|review)|you might also like)\b[^a-z]*$/i;

// Buttons and labels that come along when you copy a recipe card.
const JUNK = [
  /^(print|pin|save|share|email|rate|review|jump to (recipe|video)|skip to content|menu|search)( recipe| this recipe| it)?$/i,
  /^((us customary|metric|imperial)\s*)+$/i,
  /^(cook mode|scale|units?)$/i,
  /^prevent your screen from going dark/i,
  /^\d+(\.\d+)?\s*x(\s+\d+(\.\d+)?\s*x)*$/i, // 1x 2x 3x
  /^[★☆⭐\s.0-9]+$/, // star ratings and stray numbers
  /^\d+(\.\d+)? from \d+ (votes?|reviews?|ratings?)$/i,
  /^(prep|cook|total|active|inactive|rest(ing)?) time\b/i,
  /^(course|cuisine|author|keyword|calories|cost|diet)\b/i,
  /^\$\d/, // "$8.53 recipe / $2.13 serving"
  /^https?:\/\//i,
];

const BULLET = /^(?:[▢☐□■●•◦·▪‣*–—-]|\[\s?\])\s*/;
const STEP_NUMBER = /^(?:step\s*\d+\s*[.):-]?|\d+\s*[.):])\s+(?=\S)/i;
const LEADING_QUANTITY = /^(\d|[¼½¾⅓⅔⅛⅜⅝⅞]|(a|an|one|two|three|four|half|pinch|dash|handful|juice of)\b)/i;

function clean(line: string): string {
  return line.replace(/ /g, " ").replace(/\s+/g, " ").trim().replace(BULLET, "").trim();
}

function isJunk(line: string): boolean {
  return JUNK.some((re) => re.test(line));
}

/** "Servings 4", "Serves: 6", "Yield: 8 cookies", "4 servings" -> the number. */
export function findServings(lines: string[]): number | null {
  for (const line of lines) {
    const m =
      line.match(/\b(?:servings?|serves|yield|makes)\b\s*[:\-]?\s*(\d+)/i) ?? line.match(/^(\d+)\s+servings?\b/i);
    if (m) {
      const n = Number(m[1]);
      if (n > 0 && n < 100) return n;
    }
  }
  return null;
}

/** A short label like "Sauce:" or "For the stir fry" that groups the lines under it. */
function isGroupLabel(line: string, next: string | undefined): boolean {
  if (/^for the\b/i.test(line) && line.length <= 40) return true;
  if (/:$/.test(line) && line.length <= 40 && !/\d/.test(line)) return true;
  // "Stir Fry" followed by "1 lb beef": every word capitalized, no numbers.
  const words = line.split(" ");
  return (
    words.length <= 4 &&
    !/[\d,()]/.test(line) &&
    words.every((w) => /^[A-Z&]/.test(w)) &&
    next !== undefined &&
    LEADING_QUANTITY.test(next)
  );
}

function label(line: string): string {
  return line.replace(/:$/, "").trim();
}

/** Turn lines into steps: strip "1." numbering; a label line names the steps under it. */
export function stepsFromLines(lines: string[]): PastedStep[] {
  const cleaned = lines.map(clean).filter((l) => l && !isJunk(l));
  const steps: PastedStep[] = [];
  let section: string | null = null;
  cleaned.forEach((line, i) => {
    const next = cleaned[i + 1];
    if (next !== undefined && (/:$/.test(line) || /^for the\b/i.test(line)) && line.length <= 40) {
      section = label(line);
      return;
    }
    const text = line.replace(STEP_NUMBER, "").trim();
    if (text) steps.push({ section, text });
  });
  return steps;
}

export function parseRecipeText(text: string): PastedRecipe {
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean);

  const ingIdx = lastIndex(lines, (l) => INGREDIENTS_HEADING.test(l));
  const stepIdx = ingIdx >= 0 ? lines.findIndex((l, i) => i > ingIdx && STEPS_HEADING.test(l)) : lines.findIndex((l) => STEPS_HEADING.test(l));

  const title = lines.find((l) => !isJunk(l) && !INGREDIENTS_HEADING.test(l) && !STEPS_HEADING.test(l) && !findServingsLine(l) && l.length <= 120) ?? "";
  const servings = findServings(ingIdx >= 0 ? lines.slice(0, ingIdx + 1) : lines);

  let ingredientLines: string[];
  let stepLines: string[];

  if (ingIdx >= 0) {
    const ingEnd = stepIdx > ingIdx ? stepIdx : endOf(lines, ingIdx + 1);
    ingredientLines = lines.slice(ingIdx + 1, ingEnd);
    stepLines = stepIdx > ingIdx ? lines.slice(stepIdx + 1, endOf(lines, stepIdx + 1)) : [];
  } else {
    // No headings: lines that start with an amount are ingredients, longer sentences after them are steps.
    const body = lines.filter((l) => l !== title && !isJunk(l));
    const firstStep = body.findIndex((l) => !LEADING_QUANTITY.test(l) && l.length > 60);
    ingredientLines = (firstStep >= 0 ? body.slice(0, firstStep) : body).filter((l) => LEADING_QUANTITY.test(l));
    stepLines = firstStep >= 0 ? body.slice(firstStep) : [];
    if (stepIdx >= 0) stepLines = lines.slice(stepIdx + 1, endOf(lines, stepIdx + 1));
  }

  const usable = ingredientLines.filter((l) => !isJunk(l));
  const ingredients = usable.filter((l, i) => !isGroupLabel(l, usable[i + 1]));

  return { title, servings, ingredients, steps: stepsFromLines(stepLines) };
}

function findServingsLine(line: string): boolean {
  return /^(servings?|serves|yield|makes)\b/i.test(line);
}

function lastIndex<T>(items: T[], test: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (test(items[i])) return i;
  return -1;
}

function endOf(lines: string[], from: number): number {
  const i = lines.findIndex((l, idx) => idx >= from && END_HEADING.test(l));
  return i >= 0 ? i : lines.length;
}
