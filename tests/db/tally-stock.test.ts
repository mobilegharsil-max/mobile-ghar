import { execFileSync } from "node:child_process";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/tally/sync/route";
import { addDays, todayIST } from "@/lib/dates";
import { auditLog, tallyStockSnapshots } from "@/server/db/schema";
import { stockReport } from "@/server/services/stock";
import { pairCompany } from "@/server/tally/sync";
import { freshDatabase, type TestContext } from "../support/db";

let t: TestContext;
let token: string;
const company = "Demo";
// The items the connector reads from its synthetic Stock Summary.
const connectorItems = JSON.parse(execFileSync("python3", ["-c",
  "from test_tally import STOCK, tally; import json; print(json.dumps(tally.read_stock(tally.collection(STOCK.encode()), 'Demo')))",
], { cwd: "connector", encoding: "utf8" }));

beforeAll(async () => {
  t = await freshDatabase();
  token = await pairCompany(t.db, t.admin, company, "2026-11-01");
});
afterAll(() => t.close());

function post(stock: Record<string, unknown>, body: Record<string, unknown> = {}) {
  return POST(new Request("https://example.invalid/api/tally/sync", {
    method: "POST", body: JSON.stringify({ company, stock, ...body }),
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
  }));
}
const part = (snapshot: string, n: number, parts: number, items: unknown[], asOf = todayIST()) =>
  ({ snapshot: snapshot.repeat(32).slice(0, 32), asOf, part: n, parts, items });

describe("Tally stock", () => {
  it("asks the connector for stock", async () => {
    const response = await GET(new Request("https://example.invalid/api/tally/sync", { headers: { authorization: "Bearer " + token } }));
    expect(await response.json()).toMatchObject({ stockSummary: true });
  });

  it("shows a snapshot only once every part has arrived, then replaces the earlier one", async () => {
    const [phone, charger] = connectorItems;
    const response = await post(part("a", 1, 2, [phone]));
    expect(await response.json()).toEqual({ saved: 1, cancelled: 0, review: 0, unchanged: 0 });
    expect((await stockReport(t.db, { brand: null, q: "" })).snapshots).toEqual([]);
    // A repeated part is acknowledged without adding its items twice.
    expect(await (await post(part("a", 1, 2, [phone]))).json()).toMatchObject({ unchanged: 1 });
    expect(await (await post(part("a", 2, 2, [charger]))).json()).toMatchObject({ saved: 1 });

    let report = await stockReport(t.db, { brand: null, q: "" });
    expect(report.snapshots).toHaveLength(1);
    const samsung = report.groups.find((g) => g.label === "Samsung")!;
    expect(samsung).toMatchObject({ models: 1, pieces: 4, valuePaise: 7_120_000, negative: 0 });
    expect(report.groups.find((g) => g.label === "Unassigned")).toMatchObject({ models: 0, negative: 1 });
    report = await stockReport(t.db, { brand: samsung.key, q: "" });
    expect(report.lines.map((l) => l.name)).toEqual([phone.name]);

    await post(part("c", 1, 2, [charger]));
    await post(part("b", 1, 1, [{ ...phone, quantity: 3, value: 53400 }]));
    report = await stockReport(t.db, { brand: null, q: "" });
    expect(report.groups).toEqual([expect.objectContaining({ label: "Samsung", pieces: 3 })]);
    // The finished snapshot replaced the earlier one and the one that never finished.
    expect(await t.db.select({ id: tallyStockSnapshots.id }).from(tallyStockSnapshots)).toHaveLength(1);
    expect(await t.db.select().from(auditLog).where(eq(auditLog.action, "tally.stock.synced"))).toHaveLength(2);
  });

  it("refuses another company, an old day, a changed snapshot and malformed items", async () => {
    const [phone] = connectorItems;
    expect((await post(part("d", 1, 1, [phone]), { company: "Other" })).status).toBe(400);
    expect((await post(part("d", 1, 1, [phone], addDays(todayIST(), -2)))).status).toBe(400);
    expect((await post(part("d", 1, 1, [phone], addDays(todayIST(), 1)))).status).toBe(400);
    expect((await post(part("d", 1, 1, [{ ...phone, quantity: 0 }]))).status).toBe(400);
    expect((await post(part("d", 2, 1, [phone]))).status).toBe(400);
    expect((await post(part("e", 1, 2, [phone]))).status).toBe(200);
    expect((await post(part("e", 2, 3, [phone]))).status).toBe(400);
  });
});
