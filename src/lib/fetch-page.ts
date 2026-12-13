// Download a recipe page on the server. Phones can't fetch most recipe sites directly.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const USER_AGENT =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const MAX_BYTES = 4_000_000;

export class FetchPageError extends Error {}

/** Removes tracking bits so the same recipe link always matches. */
export function cleanUrl(raw: string): string {
  const url = new URL(raw.trim());
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|mc_|ref$|ref_)/i.test(key)) url.searchParams.delete(key);
  }
  return url.toString();
}

function isPrivateAddress(ip: string): boolean {
  if (ip.includes(":")) {
    const v6 = ip.toLowerCase();
    if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
    return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

/** Only public http(s) addresses, so the import can't be pointed at the server's own network. */
async function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchPageError("Only web links work here.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new FetchPageError("That link isn't a public web page.");
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new FetchPageError("Couldn't find that website.");
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new FetchPageError("That link isn't a public web page.");
}

export async function fetchPage(rawUrl: string): Promise<{ html: string; status: number; finalUrl: string }> {
  let url = new URL(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    // Follow redirects by hand so every hop is checked.
    for (let hop = 0; hop < 5; hop++) {
      await assertPublicUrl(url);
      const res = await fetch(url, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml", "accept-language": "en-US,en" },
      });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        url = new URL(location, url);
        continue;
      }
      const reader = res.body?.getReader();
      if (!reader) return { html: "", status: res.status, finalUrl: url.toString() };
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_BYTES) {
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
      const html = new TextDecoder().decode(Buffer.concat(chunks));
      return { html, status: res.status, finalUrl: url.toString() };
    }
    throw new FetchPageError("That link redirects too many times.");
  } catch (error) {
    if (error instanceof FetchPageError) throw error;
    if ((error as Error).name === "AbortError") throw new FetchPageError("The site took too long to answer.");
    throw new FetchPageError("Couldn't open that page.");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * When a site answers with an error or a "prove you're human" page instead of the recipe,
 * say so plainly. Returns null when the page looks normal.
 */
export function pageProblem(status: number, html: string, host: string): string | null {
  if (status === 401 || status === 403 || status === 429 || status === 503) {
    return `${host} didn't let the app read this page (it answered ${status}). Some sites block servers to stop bots.`;
  }
  if (status === 404 || status === 410) return "That page wasn't found. Check the link.";
  if (status >= 400) return `${host} answered with an error (${status}).`;
  if (looksLikeBotCheck(html)) {
    return `${host} showed a "checking your browser" page instead of the recipe, so the app couldn't read it.`;
  }
  return null;
}

/** Common bot-check pages (Cloudflare and similar) that come back instead of the real page. */
export function looksLikeBotCheck(html: string): boolean {
  const head = html.slice(0, 20_000);
  return /<title>\s*(just a moment|attention required|access denied|are you a robot)/i.test(head) || /challenge-platform|cf-chl-|captcha-delivery/i.test(head);
}
