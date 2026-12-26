// Sign-in for the Shelf Life connector (MCP). OAuth 2.1 with PKCE, as Claude's custom connectors expect.
//
// Nothing here is stored in the database. Client ids, sign-in codes and tokens are small signed
// notes: a JSON payload plus an HMAC, so the server can check them without a table. The signing key
// comes from SHELFLIFE_MCP_SECRET, or failing that from DATABASE_URL (already a server secret).
// Changing either one signs everyone out of the connector. Changing a person's password does too,
// because their tokens carry a fingerprint of the password hash.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SCOPE = "shelflife";
export const ACCESS_TOKEN_SECONDS = 60 * 60; // 1 hour
export const REFRESH_TOKEN_SECONDS = 90 * 24 * 60 * 60; // 90 days, like the app's own sign-in
export const CODE_SECONDS = 5 * 60;

export type ClientNote = { t: "client"; r: string[]; n: string };
export type CodeNote = { t: "code"; u: string; c: string; r: string; ch: string; x: number };
export type AccessNote = { t: "access"; u: string; pv: string; x: number };
export type RefreshNote = { t: "refresh"; u: string; pv: string; c: string; x: number };
type Note = ClientNote | CodeNote | AccessNote | RefreshNote;

export function signingKey(env: Record<string, string | undefined> = process.env): Buffer {
  const base = env.SHELFLIFE_MCP_SECRET?.trim() || env.DATABASE_URL?.trim();
  if (!base) throw new Error("Set SHELFLIFE_MCP_SECRET (or DATABASE_URL) to sign connector tokens.");
  return createHash("sha256").update(`shelflife-mcp-v1:${base}`).digest();
}

const b64 = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");

export function sign(note: Note, key: Buffer): string {
  const body = b64(JSON.stringify(note));
  const mac = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${mac}`;
}

/** The note inside a signed string, if the signature matches, the type is right and it hasn't run out. */
export function verify<T extends Note["t"]>(
  token: string | null | undefined,
  type: T,
  key: Buffer,
  nowSeconds = Math.floor(Date.now() / 1000),
): Extract<Note, { t: T }> | null {
  if (!token || token.length > 8000) return null;
  const dot = token.indexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const mac = Buffer.from(token.slice(dot + 1), "base64url");
  const expected = createHmac("sha256", key).update(body).digest();
  if (mac.length !== expected.length || !timingSafeEqual(mac, expected)) return null;
  let note: Note;
  try {
    note = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!note || note.t !== type) return null;
  if ("x" in note && (typeof note.x !== "number" || note.x < nowSeconds)) return null;
  return note as Extract<Note, { t: T }>;
}

/** A short fingerprint of the stored password hash. A new password changes it, which ends old tokens. */
export function passwordFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

/** PKCE S256: base64url(sha256(verifier)) must equal the challenge sent at the start. */
export function checkPkce(verifier: string | null | undefined, challenge: string): boolean {
  if (!verifier || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const actual = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const wanted = Buffer.from(challenge);
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

/**
 * Where a sign-in may send its code back. Only Claude (claude.ai and claude.com) and programs on the
 * same computer (localhost, for Claude Code and testing tools). This keeps a stranger's app from
 * getting a household's code by sending someone a sign-in link. Add more hosts with
 * SHELFLIFE_MCP_REDIRECT_HOSTS (comma separated) if another assistant needs them later.
 */
export function redirectAllowed(uri: string, extraHosts = process.env.SHELFLIFE_MCP_REDIRECT_HOSTS ?? ""): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.hash || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (url.protocol === "http:") return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  if (url.protocol !== "https:") return false;
  const allowed = ["claude.ai", "claude.com", ...extraHosts.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)];
  return allowed.includes(host);
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Whether the redirect a client sent matches one it registered. Exact match, except that a loopback
 * address (Claude Code's http://localhost/callback) matches on any port, as RFC 8252 asks.
 */
export function redirectMatches(registered: string, sent: string): boolean {
  if (registered === sent) return true;
  try {
    const a = new URL(registered);
    const b = new URL(sent);
    return (
      a.protocol === "http:" && b.protocol === "http:" && LOOPBACK.has(a.hostname) && a.hostname === b.hostname &&
      a.pathname === b.pathname && a.search === b.search
    );
  } catch {
    return false;
  }
}

/** Which host a redirect goes to, as the sign-in page names it ("claude.ai"). */
export function redirectHostLabel(uri: string): string {
  try {
    const url = new URL(uri);
    return url.protocol === "http:" ? "a program on this computer" : url.hostname;
  } catch {
    return "an app";
  }
}

/** A stable short id for a client, so codes and refresh tokens stay with the client they were made for. */
export function clientKey(clientId: string): string {
  return createHash("sha256").update(clientId).digest("hex").slice(0, 24);
}

/** Registers a client (RFC 7591) by signing its redirect addresses into its id. Null if any address isn't allowed. */
export function registerClient(
  body: { redirect_uris?: unknown; client_name?: unknown },
  key: Buffer,
): { client_id: string; redirect_uris: string[]; client_name: string } | { error: string; error_description: string } {
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (uris.length === 0 || uris.length > 10) {
    return { error: "invalid_redirect_uri", error_description: "Send one to ten redirect_uris." };
  }
  const bad = uris.find((u) => !redirectAllowed(u));
  if (bad) {
    return { error: "invalid_redirect_uri", error_description: `Shelf Life only signs in to Claude or to programs on this computer, not ${bad}.` };
  }
  const name = typeof body.client_name === "string" ? body.client_name.slice(0, 80) : "";
  return { client_id: sign({ t: "client", r: uris, n: name }, key), redirect_uris: uris, client_name: name };
}

/** The redirect addresses a registered client may use, carried in its signed id. */
export function clientRedirects(clientId: string, key: Buffer): string[] | null {
  return verify(clientId, "client", key)?.r ?? null;
}

export function isMetadataClientId(clientId: string): boolean {
  try {
    const url = new URL(clientId);
    return url.protocol === "https:" && url.pathname !== "/";
  } catch {
    return false;
  }
}

export function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export type TokenSet = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
};

/** `client` is clientKey(client id), so a refresh token stays with the app it was made for. */
export function issueTokens(userId: string, fingerprint: string, client: string, key: Buffer, now = nowSeconds()): TokenSet {
  return {
    access_token: sign({ t: "access", u: userId, pv: fingerprint, x: now + ACCESS_TOKEN_SECONDS }, key),
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_SECONDS,
    refresh_token: sign({ t: "refresh", u: userId, pv: fingerprint, c: client, x: now + REFRESH_TOKEN_SECONDS }, key),
    scope: SCOPE,
  };
}

/** The public address of the site, from the request (or SHELFLIFE_PUBLIC_URL when set). No trailing slash. */
export function siteOrigin(requestUrl: string, env: Record<string, string | undefined> = process.env): string {
  const fixed = env.SHELFLIFE_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  return new URL(requestUrl).origin;
}

export function authorizationServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/api/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [SCOPE],
    client_id_metadata_document_supported: true,
    service_documentation: "https://github.com/bMacroni/shelflife/blob/main/docs/mcp.md",
  };
}

export function protectedResourceMetadata(origin: string) {
  return {
    resource: `${origin}/api/mcp`,
    authorization_servers: [origin],
    bearer_methods_supported: ["header"],
    scopes_supported: [SCOPE],
    resource_name: "Shelf Life",
    resource_documentation: "https://github.com/bMacroni/shelflife/blob/main/docs/mcp.md",
  };
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};
