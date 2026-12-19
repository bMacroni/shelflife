import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FALLBACK_PICTURE, FOOD_PICTURE_COUNT, pictureFor, pictureSrc } from "@/lib/food-pictures";

const FOOD_DIR = join(__dirname, "..", "public", "food");
const fileFor = (picture: string) => join(FOOD_DIR, `${picture}.webp`);

describe("food pictures", () => {
  it("has a picture file for every picture it can choose", () => {
    expect(FOOD_PICTURE_COUNT).toBeGreaterThan(100);
    const files = readdirSync(FOOD_DIR).filter((f) => f.endsWith(".webp"));
    expect(files.length).toBeGreaterThan(100);
    for (const name of ["anything", "Dragon fruit", "bok choy"]) expect(existsSync(fileFor(pictureFor(name, "Produce")))).toBe(true);
    expect(existsSync(fileFor(FALLBACK_PICTURE))).toBe(true);
  });

  it("matches names the way recipes and people write them", () => {
    expect(pictureFor("Yellow onions")).toBe("onion");
    expect(pictureFor("2 cloves garlic, minced")).toBe("garlic");
    expect(pictureFor("Boneless skinless chicken thighs")).toBe("chicken");
    expect(pictureFor("Extra-virgin olive oil")).toBe("olive");
    expect(pictureFor("Freshly ground black pepper")).toBe("salt");
    expect(pictureFor("Red bell pepper")).toBe("bell-pepper");
    expect(pictureFor("Red pepper flakes")).toBe("hot-pepper");
    expect(pictureFor("Cherry tomatoes")).toBe("tomato");
    expect(pictureFor("Tomato paste")).toBe("can");
    expect(pictureFor("Chocolate chips")).toBe("chocolate");
    expect(pictureFor("Tortilla chips")).toBe("fries");
    expect(pictureFor("Egg noodles")).toBe("pasta");
    expect(pictureFor("Large eggs")).toBe("egg");
    expect(pictureFor("Cream cheese")).toBe("cheese");
    expect(pictureFor("Sour cream")).toBe("bowl");
    expect(pictureFor("2% milk")).toBe("milk");
    expect(pictureFor("Frozen pizza")).toBe("pizza");
    expect(pictureFor("Paper towels")).toBe("paper-roll");
    expect(pictureFor("Limes")).toBe("lime");
  });

  it("falls back to the section's picture, then shopping bags", () => {
    expect(pictureFor("Dragon fruit", "Produce")).toBe("basket");
    expect(pictureFor("Zaatar", "Pantry")).toBe("can");
    expect(pictureFor("Mystery thing", "My odd aisle")).toBe(FALLBACK_PICTURE);
    expect(pictureFor("add to google favorite")).toBe(FALLBACK_PICTURE);
  });

  it("serves pictures from public/food", () => {
    expect(pictureSrc("egg")).toBe("/food/egg.webp");
  });
});
