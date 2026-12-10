// M3: one load, end to end: ingest, stage, check, then publish or block. The README has every rule.
import type { DatabaseSync } from "node:sqlite";
import type { CustomersIngest, OrdersIngest, PaymentsIngest } from "./ingest.ts";
import type { CheckResult } from "./quality.ts";
import type { Sources } from "./sources.ts";

export type LoadResult = {
  status: "published" | "blocked";
  orders: OrdersIngest;
  customers: CustomersIngest;
  payments: PaymentsIngest;
  checks: CheckResult[];
};

export type LoadOptions = {
  /** How many order changes to ask for at a time (default 500). */
  pageSize?: number;
};

/** Runs one load in one transaction. If anything throws, the warehouse is left exactly as it was. */
export function runLoad(db: DatabaseSync, sources: Sources, options: LoadOptions = {}): LoadResult {
  // Hint: ingest all three sources, build staging, run the checks, and build the marts only
  // when nothing blocks. A blocked load still commits; a thrown error rolls everything back.
  throw new Error("runLoad isn't built yet");
}
