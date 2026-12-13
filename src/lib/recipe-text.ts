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

const INGREDIENTS_HEADING = /^(ingredients?|what you( wi)?ll need|you( wi)?ll need)\b[^a-z]*$/i;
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
  /^see how we calculate recipe costs/i,
  /^(advertisement|ads?|sponsored|report this ad|skip ad|close ad|close|play video|watch now|video player is loading\.?)$/i,
  /^(skip to (main )?content|home|recipes|about|shop|subscribe|newsletter|log ?in|sign ?in)$/i,
  /^(add|save) to (google |my )?(favorites?|favourites?|collections?|recipe box|meal plan)$/i, // "Add to Google favorite"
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

/** Steps back to editable lines, with "Section:" lines where a group starts, so stepsFromLines reads them back. */
export function stepsToLines(steps: { section: string | null; text: string }[]): string[] {
  const lines: string[] = [];
  let section: string | null = null;
  for (const step of steps) {
    if (step.section && step.section !== section) lines.push(`${step.section}:`);
    section = step.section;
    lines.push(step.text);
  }
  return lines;
}

export function parseRecipeText(text: string, link = ""): PastedRecipe {
  const lines = splitLines(text);

  // A full-page copy can have more than one "Ingredients" heading (the article and the recipe card).
  // Use the one with the most lines that start with an amount under it.
  const ingIdx = bestIngredientsHeading(lines);
  const stepIdx =
    ingIdx >= 0 ? lines.findIndex((l, i) => i > ingIdx && isStepsHeading(l)) : lines.findIndex((l) => isStepsHeading(l));

  const title = findTitle(lines, ingIdx >= 0 ? ingIdx : stepIdx >= 0 ? stepIdx : lines.length, link);
  // Read servings from the lines closest to the ingredients (the recipe card), not the story above it.
  const servings = findServings((ingIdx >= 0 ? lines.slice(0, ingIdx + 1) : lines).slice().reverse());

  let ingredientLines: string[];
  let stepLines: string[];

  if (ingIdx >= 0) {
    // Stop at the steps, or sooner at a section like Equipment or Notes.
    const ingEnd = Math.min(stepIdx > ingIdx ? stepIdx : lines.length, endOf(lines, ingIdx + 1));
    ingredientLines = lines.slice(ingIdx + 1, ingEnd);
    stepLines = stepIdx > ingIdx ? lines.slice(stepIdx + 1, endOf(lines, stepIdx + 1)) : [];
  } else {
    // No headings: lines that start with an amount are ingredients, longer sentences after them are steps.
    const body = lines.filter((l) => l !== title && !isJunk(l));
    const firstStep = body.findIndex((l) => !LEADING_QUANTITY.test(l) && l.length > 60);
    ingredientLines = (firstStep >= 0 ? body.slice(0, firstStep) : body).filter((l) => LEADING_QUANTITY.test(l));
    stepLines = firstStep >= 0 ? body.slice(firstStep, endOf(body, firstStep)) : [];
    if (stepIdx >= 0) stepLines = lines.slice(stepIdx + 1, endOf(lines, stepIdx + 1));
  }

  const usable = ingredientLines.filter((l) => !isJunk(l));
  const ingredients = usable.filter((l, i) => !isGroupLabel(l, usable[i + 1]));

  return { title, servings, ingredients, steps: stepsFromLines(stepLines) };
}

/**
 * Break pasted text into clean lines. Phones often run list items together,
 * so also split at checkboxes and bullets in the middle of a line, and between
 * numbered steps that landed on one line ("...boil. 2. Make the sauce...").
 */
export function splitLines(text: string): string[] {
  return text
    .replace(/\u00a0/g, " ")
    .split(/\r?\n|\s*[▢☐□]\s*|\s+[•●]\s+/)
    .flatMap((l) => l.split(/(?<=[.!?)])\s+(?=(?:step\s*)?\d{1,2}\s*[.)]\s+[A-Za-z])/i))
    .map(clean)
    .filter(Boolean);
}

