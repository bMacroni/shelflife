// What arrives when someone shares a page or text to Shelf Life from the phone's share sheet.
// Android browsers don't agree on where they put the link: Chrome usually sends it in "text",
// sometimes with the page title in front of it; others use "url". So look in all three.

export type Shared = { url: string | null; text: string | null };

const MAX_TEXT = 6000; // keeps the paste screen's address short enough for the server

const LINK = /https?:\/\/[^\s<>"']+/i;

function firstLink(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = value.match(LINK);
  if (!m) return null;
  // Drop punctuation that ends a sentence rather than the link: "…see https://site.com/chili)."
  let link = m[0].replace(/[.,;:!?]+$/, "");
  while (link.endsWith(")") && (link.match(/\(/g)?.length ?? 0) < (link.match(/\)/g)?.length ?? 0)) link = link.slice(0, -1);
  try {
    const parsed = new URL(link);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Finds the recipe link in what was shared, or keeps the text to paste when there is no link. */
export function readShared(params: { title?: string | null; text?: string | null; url?: string | null }): Shared {
  const url = firstLink(params.url) ?? firstLink(params.text) ?? firstLink(params.title);
  if (url) return { url, text: null };
  const title = (params.title ?? "").trim();
  const body = (params.text ?? "").trim();
  // The title is often repeated at the top of the text, so only add it when it isn't.
  const text = (!title || body.startsWith(title) ? body : body ? `${title}\n${body}` : title).slice(0, MAX_TEXT);
  return { url: null, text: text || null };
}

/** Where to send a share: the import screen for a link, the paste screen for text, else the Recipes tab. */
export function shareDestination(shared: Shared): string {
  if (shared.url) return `/recipes/import?${new URLSearchParams({ url: shared.url })}`;
  if (shared.text) return `/recipes/import?${new URLSearchParams({ mode: "paste", text: shared.text })}`;
  return "/recipes";
}
