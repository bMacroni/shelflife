// Read a recipe from a link: the recipe data the page publishes, then microdata, then AI (when a key is set).
// Used by the Import screen and by the connector. Nothing is saved here.

import { aiEnabled, extractRecipeWithAI } from "./ai";
import { fetchPage, FetchPageError, pageProblem } from "./fetch-page";
import {
  extractImage, extractJsonLd, extractMicrodata, extractTitle, pageText, type ExtractedRecipe,
} from "./recipe-extract";

export type LinkRead =
  | { kind: "recipe"; recipe: ExtractedRecipe; image_url: string | null; method: "jsonld" | "microdata" | "ai"; needs_review: boolean }
  | { kind: "link_only"; title: string | null; image_url: string | null; reason: string };

/** `sourceUrl` must already be cleaned with cleanUrl. */
export async function readRecipeFromLink(sourceUrl: string): Promise<LinkRead> {
  const hostname = new URL(sourceUrl).hostname.replace(/^www\./, "");
  // One line per import in Vercel's logs, so a failed import shows what the site sent back.
  const log = (status: number | null, result: string) =>
    console.log(JSON.stringify({ event: "recipe_import", host: hostname, status, result }));

  let html: string;
  let status: number;
  try {
    ({ html, status } = await fetchPage(sourceUrl));
  } catch (error) {
    const reason = error instanceof FetchPageError ? error.message : "Couldn't open that page.";
    log(null, `fetch_failed: ${reason}`);
    return { kind: "link_only", title: null, image_url: null, reason };
  }

  const problem = pageProblem(status, html, hostname);
  if (problem) {
    log(status, "blocked_or_error");
    return { kind: "link_only", title: null, image_url: null, reason: problem };
  }

  const found = (recipe: ExtractedRecipe, method: "jsonld" | "microdata" | "ai"): LinkRead => {
    log(status, method);
    return { kind: "recipe", recipe, image_url: recipe.image_url ?? extractImage(html), method, needs_review: method === "ai" };
  };

  const jsonld = extractJsonLd(html);
  if (jsonld) return found(jsonld, "jsonld");
  const microdata = extractMicrodata(html);
  if (microdata) return found(microdata, "microdata");
  const ai = await extractRecipeWithAI(pageText(html));
  if (ai) return found(ai, "ai");

  log(status, aiEnabled() ? "no_recipe_found" : "no_recipe_found_ai_off");
  return {
    kind: "link_only",
    title: extractTitle(html),
    image_url: extractImage(html),
    reason: "This page didn't share its recipe (it may need a sign-in).",
  };
}
