"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import { createStore } from "./actions";

/** Add a store by name. It opens right away so its walking order can be set. */
export function AddStore() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="mb-6"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          try {
            const result = await createStore(name);
            if ("error" in result) {
              setError(result.error);
              return;
            }
            setName("");
            router.push(`/more/stores?store=${result.id}`);
            router.refresh();
          } catch {
            setError("That store didn't save. Check your connection and try again.");
          }
        });
      }}
    >
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add a store, like Costco"
          aria-label="New store name"
          maxLength={40}
          className="input"
          required
        />
        <button
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lilac text-night disabled:opacity-50"
          aria-label="Add store"
          disabled={pending}
        >
          <Icon name="plus" size={24} />
        </button>
      </div>
      {error && <p className="mt-2 rounded-2xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </form>
  );
}
