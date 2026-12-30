/** Stock from Tally, company-wise (docs/decisions.md, 2026-12-30). */
import { asc, eq, isNotNull } from "drizzle-orm";
import { brandMatcher } from "@/lib/list-match";
import { stockBrand, stockTotals } from "@/lib/stock";
import type { Db } from "../db";
import { tallySources, tallyStockSnapshots } from "../db/schema";
import { reportBrands } from "./reports";

export async function stockReport(db: Db, f: { brand: string | null; q: string }) {
  const [snapshots, brandList, sources] = await Promise.all([
    db.select({ company: tallySources.company, asOf: tallyStockSnapshots.asOf, syncedAt: tallyStockSnapshots.completedAt,
      items: tallyStockSnapshots.items })
      .from(tallyStockSnapshots).innerJoin(tallySources, eq(tallySources.id, tallyStockSnapshots.sourceId))
      .where(isNotNull(tallyStockSnapshots.completedAt)).orderBy(asc(tallySources.company)),
    reportBrands(db),
    db.select({ company: tallySources.company }).from(tallySources).orderBy(asc(tallySources.company)),
  ]);
  const matcher = brandMatcher(brandList);
  const names = new Map(brandList.map((b) => [b.id, b.name]));
  const items = snapshots.flatMap((s) => s.items.map((item) => ({ ...item, company: s.company, brand: stockBrand(item, matcher, names) })));
  const groups = stockTotals(items);
  const brand = groups.find((g) => g.key === f.brand) ?? null;
  const needle = f.q.toLowerCase();
  const lines = brand || needle ? items
    .filter((i) => (!brand || i.brand.key === brand.key) && (!needle || [i.name, i.group, i.brand.label].some((v) => v.toLowerCase().includes(needle))))
    .sort((a, b) => a.brand.label.localeCompare(b.brand.label) || b.quantity - a.quantity || a.name.localeCompare(b.name)) : [];
  return {
    snapshots: snapshots.map(({ company, asOf, syncedAt }) => ({ company, asOf, syncedAt: syncedAt! })),
    waiting: sources.filter((s) => !snapshots.some((snap) => snap.company === s.company)).map((s) => s.company),
    groups, brand, lines,
    totals: { pieces: groups.reduce((t, g) => t + g.pieces, 0), valuePaise: groups.reduce((t, g) => t + g.valuePaise, 0) },
  };
}
