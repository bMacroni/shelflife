// Rules for store names, kept apart from the database code so they can be tested.

/** Clean up a store name someone typed. Returns null when it can't be a store name. */
export function cleanStoreName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length === 0 || name.length > 40) return null;
  if (name.toLowerCase() === "either") return null;
  return name;
}
