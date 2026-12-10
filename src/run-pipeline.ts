// Run the three sample days through the platform and print the weekly report: npm run pipeline
import { runLoad } from "./pipeline.ts";
import { formatReport, weeklyReport } from "./report.ts";
import { deliverSampleDay, SAMPLE_DAYS } from "./sample.ts";
import { MemorySources } from "./sources.ts";
import { openWarehouse } from "./warehouse.ts";

const db = openWarehouse();
const sources = new MemorySources();
for (const day of SAMPLE_DAYS) {
  deliverSampleDay(sources, day);
  const { status, orders, customers, payments, checks } = runLoad(db, sources);
  console.log(`day ${day}: ${status}`, { orders, customers, payments });
  console.table(checks);
}
process.stdout.write(formatReport(weeklyReport(db, "2026-12-07")));
