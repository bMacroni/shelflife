// Read a recipe out of a web page's HTML.
// Order: schema.org Recipe JSON-LD, then microdata. AI fallback lives in ai.ts.

export type RecipeStep = { section: string | null; text: string };

export type ExtractedRecipe = {
  title: string;
  image_url: string | null;
  servings: number | null;
  prep_min: number | null;
  cook_min: number | null;
  ingredients: string[];
  steps: RecipeStep[];
};

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾",
  deg: "°", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z0-9]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

export function cleanText(s: unknown): string {
  if (typeof s !== "string") return "";
  return decodeEntities(decodeEntities(s.replace(/<[^>]+>/g, " ")))
    .replace(/\s+/g, " ")
    .trim();
}

/** ISO 8601 duration like PT1H30M -> 90 minutes. */
export function durationToMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const m = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!m) return null;
  const [, d, h, min] = m;
  const total = Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(min ?? 0);
  return total > 0 ? total : null;
}

function parseServings(value: unknown): number | null {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === "number") return first > 0 ? Math.round(first) : null;
  if (typeof first === "string") {
    const m = first.match(/\d+/);
    return m ? Number(m[0]) : null;
  }
  return null;
}

function parseImage(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return parseImage(value[0]);
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    return typeof v.url === "string" ? v.url : typeof v["@id"] === "string" ? (v["@id"] as string) : null;
  }
  return null;
}

function hasType(node: Record<string, unknown>, type: string): boolean {
  const t = node["@type"];
  return t === type || (Array.isArray(t) && t.includes(type));
}

function parseSteps(value: unknown, section: string | null = null): RecipeStep[] {
  if (!value) return [];
  if (typeof value === "string") {
    return value
      .split(/\n+|(?<=\.)\s{2,}/)
      .map(cleanText)
      .filter(Boolean)
      .map((text) => ({ section, text }));
  }
  if (Array.isArray(value)) return value.flatMap((v) => parseSteps(v, section));
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    if (hasType(v, "HowToSection")) {
      return parseSteps(v.itemListElement, cleanText(v.name) || section);
    }
    const text = cleanText(v.text) || cleanText(v.name);
    if (text) return [{ section, text }];
    if (v.itemListElement) return parseSteps(v.itemListElement, section);
  }
  return [];
}

function findRecipeNode(node: unknown, depth = 0): Record<string, unknown> | null {
  if (!node || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const found = findRecipeNode(n, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  const obj = node as Record<string, unknown>;
  if (hasType(obj, "Recipe")) return obj;
  for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
    const found = findRecipeNode(obj[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function fromJsonLdNode(r: Record<string, unknown>): ExtractedRecipe | null {
  const rawIngredients = (r.recipeIngredient ?? r.ingredients) as unknown;
  const ingredients = (Array.isArray(rawIngredients) ? rawIngredients : rawIngredients ? [rawIngredients] : [])
    .map(cleanText)
    .filter(Boolean);
  const title = cleanText(r.name);
  if (!title && ingredients.length === 0) return null;
  return {
    title: title || "Untitled recipe",
    image_url: parseImage(r.image),
    servings: parseServings(r.recipeYield),
    prep_min: durationToMinutes(r.prepTime),
    cook_min: durationToMinutes(r.cookTime) ?? durationToMinutes(r.totalTime),
    ingredients,
    steps: parseSteps(r.recipeInstructions),
  };
}

export function extractJsonLd(html: string): ExtractedRecipe | null {
  const blocks = html.matchAll(
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const block of blocks) {
    const raw = block[1].replace(/^\s*<!\[CDATA\[/, "").replace(/\]\]>\s*$/, "").trim();
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      try {
        // Some sites leave raw line breaks inside strings.
        data = JSON.parse(raw.replace(/[\r\n\t]+/g, " "));
      } catch {
        continue;
      }
    }
    const node = findRecipeNode(data);
    if (node) {
      const recipe = fromJsonLdNode(node);
      if (recipe && recipe.ingredients.length > 0) return recipe;
    }
  }
  return null;
}

/** Older sites mark recipes up with itemprop attributes instead of JSON-LD. */
export function extractMicrodata(html: string): ExtractedRecipe | null {
  if (!/itemtype\s*=\s*["'][^"']*schema\.org\/Recipe["']/i.test(html)) return null;
  const props = (name: string) =>
    [...html.matchAll(new RegExp(`<([a-z0-9]+)[^>]*itemprop\\s*=\\s*["']${name}["'][^>]*>([\\s\\S]*?)</\\1>`, "gi"))]
      .map((m) => {
        const content = m[0].match(/content\s*=\s*["']([^"']*)["']/i);
        return cleanText(content ? content[1] : m[2]);
      })
      .filter(Boolean);
  const metaProp = (name: string) => {
    const m = html.match(new RegExp(`itemprop\\s*=\\s*["']${name}["'][^>]*content\\s*=\\s*["']([^"']*)["']`, "i"));
    return m ? m[1] : null;
  };
  const ingredients = [...props("recipeIngredient"), ...props("ingredients")];
  if (ingredients.length === 0) return null;
  const image = html.match(/itemprop\s*=\s*["']image["'][^>]*(?:src|content)\s*=\s*["']([^"']+)["']/i);
  return {
    title: props("name")[0] ?? "Untitled recipe",
    image_url: image ? image[1] : null,
    servings: parseServings(props("recipeYield")[0] ?? metaProp("recipeYield")),
    prep_min: durationToMinutes(metaProp("prepTime")),
    cook_min: durationToMinutes(metaProp("cookTime")) ?? durationToMinutes(metaProp("totalTime")),
    ingredients,
    steps: props("recipeInstructions").map((text) => ({ section: null, text })),
  };
}

/** The page title, for when we can only save the link. */
export function extractTitle(html: string): string | null {
  const og = html.match(/<meta[^>]*property\s*=\s*["']og:title["'][^>]*content\s*=\s*["']([^"']*)["']/i)
    ?? html.match(/<meta[^>]*content\s*=\s*["']([^"']*)["'][^>]*property\s*=\s*["']og:title["']/i);
  if (og) return cleanText(og[1]) || null;
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return title ? cleanText(title[1]) || null : null;
}

export function extractImage(html: string): string | null {
  const og = html.match(/<meta[^>]*property\s*=\s*["']og:image["'][^>]*content\s*=\s*["']([^"']*)["']/i);
  return og ? og[1] : null;
}

/** The readable text of a page, for the AI fallback. */
export function pageText(html: string, maxChars = 15000): string {
  return cleanText(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|p|li|h[1-6]|div)[^>]*>/gi, "\n"),
  ).slice(0, maxChars);
}
