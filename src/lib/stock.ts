/**
 * Company-wise stock (docs/decisions.md, 2026-12-30). Tally's stock groups differ from shop to shop, so the
 * brand is the one named in the item name, then in its stock group, its parent group or its category. An item
 * that names no known brand is listed under its own stock group, or as Unassigned.
 */
import { brandKey, findBrandInText, type BrandMatcher } from "./list-match";

export type StockLine = { name: string; group: string; parentGroup: string; category: string };
export type StockBrand = { key: string; label: string };

export const UNASSIGNED: StockBrand = { key: "none", label: "Unassigned" };

export function stockBrand(item: StockLine, matcher: BrandMatcher, names: Map<number, string>): StockBrand {
  for (const text of [item.name, item.group, item.parentGroup, item.category]) {
    if (!text) continue;
    const id = findBrandInText(text, matcher);
    if (id !== null) return { key: "b" + id, label: names.get(id) ?? text };
  }
  const group = [item.group, item.parentGroup].find((g) => g && brandKey(g));
  return group ? { key: "g-" + brandKey(group), label: group } : UNASSIGNED;
}

export type StockGroupRow = { key: string; label: string; models: number; pieces: number; valuePaise: number; negative: number };

/** Brand totals, largest stock first. Negative stock is counted apart so it can be checked in Tally. */
export function stockTotals<T extends { brand: StockBrand; quantity: number; valuePaise: number | null }>(items: T[]): StockGroupRow[] {
  const groups = new Map<string, StockGroupRow>();
  for (const item of items) {
    const row = groups.get(item.brand.key) ?? { ...item.brand, models: 0, pieces: 0, valuePaise: 0, negative: 0 };
    if (item.quantity < 0) row.negative++;
    else {
      row.models++;
      row.pieces += item.quantity;
      row.valuePaise += item.valuePaise ?? 0;
    }
    groups.set(item.brand.key, row);
  }
  return [...groups.values()].sort((a, b) => b.pieces - a.pieces || a.label.localeCompare(b.label));
}
