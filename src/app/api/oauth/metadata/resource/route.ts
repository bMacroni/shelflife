// OAuth protected resource metadata (RFC 9728) for the connector. Served at /.well-known/oauth-protected-resource.

import { NextResponse, type NextRequest } from "next/server";
import { CORS_HEADERS, protectedResourceMetadata, siteOrigin } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return NextResponse.json(protectedResourceMetadata(siteOrigin(request.url)), { headers: CORS_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
