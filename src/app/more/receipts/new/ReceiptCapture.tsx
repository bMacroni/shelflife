"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { readReceipt } from "../actions";

const MAX_PHOTOS = 3;
const LONG_EDGE = 2400; // sharp enough for small receipt print, small enough to send quickly
const MAX_BYTES = 1_400_000;

/** Shrink a phone photo to a JPEG the server can take. Turned upright the way the camera held it. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error("too big");
}

export function ReceiptCapture({ stores, initialStore }: { stores: { id: string; name: string }[]; initialStore: string }) {
  const [state, action, reading] = useActionState(readReceipt, null);
  const [store, setStore] = useState(initialStore);
  const [photos, setPhotos] = useState<{ blob: Blob; url: string }[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setProblem(null);
    const room = MAX_PHOTOS - photos.length;
    const added: { blob: Blob; url: string }[] = [];
    for (const file of [...files].slice(0, room)) {
      try {
        const blob = await shrink(file);
        added.push({ blob, url: URL.createObjectURL(blob) });
      } catch {
        setProblem("One photo couldn't be opened. Try taking it again.");
      }
    }
    if (files.length > room) setProblem(`One receipt can have up to ${MAX_PHOTOS} photos.`);
    setPhotos((p) => [...p, ...added]);
  }

  function send() {
    const form = new FormData();
    form.set("store_id", store);
    photos.forEach((p, i) => form.append("photo", new File([p.blob], `receipt-${i + 1}.jpg`, { type: "image/jpeg" })));
    startTransition(() => action(form));
  }

  return (
    <div>
      <p className="mb-4 text-stone-500">
        Lay the receipt flat in good light and fill the screen with it. A long receipt can take up to {MAX_PHOTOS} photos,
        top to bottom. The photo isn&apos;t kept, only the prices read from it.
      </p>

      <label className="mb-1 block text-sm font-semibold" htmlFor="receipt-store">
        Store
      </label>
      <select id="receipt-store" className="input mb-5" value={store} onChange={(e) => setStore(e.target.value)} disabled={reading}>
        <option value="">Read it from the receipt</option>
        {stores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      {photos.length > 0 && (
        <ul className="mb-4 grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <li key={p.url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`Receipt photo ${i + 1}`} className="aspect-[3/4] w-full rounded-2xl object-cover" />
              {!reading && (
                <button
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-night/80 text-ink"
                  onClick={() => setPhotos((ps) => ps.filter((x) => x !== p))}
                  aria-label={`Remove photo ${i + 1}`}
                >
                  <Icon name="close" size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />

      {photos.length < MAX_PHOTOS && !reading && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button className={photos.length === 0 ? "btn-primary" : "btn-secondary"} onClick={() => camera.current?.click()}>
            <Icon name="camera" size={18} />
            {photos.length === 0 ? "Take photo" : "Add photo"}
          </button>
          <button className="btn-secondary" onClick={() => gallery.current?.click()}>
            Choose photo
          </button>
        </div>
      )}

      {(problem || state?.error) && (
        <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800" role="alert">
          {problem ?? state?.error}
        </p>
      )}

      {photos.length > 0 && (
        <button className="btn-primary w-full" onClick={send} disabled={reading}>
          <Icon name="receipt" size={18} />
          {reading ? "Reading the receipt…" : "Read receipt"}
        </button>
      )}
      {reading && <p className="mt-3 text-center text-sm text-stone-500">This usually takes 10 to 30 seconds.</p>}
    </div>
  );
}
