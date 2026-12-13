// Stores and sections from the design. The database seed (db/schema.sql) uses the same values.

export const STORES = ["Aldi", "Trader Joe's", "Either"] as const;

// [section, Aldi walking order, Trader Joe's walking order]
export const SECTIONS: [string, number, number][] = [
  ["Produce", 1, 1],
  ["Bakery and bread", 2, 4],
  ["Meats", 5, 2],
  ["Cheeses", 4, 3],
  ["Dairy and eggs", 6, 5],
  ["Pantry", 3, 6],
  ["Frozen", 7, 7],
  ["Snacks", 8, 8],
  ["Household", 9, 9],
];

export const SECTION_NAMES = SECTIONS.map(([name]) => name);
