import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { parseRecipeText, pasteWarning, stepsFromLines, stepsToLines, titleFromLink } from "@/lib/recipe-text";
import { parseIngredientLine } from "@/lib/ingredient-parser";

// What you get when you copy a Budget Bytes recipe card on a phone and paste it.
const budgetBytes = `Garlic Noodles with Beef and Broccoli
These garlic noodles are loaded with savory flavor, tender beef, and crisp broccoli.
$8.53 recipe / $2.13 serving
Print Recipe
Pin Recipe
4.84 from 25 votes
Prep Time 15 minutes
Cook Time 15 minutes
Total Time 30 minutes
Servings 4
Author Beth Moncel
Ingredients
US Customary Metric
1x 2x 3x
Sauce
▢ 4 Tbsp oyster sauce ($0.40)
▢ 2 Tbsp soy sauce ($0.12)
▢ 1 Tbsp brown sugar ($0.04)
▢ 2 pinches crushed red pepper flakes ($0.05)
Stir Fry
▢ 8 oz. spaghetti ($0.50)
▢ 3 Tbsp butter, divided ($0.30)
▢ 1 lb. flank steak ($6.49)
▢ 6 cloves garlic, minced ($0.48)
▢ 1 lb. broccoli florets ($1.75)
▢ 4 green onions ($0.20)
Instructions
Bring a large pot of water to a boil for the pasta.
Make the sauce by stirring together the oyster sauce, soy sauce, brown sugar, and red pepper flakes.
Slice the flank steak thinly against the grain.
Cook the pasta until al dente, then drain.
Melt 1 Tbsp butter in a large skillet and sear the beef until browned. Remove the beef.
Add the remaining butter and the garlic, then the broccoli, and cook until bright green.
Add the pasta, beef, and sauce back to the skillet and toss to coat. Top with sliced green onions.
Notes
See how we calculate recipe costs here.
Nutrition
Serving: 1Serving Calories: 520kcal`;

describe("parseRecipeText", () => {
  const recipe = parseRecipeText(budgetBytes);

  it("finds the title and servings", () => {
    expect(recipe.title).toBe("Garlic Noodles with Beef and Broccoli");
    expect(recipe.servings).toBe(4);
  });

  it("reads every ingredient, without the checkboxes, group labels or unit buttons", () => {
    expect(recipe.ingredients).toEqual([
      "4 Tbsp oyster sauce ($0.40)",
      "2 Tbsp soy sauce ($0.12)",
      "1 Tbsp brown sugar ($0.04)",
      "2 pinches crushed red pepper flakes ($0.05)",
      "8 oz. spaghetti ($0.50)",
      "3 Tbsp butter, divided ($0.30)",
      "1 lb. flank steak ($6.49)",
      "6 cloves garlic, minced ($0.48)",
      "1 lb. broccoli florets ($1.75)",
      "4 green onions ($0.20)",
    ]);
  });

  it("reads the steps and stops at Notes", () => {
    expect(recipe.steps).toHaveLength(7);
    expect(recipe.steps[0].text).toBe("Bring a large pot of water to a boil for the pasta.");
    expect(recipe.steps[6].text).toMatch(/^Add the pasta, beef, and sauce/);
    expect(recipe.steps.some((s) => /calculate recipe costs|Calories/.test(s.text))).toBe(false);
  });

  it("gives lines the ingredient parser understands", () => {
    const oyster = parseIngredientLine(recipe.ingredients[0]);
    expect(oyster.quantity).toBe(4);
    expect(oyster.unit).toBe("tbsp");
    expect(oyster.name).toBe("oyster sauce");
  });

  it("handles numbered steps and a colon heading style", () => {
    const r = parseRecipeText(`Easy Pancakes
Serves: 6
Ingredients:
- 1 1/2 cups flour
- 2 eggs
- 1 cup milk
Directions:
1. Whisk everything together.
2) Cook on a hot griddle.
Step 3: Serve warm.`);
    expect(r.title).toBe("Easy Pancakes");
    expect(r.servings).toBe(6);
    expect(r.ingredients).toEqual(["1 1/2 cups flour", "2 eggs", "1 cup milk"]);
    expect(r.steps.map((s) => s.text)).toEqual(["Whisk everything together.", "Cook on a hot griddle.", "Serve warm."]);
  });

  it("makes a best guess when there are no headings", () => {
    const r = parseRecipeText(`Quick Salsa
4 tomatoes, chopped
1/2 onion, diced
juice of 1 lime
Stir everything together in a bowl and season with salt to taste before serving.`);
    expect(r.title).toBe("Quick Salsa");
    expect(r.ingredients).toEqual(["4 tomatoes, chopped", "1/2 onion, diced", "juice of 1 lime"]);
    expect(r.steps).toHaveLength(1);
  });

  it("returns empty lists for empty text", () => {
    expect(parseRecipeText("  \n ")).toEqual({ title: "", servings: null, ingredients: [], steps: [] });
  });
});

