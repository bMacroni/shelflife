import { NextResponse, type NextRequest } from "next/server";

// /.well-known holds the connector's sign-in details (OAuth metadata), which Claude reads before anyone signs in.
const PUBLIC_PATHS = ["/login", "/setup", "/invite", "/.well-known"];

// Sends visitors without a session cookie to /login. Pages check the session itself in the database.
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (isPublic || request.cookies.has("sl_session")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|manifest.webmanifest|sw.js|api/).*)"],
};
