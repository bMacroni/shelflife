// The address that share links (household invites, new household links) point to.
//
// People may open Shelf Life at the old vercel.app address, but links they send should always use the
// household's own domain. Set SHELFLIFE_LINK_URL to change it. On a local computer (localhost) links
// keep the local address so they can be tried there.

export const DEFAULT_LINK_ORIGIN = "https://sl.mind-clear.com";

export function linkOrigin(
  requestOrigin: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): string {
  const fixed = env.SHELFLIFE_LINK_URL?.trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  if (requestOrigin) {
    try {
      const host = new URL(requestOrigin).hostname;
      if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return new URL(requestOrigin).origin;
    } catch {
      // fall through to the default
    }
  }
  return DEFAULT_LINK_ORIGIN;
}