describe("stepsFromLines", () => {
  it("keeps a group label as the section for the steps under it", () => {
    expect(stepsFromLines(["For the sauce:", "Stir it.", "Assemble:", "Toss it."])).toEqual([
      { section: "For the sauce", text: "Stir it." },
      { section: "Assemble", text: "Toss it." },
    ]);
  });

  it("does not strip an amount that starts a step", () => {
    expect(stepsFromLines(["2 cups of the water go into the pot."])[0].text).toBe("2 cups of the water go into the pot.");
  });
});

describe("pastes from a phone", () => {
  it("splits ingredients and numbered steps that a phone ran together on one line", () => {
    const r = parseRecipeText(`Garlic Noodles with Beef and Broccoli
Servings 4
Ingredients US Customary Metric 1x 2x 3x
▢ 4 Tbsp oyster sauce ($0.40) ▢ 2 Tbsp soy sauce ($0.12) ▢ 4 green onions ($0.20)
Instructions
1. Bring a pot of water to a boil. 2. Make the sauce. 3. Toss it all together.`);
    expect(r.title).toBe("Garlic Noodles with Beef and Broccoli");
    expect(r.ingredients).toEqual(["4 Tbsp oyster sauce ($0.40)", "2 Tbsp soy sauce ($0.12)", "4 green onions ($0.20)"]);
    expect(r.steps.map((s) => s.text)).toEqual(["Bring a pot of water to a boil.", "Make the sauce.", "Toss it all together."]);
  });

  it("finds the recipe card in a whole-page copy with menus, ads and an article Ingredients heading", () => {
    const r = parseRecipeText(`Skip to content
Budget Bytes
Recipes
Garlic Noodles with Beef and Broccoli
Jump to Recipe
These noodles are a weeknight favorite.
Ingredients
The sauce is simple pantry staples, and the beef cooks fast.
Advertisement
Garlic Noodles with Beef and Broccoli
A quick stir fry with buttery garlic noodles.
Print Recipe
Pin Recipe
4.84 from 25 votes
Servings 4
Ingredients
▢ 4 Tbsp oyster sauce ($0.40)
Advertisement
▢ 8 oz. spaghetti ($0.50)
Instructions
1
Bring a large pot of water to a boil.
Report this ad
2
Cook the pasta until al dente.
Notes
Look for dark sesame oil.`);
    expect(r.title).toBe("Garlic Noodles with Beef and Broccoli");
    expect(r.servings).toBe(4);
    expect(r.ingredients).toEqual(["4 Tbsp oyster sauce ($0.40)", "8 oz. spaghetti ($0.50)"]);
    expect(r.steps.map((s) => s.text)).toEqual(["Bring a large pot of water to a boil.", "Cook the pasta until al dente."]);
  });

  // What Mr. Cornell's phone actually copied: only the end of the recipe.
  const tail = `frozen. The broccoli will continue to cook in the next steps, so it does not need to be completely heated through at this point.
Finally, add the cooked and drained pasta and the prepared sauce to the skillet with the beef and broccoli. Continue to cook and stir until everything is combined, coated in sauce, and heated through.
Slice the green onions and sprinkle over top just before serving, along with a pinch of crushed red pepper flakes, if desired.
See how we calculate recipe costs here.

Notes
*Toasted sesame oil does not always have the word “toasted” on the label.`;

  it("does not invent a title or ingredients from a partial paste", () => {
    const r = parseRecipeText(tail);
    expect(r.title).toBe("");
    expect(r.ingredients).toEqual([]);
    expect(r.steps).toHaveLength(3); // stops at Notes
  });

  it("says plainly when a paste looks like only the end of a recipe", () => {
    expect(pasteWarning(tail, parseRecipeText(tail))).toMatch(/only the end of the recipe/);
    expect(pasteWarning(budgetBytes, parseRecipeText(budgetBytes))).toBeNull();
  });
});

