// Links that let someone start their OWN household (not join yours), made from More > Household.
//
// Like the connector's sign-in notes, nothing here is stored in the database. A link carries a small
// signed note: who sent it, a random nonce and when it runs out. The new household's id is worked out
// from that nonce, so the link can only ever make one household: a second try lands on an id that
// already exists, and the database's primary key refuses it. The signing key comes from
// SHELFLIFE_MCP_SECRET, or failing that from DATABASE_URL (already a server secret).

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const NEW_HOUSEHOLD_LINK_DAYS = 7;

export type NewHouseholdNote = {
  t: "new-household";
  /** First name of the member who made the link, shown on the setup page. */
  by: string;
  /** Random nonce; the new household's id comes from it. */
  n: string;
  /** Runs out at this time (seconds since 1970). */
  x: number;
};

export function newHouseholdKey(env: Record<string, string | undefined> = process.env): Buffer {
  const base = env.SHELFLIFE_MCP_SECRET?.trim() || env.DATABASE_URL?.trim();
  if (!base) throw new Error("Set SHELFLIFE_MCP_SECRET (or DATABASE_URL) to make new household links.");
  return createHash("sha256").update(`shelflife-new-household-v1:${base}`).digest();
}

export function makeNewHouseholdToken(
  byName: string,
  key: Buffer,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const note: NewHouseholdNote = {
    t: "new-household",
    by: byName.trim().slice(0, 60),
    n: randomBytes(16).toString("base64url"),
    x: nowSeconds + NEW_HOUSEHOLD_LINK_DAYS * 24 * 60 * 60,
  };
  const body = Buffer.from(JSON.stringify(note)).toString("base64url");
  const mac = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${mac}`;
}

/** The note inside a link, if its signature matches and it hasn't run out. */
export function readNewHouseholdToken(
  token: string | null | undefined,
  key: Buffer,
  nowSeconds = Math.floor(Date.now() / 1000),
): NewHouseholdNote | null {
  if (!token || token.length > 2000) return null;
  const dot = token.indexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const mac = Buffer.from(token.slice(dot + 1), "base64url");
  const expected = createHmac("sha256", key).update(body).digest();
  if (mac.length !== expected.length || !timingSafeEqual(mac, expected)) return null;
  let note: NewHouseholdNote;
  try {
    note = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!note || note.t !== "new-household" || typeof note.n !== "string" || note.n.length < 16) return null;
  if (typeof note.x !== "number" || note.x < nowSeconds) return null;
  if (typeof note.by !== "string") return null;
  return note;
}

/** The id the household made from this link gets. Same nonce, same id, so a link works once. */
export function householdIdForNote(note: NewHouseholdNote, key: Buffer): string {
  const bytes = createHmac("sha256", key).update(`household:${note.n}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // shaped like a version 4 uuid
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
