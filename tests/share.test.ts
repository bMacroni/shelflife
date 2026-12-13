import { describe, expect, it } from "vitest";
import { readShared, shareDestination } from "@/lib/share";

describe("readShared", () => {
  it("uses the url field when the browser fills it", () => {
    expect(readShared({ url: "https://www.example.com/chili/" }).url).toBe("https://www.example.com/chili/");
  });

  it("finds the link Chrome puts in the text, after the page title", () => {
    const r = readShared({ title: "Easy Chili", text: "Easy Chili - Example Kitchen https://www.example.com/easy-chili/" });
    expect(r).toEqual({ url: "https://www.example.com/easy-chili/", text: null });
  });

  it("drops punctuation that ends the sentence", () => {
    expect(readShared({ text: "Try this (https://example.com/tacos)." }).url).toBe("https://example.com/tacos");
    expect(readShared({ text: "https://en.wikipedia.org/wiki/Chili_(food)" }).url).toBe(
      "https://en.wikipedia.org/wiki/Chili_(food)",
    );
  });

  it("ignores links that aren't web pages", () => {
    expect(readShared({ url: "javascript:alert(1)", text: "" })).toEqual({ url: null, text: null });
  });

  it("keeps shared text with no link for the paste screen", () => {
    const r = readShared({ title: "Grandma's rolls", text: "Grandma's rolls\n2 cups flour\n1 egg" });
    expect(r).toEqual({ url: null, text: "Grandma's rolls\n2 cups flour\n1 egg" });
  });
});

describe("shareDestination", () => {
  it("sends a link to the import screen", () => {
    expect(shareDestination({ url: "https://example.com/a?b=1", text: null })).toBe(
      "/recipes/import?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1",
    );
  });
  it("sends text to the paste screen", () => {
    expect(shareDestination({ url: null, text: "2 eggs" })).toBe("/recipes/import?mode=paste&text=2+eggs");
  });
  it("falls back to the Recipes tab", () => {
    expect(shareDestination({ url: null, text: null })).toBe("/recipes");
  });
});
