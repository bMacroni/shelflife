"use client";

import { useState, useTransition } from "react";
import { makeNewHouseholdLink } from "./actions";

export function NewHouseholdLink() {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function make() {
    setProblem(null);
    startTransition(async () => {
      try {
        setUrl(await makeNewHouseholdLink());
        setCopied(false);
      } catch {
        setProblem("Couldn't make a link just now. Try again.");
      }
    });
  }

  async function share() {
    if (!url) return;
    if (navigator.share) {
      await navigator.share({ title: "Start your own Shelf Life household", url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
  }

  if (!url) {
    return (
      <div className="space-y-2">
        <button className="btn-primary w-full" onClick={make} disabled={pending}>
          {pending ? "Making link…" : "Make a new household link"}
        </button>
        {problem && <p className="text-sm text-red-700">{problem}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="break-all rounded-2xl bg-surface p-3 text-sm">{url}</p>
      <button className="btn-primary w-full" onClick={share}>
        {copied ? "Copied" : "Share new household link"}
      </button>
      <p className="text-xs text-stone-500">Works once and lasts 7 days.</p>
    </div>
  );
}
