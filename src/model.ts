// M2: build the marts from the staging tables. The README has every rule.
import type { DatabaseSync } from "node:sqlite";

/**
 * Brings dim_customer and dim_date up to date (keeping every key already given out) and rebuilds
 * fact_orders from staging. Only a load that passes the quality gate calls this.
 */
export function buildMarts(db: DatabaseSync): void {
  // Hint: src/dates.ts has the date helpers. Dimensions first, so the fact's foreign keys
  // always find their rows.
  throw new Error("buildMarts isn't built yet");
}
