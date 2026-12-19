import { pictureFor, pictureSrc } from "@/lib/food-pictures";

/**
 * A small picture of a grocery, chosen from its name (or its section when the name matches nothing).
 * Decorative: the item's name is always written beside it, so screen readers skip the picture.
 */
export function FoodPicture({
  name,
  section,
  size = 36,
  dim = false,
  className = "",
}: {
  name: string;
  section?: string | null;
  size?: number;
  /** Faded, for items already in the cart. */
  dim?: boolean;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny local files; next/image adds nothing here
    <img
      src={pictureSrc(pictureFor(name, section))}
      alt=""
      aria-hidden
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={`pointer-events-none shrink-0 select-none object-contain ${dim ? "opacity-40 grayscale" : ""} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
