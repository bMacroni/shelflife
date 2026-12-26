import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  authorizationServerMetadata, checkPkce, clientKey, clientRedirects, isMetadataClientId, issueTokens, passwordFingerprint,
  protectedResourceMetadata, redirectAllowed, redirectMatches, registerClient, sign, signingKey, siteOrigin, verify,
} from "@/lib/mcp/oauth";

const KEY = signingKey({ DATABASE_URL: "postgres://example" });
const OTHER = signingKey({ SHELFLIFE_MCP_SECRET: "something else" });
const CLAUDE = "https://claude.ai/api/mcp/auth_callback";

describe("signingKey", () => {
  it("prefers SHELFLIFE_MCP_SECRET and falls back to DATABASE_URL", () => {
    expect(signingKey({ SHELFLIFE_MCP_SECRET: "s", DATABASE_URL: "d" })).toEqual(signingKey({ SHELFLIFE_MCP_SECRET: "s" }));
    expect(signingKey({ DATABASE_URL: "d" })).not.toEqual(signingKey({ SHELFLIFE_MCP_SECRET: "s" }));
  });
  it("refuses to run without a secret", () => {
    expect(() => signingKey({})).toThrow();
  });
});

describe("sign and verify", () => {
  const note = { t: "access" as const, u: "u1", pv: "abc", x: 2000 };
  it("round-trips a note", () => {
    expect(verify(sign(note, KEY), "access", KEY, 1000)).toEqual(note);
  });
  it("rejects another key, another type, a changed body and an expired note", () => {
    const token = sign(note, KEY);
    expect(verify(token, "access", OTHER, 1000)).toBeNull();
    expect(verify(token, "refresh", KEY, 1000)).toBeNull();
    expect(verify(token, "access", KEY, 2001)).toBeNull();
    const [body, mac] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...note, u: "someone-else" })).toString("base64url");
    expect(verify(`${forged}.${mac}`, "access", KEY, 1000)).toBeNull();
    expect(verify(`${body}.`, "access", KEY, 1000)).toBeNull();
    expect(verify("nonsense", "access", KEY, 1000)).toBeNull();
    expect(verify(null, "access", KEY, 1000)).toBeNull();
  });
  it("client notes never run out", () => {
    const client = sign({ t: "client", r: [CLAUDE], n: "Claude" }, KEY);
    expect(verify(client, "client", KEY, 9_999_999_999)?.r).toEqual([CLAUDE]);
  });
});

describe("checkPkce", () => {
  const verifier = "a".repeat(43) + "-._~xyz";
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  it("accepts the matching verifier", () => {
    expect(checkPkce(verifier, challenge)).toBe(true);
  });
  it("rejects a wrong, short or missing verifier", () => {
    expect(checkPkce("b".repeat(50), challenge)).toBe(false);
    expect(checkPkce("short", challenge)).toBe(false);
    expect(checkPkce(undefined, challenge)).toBe(false);
  });
});

describe("redirectAllowed", () => {
  it("allows Claude and this computer", () => {
    expect(redirectAllowed(CLAUDE, "")).toBe(true);
    expect(redirectAllowed("https://claude.com/api/mcp/auth_callback", "")).toBe(true);
    expect(redirectAllowed("http://localhost:6274/oauth/callback", "")).toBe(true);
    expect(redirectAllowed("http://127.0.0.1:33418/callback", "")).toBe(true);
  });
  it("refuses everywhere else", () => {
    expect(redirectAllowed("https://evil.example/cb", "")).toBe(false);
    expect(redirectAllowed("https://claude.ai.evil.example/cb", "")).toBe(false);
    expect(redirectAllowed("http://claude.ai/api/mcp/auth_callback", "")).toBe(false);
    expect(redirectAllowed("https://user@claude.ai/cb", "")).toBe(false);
    expect(redirectAllowed("javascript:alert(1)", "")).toBe(false);
    expect(redirectAllowed("not a url", "")).toBe(false);
  });
  it("takes extra hosts from settings", () => {
    expect(redirectAllowed("https://chatgpt.com/connector/oauth/x", "chatgpt.com")).toBe(true);
  });
});

