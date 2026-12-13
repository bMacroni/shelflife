import { describe, expect, it } from "vitest";
import { CATALOG_SIZE, catalogSection } from "@/lib/catalog";
import { normalizeName } from "@/lib/normalize";

describe("catalog", () => {
  it("has a few hundred items", () => {
    expect(CATALOG_SIZE).toBeGreaterThan(250);
  });
  it("finds sections, including by a shorter ending", () => {
    expect(catalogSection(normalizeName("Yellow Onions"))).toBe("Produce");
    expect(catalogSection(normalizeName("boneless skinless chicken thighs"))).toBe("Meats");
    expect(catalogSection(normalizeName("frozen corn"))).toBe("Frozen");
    expect(catalogSection(normalizeName("shredded cheddar"))).toBe("Cheeses");
    expect(catalogSection(normalizeName("dragon fruit"))).toBeNull();
  });
});
