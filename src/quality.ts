// M3: the quality gate, run on the staging tables. The README has every check.
import type { DatabaseSync } from "node:sqlite";

export type Severity = "error" | "warn";
export type CheckResult = { name: string; severity: Severity; failing: number };

/** Runs every check on the staging tables, in the README's order. */
export function runChecks(db: DatabaseSync): CheckResult[] {
  throw new Error("runChecks isn't built yet");
}

/** True when any error-severity check has failing rows: the load must not publish. */
export function blocksLoad(results: CheckResult[]): boolean {
  throw new Error("blocksLoad isn't built yet");
}
