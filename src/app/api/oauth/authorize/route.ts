// The connector's sign-in page. Claude opens it when someone adds or reconnects Shelf Life.
// The person signs in with their Shelf Life email and password (or, if this browser is already
// signed in to Shelf Life, just taps Allow). Then the page sends Claude a short-lived sign-in code.

import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { accountByLogin, accountBySessionHash } from "@/lib/mcp/account";
import { clientMayUse } from "@/lib/mcp/clients";
import { clientKey, CODE_SECONDS, nowSeconds, redirectHostLabel, sign, signingKey, siteOrigin } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

type Params = {
  client_id: string;
  redirect_uri: string;
  state: string;
  code_challenge: string;
  code_challenge_method: string;
  response_type: string;
  scope: string;
  resource: string;
};

const FIELDS: (keyof Params)[] = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "response_type", "scope", "resource"];

function readParams(source: URLSearchParams | FormData): Params {
  const p = {} as Params;
  for (const f of FIELDS) p[f] = String(source.get(f) ?? "").slice(0, 4000);
  return p;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
};

function page(body: string, status = 200) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect Shelf Life</title>
<style>
  body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#0d0d0f;color:#f4f4f0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  main{width:100%;max-width:26rem;padding:2rem 1.5rem}
  h1{margin:0 0 .25rem;font-size:1.9rem;color:#ff8ad8;letter-spacing:.02em}
  p{color:#c9c2d6}
  label{display:block;margin-top:1rem;font-size:.9rem;font-weight:600}
  input[type=email],input[type=password]{box-sizing:border-box;width:100%;margin-top:.3rem;padding:.8rem 1rem;border-radius:.9rem;border:2px solid #3a3550;background:#1e1b2e;color:#f4f4f0;font-size:1rem}
  button{width:100%;margin-top:1.25rem;padding:.9rem 1rem;border:0;border-radius:999px;background:#ff8ad8;color:#0d0d0f;font-weight:800;font-size:1rem}
  button.quiet{background:transparent;color:#c9c2d6;border:2px solid #3a3550;margin-top:.75rem}
  .err{background:#3b1a24;color:#ffb3c4;padding:.75rem 1rem;border-radius:.9rem}
  .who{background:#1e1b2e;border:2px solid #3a3550;padding:.9rem 1rem;border-radius:.9rem}
  small{display:block;margin-top:1.5rem;color:#8d86a0}
</style></head><body><main>${body}</main></body></html>`;
  return new NextResponse(html, { status, headers: PAGE_HEADERS });
}

function hidden(p: Params) {
  return FIELDS.map((f) => `<input type="hidden" name="${f}" value="${esc(p[f])}">`).join("");
}

function problemPage(message: string) {
  return page(`<h1>Shelf Life</h1><p class="err">${esc(message)}</p><p>Close this window and try connecting again from Claude.</p>`, 400);
}

/** Checks everything about the request that doesn't need the person. Returns a problem to show, or null. */
async function checkRequest(p: Params): Promise<string | null> {
  if (p.response_type !== "code") return "This sign-in link is missing part of what it needs (response_type).";
  if (!p.code_challenge || p.code_challenge_method !== "S256") return "This sign-in link needs PKCE (S256).";
  if (!(await clientMayUse(p.client_id, p.redirect_uri, signingKey()))) {
    return "Shelf Life only connects to Claude. This sign-in link came from somewhere else, so nothing was shared.";
  }
  return null;
}

function sessionHash(request: NextRequest): string | null {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  return token ? createHash("sha256").update(token).digest("hex") : null;
}

function consentPage(p: Params, opts: { signedInAs?: { email: string; household: string } | null; error?: string; email?: string }) {
  const to = esc(redirectHostLabel(p.redirect_uri));
  const intro = `<h1>Shelf Life</h1><p>Let <strong>${to}</strong> see and change your household's meal plan, recipes and grocery list.</p>`;
  const error = opts.error ? `<p class="err">${esc(opts.error)}</p>` : "";
  if (opts.signedInAs) {
    return page(`${intro}${error}
<p class="who">Signed in as <strong>${esc(opts.signedInAs.email)}</strong><br>${esc(opts.signedInAs.household)}</p>
<form method="post">${hidden(p)}<input type="hidden" name="action" value="allow"><button>Allow</button></form>
<form method="post">${hidden(p)}<input type="hidden" name="action" value="other"><button class="quiet">Use a different account</button></form>
<form method="post">${hidden(p)}<input type="hidden" name="action" value="deny"><button class="quiet">Don't allow</button></form>
<small>You can disconnect any time in Claude's connector settings. Changing your Shelf Life password also disconnects it.</small>`);
  }
  return page(`${intro}${error}
<form method="post">${hidden(p)}<input type="hidden" name="action" value="login">
<label>Email<input name="email" type="email" required autocomplete="email" value="${esc(opts.email ?? "")}"></label>
<label>Password<input name="password" type="password" required autocomplete="current-password"></label>
<button>Sign in and allow</button></form>
<form method="post">${hidden(p)}<input type="hidden" name="action" value="deny"><button class="quiet">Don't allow</button></form>
<small>Use the same email and password as the Shelf Life app. You can disconnect any time in Claude's connector settings.</small>`);
}

function backToClient(p: Params, origin: string, values: Record<string, string>) {
  const url = new URL(p.redirect_uri);
  for (const [k, v] of Object.entries(values)) url.searchParams.set(k, v);
  if (p.state) url.searchParams.set("state", p.state);
  url.searchParams.set("iss", origin);
  return NextResponse.redirect(url.toString(), { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function GET(request: NextRequest) {
  const p = readParams(request.nextUrl.searchParams);
  const problem = await checkRequest(p);
  if (problem) return problemPage(problem);
  const hash = sessionHash(request);
  const account = hash ? await accountBySessionHash(hash) : null;
  return consentPage(p, { signedInAs: account ? { email: account.user.email, household: account.household.name } : null });
}

export async function POST(request: NextRequest) {
  const origin = siteOrigin(request.url);
  // Only this page's own forms. (The session cookie isn't sent on posts from other sites either.)
  const from = request.headers.get("origin");
  if (from && from !== "null" && from !== origin) return problemPage("This form has to be sent from Shelf Life's own page.");

  const form = await request.formData();
  const p = readParams(form);
  const problem = await checkRequest(p);
  if (problem) return problemPage(problem);

  const action = String(form.get("action") ?? "");
  if (action === "deny") return backToClient(p, origin, { error: "access_denied", error_description: "The person didn't allow it." });
  if (action === "other") return consentPage(p, {});

  let account = null;
  if (action === "allow") {
    const hash = sessionHash(request);
    account = hash ? await accountBySessionHash(hash) : null;
    if (!account) return consentPage(p, { error: "Sign in to continue." });
  } else if (action === "login") {
    const email = String(form.get("email") ?? "");
    account = await accountByLogin(email, String(form.get("password") ?? ""));
    if (!account) return consentPage(p, { error: "That email and password don't match a Shelf Life account in a household.", email });
  } else {
    return consentPage(p, {});
  }

  const key = signingKey();
  const code = sign(
    { t: "code", u: account.user.id, c: clientKey(p.client_id), r: p.redirect_uri, ch: p.code_challenge, x: nowSeconds() + CODE_SECONDS },
    key,
  );
  console.log(JSON.stringify({ event: "mcp_connected", to: redirectHostLabel(p.redirect_uri) }));
  return backToClient(p, origin, { code });
}
