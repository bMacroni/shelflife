import { describe, expect, it } from "vitest";
import { looksLikeBotCheck, pageProblem } from "@/lib/fetch-page";

describe("pageProblem", () => {
  it("names a site that blocks the app", () => {
    expect(pageProblem(403, "<html></html>", "budgetbytes.com")).toMatch(/budgetbytes\.com didn't let the app read this page \(it answered 403\)/);
    expect(pageProblem(429, "", "example.com")).toMatch(/429/);
  });

  it("explains a missing page", () => {
    expect(pageProblem(404, "", "example.com")).toBe("That page wasn't found. Check the link.");
  });

  it("spots a bot-check page that comes back as 200", () => {
    const html = "<html><head><title>Just a moment...</title></head><body><script src='/cdn-cgi/challenge-platform/x.js'></script></body></html>";
    expect(looksLikeBotCheck(html)).toBe(true);
    expect(pageProblem(200, html, "example.com")).toMatch(/checking your browser/);
  });

  it("leaves a normal page alone", () => {
    expect(pageProblem(200, "<html><head><title>Garlic Noodles</title></head></html>", "example.com")).toBeNull();
  });
});
