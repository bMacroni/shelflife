// Dynamic client registration (RFC 7591). Claude calls this once when the connector is added.
// Nothing is stored: the client's redirect addresses are signed into its id.

import { NextResponse } from "next/server";
import { CORS_HEADERS, nowSeconds, registerClient, signingKey } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_client_metadata", error_description: "Send the client's details as JSON." }, { status: 400, headers: CORS_HEADERS });
  }
  const result = registerClient(body, signingKey());
  if ("error" in result) return NextResponse.json(result, { status: 400, headers: CORS_HEADERS });
  return NextResponse.json(
    {
      client_id: result.client_id,
      client_id_issued_at: nowSeconds(),
      client_name: result.client_name || undefined,
      redirect_uris: result.redirect_uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "shelflife",
    },
    { status: 201, headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } },
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
