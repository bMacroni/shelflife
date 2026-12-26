import { describe, expect, it } from "vitest";
import {
  householdIdForNote, makeNewHouseholdToken, NEW_HOUSEHOLD_LINK_DAYS, newHouseholdKey, readNewHouseholdToken,
} from "@/lib/new-household-invite";
import { signingKey } from "@/lib/mcp/oauth";

const KEY = newHouseholdKey({ DATABASE_URL: "postgres://example" });
const OTHER = newHouseholdKey({ SHELFLIFE_MCP_SECRET: "something else" });
const NOW = 1_800_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("new household links", () => {
  it("round-trip with the sender's name and a 7 day life", () => {
    const note = readNewHouseholdToken(makeNewHouseholdToken(" Brian ", KEY, NOW), KEY, NOW);
    expect(note?.by).toBe("Brian");
    expect(note?.x).toBe(NOW + NEW_HOUSEHOLD_LINK_DAYS * 86400);
  });

  it("run out after 7 days", () => {
    const token = makeNewHouseholdToken("Brian", KEY, NOW);
    expect(readNewHouseholdToken(token, KEY, NOW + 7 * 86400)).not.toBeNull();
    expect(readNewHouseholdToken(token, KEY, NOW + 7 * 86400 + 1)).toBeNull();
  });

  it("reject another key, a changed body and junk", () => {
    const token = makeNewHouseholdToken("Brian", KEY, NOW);
    expect(readNewHouseholdToken(token, OTHER, NOW)).toBeNull();
    const [body, mac] = token.split(".");
    const note = JSON.parse(Buffer.from(body, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...note, x: NOW + 999 * 86400 })).toString("base64url");
    expect(readNewHouseholdToken(`${forged}.${mac}`, KEY, NOW)).toBeNull();
    expect(readNewHouseholdToken(`${body}.`, KEY, NOW)).toBeNull();
    expect(readNewHouseholdToken("nonsense", KEY, NOW)).toBeNull();
    expect(readNewHouseholdToken(undefined, KEY, NOW)).toBeNull();
  });

  it("don't accept a connector token, even signed with the same secret", () => {
    // Different key derivation, so a connector note can never pass as a household link.
    expect(newHouseholdKey({ DATABASE_URL: "d" })).not.toEqual(signingKey({ DATABASE_URL: "d" }));
  });

  it("give every link its own household id, the same one each time it's read", () => {
    const a = readNewHouseholdToken(makeNewHouseholdToken("Brian", KEY, NOW), KEY, NOW)!;
    const b = readNewHouseholdToken(makeNewHouseholdToken("Brian", KEY, NOW), KEY, NOW)!;
    expect(householdIdForNote(a, KEY)).toMatch(UUID);
    expect(householdIdForNote(a, KEY)).toBe(householdIdForNote(a, KEY));
    expect(householdIdForNote(a, KEY)).not.toBe(householdIdForNote(b, KEY));
    expect(householdIdForNote(a, KEY)).not.toBe(householdIdForNote(a, OTHER));
  });

  it("need a server secret", () => {
    expect(() => newHouseholdKey({})).toThrow();
  });
});
