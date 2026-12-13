import { describe, expect, it } from "vitest";
import { scaleFactor, scaleLine } from "@/lib/scale";

describe("scaleLine", () => {
  it("doubles whole numbers and fractions", () => {
    expect(scaleLine("2 cups flour", 2)).toBe("4 cups flour");
    expect(scaleLine("1 1/2 cups milk", 2)).toBe("3 cups milk");
    expect(scaleLine("½ tsp salt", 2)).toBe("1 tsp salt");
    expect(scaleLine("1½ cups rice", 2)).toBe("3 cups rice");
    expect(scaleLine("1-1/2 lb beef", 2)).toBe("3 lb beef");
    expect(scaleLine("0.5 cup oil", 3)).toBe("1½ cup oil");
  });

  it("halves into kitchen fractions", () => {
    expect(scaleLine("1 onion, diced", 0.5)).toBe("½ onion, diced");
    expect(scaleLine("3 eggs", 0.5)).toBe("1½ eggs");
  });

  it("scales both ends of a range", () => {
    expect(scaleLine("2-3 cloves garlic", 2)).toBe("4-6 cloves garlic");
    expect(scaleLine("1 to 2 tbsp honey", 2)).toBe("2 to 4 tbsp honey");
  });

  it("keeps a can size as it is", () => {
    expect(scaleLine("1 (15 oz) can black beans", 2)).toBe("2 (15 oz) can black beans");
  });

  it("keeps a bullet in front", () => {
    expect(scaleLine("▢ 2 tbsp butter", 2)).toBe("▢ 4 tbsp butter");
  });

  it("leaves lines with no amount alone", () => {
    expect(scaleLine("salt to taste", 2)).toBe("salt to taste");
    expect(scaleLine("2 cups flour", 1)).toBe("2 cups flour");
  });
});

describe("scaleFactor", () => {
  it("is planned over makes", () => {
    expect(scaleFactor(4, 8)).toBe(0.5);
    expect(scaleFactor(null, 8)).toBe(1);
    expect(scaleFactor(4, null)).toBe(1);
  });
});
