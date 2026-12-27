import { describe, expect, it } from "vitest";
import { DEFAULT_LINK_ORIGIN, linkOrigin } from "@/lib/site";

describe("linkOrigin", () => {
  it("uses the household's domain even when opened at the old address", () => {
    expect(linkOrigin("https://shelflife-livid.vercel.app", {})).toBe(DEFAULT_LINK_ORIGIN);
    expect(linkOrigin("https://sl.mind-clear.com", {})).toBe("https://sl.mind-clear.com");
    expect(linkOrigin(null, {})).toBe(DEFAULT_LINK_ORIGIN);
    expect(linkOrigin("https://null", {})).toBe(DEFAULT_LINK_ORIGIN);
  });
  it("keeps a local address for trying it on your own computer", () => {
    expect(linkOrigin("http://localhost:3000", {})).toBe("http://localhost:3000");
  });
  it("can be changed with SHELFLIFE_LINK_URL", () => {
    expect(linkOrigin("https://x.vercel.app", { SHELFLIFE_LINK_URL: "https://food.example.com/" })).toBe(
      "https://food.example.com",
    );
  });
});
