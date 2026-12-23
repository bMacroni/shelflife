import { describe, expect, it } from "vitest";
import { cleanTemplateName, isTemplateDay, loadPreview, weekTemplateName } from "@/lib/templates";

describe("week templates", () => {
  it("tidies names and falls back when empty", () => {
    expect(cleanTemplateName("  Busy   week \n", "x")).toBe("Busy week");
    expect(cleanTemplateName("   ", "New template")).toBe("New template");
    expect(cleanTemplateName(null, "New template")).toBe("New template");
    expect(cleanTemplateName("a".repeat(80), "x")).toHaveLength(60);
  });

  it("names a saved week by its Sunday", () => {
    expect(weekTemplateName("2026-12-20")).toBe("Week of Dec 20");
  });

  it("only takes days 0 to 6", () => {
    expect(isTemplateDay("0")).toBe(0);
    expect(isTemplateDay("6")).toBe(6);
    expect(isTemplateDay("7")).toBeNull();
    expect(isTemplateDay("1.5")).toBeNull();
    expect(isTemplateDay("x")).toBeNull();
  });

  it("previews fill and replace", () => {
    // Template: Sun, Mon twice, Wed. Week already has Mon and Fri planned.
    const p = loadPreview([0, 1, 1, 3], [1, 5]);
    expect(p.fill).toBe(2); // Sun and Wed
    expect(p.fillDays).toEqual([0, 3]);
    expect(p.replace).toBe(4);
    expect(p.clears).toEqual([1, 5]);
  });

  it("fills everything into an empty week", () => {
    const p = loadPreview([0, 1, 1, 3], []);
    expect(p.fill).toBe(4);
    expect(p.clears).toEqual([]);
  });
});
