// M4: the weekly business report, from the metrics. The README has the exact format.
import type { DatabaseSync } from "node:sqlite";
import type { CountryLine, MetricName } from "./metrics.ts";

export type Week = { start: string; end: string };
export type MetricLine = {
  name: MetricName;
  thisWeek: number | null;
  lastWeek: number | null;
  change: string | null;
};
export type WeeklyReport = {
  asOf: string;
  week: Week;
  previousWeek: Week;
  metrics: MetricLine[];
  byCountry: CountryLine[];
};

/** The latest full Monday-to-Sunday week that ends before asOf, and the week before it. */
export function reportWeeks(asOf: string): { week: Week; previousWeek: Week } {
  throw new Error("reportWeeks isn't built yet");
}

/** The change from lastWeek to thisWeek as the README's percent text, or null. */
export function percentChange(thisWeek: number | null, lastWeek: number | null): string | null {
  throw new Error("percentChange isn't built yet");
}

/** The weekly report for asOf, read from the marts. */
export function weeklyReport(db: DatabaseSync, asOf: string): WeeklyReport {
  throw new Error("weeklyReport isn't built yet");
}

/** The report as the fixed text table in the README. */
export function formatReport(report: WeeklyReport): string {
  throw new Error("formatReport isn't built yet");
}