describe("registerClient", () => {
  it("signs the redirect addresses into the client id", () => {
    const result = registerClient({ redirect_uris: [CLAUDE], client_name: "Claude" }, KEY);
    if ("error" in result) throw new Error(result.error);
    expect(clientRedirects(result.client_id, KEY)).toEqual([CLAUDE]);
    expect(clientRedirects(result.client_id, OTHER)).toBeNull();
  });
  it("refuses a redirect address it wouldn't send codes to", () => {
    const result = registerClient({ redirect_uris: [CLAUDE, "https://evil.example/cb"] }, KEY);
    expect("error" in result && result.error).toBe("invalid_redirect_uri");
    expect("error" in registerClient({ redirect_uris: [] }, KEY)).toBe(true);
    expect("error" in registerClient({}, KEY)).toBe(true);
  });
});

describe("issueTokens", () => {
  it("makes an access token and a refresh token tied to the client", () => {
    const fp = passwordFingerprint("scrypt$aa$bb");
    const tokens = issueTokens("u1", fp, clientKey("client-a"), KEY, 1000);
    expect(verify(tokens.access_token, "access", KEY, 1000)).toMatchObject({ u: "u1", pv: fp });
    expect(verify(tokens.access_token, "access", KEY, 1000 + 3601)).toBeNull();
    expect(verify(tokens.refresh_token, "refresh", KEY, 1000 + 86400 * 30)).toMatchObject({ u: "u1", c: clientKey("client-a") });
    expect(verify(tokens.refresh_token, "access", KEY, 1000)).toBeNull();
  });
  it("a new password changes the fingerprint", () => {
    expect(passwordFingerprint("scrypt$aa$bb")).not.toBe(passwordFingerprint("scrypt$cc$dd"));
  });
});

describe("metadata", () => {
  it("uses the site's own address", () => {
    expect(siteOrigin("https://shelflife.example/api/mcp?x=1", {})).toBe("https://shelflife.example");
    expect(siteOrigin("http://localhost:3000/x", { SHELFLIFE_PUBLIC_URL: "https://fixed.example/" })).toBe("https://fixed.example");
    const server = authorizationServerMetadata("https://s.example");
    expect(server.issuer).toBe("https://s.example");
    expect(server.code_challenge_methods_supported).toEqual(["S256"]);
    expect(protectedResourceMetadata("https://s.example")).toMatchObject({
      resource: "https://s.example/api/mcp",
      authorization_servers: ["https://s.example"],
    });
  });
  it("recognizes client metadata document ids", () => {
    expect(isMetadataClientId("https://claude.ai/oauth/mcp-oauth-client-metadata")).toBe(true);
    expect(isMetadataClientId("https://claude.ai/")).toBe(false);
    expect(isMetadataClientId("abc.def")).toBe(false);
  });
});

describe("redirectMatches", () => {
  it("matches exactly, and loopback addresses on any port", () => {
    expect(redirectMatches(CLAUDE, CLAUDE)).toBe(true);
    expect(redirectMatches("http://localhost/callback", "http://localhost:3118/callback")).toBe(true);
    expect(redirectMatches("http://127.0.0.1/callback", "http://127.0.0.1:50000/callback")).toBe(true);
    expect(redirectMatches("http://localhost/callback", "http://localhost:3118/other")).toBe(false);
    expect(redirectMatches("http://localhost/callback", "http://127.0.0.1:3118/callback")).toBe(false);
    expect(redirectMatches(CLAUDE, "https://claude.ai/api/mcp/auth_callback2")).toBe(false);
    expect(redirectMatches("https://claude.ai/cb", "https://claude.ai:8443/cb")).toBe(false);
  });
});
