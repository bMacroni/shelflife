import { describe, expect, it } from "vitest";
import { parseIngredientLine } from "@/lib/ingredient-parser";

describe("parseIngredientLine", () => {
  it("splits quantity, unit, name and note", () => {
    const p = parseIngredientLine("2 cups shredded cheddar, divided");
    expect(p).toMatchObject({ quantity: 2, unit: "cup", name: "shredded cheddar", note: "divided" });
    expect(p.original_text).toBe("2 cups shredded cheddar, divided");
  });
  it("reads mixed numbers and unicode fractions", () => {
    expect(parseIngredientLine("1 1/2 tsp salt")).toMatchObject({ quantity: 1.5, unit: "tsp", name: "salt" });
    expect(parseIngredientLine("1½ cups milk")).toMatchObject({ quantity: 1.5, unit: "cup" });
    expect(parseIngredientLine("¼ cup olive oil")).toMatchObject({ quantity: 0.25, unit: "cup", name: "olive oil" });
  });
  it("counts items with no unit as each", () => {
    expect(parseIngredientLine("2 large onions, diced")).toMatchObject({
      quantity: 2,
      unit: "each",
      normalized_name: "onion",
      note: "large, diced",
    });
  });
  it("puts a can size in the note", () => {
    expect(parseIngredientLine("1 (15 oz) can black beans, drained")).toMatchObject({
      quantity: 1,
      unit: "can",
      name: "black beans",
      normalized_name: "black bean",
      note: "15 oz, drained",
    });
  });
  it("handles no quantity", () => {
    expect(parseIngredientLine("salt and pepper to taste")).toMatchObject({
      quantity: null,
      unit: null,
      name: "salt and pepper",
      note: "to taste",
    });
  });
  it("uses the top of a range", () => {
    expect(parseIngredientLine("2-3 cloves garlic, minced")).toMatchObject({ quantity: 3, unit: "clove", name: "garlic" });
  });
  it("reads two-word units", () => {
    expect(parseIngredientLine("8 fl oz milk")).toMatchObject({ quantity: 8, unit: "fl oz", name: "milk" });
  });
  it("matches minced garlic and garlic cloves to one item", () => {
    expect(parseIngredientLine("1 tbsp minced garlic").normalized_name).toBe("garlic");
    expect(parseIngredientLine("4 cloves garlic").normalized_name).toBe("garlic");
  });
});
