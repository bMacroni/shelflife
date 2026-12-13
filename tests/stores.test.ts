import { describe, expect, it } from "vitest";
import { cleanStoreName } from "@/lib/stores";

describe("cleanStoreName", () => {
  it("trims and squeezes spaces", () => {
    expect(cleanStoreName("  Hy   Vee ")).toBe("Hy Vee");
  });
  it("turns down empty, too long, or reserved names", () => {
    expect(cleanStoreName("   ")).toBeNull();
    expect(cleanStoreName("x".repeat(41))).toBeNull();
    expect(cleanStoreName("either")).toBeNull();
    expect(cleanStoreName(42)).toBeNull();
  });
  it("keeps an ordinary name", () => {
    expect(cleanStoreName("Costco")).toBe("Costco");
  });
});
