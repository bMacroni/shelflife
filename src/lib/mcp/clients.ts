// Which addresses a connector client may send sign-in codes back to.

import { fetchPage } from "../fetch-page";
import { clientRedirects, isMetadataClientId, redirectAllowed, redirectMatches } from "./oauth";

/**
 * A client metadata document (a client id that is an https address, the newer MCP way; Claude uses one).
 * Only read from hosts we'd send codes to anyway, so this can't be used to make the server fetch other pages.
 * Returns "unreachable" when the document couldn't be read, so the caller can fall back.
 */
async function metadataRedirects(clientId: string): Promise<string[] | null | "unreachable"> {
  if (!isMetadataClientId(clientId) || !redirectAllowed(clientId)) return null;
  let text: string;
  try {
    const { html, status } = await fetchPage(clientId);
    if (status !== 200) return "unreachable";
    text = html;
  } catch {
    return "unreachable";
  }
  try {
    const doc = JSON.parse(text) as { client_id?: unknown; redirect_uris?: unknown };
    if (doc.client_id !== clientId || !Array.isArray(doc.redirect_uris)) return null;
    return doc.redirect_uris.filter((u): u is string => typeof u === "string");
  } catch {
    return "unreachable"; // a bot check page instead of the document
  }
}

/** True when this client registered this redirect address and it's one we allow. */
export async function clientMayUse(clientId: string, redirectUri: string, key: Buffer): Promise<boolean> {
  if (!clientId || !redirectUri || !redirectAllowed(redirectUri)) return false;
  if (isMetadataClientId(clientId)) {
    const uris = await metadataRedirects(clientId);
    // If Claude's own site couldn't be read just now, the code can still only go to Claude or this
    // computer (redirectAllowed above), so let the sign-in go ahead rather than fail.
    if (uris === "unreachable") return true;
    return !!uris?.some((u) => redirectMatches(u, redirectUri));
  }
  const uris = clientRedirects(clientId, key);
  return !!uris?.some((u) => redirectMatches(u, redirectUri));
}
