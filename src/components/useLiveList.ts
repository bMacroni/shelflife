"use client";

import { useCallback, useEffect, useRef } from "react";
import type { ListLine } from "@/lib/list";

/**
 * Keeps the list in step with the other phone. One request stays open and comes back the moment the list
 * changes, with the new lines. Runs only while the app is on screen.
 *
 * `version` is the fingerprint of the lines this screen shows now. When it changes (fresh lines from the
 * server), the wait starts over from it. Call the returned function after this phone saves something,
 * so a wait that started before the save can't bring back the old lines.
 */
export function useLiveList(listId: string, version: string, onLines: (lines: ListLine[], version: string) => void) {
  const handler = useRef(onLines);
  handler.current = onLines;
  const since = useRef(version);
  const restartRef = useRef<() => void>(() => {});

  useEffect(() => {
    since.current = version;
    restartRef.current();
  }, [version]);

  useEffect(() => {
    let stopped = false;
    let round = 0;
    let controller: AbortController | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;

    async function wait() {
      if (stopped || document.visibilityState !== "visible") return;
      const mine = ++round;
      controller?.abort();
      controller = new AbortController();
      clearTimeout(retry);
      try {
        const res = await fetch(`/api/list/live?id=${listId}&since=${encodeURIComponent(since.current)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (mine !== round || stopped) return;
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { version: string; lines: ListLine[] | null };
        if (mine !== round || stopped) return;
        failures = 0;
        if (body.lines) {
          since.current = body.version;
          handler.current(body.lines, body.version);
        }
        wait();
      } catch {
        if (mine !== round || stopped) return;
        // No signal or a hiccup: try again soon, a little slower each time, up to 5 seconds.
        failures++;
        retry = setTimeout(wait, Math.min(5000, 500 * failures));
      }
    }

    function restart() {
      failures = 0;
      wait();
    }
    restartRef.current = restart;
    function onVisible() {
      if (document.visibilityState === "visible") restart();
      else {
        round++;
        controller?.abort();
      }
    }

    wait();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", restart);
    window.addEventListener("pageshow", restart);
    return () => {
      stopped = true;
      round++;
      controller?.abort();
      clearTimeout(retry);
      restartRef.current = () => {};
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", restart);
      window.removeEventListener("pageshow", restart);
    };
  }, [listId]);

  return useCallback(() => restartRef.current(), []);
}
