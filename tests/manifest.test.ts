import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

// Chrome logs a console warning for every share_target field that is left to its default,
// so the manifest spells them out. /share reads title, text and url from the address (GET).
const manifest = JSON.parse(readFileSync(join(__dirname, "../public/manifest.webmanifest"), "utf8"));

describe("manifest share_target", () => {
  it("sets method and enctype explicitly, so Chrome has nothing to warn about", () => {
    expect(manifest.share_target.method).toBe("GET");
    expect(manifest.share_target.enctype).toBe("application/x-www-form-urlencoded");
  });

  it("still sends the shared title, text and link to /share", () => {
    expect(manifest.share_target.action).toBe("/share");
    expect(manifest.share_target.params).toEqual({ title: "title", text: "text", url: "url" });
  });
});
