import { describe, expect, it } from "vitest";
import { brandMatcher } from "@/lib/list-match";
import { stockBrand, stockTotals } from "@/lib/stock";

const brands = [{ id: 1, name: "Samsung", aliases: ["SM-", "Galaxy"] }, { id: 2, name: "Vivo", aliases: [] }, { id: 3, name: "Realme", aliases: ["RM"] }];
const matcher = brandMatcher(brands);
const names = new Map(brands.map((b) => [b.id, b.name]));
const line = (name: string, group = "", parentGroup = "", category = "") => ({ name, group, parentGroup, category });

describe("stock brand", () => {
  it("takes the brand from the item name, then its groups and category", () => {
    expect(stockBrand(line("SM-A176B (A17 5G 6/128GB)", "MOBILE"), matcher, names)).toEqual({ key: "b1", label: "Samsung" });
    expect(stockBrand(line("Y19 4/64", "VIVO MOBILES"), matcher, names)).toEqual({ key: "b2", label: "Vivo" });
    expect(stockBrand(line("C83 5G", "5G", "REALME"), matcher, names)).toEqual({ key: "b3", label: "Realme" });
    expect(stockBrand(line("C83 5G", "", "", "Realme phones"), matcher, names)).toEqual({ key: "b3", label: "Realme" });
  });

  it("falls back to the item's own stock group, or Unassigned", () => {
    expect(stockBrand(line("Charger 25W", "Accessories"), matcher, names)).toEqual({ key: "g-ACCESSORIES", label: "Accessories" });
    expect(stockBrand(line("Charger 25W"), matcher, names)).toEqual({ key: "none", label: "Unassigned" });
  });

  it("totals pieces and value by brand and counts negative stock apart", () => {
    const samsung = { key: "b1", label: "Samsung" };
    const vivo = { key: "b2", label: "Vivo" };
    expect(stockTotals([
      { brand: samsung, quantity: 2, valuePaise: 100 },
      { brand: samsung, quantity: 3, valuePaise: null },
      { brand: vivo, quantity: 6, valuePaise: 50 },
      { brand: vivo, quantity: -1, valuePaise: 10 },
    ])).toEqual([
      { ...vivo, models: 1, pieces: 6, valuePaise: 50, negative: 1 },
      { ...samsung, models: 2, pieces: 5, valuePaise: 100, negative: 0 },
    ]);
  });
});
