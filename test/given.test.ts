import { expect, it } from "vitest";
import { addDays, dateKey, isDate, isoWeekday, weekStart } from "../src/dates";
import { deliverSampleDay } from "../src/sample";
import { MemorySources, parseCsv, toCsv } from "../src/sources";
import { dumpTables, openWarehouse, runSql, TABLES } from "../src/warehouse";

it("parses quoted CSV fields and skips blank lines", () => {
  expect(parseCsv('a,b\n"x, y","say ""hi"""\r\n\n"two\nlines",\n')).toEqual([
    ["a", "b"],
    ["x, y", 'say "hi"'],
    ["two\nlines", ""],
  ]);
  expect(parseCsv(toCsv([["a,b", 'q"', "plain"]]))).toEqual([["a,b", 'q"', "plain"]]);
});

it("serves order changes after a seq, a page at a time, and records each call", () => {
  const sources = new MemorySources();
  for (let i = 1; i <= 5; i++)
    sources.upsertOrder({
      order_id: i,
      customer_id: 1,
      ordered_at: "2026-12-01T10:00:00Z",
      status: "placed",
      total_cents: 100 * i,
    });
  expect(sources.deleteOrder(2)).toBe(6);
  expect(sources.orderChanges(2, 3).map((c) => c.seq)).toEqual([3, 4, 5]);
  expect(sources.orderChanges(5, 3).map((c) => c.op)).toEqual(["delete"]);
  expect(sources.calls).toEqual([
    { afterSeq: 2, limit: 3 },
    { afterSeq: 5, limit: 3 },
  ]);
});

it("delivers the three sample days", () => {
  const sources = new MemorySources();
  for (const day of [1, 2, 3]) deliverSampleDay(sources, day);
  expect(sources.changes).toHaveLength(24);
  expect(parseCsv(sources.customersCsv())).toHaveLength(9);
  expect(JSON.parse(sources.paymentsJson())).toHaveLength(10);
});

it("creates every table empty, with foreign keys on", () => {
  const db = openWarehouse();
  expect(dumpTables(db)).toEqual(TABLES.map(() => []));
  expect(runSql(db, "PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
});

it("does date arithmetic in UTC", () => {
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  expect(isoWeekday("2026-12-06")).toBe(7);
  expect(weekStart("2026-12-06")).toBe("2026-11-30");
  expect(dateKey("2026-12-07")).toBe(20261207);
  expect([isDate("2026-02-29"), isDate("2028-02-29"), isDate("2026-1-01")]).toEqual([
    false,
    true,
    false,
  ]);
});
