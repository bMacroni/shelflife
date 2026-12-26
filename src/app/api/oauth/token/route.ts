// The token endpoint: trades a sign-in code (with its PKCE verifier) or a refresh token for new tokens.

import { NextResponse } from "next/server";
import { accountById } from "@/lib/mcp/account";
import { checkPkce, clientKey, CORS_HEADERS, issueTokens, signingKey, verify } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

const NO_STORE = { ...CORS_HEADERS, "Cache-Control": "no-store", Pragma: "no-cache" };

function fail(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status, headers: NO_STORE });
}

async function readForm(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(body).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  }
  const text = await request.text();
  return Object.fromEntries(new URLSearchParams(text));
}

/** A client may also send its id in HTTP Basic auth (with an empty secret). */
function basicClientId(request: Request): string | null {
  const m = /^Basic\s+(.+)$/i.exec(request.headers.get("authorization") ?? "");
  if (!m) return null;
  try {
    const decoded = Buffer.from(m[1], "base64").toString("utf8");
    return decodeURIComponent(decoded.slice(0, decoded.indexOf(":") >= 0 ? decoded.indexOf(":") : undefined));
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const form = await readForm(request);
  const key = signingKey();
  const clientId = form.client_id || basicClientId(request) || "";

  if (form.grant_type === "authorization_code") {
    const code = verify(form.code, "code", key);
    if (!code) return fail("invalid_grant", "That sign-in code is wrong or has run out. Connect again.");
    if (!clientId || clientKey(clientId) !== code.c) return fail("invalid_grant", "That sign-in code was made for another app.");
    if (form.redirect_uri && form.redirect_uri !== code.r) return fail("invalid_grant", "The redirect address doesn't match.");
    if (!checkPkce(form.code_verifier, code.ch)) return fail("invalid_grant", "The PKCE check failed.");
    const account = await accountById(code.u);
    if (!account) return fail("invalid_grant", "That Shelf Life account isn't in a household any more.");
    return NextResponse.json(issueTokens(account.user.id, account.fingerprint, code.c, key), { headers: NO_STORE });
  }

  if (form.grant_type === "refresh_token") {
    const refresh = verify(form.refresh_token, "refresh", key);
    if (!refresh) return fail("invalid_grant", "Sign in to Shelf Life again.");
    if (clientId && clientKey(clientId) !== refresh.c) return fail("invalid_grant", "That refresh token was made for another app.");
    const account = await accountById(refresh.u);
    if (!account || account.fingerprint !== refresh.pv) return fail("invalid_grant", "Sign in to Shelf Life again.");
    return NextResponse.json(issueTokens(account.user.id, account.fingerprint, refresh.c, key), { headers: NO_STORE });
  }

  return fail("unsupported_grant_type", "Use authorization_code or refresh_token.");
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
