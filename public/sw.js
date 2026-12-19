// Shelf Life service worker: keeps the grocery list and Shop mode opening in a store with weak or no signal.
// Pages: try the network first (up to 4 seconds), then fall back to the last copy saved on this phone.
// Built files (/_next/static) and grocery pictures (/food) never change once deployed, so they come from the saved copy first.
// Check-offs made with no signal wait in the page itself (see ShopMode) and are sent when the signal returns.

const VERSION = "v4"; // a new version clears the older saved copies when it takes over
const PAGES = `shelflife-pages-${VERSION}`;
const STATIC = `shelflife-static-${VERSION}`;
const OFFLINE_PAGES = /^\/list(\/|$)/; // the List tab and Shop mode
const NETWORK_WAIT_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, STATIC];
      for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Signing in or out: forget saved pages so the next person doesn't see this household's list.
  if (request.mode === "navigate" && (url.pathname === "/login" || url.pathname === "/setup")) {
    event.waitUntil(caches.delete(PAGES));
    return;
  }

  // The app manifest is never saved here: Android reads it when installing, and a stale copy would hide new
  // features such as the share target.
  if (url.pathname === "/manifest.webmanifest") return;

  // Grocery pictures (public/food) are kept too, so the list shows them in a store with no signal.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/food/") ||
    /^\/icon[^/]*\.(svg|png)$/.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === "navigate" && OFFLINE_PAGES.test(url.pathname)) {
    event.respondWith(networkFirst(request));
  }
});

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const response = await withTimeout(fetch(request), NETWORK_WAIT_MS);
    // Only keep real pages, never a redirect to sign in.
    if (response.ok && !response.redirected && response.type === "basic") await cache.put(request, response.clone());
    return response;
  } catch {
    const saved = await cache.match(request, { ignoreVary: true });
    if (saved) return saved;
    // A week we never opened online: show the list page we do have, if any.
    const fallback = await cache.match(new URL("/list", self.location.origin).href, { ignoreVary: true });
    if (fallback) return fallback;
    return new Response(
      "<!doctype html><meta name=viewport content='width=device-width'><title>Shelf Life</title>" +
        "<body style='font-family:sans-serif;padding:2rem'><h1>No signal</h1>" +
        "<p>This page hasn't been opened on this phone yet, so there's no saved copy. Try again when you have a signal.</p>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
