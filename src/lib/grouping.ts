// Group list lines by store, then section in each store's walking order.

import type { Section, Store, StoreSectionOrder } from "./types";

export type LayoutData = { stores: Store[]; sections: Section[]; order: StoreSectionOrder[] };

type Line = { store_id: string | null; section_id: string | null; checked: boolean; item: { name: string } };

export type SectionGroup<L> = { sectionId: string; name: string; lines: L[] };
export type StoreGroup<L> = { storeId: string; name: string; isEither: boolean; sections: SectionGroup<L>[] };

export function isUnsorted(line: Line): boolean {
  return !line.store_id || !line.section_id;
}

export function sectionsInOrder(layout: LayoutData, storeId: string): Section[] {
  const position = new Map(layout.order.filter((o) => o.store_id === storeId).map((o) => [o.section_id, o.position]));
  return [...layout.sections].sort((a, b) => (position.get(a.id) ?? 99) - (position.get(b.id) ?? 99));
}

export function groupByStore<L extends Line>(lines: L[], layout: LayoutData, opts: { checkedLast?: boolean } = {}) {
  const sorted = (ls: L[]) =>
    [...ls].sort((a, b) =>
      opts.checkedLast && a.checked !== b.checked ? (a.checked ? 1 : -1) : a.item.name.localeCompare(b.item.name),
    );

  const unsorted = sorted(lines.filter(isUnsorted));
  const stores: StoreGroup<L>[] = layout.stores.map((store) => ({
    storeId: store.id,
    name: store.name,
    isEither: store.is_either,
    sections: sectionsInOrder(layout, store.id)
      .map((section) => ({
        sectionId: section.id,
        name: section.name,
        lines: sorted(lines.filter((l) => l.store_id === store.id && l.section_id === section.id)),
      }))
      .filter((g) => g.lines.length > 0),
  }));
  return { unsorted, stores: stores.filter((s) => s.sections.length > 0) };
}
