"use client";

import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    if (navigator.share) {
      await navigator.share({ title: "Join our Shelf Life household", url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
  }
  return (
    <div className="space-y-2">
      <p className="break-all rounded-2xl bg-surface p-3 text-sm">{url}</p>
      <button className="btn-primary w-full" onClick={share}>
        {copied ? "Copied" : "Share invite link"}
      </button>
    </div>
  );
}
