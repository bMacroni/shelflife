// The Shelf Life connector (MCP server). Add https://<site>/api/mcp as a custom connector in Claude.
// Each person signs in with their own Shelf Life account and sees only their household. See docs/mcp.md.

import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { accountById } from "@/lib/mcp/account";
import { CORS_HEADERS, signingKey, siteOrigin, verify } from "@/lib/mcp/oauth";
import { handleBody } from "@/lib/mcp/protocol";
import { TOOLS, type McpContext } from "@/lib/mcp/tools";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // reading a recipe page can take a while

function unauthorized(request: NextRequest, description: string) {
  const origin = siteOrigin(request.url);
  return NextResponse.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: description } },
    {
      status: 401,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "no-store",
        "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="shelflife", error="invalid_token", error_description="${description}"`,
      },
    },
  );
}

export async function POST(request: NextRequest) {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization")?.trim() ?? "");
  const note = match ? verify(match[1], "access", signingKey()) : null;
  if (!note) return unauthorized(request, match ? "Sign in to Shelf Life again." : "Sign in to Shelf Life.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: CORS_HEADERS });
  }

  // The account is checked once per request, and only when a tool runs (listing tools needs no database).
  const messages = (Array.isArray(body) ? body : [body]) as { method?: unknown }[];
  const runsTool = messages.some((m) => m && m.method === "tools/call");
  let account: McpContext | null = null;
  if (runsTool) {
    const found = await accountById(note.u);
    if (!found || found.fingerprint !== note.pv) return unauthorized(request, "Sign in to Shelf Life again.");
    account = found;
  }

  const answer = await handleBody(body, TOOLS, async () => {
    if (!account) throw new Error("No account for this request.");
    return account;
  });
  if (runsTool) {
    // So the phones show any change the next time a tab opens.
    revalidatePath("/week");
    revalidatePath("/list");
    revalidatePath("/recipes");
  }
  if (answer === null) return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  return NextResponse.json(answer, { headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } });
}

// No server-sent event stream: every answer comes back on its POST.
export async function GET() {
  return new NextResponse("Shelf Life's connector answers POST requests only.", { status: 405, headers: { ...CORS_HEADERS, Allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse(null, { status: 405, headers: { ...CORS_HEADERS, Allow: "POST" } });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
