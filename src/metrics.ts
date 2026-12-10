// M4: every business metric, defined once, over the marts. The README has every definition.
import type { DatabaseSync } from "node:sqlite";

export const METRIC_NAMES = [
  "orders",
  "revenue_cents",
  "average_order_cents",
  "collected_cents",
  "active_customers",
  "new_customers",
] as const;

export type MetricName = (typeof METRIC_NAMES)[number];
export type MetricValues = Record<MetricName, number | null>;
export type CountryLine = { country: string; orders: number; revenue_cents: number };

/** Every metric for orders dated from start to end (YYYY-MM-DD, both included). */
export function computeMetrics(db: DatabaseSync, start: string, end: string): MetricValues {
  // Hint: write each definition once and reuse it here and in ordersByCountry.
  throw new Error("computeMetrics isn't built yet");
}

/** Orders and revenue per customer country, for countries with at least one counted order. */
export function ordersByCountry(db: DatabaseSync, start: string, end: string): CountryLine[] {
  throw new Error("ordersByCountry isn't built yet");
}
