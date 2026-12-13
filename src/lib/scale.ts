// Scale a recipe to more or fewer servings.
// The grocery list does its own scaling from parsed amounts (list-builder.ts); this is for reading a recipe.

import { formatNumber } from "./units";

const VULGAR: Record<string, number> = {
  "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5,
  "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8,
};
const V = "[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]";
// One amount: "1 1/2", "1-1/2", "1½", "1 ½", "1/2", "½", "1.5", "2"
const NUM = `(?:\\d+(?:\\s+|-)\\d+\\/\\d+|\\d+\\s*${V}|\\d+\\/\\d+|${V}|\\d*\\.?\\d+)`;
const LEADING = new RegExp(`^([-•*▢☐\\s]*)(${NUM})(?:(\\s*(?:-|–|to)\\s*)(${NUM}))?(?![\\d/])`);

function toNumber(token: string): number {
  let total = 0;
  for (const part of token.replace(/(\d)-(\d+\/)/, "$1 $2").replace(new RegExp(`(\\d)(${V})`), "$1 $2").split(/\s+/)) {
    if (VULGAR[part] !== undefined) total += VULGAR[part];
    else if (part.includes("/")) {
      const [a, b] = part.split("/").map(Number);
      if (b) total += a / b;
    } else total += Number(part) || 0;
  }
  return total;
}

/** "1 1/2 cups flour" scaled by 2 -> "3 cups flour". Lines with no leading amount ("salt to taste") stay as they are. */
export function scaleLine(line: string, factor: number): string {
  if (!(factor > 0) || factor === 1) return line;
  const m = line.match(LEADING);
  if (!m) return line;
  const [whole, prefix, first, joiner, second] = m;
  const scaled = (t: string) => formatNumber(toNumber(t) * factor);
  return prefix + scaled(first) + (second ? joiner + scaled(second) : "") + line.slice(whole.length);
}

/** How much to multiply a recipe by to make the planned servings. 1 when either number is missing. */
export function scaleFactor(planned: number | null | undefined, makes: number | null | undefined): number {
  return planned && makes && makes > 0 ? planned / makes : 1;
}
