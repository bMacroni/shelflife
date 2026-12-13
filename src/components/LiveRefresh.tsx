"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Checks every couple of seconds whether the other phone changed the plan or the list, and refreshes if so.
 * Only runs while the app is on screen; checks right away when the app comes back, the window gets focus
 * or the signal returns.
 */
export function LiveRefresh({
  scope,
  id,
  every = 2000,
  initial,
  onChange,
}: {
  scope: "plan" | "list";
  id?: string;
  every?: number;
  /** The version the page was built from. With it, a page shown from the phone's saved copy refreshes at once if it's out of date. */
  initial?: string;
  onChange?: () => void;
}) {
  const router = useRouter();
  const version = useRef<string | null>(initial ?? null);
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => {
    if (initial !== undefined) version.current = initial;
  }, [initial]);

  useEffect(() => {
    let stopped = false;
    let busy = false;
    async function check() {
      if (busy || stopped || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch(`/api/version?scope=${scope}${id ? `&id=${id}` : ""}`, { cache: "no-store" });
        if (!res.ok) return;
        const { version: v } = (await res.json()) as { version: string };
        if (version.current !== null && v !== version.current && !stopped) {
          if (changed.current) changed.current();
          else router.refresh();
        }
        version.current = v;
      } catch {
        // Weak signal in the store: try again next time.
      } finally {
        busy = false;
      }
    }
    check();
    const timer = setInterval(check, every);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    window.addEventListener("pageshow", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      window.removeEventListener("pageshow", check);
    };
  }, [router, scope, id, every]);

  return null;
}