// Words a recipe card puts next to its headings ("Ingredients US Customary Metric 1x 2x 3x").
function headingText(line: string): string {
  return line
    .replace(/\b(us customary|metric|imperial|cook mode)\b/gi, " ")
    .replace(/\b\d+(\.\d+)?\s*x\b/gi, " ")
    .replace(/[^a-z ]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isIngredientsHeading(line: string): boolean {
  return line.length <= 60 && INGREDIENTS_HEADING.test(headingText(line));
}

function isStepsHeading(line: string): boolean {
  return line.length <= 60 && STEPS_HEADING.test(headingText(line));
}

function bestIngredientsHeading(lines: string[]): number {
  let best = -1;
  let bestScore = -1;
  lines.forEach((line, i) => {
    if (!isIngredientsHeading(line)) return;
    let score = 0;
    for (let j = i + 1; j < lines.length && j <= i + 40; j++) {
      if (isStepsHeading(lines[j]) || isIngredientsHeading(lines[j]) || END_HEADING.test(lines[j])) break;
      if (LEADING_QUANTITY.test(lines[j])) score++;
    }
    if (score >= bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

// Lines a recipe card shows right under its title.
const CARD_MARKER = /^((print|pin|save)( recipe)?|\$\d.*\b(recipe|serving)\b.*|\d+(\.\d+)? from \d+ (votes?|reviews?|ratings?)|(prep|cook|total|active) time\b.*|(servings?|serves|yield|author|course|cuisine|keyword|calories)\b.*)$/i;

function couldBeTitle(line: string): boolean {
  return (
    line.length >= 3 &&
    line.length <= 100 &&
    !isJunk(line) &&
    !isIngredientsHeading(line) &&
    !isStepsHeading(line) &&
    !findServingsLine(line) &&
    !END_HEADING.test(line) &&
    !/^[a-z]/.test(line) && // starts mid-sentence
    !/[.!?:,]$/.test(line) &&
    !LEADING_QUANTITY.test(line)
  );
}

/** "https://site.com/garlic-noodles-with-beef/" -> ["garlic", "noodles", "with", "beef"]. */
export function slugWords(link: string): string[] {
  let path: string;
  try {
    path = new URL(link).pathname;
  } catch {
    return [];
  }
  const last = path.split("/").filter(Boolean).pop() ?? "";
  return last
    .replace(/\.[a-z]+$/i, "")
    .split(/[-_]+/)
    .filter((w) => w && !/^\d+$/.test(w) && w !== "recipe")
    .map((w) => w.toLowerCase());
}

const SMALL_WORDS = new Set(["a", "an", "and", "or", "the", "with", "of", "in", "on", "for", "to"]);

/** A readable title from the link, used when the pasted text has no clear title. */
export function titleFromLink(link: string): string {
  return slugWords(link)
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

function words(line: string): string[] {
  return line.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
}

/**
 * The title, from the lines before the ingredients. Tries, in order:
 * a line that matches the link's words; a name near the top of the recipe card
 * that also shows up elsewhere (the article heading); the line just above the
 * card's Print/rating/servings lines; any name that shows up twice; a title made
 * from the link; the first likely line.
 */
function findTitle(lines: string[], before: number, link: string): string {
  const head = lines.slice(0, before);

  const slug = slugWords(link);
  if (slug.length >= 2) {
    const match = head.find((l) => {
      const w = words(l);
      return couldBeTitle(l) && slug.every((s) => w.includes(s)) && w.length <= slug.length + 3;
    });
    if (match) return match;
  }

  const seen = new Map<string, number>();
  for (const l of lines) seen.set(l.toLowerCase(), (seen.get(l.toLowerCase()) ?? 0) + 1);
  const repeats = (l: string) => (seen.get(l.toLowerCase()) ?? 0) >= 2;

  let marker = -1;
  for (let i = head.length - 1; i >= 0; i--) {
    if (CARD_MARKER.test(head[i])) marker = i;
    else if (marker >= 0 && marker - i > 3) break;
  }
  if (marker >= 0) {
    const near = head.slice(Math.max(0, marker - 4), marker).filter(couldBeTitle);
    const repeated = near.find(repeats);
    if (repeated) return repeated;
    if (near.length) return near[near.length - 1];
  }

  const repeated = head.find((l) => couldBeTitle(l) && l.split(" ").length >= 3 && repeats(l));
  if (repeated) return repeated;

  return titleFromLink(link) || head.find(couldBeTitle) || lines.find(couldBeTitle) || "";
}

function findServingsLine(line: string): boolean {
  return /^(servings?|serves|yield|makes)\b/i.test(line);
}

function endOf(lines: string[], from: number): number {
  const i = lines.findIndex((l, idx) => idx >= from && END_HEADING.test(l));
  return i >= 0 ? i : lines.length;
}

/**
 * A plain-words warning when a paste looks like only part of a recipe,
 * which happens when a phone's text selection misses the top of the page.
 */
export function pasteWarning(text: string, recipe: PastedRecipe): string | null {
  const first = text.trim().charAt(0);
  const startsMidSentence = /[a-z]/.test(first);
  if (recipe.ingredients.length === 0 && startsMidSentence) {
    return "This looks like only the end of the recipe (it starts partway through a sentence), so there are no ingredients or title. Go back and copy the whole recipe, or fill them in below.";
  }
  if (recipe.ingredients.length === 0) {
    return "No ingredients were found in the paste. Go back and copy the whole recipe, or type them in below.";
  }
  if (!recipe.title) return "No title was found. Type one in below.";
  return null;
}
