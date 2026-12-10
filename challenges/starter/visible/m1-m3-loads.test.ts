import { expect, it } from "vitest";
import { runLoad } from "../../../src/pipeline";
import { deliverSampleDay } from "../../../src/sample";
import { MemorySources } from "../../../src/sources";
import { dumpTables, MART_TABLES, openWarehouse, runSql } from "../../../src/warehouse";

it("M1: the first load lands every source in raw and saves the watermark", () => {
  const db = openWarehouse();
  const sources = new MemorySources();
  deliverSampleDay(sources, 1);
  const result = runLoad(db, sources);
  expect(result.orders).toEqual({ read: 12, applied: 12 });
  expect(result.customers).toEqual({ read: 6, changed: 6 });
  expect(result.payments).toEqual({ read: 7, added: 7 });
  expect(runSql(db, "SELECT * FROM load_state")).toEqual([{ source: "orders", watermark: 12 }]);
  expect(
    runSql(db, "SELECT order_id, status, last_seq FROM raw_orders WHERE order_id IN (1001, 1002)"),
  ).toEqual([
    { order_id: 1001, status: "shipped", last_seq: 10 },
    { order_id: 1002, status: "cancelled", last_seq: 11 },
  ]);
});

it("M2: a published load builds the fact table at one row per order", () => {
  const db = openWarehouse();
  const sources = new MemorySources();
  deliverSampleDay(sources, 1);
  expect(runLoad(db, sources).status).toBe("published");
  expect(
    runSql(
      db,
      `SELECT f.order_id, c.customer_id, f.date_key, f.status, f.total_cents, f.captured_cents
       FROM fact_orders f JOIN dim_customer c USING (customer_key)
       WHERE f.order_id IN (1005, 1006, 1010) ORDER BY f.order_id`,
    ),
  ).toEqual([
    {
      order_id: 1005,
      customer_id: 4,
      date_key: 20261127,
      status: "placed",
      total_cents: 2950,
      captured_cents: 0,
    },
    {
      order_id: 1006,
      customer_id: null,
      date_key: 20261128,
      status: "placed",
      total_cents: 1200,
      captured_cents: 0,
    },
    {
      order_id: 1010,
      customer_id: 3,
      date_key: 20261201,
      status: "placed",
      total_cents: 1500,
      captured_cents: 0,
    },
  ]);
});

it("M3: a load with a bad status is blocked and the marts stay as they were", () => {
  const db = openWarehouse();
  const sources = new MemorySources();
  deliverSampleDay(sources, 1);
  runLoad(db, sources);
  const before = dumpTables(db, MART_TABLES);
  deliverSampleDay(sources, 2);
  const result = runLoad(db, sources);
  expect(result.status).toBe("blocked");
  expect(result.checks.filter((c) => c.failing > 0)).toEqual([
    { name: "orders_status_accepted", severity: "error", failing: 1 },
    { name: "orders_customer_known", severity: "warn", failing: 1 },
  ]);
  expect(dumpTables(db, MART_TABLES)).toEqual(before);
});
