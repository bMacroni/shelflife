import { describe, expect, it } from "vitest";
import { durationToMinutes, extractJsonLd, extractMicrodata, extractTitle } from "@/lib/recipe-extract";

const graphPage = `<html><head><title>Chili | Blog</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[
 {"@type":"WebPage","name":"Chili"},
 {"@type":["Recipe"],"name":"Weeknight Chili &amp; Beans","image":[{"@type":"ImageObject","url":"https://example.com/chili.jpg"}],
  "recipeYield":["6","6 servings"],"prepTime":"PT15M","cookTime":"PT1H",
  "recipeIngredient":["1 lb ground beef","1 onion, diced","2 (15 oz) cans kidney beans"],
  "recipeInstructions":[{"@type":"HowToSection","name":"Cook","itemListElement":[
    {"@type":"HowToStep","text":"Brown the beef."},{"@type":"HowToStep","text":"Add the rest &amp; simmer."}]}]}
]}</script></head><body></body></html>`;


// Shaped like a WordPress site using Yoast and WP Recipe Maker (how Budget Bytes publishes recipes):
// a separate site block first, then an @graph where the Recipe sits beside the Article.
const wprmPage = `<html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Budget Bytes"}</script>
<script type="application/ld+json" class="yoast-schema-graph">{"@context":"https://schema.org","@graph":[
 {"@type":"Article","@id":"https://example.com/garlic-noodles/#article","headline":"Garlic Noodles","mainEntityOfPage":{"@id":"https://example.com/garlic-noodles/"}},
 {"@type":"WebPage","@id":"https://example.com/garlic-noodles/"},
 {"@type":"Recipe","name":"Garlic Noodles with Beef and Broccoli","recipeYield":["4","4 servings"],
  "prepTime":"PT10M","cookTime":"PT15M","totalTime":"PT25M",
  "recipeIngredient":["4 Tbsp oyster sauce (&#36;0.40)","1/2 lb. ground beef (&#36;2.65)","8 oz. spaghetti (&#36;0.55)"],
  "recipeInstructions":[{"@type":"HowToStep","text":"Make the sauce.","name":"Make the sauce."},{"@type":"HowToStep","text":"Boil the spaghetti."}],
  "mainEntityOfPage":"https://example.com/garlic-noodles/#article"}
]}</script></head><body></body></html>`;

describe("extractJsonLd", () => {
  it("reads a WP Recipe Maker recipe after other JSON-LD blocks", () => {
    const r = extractJsonLd(wprmPage)!;
    expect(r.title).toBe("Garlic Noodles with Beef and Broccoli");
    expect(r.servings).toBe(4);
    expect(r.ingredients).toEqual(["4 Tbsp oyster sauce ($0.40)", "1/2 lb. ground beef ($2.65)", "8 oz. spaghetti ($0.55)"]);
    expect(r.steps.map((s) => s.text)).toEqual(["Make the sauce.", "Boil the spaghetti."]);
  });

  it("finds a recipe inside @graph", () => {
    const r = extractJsonLd(graphPage)!;
    expect(r.title).toBe("Weeknight Chili & Beans");
    expect(r.image_url).toBe("https://example.com/chili.jpg");
    expect(r.servings).toBe(6);
    expect(r.prep_min).toBe(15);
    expect(r.cook_min).toBe(60);
    expect(r.ingredients).toHaveLength(3);
    expect(r.steps).toEqual([
      { section: "Cook", text: "Brown the beef." },
      { section: "Cook", text: "Add the rest & simmer." },
    ]);
  });
  it("reads a top-level array and plain-string instructions", () => {
    const html = `<script type="application/ld+json">[{"@type":"Recipe","name":"Toast","recipeIngredient":["1 slice bread"],
      "recipeInstructions":"Toast it.\\nButter it.","recipeYield":2}]</script>`;
    const r = extractJsonLd(html)!;
    expect(r.servings).toBe(2);
    expect(r.steps.map((s) => s.text)).toEqual(["Toast it.", "Butter it."]);
  });
  it("returns null when there is no recipe", () => {
    expect(extractJsonLd(`<script type="application/ld+json">{"@type":"Article"}</script>`)).toBeNull();
  });
});

describe("extractMicrodata", () => {
  it("reads itemprop markup", () => {
    const html = `<div itemscope itemtype="http://schema.org/Recipe"><h1 itemprop="name">Pancakes</h1>
      <li itemprop="recipeIngredient">2 cups flour</li><li itemprop="recipeIngredient">2 eggs</li>
      <span itemprop="recipeYield">4 servings</span><p itemprop="recipeInstructions">Mix and cook.</p></div>`;
    const r = extractMicrodata(html)!;
    expect(r.title).toBe("Pancakes");
    expect(r.ingredients).toEqual(["2 cups flour", "2 eggs"]);
    expect(r.servings).toBe(4);
  });
});

describe("helpers", () => {
  it("reads durations and titles", () => {
    expect(durationToMinutes("PT1H30M")).toBe(90);
    expect(durationToMinutes("nonsense")).toBeNull();
    expect(extractTitle(graphPage)).toBe("Chili | Blog");
    expect(extractTitle(`<meta property="og:title" content="Best Tacos">`)).toBe("Best Tacos");
  });
});