describe("a whole blog page pasted with Select all", () => {
  // Menus, the story, an article "Ingredients" section, step-by-step photo captions,
  // ads, the recipe card, then comments.
  const page = readFileSync(join(__dirname, "fixtures/budget-bytes-whole-page.txt"), "utf8");
  const r = parseRecipeText(page);

  it("takes the title and servings from the recipe card, not the story", () => {
    expect(r.title).toBe("Garlic Noodles with Beef and Broccoli");
    expect(r.servings).toBe(4);
  });

  it("keeps only the recipe card's ingredients, without the Equipment list", () => {
    expect(r.ingredients).toEqual([
      "4 Tbsp oyster sauce ($0.40)",
      "2 Tbsp soy sauce ($0.12)",
      "8 oz. spaghetti ($0.50)",
      "1 lb. flank steak ($6.49)",
    ]);
  });

  it("keeps only the recipe card's steps, not the photo captions, ads, notes or comments", () => {
    expect(r.steps.map((s) => s.text)).toEqual([
      "Bring a large pot of water to a boil for the pasta.",
      "Make the sauce by stirring together the oyster sauce and soy sauce.",
      "Sear the beef, then toss everything together.",
    ]);
  });

  it("shows no warning for a good whole-page paste", () => {
    expect(pasteWarning(page, r)).toBeNull();
  });
});

it("understands a What You'll Need heading", () => {
  const r = parseRecipeText(`Lemon Rice
What You'll Need
1 cup rice
1 lemon
Directions
Cook the rice and stir in the lemon.`);
  expect(r.ingredients).toEqual(["1 cup rice", "1 lemon"]);
  expect(r.steps).toHaveLength(1);
});

describe("finding the title in a whole-page paste", () => {
  const link = "https://www.budgetbytes.com/garlic-noodles-with-beef-and-broccoli/";
  // No Print or Pin lines, and a description without a full stop under the title.
  const page = `Budget Bytes
Recipes
Garlic Noodles with Beef and Broccoli
by Beth Moncel
Our favorite weeknight dinner lately
Step 1
Make the sauce.
Garlic Noodles with Beef and Broccoli
Savory garlic noodles with tender beef
Prep Time 15 minutes
Servings 4
Ingredients
▢ 4 Tbsp oyster sauce
Instructions
Make the sauce.`;

  it("uses the line that matches the recipe link", () => {
    expect(parseRecipeText(page, link).title).toBe("Garlic Noodles with Beef and Broccoli");
  });

  it("without a link, uses the name that appears both in the article and on the recipe card", () => {
    expect(parseRecipeText(page).title).toBe("Garlic Noodles with Beef and Broccoli");
  });

  it("falls back to a title made from the link", () => {
    const r = parseRecipeText(`Ingredients
1 cup rice
Instructions
Cook the rice.`, "https://example.com/recipes/easy-lemon-rice-recipe/");
    expect(r.title).toBe("Easy Lemon Rice");
  });

  it("makes readable titles from links", () => {
    expect(titleFromLink("https://www.budgetbytes.com/garlic-noodles-with-beef-and-broccoli/")).toBe(
      "Garlic Noodles with Beef and Broccoli",
    );
    expect(titleFromLink("not a link")).toBe("");
  });
});

describe("stepsToLines", () => {
  it("round-trips steps with sections through stepsFromLines", () => {
    const steps = [
      { section: "For the sauce", text: "Melt the butter." },
      { section: "For the sauce", text: "Whisk in the flour." },
      { section: "For the pasta", text: "Boil the water." },
    ];
    expect(stepsToLines(steps)).toEqual(["For the sauce:", "Melt the butter.", "Whisk in the flour.", "For the pasta:", "Boil the water."]);
    expect(stepsFromLines(stepsToLines(steps))).toEqual(steps);
  });

  it("leaves plain steps as they are", () => {
    const steps = [{ section: null, text: "Mix." }, { section: null, text: "Bake." }];
    expect(stepsFromLines(stepsToLines(steps))).toEqual(steps);
  });
});

describe("recipe card buttons", () => {
  it("drops favorite and collection buttons copied with a recipe", () => {
    const r = parseRecipeText("Garlic Noodles\nIngredients\nAdd to Google favorite\n8 oz spaghetti\n2 cloves garlic\nInstructions\n1. Boil the noodles.");
    expect(r.ingredients.join("\n")).not.toMatch(/google/i);
  });
});
