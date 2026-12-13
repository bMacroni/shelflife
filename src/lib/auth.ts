// Simple email and password sign-in, with sessions kept in the database.
// Passwords are hashed with scrypt. The session cookie holds a random token; only its hash is stored.

import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { query, queryOne } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "sl_session";
const SESSION_DAYS = 90;

export type User = { id: string; email: string };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validatePassword(password: string): string | null {
  return password.length >= 8 ? null : "Use at least 8 characters for the password.";
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await query("insert into session (token_hash, user_id, expires_at) values ($1, $2, $3)", [
    tokenHash(token),
    userId,
    expires.toISOString(),
  ]);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return queryOne<User>(
    `select u.id, u.email from session s join app_user u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash(token)],
  );
}

/** The hash of this phone's session cookie, for one-query checks like the list's change fingerprint. */
export async function sessionTokenHash(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? tokenHash(token) : null;
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await query("delete from session where token_hash = $1", [tokenHash(token)]);
  store.delete(SESSION_COOKIE);
}

/** Returns the user if the email and password match. Takes the same time whether or not the email exists. */
export async function checkLogin(email: string, password: string): Promise<User | null> {
  const row = await queryOne<User & { password_hash: string }>(
    "select id, email, password_hash from app_user where email = $1",
    [normalizeEmail(email)],
  );
  const ok = await verifyPassword(password, row?.password_hash ?? "scrypt$00$" + "00".repeat(64));
  return row && ok ? { id: row.id, email: row.email } : null;
}

export async function createUser(email: string, password: string): Promise<User> {
  const hash = await hashPassword(password);
  const row = await queryOne<User>(
    "insert into app_user (email, password_hash) values ($1, $2) on conflict (email) do nothing returning id, email",
    [normalizeEmail(email), hash],
  );
  if (!row) throw new Error("That email already has an account. Sign in instead.");
  return row;
}
