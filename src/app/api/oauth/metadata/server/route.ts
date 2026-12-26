// OAuth authorization server metadata (RFC 8414). Served at /.well-known/oauth-authorization-server.

import { NextResponse, type NextRequest } from "next/server";
import { authorizationServerMetadata, CORS_HEADERS, siteOrigin } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return NextResponse.json(authorizationServerMetadata(siteOrigin(request.url)), { headers: CORS_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
