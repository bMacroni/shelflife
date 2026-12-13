// Split an ingredient line into quantity, unit, name and note.
// The original line is always kept next to the parsed fields, so a bad parse never loses anything.

import { canonicalUnit } from "./units";
import { normalizeName } from "./normalize";

export type ParsedIngredient = {
  original_text: string;
  quantity: number | null;
  unit: string | null;
  name: string; // what to buy, as written ("shredded cheddar")
  normalized_name: string; // matching key ("shredded cheddar")
  note: string | null; // "divided", "15 oz", "to taste"
};

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": " 1/2", "⅓": " 1/3", "⅔": " 2/3", "¼": " 1/4", "¾": " 3/4",
  "⅕": " 1/5", "⅖": " 2/5", "⅗": " 3/5", "⅘": " 4/5", "⅙": " 1/6", "⅚": " 5/6",
  "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8",
};

const NOTE_PHRASES = [
  "to taste", "for serving", "for garnish", "as needed", "or to taste", "optional", "divided",
  "at room temperature", "room temperature", "plus more",
];

// Prep words at the start of the name that belong in the note, not the item.
const LEADING_PREP = new Set([
  "chopped", "diced", "minced", "sliced", "cubed", "crushed", "finely", "roughly",
  "thinly", "freshly", "fresh", "softened", "melted", "peeled", "large", "small", "medium",
]);

function parseNumber(token: string): number | null {
  if (/^\d+\/\d+$/.test(token)) {
    const [a, b] = token.split("/").map(Number);
    return b ? a / b : null;
  }
  if (/^\d*\.?\d+$/.test(token)) return Number(token);
  return null;
}

/** Reads a leading quantity like "1", "1 1/2", "1.5", "2-3", "2 to 3". Returns the larger end of a range. */
function readQuantity(text: string): { quantity: number | null; rest: string } {
  const m = text.match(
    /^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+)(?:\s*(?:-|–|to)\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+))?\s*/,
  );
  if (!m) return { quantity: null, rest: text };
  const toNumber = (s: string) =>
    s.split(/\s+/).map(parseNumber).reduce<number>((acc, n) => acc + (n ?? 0), 0);
  const first = toNumber(m[1]);
  const second = m[2] ? toNumber(m[2]) : null;
  return { quantity: second ?? first, rest: text.slice(m[0].length) };
}

function readUnit(text: string): { unit: string | null; rest: string } {
  // Try two-word units first ("fl oz", "fluid ounces").
  const m = text.match(/^([A-Za-z.]+)(?:\s+([A-Za-z.]+))?/);
  if (!m) return { unit: null, rest: text };
  if (m[2]) {
    const two = canonicalUnit(`${m[1]} ${m[2]}`);
    if (two) return { unit: two, rest: text.slice(m[0].length).trimStart() };
  }
  const word = m[1].replace(/\.$/, "");
  const one = canonicalUnit(word);
  if (one) return { unit: one, rest: text.slice(m[1].length).trimStart() };
  return { unit: null, rest: text };
}

export function parseIngredientLine(line: string): ParsedIngredient {
  const original_text = line.trim();
  let text = original_text
    .replace(/^[-•*▢☐\s]+/, "")
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (c) => UNICODE_FRACTIONS[c] ?? c)
    .replace(/(\d)-(\d+\/\d+)/g, "$1 $2") // 1-1/2 -> 1 1/2
    .replace(/\s+/g, " ")
    .trim();

  const notes: string[] = [];

  const q = readQuantity(text);
  let quantity = q.quantity;
  text = q.rest;

  // "1 (15 oz) can black beans": the size goes to the note.
  const paren = text.match(/^\(([^)]*)\)\s*/);
  if (paren) {
    notes.push(paren[1].trim());
    text = text.slice(paren[0].length);
  }

  const u = readUnit(text);
  let unit = u.unit;
  text = u.rest.replace(/^of\s+/i, "");

  // Everything after the first comma is a note ("onion, diced").
  const comma = text.indexOf(",");
  if (comma >= 0) {
    notes.push(text.slice(comma + 1).trim());
    text = text.slice(0, comma);
  }

  // Remaining parentheticals are notes too.
  text = text.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    notes.push(inner.trim());
    return " ";
  });

  // Trailing phrases like "to taste".
  for (const phrase of NOTE_PHRASES) {
    const re = new RegExp(`\\s*\\b${phrase}\\b\\s*$`, "i");
    if (re.test(text)) {
      notes.push(phrase);
      text = text.replace(re, "");
    }
  }

  // Leading prep words ("finely chopped parsley") move to the note.
  const words = text.trim().split(/\s+/);
  const prep: string[] = [];
  while (words.length > 1 && LEADING_PREP.has(words[0].toLowerCase())) prep.push(words.shift()!);
  if (prep.length) notes.unshift(prep.join(" "));

  const name = words.join(" ").replace(/\s+/g, " ").trim() || original_text;
  if (quantity !== null && unit === null) unit = "each";
  if (quantity === null) unit = null;

  const note = notes.filter(Boolean).join(", ") || null;
  return { original_text, quantity, unit, name, normalized_name: normalizeName(name), note };
}
