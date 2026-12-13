"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Checks every few seconds whether the other phone changed the plan or the list, and refreshes if so.
 * Pauses while the app is in the background.
 */
export function LiveRefresh({ scope, id, every = 4000, onChange }: { scope: "plan" | "list"; id?: string; every?: number; onChange?: () => void }) {
  const router = useRouter();
  const version = useRef<string | null>(null);

  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/version?scope=${scope}${id ? `&id=${id}` : ""}`, { cache: "no-store" });
        if (!res.ok) return;
        const { version: v } = (await res.json()) as { version: string };
        if (version.current !== null && v !== version.current && !stopped) {
          if (onChange) onChange();
          else router.refresh();
        }
        version.current = v;
      } catch {
        // Weak signal in the store: try again next time.
      }
    }
    check();
    const timer = setInterval(check, every);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, scope, id, every, onChange]);

  return null;
}
