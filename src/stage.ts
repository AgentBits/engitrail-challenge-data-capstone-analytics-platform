// M2: rebuild the staging tables from raw, cleaned. The README has every rule.
import type { DatabaseSync } from "node:sqlite";

/** Replaces the contents of stg_orders, stg_customers and stg_payments from the raw tables. */
export function buildStaging(db: DatabaseSync): void {
  throw new Error("buildStaging isn't built yet");
}
