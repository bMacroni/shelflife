"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Registers the service worker that lets the list open with no signal. Clears saved check-offs on the sign-in page. */
export function ServiceWorker() {
  const path = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Not fatal: the app works online without it.
    });
  }, []);

  useEffect(() => {
    if (path !== "/login" && path !== "/setup") return;
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith("shelflife:")) localStorage.removeItem(key);
    } catch {}
  }, [path]);

  return null;
}
