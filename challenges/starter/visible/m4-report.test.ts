import { expect, it } from "vitest";
import { runLoad } from "../../../src/pipeline";
import { formatReport, weeklyReport } from "../../../src/report";
import { deliverSampleDay } from "../../../src/sample";
import { MemorySources } from "../../../src/sources";
import { openWarehouse } from "../../../src/warehouse";

it("M4: the weekly report after the three sample days", () => {
  const db = openWarehouse();
  const sources = new MemorySources();
  for (const day of [1, 2, 3]) {
    deliverSampleDay(sources, day);
    runLoad(db, sources);
  }
  const report = weeklyReport(db, "2026-12-07");
  expect(report.week).toEqual({ start: "2026-11-30", end: "2026-12-06" });
  expect(report.metrics[0]).toEqual({
    name: "orders",
    thisWeek: 10,
    lastWeek: 5,
    change: "+100.0%",
  });
  expect(formatReport(report)).toBe(
    [
      "Weekly report as of 2026-12-07",
      "This week: 2026-11-30 to 2026-12-06",
      "Last week: 2026-11-23 to 2026-11-29",
      "",
      "metric                     this week       last week          change",
      "orders                            10               5         +100.0%",
      "revenue_cents                  31100           16250          +91.4%",
      "average_order_cents             3110            3250           -4.3%",
      "collected_cents                31100           16250          +91.4%",
      "active_customers                   7               4          +75.0%",
      "new_customers                      4               4            0.0%",
      "",
      "country                       orders   revenue_cents",
      "GB                                 2            8600",
      "SE                                 2            7550",
      "Unknown                            3            6800",
      "US                                 2            4650",
      "NL                                 1            3500",
      "",
    ].join("\n"),
  );
});
