// Units: one canonical set, plus conversion within volume or within weight only.

export type Dimension = "volume" | "weight" | "count";

type UnitInfo = { dimension: Dimension; toBase: number; plural: boolean };

// Base for volume is ml, for weight is g. Count units never convert.
export const UNITS: Record<string, UnitInfo> = {
  each: { dimension: "count", toBase: 1, plural: false },
  cup: { dimension: "volume", toBase: 236.588, plural: true },
  tbsp: { dimension: "volume", toBase: 14.7868, plural: false },
  tsp: { dimension: "volume", toBase: 4.92892, plural: false },
  "fl oz": { dimension: "volume", toBase: 29.5735, plural: false },
  ml: { dimension: "volume", toBase: 1, plural: false },
  l: { dimension: "volume", toBase: 1000, plural: false },
  oz: { dimension: "weight", toBase: 28.3495, plural: false },
  lb: { dimension: "weight", toBase: 453.592, plural: false },
  g: { dimension: "weight", toBase: 1, plural: false },
  kg: { dimension: "weight", toBase: 1000, plural: false },
  clove: { dimension: "count", toBase: 1, plural: true },
  can: { dimension: "count", toBase: 1, plural: true },
  package: { dimension: "count", toBase: 1, plural: true },
  // Common shopping units outside the design's core set. They only combine with themselves.
  bunch: { dimension: "count", toBase: 1, plural: true },
  head: { dimension: "count", toBase: 1, plural: true },
  stick: { dimension: "count", toBase: 1, plural: true },
  jar: { dimension: "count", toBase: 1, plural: true },
  bag: { dimension: "count", toBase: 1, plural: true },
  box: { dimension: "count", toBase: 1, plural: true },
  bottle: { dimension: "count", toBase: 1, plural: true },
  slice: { dimension: "count", toBase: 1, plural: true },
  sprig: { dimension: "count", toBase: 1, plural: true },
  pinch: { dimension: "count", toBase: 1, plural: true },
  dash: { dimension: "count", toBase: 1, plural: true },
};

// Words people write -> canonical unit. Matched case-insensitively, except "T" and "t".
export const UNIT_ALIASES: Record<string, string> = {
  cup: "cup", cups: "cup", c: "cup",
  tablespoon: "tbsp", tablespoons: "tbsp", tbsp: "tbsp", tbsps: "tbsp", tbs: "tbsp", tbl: "tbsp",
  teaspoon: "tsp", teaspoons: "tsp", tsp: "tsp", tsps: "tsp",
  "fluid ounce": "fl oz", "fluid ounces": "fl oz", "fl oz": "fl oz", "fl. oz": "fl oz", "fl. oz.": "fl oz", "fl.oz": "fl oz",
  ounce: "oz", ounces: "oz", oz: "oz",
  pound: "lb", pounds: "lb", lb: "lb", lbs: "lb",
  gram: "g", grams: "g", g: "g", gr: "g",
  kilogram: "kg", kilograms: "kg", kg: "kg",
  milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml", ml: "ml",
  liter: "l", liters: "l", litre: "l", litres: "l", l: "l",
  clove: "clove", cloves: "clove",
  can: "can", cans: "can",
  package: "package", packages: "package", pkg: "package", pkgs: "package", packet: "package", packets: "package",
  bunch: "bunch", bunches: "bunch",
  head: "head", heads: "head",
  stick: "stick", sticks: "stick",
  jar: "jar", jars: "jar",
  bag: "bag", bags: "bag",
  box: "box", boxes: "box",
  bottle: "bottle", bottles: "bottle",
  slice: "slice", slices: "slice",
  sprig: "sprig", sprigs: "sprig",
  pinch: "pinch", pinches: "pinch",
  dash: "dash", dashes: "dash",
  each: "each", whole: "each",
};

export function canonicalUnit(word: string): string | null {
  if (word === "T") return "tbsp";
  if (word === "t") return "tsp";
  const key = word.toLowerCase().replace(/\s+/g, " ").trim();
  return UNIT_ALIASES[key] ?? null;
}

export type Amount = { quantity: number | null; unit: string | null };

/**
 * Add up amounts of the same item.
 * - Same unit: summed.
 * - Volume with volume, weight with weight: converted to the largest unit used, then summed.
 * - Units that don't convert: kept side by side ("2 cloves, 1 tbsp").
 * - Amounts with no quantity are dropped when any real amount exists ("salt" + "1 tsp salt" = 1 tsp).
 */
export function combineAmounts(amounts: Amount[]): Amount[] {
  const withQty = amounts.filter((a) => a.quantity !== null && a.quantity > 0);
  if (withQty.length === 0) return [];

  const groups = new Map<string, Amount[]>();
  for (const a of withQty) {
    const unit = a.unit && UNITS[a.unit] ? a.unit : a.unit ?? "each";
    const info = UNITS[unit];
    const key = info && info.dimension !== "count" ? info.dimension : `count:${unit}`;
    groups.set(key, [...(groups.get(key) ?? []), { quantity: a.quantity, unit }]);
  }

  const result: Amount[] = [];
  for (const [key, list] of groups) {
    if (key.startsWith("count:")) {
      result.push({ quantity: sum(list.map((a) => a.quantity ?? 0)), unit: list[0].unit });
      continue;
    }
    // Convert to the largest unit that appears in this group.
    const largest = list
      .map((a) => a.unit as string)
      .reduce((best, u) => (UNITS[u].toBase > UNITS[best].toBase ? u : best));
    const total = sum(list.map((a) => (a.quantity ?? 0) * UNITS[a.unit as string].toBase));
    result.push({ quantity: round(total / UNITS[largest].toBase), unit: largest });
  }
  return result;
}

function sum(xs: number[]): number {
  return round(xs.reduce((a, b) => a + b, 0));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

const FRACTIONS: [number, string][] = [
  [0.125, "⅛"], [0.25, "¼"], [0.333, "⅓"], [0.5, "½"], [0.667, "⅔"], [0.75, "¾"],
];

export function formatNumber(n: number): string {
  const whole = Math.floor(n);
  const rest = n - whole;
  if (rest < 0.04) return String(whole);
  if (rest > 0.96) return String(whole + 1);
  const match = FRACTIONS.find(([v]) => Math.abs(v - rest) < 0.04);
  if (match) return whole > 0 ? `${whole}${match[1]}` : match[1];
  return String(round(n));
}

export function formatAmount(a: Amount): string {
  if (a.quantity === null) return "";
  const num = formatNumber(a.quantity);
  if (!a.unit || a.unit === "each") return num;
  const info = UNITS[a.unit];
  const plural = info?.plural && a.quantity > 1;
  const unit = plural ? (a.unit === "box" || a.unit === "bunch" || a.unit === "pinch" || a.unit === "dash" ? `${a.unit}es` : `${a.unit}s`) : a.unit;
  return `${num} ${unit}`;
}

/** "2 cups, 1 tbsp" or "" when there is no amount. */
export function formatAmounts(amounts: Amount[]): string {
  return amounts.map(formatAmount).filter(Boolean).join(", ");
}
